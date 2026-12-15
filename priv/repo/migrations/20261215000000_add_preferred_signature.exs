defmodule Apology.Repo.Migrations.AddPreferredSignature do
  use Ecto.Migration

  def change do
    alter table(:users) do
      add :preferred_signature, :text
    end
  end
end
