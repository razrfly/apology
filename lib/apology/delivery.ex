defmodule Apology.Delivery do
  import Ecto.Query
  alias Apology.{Draft, Private, Repo}
  @terminal ~w(bounced complained suppressed)

  def enabled?, do: Application.get_env(:apology, :delivery_enabled, false)
  defp now, do: DateTime.utc_now(:second)

  defp mac(term),
    do:
      :crypto.mac(
        :hmac,
        :sha256,
        ApologyWeb.Endpoint.config(:secret_key_base),
        :erlang.term_to_binary(term)
      )

  defp secret(id), do: mac({:delivery, id}) |> Base.url_encode64(padding: false)
  defp digest(address), do: mac({:suppression, String.downcase(String.trim(address))})

  defp blocked?(address) do
    Repo.exists?(
      from(s in "letter_suppressions", where: s.digest == type(^digest(address), :binary)),
      log: false
    )
  end

  def receipt(%{exchange_id: nil}), do: %{}

  def receipt(draft) do
    origin = Application.get_env(:apology, :letter_origin, ApologyWeb.Endpoint.url())
    id = draft.exchange_id
    result = %{status: draft.status, return_link: origin <> "/thread#" <> id <> "." <> secret(id)}
    if draft.channel == "link", do: Map.put(result, :link, link(draft)), else: result
  end

  defp link(draft) do
    card_id =
      if draft.channel == "link",
        do:
          Repo.one(
            from e in Apology.Private.Exchange,
              where: e.id == ^draft.exchange_id,
              select: e.card_id
          )

    path = if card_id, do: "/thread/card/" <> card_id, else: "/thread"

    Application.get_env(:apology, :letter_origin, ApologyWeb.Endpoint.url()) <>
      path <> "#" <> draft.exchange_id <> "." <> Private.invite(secret(draft.exchange_id))
  end

  def confirm(owner, id, revision) do
    with true <- enabled?(), {:ok, uuid} <- Ecto.UUID.cast(id) do
      Repo.transaction(fn ->
        draft =
          Repo.one(
            from(d in Draft, where: d.id == ^uuid and d.user_id == ^owner, lock: "FOR UPDATE"),
            log: false
          )

        cond do
          !draft -> Repo.rollback(:missing)
          draft.revision != revision -> Repo.rollback(:changed)
          draft.exchange_id -> receipt(draft)
          draft.channel == "email" and blocked?(draft.email) -> Repo.rollback(:blocked)
          true -> issue(draft)
        end
      end)
    else
      _ -> {:error, :missing}
    end
  end

  defp issue(draft) do
    id = Ecto.UUID.generate()

    attrs = %{
      kind: draft.intent,
      card_theme:
        if(draft.channel == "link",
          do: if(draft.email_style == "dark", do: "dark", else: "light")
        ),
      share_name: draft.share_name,
      sender_name: draft.sender,
      recipient_name: draft.recipient,
      message: draft.message
    }

    case Private.create(id, secret(id), attrs, {:writer, draft.user_id}) do
      {:ok, _} ->
        email = draft.channel == "email"

        draft
        |> Ecto.Changeset.change(
          exchange_id: id,
          status: if(email, do: "queued", else: "ready"),
          queued_at: now(),
          next_attempt: if(email, do: now())
        )
        |> Repo.update!(log: false)
        |> receipt()

      {:error, reason} ->
        Repo.rollback(reason)
    end
  end

  # Lease one job per transaction. An interrupted worker can retry with the same provider key.
  def dispatch do
    time = now()

    {:ok, job} =
      Repo.transaction(fn ->
        query =
          from d in Draft,
            where: d.status == "queued" and d.next_attempt <= ^time,
            order_by: d.next_attempt,
            limit: 1,
            lock: "FOR UPDATE SKIP LOCKED"

        case Repo.one(query, log: false) do
          nil ->
            nil

          d ->
            cond do
              blocked?(d.email) ->
                persist(d, status: "suppressed")
                nil

              d.attempts >= 5 or DateTime.diff(time, d.queued_at) >= 82800 ->
                persist(d, status: "failed")
                nil

              true ->
                persist(d, attempts: d.attempts + 1, next_attempt: DateTime.add(time, 120))
            end
        end
      end)

    if job, do: deliver(job)
  end

  defp persist(d, fields), do: d |> Ecto.Changeset.change(fields) |> Repo.update!(log: false)

  defp deliver(d) do
    kind = if d.intent == "offer", do: :apology, else: :request
    style = if d.email_style == "dark", do: :dark, else: :lime

    mail =
      Apology.LetterEmail.build(kind, d.email, d.sender, link(d), style)
      |> Swoosh.Email.put_provider_option(:idempotency_key, "letter-" <> d.exchange_id)

    fields =
      case Apology.Mailer.deliver(mail) do
        {:ok, %{id: id}} when is_binary(id) -> [status: "sent", provider_id: id]
        {:ok, _} -> [status: "sent"]
        {:error, {code, _}} when code in [400, 401, 403, 422] -> [status: "failed"]
        _ -> [next_attempt: DateTime.add(now(), Integer.pow(3, d.attempts) * 10)]
      end

    Repo.update_all(
      from(x in Draft,
        where: x.id == ^d.id and x.status == "queued" and x.attempts == ^d.attempts
      ),
      [set: fields],
      log: false
    )
  end

  def event(id, type) when is_binary(id) do
    Repo.transaction(fn ->
      d = Repo.one(from(x in Draft, where: x.provider_id == ^id, lock: "FOR UPDATE"), log: false)

      cond do
        !d ->
          :unknown

        type in @terminal ->
          Repo.query!(
            "INSERT INTO letter_suppressions (digest) VALUES ($1) ON CONFLICT DO NOTHING",
            [digest(d.email)],
            log: false
          )

          persist(d, status: type)

        type == "opened" ->
          persist(d, opened: true)

        type == "clicked" ->
          persist(d, clicked: true)

        d.status in @terminal ->
          :ok

        type == "delivered" ->
          persist(d, status: type)

        type == "failed" and d.status != "delivered" ->
          persist(d, status: type)

        true ->
          :ok
      end
    end)
  end
end
