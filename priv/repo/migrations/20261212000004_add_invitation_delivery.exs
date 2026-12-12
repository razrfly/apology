defmodule Apology.Repo.Migrations.AddInvitationDelivery do
  use Ecto.Migration

  def change do
    create index(:private_exchanges, [:recipient_hash])

    alter table(:letter_drafts) do
      add :email_version, :integer, null: false, default: 0
    end

    create table(:previous_mailings) do
      add :draft_id, references(:letter_drafts, type: :uuid, on_delete: :delete_all), null: false
      add :version, :integer, null: false
      add :provider_id, :string
      add :status, :string, null: false
      add :attempts, :integer, null: false
      add :queued_at, :utc_datetime
      add :opened, :boolean, null: false
      add :clicked, :boolean, null: false
    end

    create unique_index(:previous_mailings, [:provider_id])
    create unique_index(:previous_mailings, [:draft_id, :version])
  end
end
