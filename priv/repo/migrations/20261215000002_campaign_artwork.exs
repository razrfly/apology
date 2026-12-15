defmodule Apology.Repo.Migrations.CampaignArtwork do
  use Ecto.Migration

  def change do
    create table(:campaign_artwork, primary_key: false) do
      add :initiative_id, references(:initiatives, on_delete: :delete_all), primary_key: true
      add :version, :string, null: false
      add :credit, :string, null: false
      add :alt, :string, null: false
      add :rights_confirmed_at, :utc_datetime, null: false
      add :large, :binary, null: false
      add :small, :binary, null: false
    end
  end
end
