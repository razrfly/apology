defmodule Apology.Repo.Migrations.CreatePrivateExchanges do
  use Ecto.Migration

  def change do
    create table(:private_exchanges, primary_key: false) do
      add :id, :uuid, primary_key: true
      add :sender_hash, :binary, null: false
      add :recipient_hash, :binary, null: false
      add :creation_bucket, :binary, null: false
      add :expires_at, :utc_datetime_usec, null: false
      add :kind, :string, null: false
      add :sender_name, :string, null: false
      add :recipient_name, :string, null: false
      add :message, :text, null: false
      add :response, :map
      add :answer, :map
    end

    create index(:private_exchanges, [:expires_at])
    create index(:private_exchanges, [:creation_bucket])
  end
end
