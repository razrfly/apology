defmodule Apology.Repo.Migrations.AddLetterDelivery do
  use Ecto.Migration

  def change do
    alter table(:letter_drafts) do
      add :email_style, :string, null: false, default: "lime"
      add :revision, :integer, null: false, default: 1
      add :exchange_id, references(:private_exchanges, type: :uuid, on_delete: :delete_all)
      add :status, :string
      add :provider_id, :string
      add :attempts, :integer, null: false, default: 0
      add :queued_at, :utc_datetime
      add :next_attempt, :utc_datetime
      add :opened, :boolean, null: false, default: false
      add :clicked, :boolean, null: false, default: false
    end

    create unique_index(:letter_drafts, [:exchange_id])
    create unique_index(:letter_drafts, [:provider_id])
    create index(:letter_drafts, [:next_attempt], where: "status = 'queued'")

    create table(:letter_suppressions, primary_key: false) do
      add :digest, :binary, primary_key: true
    end
  end
end
