defmodule Apology.Repo.Migrations.AddReplyNotices do
  use Ecto.Migration

  def change do
    alter table(:users) do
      add :reply_emails, :boolean, null: false, default: true
    end

    create table(:reply_notices) do
      add :exchange_id, references(:private_exchanges, type: :uuid, on_delete: :delete_all),
        null: false

      add :user_id, references(:users, on_delete: :delete_all), null: false
      add :box, :string, null: false
      add :style, :string, null: false
      add :address_digest, :binary, null: false
      add :status, :string, null: false, default: "pending"
      add :attempts, :integer, null: false, default: 0
      add :next_attempt, :utc_datetime, null: false
      add :provider_id, :string
      timestamps(type: :utc_datetime)
    end

    create unique_index(:reply_notices, [:exchange_id, :box])
    create index(:reply_notices, [:next_attempt], where: "status = 'pending'")
    create unique_index(:reply_notices, [:provider_id])
  end
end
