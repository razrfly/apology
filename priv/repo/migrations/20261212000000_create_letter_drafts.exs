defmodule Apology.Repo.Migrations.CreateLetterDrafts do
  use Ecto.Migration
  def change do
    create table(:letter_drafts, primary_key: false) do
      add :id, :uuid, primary_key: true
      add :user_id, references(:users, on_delete: :delete_all), null: false
      add :intent, :string, null: false
      add :recipient, :string, null: false
      add :sender, :string, null: false
      add :message, :text, null: false
      add :channel, :string, null: false
      add :email, :string
      timestamps(type: :utc_datetime)
    end
    create index(:letter_drafts, [:user_id])
  end
end
