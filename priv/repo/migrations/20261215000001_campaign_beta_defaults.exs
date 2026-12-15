defmodule Apology.Repo.Migrations.CampaignBetaDefaults do
  use Ecto.Migration

  def change do
    alter table(:initiatives) do
      modify :status, :string, default: "draft", from: {:string, default: "active"}
      modify :visibility, :string, default: "private", from: {:string, default: "public"}
    end

    alter table(:signatures) do
      modify :is_anonymous, :boolean, default: true, from: {:boolean, default: false}
    end
  end
end
