defmodule Apology.Repo.Migrations.AddSavedRecipient do
  use Ecto.Migration

  def change do
    alter table(:private_exchanges) do
      add :saved_by_id, references(:users, on_delete: :nilify_all)
    end

    create index(:private_exchanges, [:saved_by_id, :expires_at])
  end
end
