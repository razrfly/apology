defmodule Apology.Private do
  @moduledoc "Private link authorization and turn-taking for Thread."
  import Ecto.Query
  alias Apology.Private.{Exchange, Participant}
  alias Apology.Repo

  def invite(secret),
    do:
      :crypto.mac(:hmac, :sha256, secret, "apolojee/thread/invitation/v1")
      |> Base.url_encode64(padding: false)

  defp digest(secret), do: :crypto.hash(:sha256, secret)

  def create(id, secret, attrs, ip) do
    now = DateTime.utc_now()

    bucket =
      :crypto.mac(
        :hmac,
        :sha256,
        ApologyWeb.Endpoint.config(:secret_key_base),
        :erlang.term_to_binary({ip, div(DateTime.to_unix(now), 60)})
      )

    Repo.transaction(fn ->
      <<lock::signed-64, _::binary>> = bucket
      Repo.query!("SELECT pg_advisory_xact_lock($1)", [lock], log: false)

      case Repo.get(Exchange, id, log: false) do
        nil ->
          count =
            Repo.aggregate(from(e in Exchange, where: e.creation_bucket == ^bucket), :count, :id,
              log: false
            )

          if count >= 8, do: Repo.rollback(:limited)

          changeset =
            Exchange.changeset(
              %Exchange{
                id: id,
                sender_hash: digest(secret),
                recipient_hash: digest(invite(secret)),
                creation_bucket: bucket,
                created_at: now,
                expires_at: DateTime.add(now, 90, :day)
              },
              attrs
            )

          changeset = Apology.ShareCard.attach(changeset, attrs)

          case Repo.insert(changeset, on_conflict: :nothing, conflict_target: :id, log: false) do
            {:ok, _} -> :ok
            {:error, _} -> Repo.rollback(:invalid)
          end

        _ ->
          :ok
      end

      case fetch(id, secret) do
        {:ok, {e, :sender}} -> {e, :sender}
        _ -> Repo.rollback(:missing)
      end
    end)
  end

  # Public previews only need artwork. Never fetch letter content for an unfurl.
  def preview(key) do
    Repo.one(from(e in invitation(key), select: {e.card_id, e.card_title}), log: false)
  end

  def open_invitation(key) do
    case Repo.one(invitation(key), log: false) do
      nil -> {:error, :missing}
      e -> {:ok, {e, :recipient}}
    end
  end

  defp invitation(key) do
    from e in Exchange,
      where:
        is_nil(e.revoked_at) and e.recipient_hash == ^digest(key) and
          e.expires_at > ^DateTime.utc_now()
  end

  def fetch(id, secret) do
    authorize(Repo.get(Exchange, id, log: false), secret)
  end

  def respond(id, secret, attrs) do
    Repo.transaction(fn ->
      with {:ok, {e, role}} <-
             authorize(lock_exchange(id), secret),
           [_ | _] = choices <- choices(e, role),
           {:ok, reply} <- validate_response(attrs, choices) do
        field = if role == :recipient, do: :response, else: :answer
        updated = Repo.update!(Ecto.Changeset.change(e, [{field, reply}]), log: false)
        Apology.ReplyNotice.enqueue(updated, field)
        {updated, role}
      else
        [] -> Repo.rollback(:conflict)
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  def guest_open?(e),
    do: is_nil(e.revoked_at) and DateTime.after?(e.expires_at, DateTime.utc_now())

  def choices(e, role) do
    if guest_open?(e) or
         (is_nil(e.revoked_at) and
            Repo.aggregate(from(p in Participant.active(), where: p.exchange_id == ^e.id), :count) ==
              2),
       do: available(e, role),
       else: []
  end

  defp available(%Exchange{response: nil, kind: "request"}, :recipient),
    do: ~w(reply conditional decline)

  defp available(%Exchange{response: nil, kind: "offer"}, :recipient),
    do: ~w(accept reciprocal decline)

  defp available(%Exchange{response: %{"choice" => "conditional"}, answer: nil}, :sender),
    do: ~w(agree disagree own)

  defp available(_, _), do: []

  defp validate_response(attrs, choices) do
    choice = attrs["choice"]
    note = attrs["note"] || ""
    condition = attrs["condition"] || ""

    if choice in choices and is_binary(note) and String.length(note) <= 2000 and
         (choice in ~w(accept decline agree disagree) or String.trim(note) != "") and
         (choice != "conditional" or
            (is_binary(condition) and String.trim(condition) != "" and
               String.length(condition) <= 2000)) do
      reply = %{"choice" => choice, "note" => String.trim(note)}

      {:ok,
       if(choice == "conditional",
         do: Map.put(reply, "condition", String.trim(condition)),
         else: reply
       )}
    else
      {:error, :invalid}
    end
  end

  def lock_exchange(id) do
    Repo.one(from(e in Exchange, where: e.id == ^id, lock: "FOR UPDATE"), log: false)
  end

  defp authorize(nil, _), do: {:error, :missing}

  defp authorize(e, {:account, owner, box})
       when is_integer(owner) and box in ["sent", "received"] do
    role = if box == "sent", do: :sender, else: :recipient

    if Participant.owner(e.id, Atom.to_string(role)) == owner,
      do: {:ok, {e, role}},
      else: {:error, :missing}
  end

  defp authorize(e, secret) when is_binary(secret) do
    h = digest(secret)

    cond do
      not guest_open?(e) -> {:error, :missing}
      Plug.Crypto.secure_compare(e.sender_hash, h) -> {:ok, {e, :sender}}
      Plug.Crypto.secure_compare(e.recipient_hash, h) -> {:ok, {e, :recipient}}
      true -> {:error, :missing}
    end
  end

  defp authorize(_, _), do: {:error, :missing}

  def purge_expired do
    expired =
      from e in Exchange, where: e.expires_at <= ^DateTime.utc_now() or not is_nil(e.revoked_at)

    Repo.update_all(
      from(e in expired,
        where:
          not is_nil(e.card_id) or not is_nil(e.card_png) or
            not is_nil(e.card_theme) or not is_nil(e.card_title)
      ),
      [set: [card_id: nil, card_title: nil, card_theme: nil, card_png: nil]],
      log: false
    )

    retained = from p in Participant.active(), select: p.exchange_id
    unclaimed = from e in expired, where: e.id not in subquery(retained)

    # A recipient may be committing a save just as the deadline passes.
    # Skip in-flight saves and recheck ownership under lock in a fresh statement.
    Repo.transaction(fn ->
      ids =
        Repo.all(from(e in unclaimed, select: e.id, lock: "FOR UPDATE SKIP LOCKED"), log: false)

      Repo.delete_all(from(e in unclaimed, where: e.id in ^ids), log: false)
    end)
  end
end
