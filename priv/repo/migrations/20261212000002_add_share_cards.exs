defmodule Apology.Repo.Migrations.AddShareCards do
  use Ecto.Migration

  def change do
    alter table(:letter_drafts) do
      add :share_name, :boolean, null: false, default: false
    end

    alter table(:private_exchanges) do
      add :card_id, :uuid
      add :card_title, :string
      add :card_theme, :string
      add :card_png, :binary
    end

    create unique_index(:private_exchanges, [:card_id])
  end
end
