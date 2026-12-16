defmodule Apology.Repo.Migrations.CampaignSupporterPrivacy do
  use Ecto.Migration

  def change do
    alter table(:users) do
      add :last_campaign_signature_at, :utc_datetime_usec
    end

    execute "ALTER TABLE signatures DROP CONSTRAINT signatures_user_id_fkey, ADD CONSTRAINT signatures_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE",
            "ALTER TABLE signatures DROP CONSTRAINT signatures_user_id_fkey, ADD CONSTRAINT signatures_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL"

    alter table(:signatures) do
      add :name_hidden_at, :utc_datetime
      add :report_ref, :uuid, null: false, default: fragment("gen_random_uuid()")
    end

    create unique_index(:signatures, [:report_ref])
  end
end
