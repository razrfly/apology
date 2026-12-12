defmodule Apology.Draft do
  use Ecto.Schema
  import Ecto.Changeset
  import Ecto.Query
  alias Apology.Repo

  @primary_key {:id, :binary_id, autogenerate: false}
  @fields ~w(intent recipient sender message channel email)a
  schema "letter_drafts" do
    belongs_to :user, Apology.Accounts.User
    for field <- @fields, do: field(field, :string, redact: true)
    field :anonymous, :boolean, default: false
    field :share_name, :boolean, default: false
    field :email_style, :string, default: "lime"
    field :revision, :integer, default: 1
    field :exchange_id, :binary_id
    field :status, :string
    field :email_version, :integer, default: 0
    field :provider_id, :string
    field :attempts, :integer, default: 0
    field :queued_at, :utc_datetime
    field :next_attempt, :utc_datetime
    field :opened, :boolean, default: false
    field :clicked, :boolean, default: false
    timestamps(type: :utc_datetime)
  end

  def fetch(user_id, id) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         %__MODULE__{} = draft <- Repo.get_by(__MODULE__, id: uuid, user_id: user_id) do
      {:ok,
       Map.merge(
         Map.take(draft, [:id, :revision, :email_style, :anonymous, :share_name | @fields]),
         Apology.Delivery.receipt(draft)
       )}
    else
      _ -> :missing
    end
  end

  def save(user_id, id, attrs) when is_map(attrs) do
    with {:ok, uuid} <- Ecto.UUID.cast(id) do
      changes =
        %__MODULE__{id: uuid, user_id: user_id}
        |> cast(attrs, [:email_style, :anonymous, :share_name | @fields])
        |> signature()
        |> validate_required([:email_style, :anonymous])
        |> validate_inclusion(:email_style, ~w(lime dark))
        |> validate_required(@fields -- [:email])
        |> validate_inclusion(:intent, ~w(offer request))
        |> validate_inclusion(:channel, ~w(link email))
        |> validate_length(:recipient, max: 60)
        |> validate_length(:sender, max: 60)
        |> validate_length(:message, max: 2000)
        |> destination()

      if changes.valid? do
        data =
          changes
          |> apply_changes()
          |> Map.take([:email_style, :anonymous, :share_name | @fields])

        update =
          from d in __MODULE__,
            where: is_nil(d.exchange_id) and d.user_id == ^user_id and d.intent == ^data.intent,
            update: [
              inc: [revision: 1],
              set: ^Map.to_list(data),
              set: [updated_at: fragment("now()")]
            ]

        case Repo.insert(changes,
               on_conflict: update,
               conflict_target: :id,
               stale_error_field: :id
             ) do
          {:ok, _} -> {:ok, uuid}
          _ -> :missing
        end
      else
        :invalid
      end
    else
      _ -> :invalid
    end
  end

  def save(_, _, _), do: :invalid

  # Never persist a personal signature on an anonymous draft.
  defp signature(changes) do
    if get_field(changes, :anonymous) do
      changes |> put_change(:sender, "Anonymous") |> put_change(:share_name, false)
    else
      changes
    end
  end

  defp destination(changes) do
    if get_field(changes, :channel) == "email" do
      changes
      |> validate_required(:email)
      |> validate_length(:email, max: 254)
      |> validate_format(:email, ~r/\A[^\s@,;<>]+@[^\s@,;<>]+\z/)
    else
      put_change(changes, :email, nil)
    end
  end
end
