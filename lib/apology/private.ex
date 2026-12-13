defmodule Apology.Private do
  @moduledoc "Private link authorization and turn-taking for Thread."
  import Ecto.Query
  alias Apology.Private.Exchange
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
      where: e.recipient_hash == ^digest(key) and e.expires_at > ^DateTime.utc_now()
  end

  def fetch(id, secret) do
    e = Repo.one(active(id), log: false)
    authorize(e, secret)
  end

  def respond(id, secret, attrs) do
    Repo.transaction(fn ->
      with {:ok, {e, role}} <-
             authorize(Repo.one(lock(active(id), "FOR UPDATE"), log: false), secret),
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

  def choices(%Exchange{response: nil, kind: "request"}, :recipient),
    do: ~w(reply conditional decline)

  def choices(%Exchange{response: nil, kind: "offer"}, :recipient),
    do: ~w(accept reciprocal decline)

  def choices(%Exchange{response: %{"choice" => "conditional"}, answer: nil}, :sender),
    do: ~w(agree disagree own)

  def choices(_, _), do: []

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

  defp active(id),
    do: from(e in Exchange, where: e.id == ^id and e.expires_at > ^DateTime.utc_now())

  defp authorize(nil, _), do: {:error, :missing}

  defp authorize(e, {:account, owner, "received"})
       when is_integer(owner) and e.saved_by_id == owner,
       do: {:ok, {e, :recipient}}

  defp authorize(e, {:account, owner, "sent"}) do
    if Apology.Letters.sent?(owner, e.id), do: {:ok, {e, :sender}}, else: {:error, :missing}
  end

  defp authorize(_, {:account, _, _}), do: {:error, :missing}

  defp authorize(e, secret) do
    h = digest(secret)

    cond do
      Plug.Crypto.secure_compare(e.sender_hash, h) -> {:ok, {e, :sender}}
      Plug.Crypto.secure_compare(e.recipient_hash, h) -> {:ok, {e, :recipient}}
      true -> {:error, :missing}
    end
  end

  def purge_expired,
    do:
      Repo.delete_all(from(e in Exchange, where: e.expires_at <= ^DateTime.utc_now()), log: false)
end
