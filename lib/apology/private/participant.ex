defmodule Apology.Private.Participant do
  use Ecto.Schema
  import Ecto.Query
  alias Apology.Repo

  schema "exchange_participants" do
    field :exchange_id, :binary_id
    field :user_id, :id
    field :role, :string
    field :deleted_at, :utc_datetime_usec
  end

  def active, do: from(p in __MODULE__, where: not is_nil(p.user_id) and is_nil(p.deleted_at))

  def owner(id, role) do
    Repo.one(
      from(p in active(), where: p.exchange_id == ^id and p.role == ^role, select: p.user_id),
      log: false
    )
  end

  def add(id, role, owner) do
    Repo.insert!(%__MODULE__{exchange_id: id, role: role, user_id: owner}, log: false)
  end
end
