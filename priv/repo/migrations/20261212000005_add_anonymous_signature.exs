defmodule Apology.Repo.Migrations.AddAnonymousSignature do
  use Ecto.Migration

  def change do
    alter table(:letter_drafts) do
      add :anonymous, :boolean, null: false, default: false
    end
  end
end
