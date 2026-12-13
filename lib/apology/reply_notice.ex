defmodule Apology.ReplyNotice do
  @moduledoc "One account notification per committed turn. No letter contents or access keys are queued."
  use Ecto.Schema
  import Ecto.Query
  alias Apology.{Accounts.User, Delivery, Draft, LetterEmail, Mailer, Private.Exchange, Repo}

  schema "reply_notices" do
    field :exchange_id, :binary_id
    field :user_id, :id
    field :box, :string
    field :style, :string
    field :address_digest, :binary, redact: true
    field :status, :string, default: "pending"
    field :attempts, :integer, default: 0
    field :next_attempt, :utc_datetime
    field :provider_id, :string
    timestamps(type: :utc_datetime)
  end

  defp now, do: DateTime.utc_now(:second)

  # The writer owns the draft. The other participant must have explicitly
  # saved the exchange. A delivery address alone never identifies an account.
  defp target(exchange, box) do
    owner =
      if box == "received",
        do: exchange.saved_by_id,
        else:
          Repo.one(from(d in Draft, where: d.exchange_id == ^exchange.id, select: d.user_id),
            log: false
          )

    with id when is_integer(id) <- owner,
         %User{reply_emails: true, email: address, clerk_id: sub} = user <-
           Repo.get(User, id, log: false),
         true <-
           is_binary(sub) and sub != "" and is_binary(address) and String.contains?(address, "@"),
         false <- Delivery.blocked?(address) do
      user
    else
      _ -> nil
    end
  end

  def enqueue(exchange, field) do
    box = if field == :response, do: "sent", else: "received"

    if user = target(exchange, box) do
      style =
        Repo.one(from(d in Draft, where: d.exchange_id == ^exchange.id, select: d.email_style),
          log: false
        )

      Repo.insert!(
        %__MODULE__{
          exchange_id: exchange.id,
          user_id: user.id,
          box: box,
          style: style || exchange.card_theme || "lime",
          address_digest: Delivery.digest(user.email),
          next_attempt: now()
        },
        on_conflict: :nothing,
        conflict_target: [:exchange_id, :box],
        log: false
      )
    end
  end

  def dispatch(deliver \\ &Mailer.deliver/1) do
    time = now()

    {:ok, job} =
      Repo.transaction(fn ->
        notice =
          Repo.one(
            from(n in __MODULE__,
              where: n.status == "pending" and n.next_attempt <= ^time,
              order_by: n.next_attempt,
              limit: 1,
              lock: "FOR UPDATE SKIP LOCKED"
            ),
            log: false
          )

        if notice do
          notice
          |> Ecto.Changeset.change(
            attempts: notice.attempts + 1,
            next_attempt: DateTime.add(time, 120)
          )
          |> Repo.update!(log: false)
        end
      end)

    if job do
      fields = attempt(job, time, deliver)

      Repo.update_all(
        from(n in __MODULE__,
          where: n.id == ^job.id and n.status == "pending" and n.attempts == ^job.attempts
        ),
        [set: fields],
        log: false
      )
    end
  end

  defp attempt(job, time, deliver) do
    with true <- job.attempts <= 5 and DateTime.diff(time, job.inserted_at) < 82_800,
         %Exchange{} = e <- Repo.get(Exchange, job.exchange_id, log: false),
         :gt <- DateTime.compare(e.expires_at, DateTime.utc_now()),
         %User{} = user <- target(e, job.box),
         true <- user.id == job.user_id and Delivery.digest(user.email) == job.address_digest do
      origin = Application.get_env(:apology, :letter_origin, ApologyWeb.Endpoint.url())
      url = origin <> "/write?view=letters&box=#{job.box}&letter=#{e.id}"
      style = if job.style == "dark", do: :dark, else: :lime

      result =
        LetterEmail.build(:response, user.email, nil, url, style)
        |> Swoosh.Email.put_provider_option(:idempotency_key, "reply-#{e.id}-#{job.box}")
        |> deliver.()

      case result do
        {:ok, %{id: id}} when is_binary(id) -> [status: "sent", provider_id: id]
        {:ok, _} -> [status: "sent"]
        {:error, {code, _}} when code in [400, 401, 403, 422] -> [status: "failed"]
        _ -> retry(job, time)
      end
    else
      _ -> [status: "skipped"]
    end
  rescue
    _ -> retry(job, time)
  end

  defp retry(job, time) do
    if job.attempts >= 5,
      do: [status: "failed"],
      else: [next_attempt: DateTime.add(time, Integer.pow(3, job.attempts) * 10)]
  end
end
