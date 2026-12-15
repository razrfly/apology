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
  def digest(address), do: mac({:suppression, String.downcase(String.trim(address))})

  def blocked?(address) do
    Repo.exists?(
      from(s in "letter_suppressions", where: s.digest == type(^digest(address), :binary)),
      log: false
    )
  end

  def invitation_url(key) do
    Application.get_env(:apology, :letter_origin, ApologyWeb.Endpoint.url()) <> "/letter/" <> key
  end

  def draft_link(%Draft{exchange_id: id}) when is_binary(id) do
    id |> secret() |> Private.invite() |> invitation_url()
  end

  def receipt(%{exchange_id: nil}), do: %{}

  def receipt(draft) do
    origin = Application.get_env(:apology, :letter_origin, ApologyWeb.Endpoint.url())
    id = draft.exchange_id

    if active?(id) do
      %{
        status: if(draft.status == "pending", do: "queued", else: draft.status),
        link: draft_link(draft),
        revision: draft.revision,
        email_style: draft.email_style,
        share_name: draft.share_name,
        email: draft.email,
        email_version: draft.email_version,
        return_link: origin <> "/write?view=letters&box=sent&letter=" <> id
      }
    else
      %{status: "expired"}
    end
  end

  defp active?(id),
    do:
      Repo.exists?(
        from e in Private.Exchange,
          where: e.id == ^id and is_nil(e.revoked_at) and e.expires_at > ^DateTime.utc_now()
      )

  # The version is the sender's last reviewed delivery. A replay cannot enqueue a second email.
  def email(owner, id, address, version) do
    with true <- enabled?(),
         {:ok, uuid} <- Ecto.UUID.cast(id),
         true <- is_integer(version) and version >= 0,
         true <- is_binary(address) and byte_size(address) <= 254,
         address = String.trim(address),
         true <- Regex.match?(~r/\A[^@\s,;<>]+@[^@\s,;<>]+\z/, address) do
      Repo.transaction(fn ->
        draft =
          Repo.one(
            from(d in Draft, where: d.id == ^uuid and d.user_id == ^owner, lock: "FOR UPDATE"),
            log: false
          )

        cond do
          !draft || !draft.exchange_id || !active?(draft.exchange_id) ->
            Repo.rollback(:missing)

          draft.email && draft.email != address ->
            Repo.rollback(:blocked)

          version < draft.email_version ->
            receipt(draft)

          version != draft.email_version ->
            Repo.rollback(:changed)

          draft.status in ~w(queued pending) ->
            Repo.rollback(:changed)

          blocked?(address) ->
            Repo.rollback(:blocked)

          draft.email && DateTime.diff(now(), draft.queued_at) < 60 ->
            Repo.rollback(:limited)

          draft.email_version >= 5 ->
            Repo.rollback(:limited)

          true ->
            if draft.email do
              fields =
                Map.take(draft, [:provider_id, :status, :attempts, :queued_at, :opened, :clicked])

              struct!(
                Apology.PreviousMailing,
                Map.merge(fields, %{draft_id: draft.id, version: version})
              )
              |> Repo.insert!(log: false)
            end

            draft
            |> persist(
              email: address,
              email_version: version + 1,
              status: "pending",
              attempts: 0,
              queued_at: now(),
              next_attempt: now(),
              provider_id: nil,
              opened: false,
              clicked: false
            )
            |> receipt()
        end
      end)
    else
      _ -> {:error, :blocked}
    end
  end

  def appearance(owner, id, %{
        "email_style" => style,
        "share_name" => share,
        "revision" => revision
      })
      when style in ["lime", "dark"] and is_boolean(share) and is_integer(revision) do
    with {:ok, uuid} <- Ecto.UUID.cast(id) do
      Repo.transaction(fn ->
        draft =
          Repo.one(
            from(d in Draft, where: d.user_id == ^owner and d.id == ^uuid, lock: "FOR UPDATE"),
            log: false
          )

        if !draft || !draft.exchange_id, do: Repo.rollback(:missing)

        if draft.revision != revision or draft.status in ["queued", "pending"],
          do: Repo.rollback(:changed)

        exchange =
          Repo.one(
            from(e in Private.Exchange,
              where:
                e.id == ^draft.exchange_id and is_nil(e.revoked_at) and
                  e.expires_at > ^DateTime.utc_now(),
              select_merge: %{card_png: e.card_png},
              lock: "FOR UPDATE"
            ),
            log: false
          )

        if !exchange, do: Repo.rollback(:missing)

        if draft.email_style == style and draft.share_name == share do
          receipt(draft)
        else
          # Keep old fragment links valid. Load the previous PNG so Ecto clears it when consent is withdrawn.
          exchange
          |> Ecto.Changeset.change()
          |> Apology.ShareCard.attach(%{
            card_theme: if(style == "dark", do: "dark", else: "light"),
            share_name: share
          })
          |> Ecto.Changeset.put_change(:card_id, exchange.card_id || Ecto.UUID.generate())
          |> Repo.update!(log: false)

          draft
          |> persist(email_style: style, share_name: share, revision: revision + 1)
          |> receipt()
        end
      end)
    else
      _ -> {:error, :missing}
    end
  end

  def appearance(_, _, _), do: {:error, :blocked}

  def confirm(owner, id, revision, photos \\ []) do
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
          true -> issue(draft, photos)
        end
      end)
    else
      _ -> {:error, :missing}
    end
  end

  defp issue(draft, photos) do
    id = Ecto.UUID.generate()

    attrs = %{
      kind: draft.intent,
      card_theme: if(draft.email_style == "dark", do: "dark", else: "light"),
      share_name: draft.share_name,
      sender_name: draft.sender,
      recipient_name: draft.recipient,
      message: draft.message
    }

    case Private.create(id, secret(id), attrs, {:writer, draft.user_id}) do
      {:ok, {exchange, :sender}} ->
        Apology.Photos.attach(exchange, photos)
        Private.Participant.add(id, "sender", draft.user_id)
        email = draft.channel == "email"

        draft
        |> Ecto.Changeset.change(
          exchange_id: id,
          status: if(email, do: "pending", else: "ready"),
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
            where: d.status in ~w(queued pending) and d.next_attempt <= ^time,
            order_by: d.next_attempt,
            limit: 1,
            lock: "FOR UPDATE SKIP LOCKED"

        case Repo.one(query, log: false) do
          nil ->
            nil

          d ->
            cond do
              !active?(d.exchange_id) ->
                persist(d, status: "expired")
                nil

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

    provider_key =
      "letter-" <> d.exchange_id <> if(d.email_version == 0, do: "", else: "-#{d.email_version}")

    mail =
      Apology.LetterEmail.build(
        kind,
        d.email,
        if(d.share_name, do: d.sender),
        draft_link(d),
        style
      )
      |> Swoosh.Email.put_provider_option(:idempotency_key, provider_key)

    fields =
      case Apology.Mailer.deliver(mail) do
        {:ok, %{id: id}} when is_binary(id) -> [status: "sent", provider_id: id]
        {:ok, _} -> [status: "sent"]
        {:error, {code, _}} when code in [400, 401, 403, 422] -> [status: "failed"]
        _ -> [next_attempt: DateTime.add(now(), Integer.pow(3, d.attempts) * 10)]
      end

    Repo.update_all(
      from(x in Draft,
        where:
          x.id == ^d.id and x.status == ^d.status and x.attempts == ^d.attempts and
            x.email_version == ^d.email_version
      ),
      [set: fields],
      log: false
    )
  end

  def event(id, type) when is_binary(id) do
    Repo.transaction(fn ->
      d =
        Repo.one(from(x in Draft, where: x.provider_id == ^id, lock: "FOR UPDATE"), log: false) ||
          Repo.one(
            from(x in Apology.PreviousMailing, where: x.provider_id == ^id, lock: "FOR UPDATE"),
            log: false
          ) ||
          Repo.one(
            from(x in Apology.ReplyNotice, where: x.provider_id == ^id, lock: "FOR UPDATE"),
            log: false
          )

      cond do
        !d ->
          :unknown

        type in @terminal ->
          hash =
            case d do
              %Draft{} -> digest(d.email)
              %Apology.PreviousMailing{} -> digest(Repo.get!(Draft, d.draft_id, log: false).email)
              %Apology.ReplyNotice{} -> d.address_digest
            end

          Repo.query!(
            "INSERT INTO letter_suppressions (digest) VALUES ($1) ON CONFLICT DO NOTHING",
            [hash],
            log: false
          )

          persist(d, status: type)

        is_struct(d, Apology.ReplyNotice) and type in ~w(opened clicked) ->
          :ok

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
