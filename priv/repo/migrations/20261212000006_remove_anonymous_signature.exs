defmodule Apology.Repo.Migrations.RemoveAnonymousSignature do
  use Ecto.Migration

  def up do
    execute "LOCK TABLE letter_drafts IN ACCESS EXCLUSIVE MODE"

    execute """
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM letter_drafts WHERE anonymous) THEN
        RAISE EXCEPTION 'Anonymous letters require review before removing this column';
      END IF;
    END $$;
    """

    alter table(:letter_drafts) do
      remove :anonymous
    end
  end

  def down do
    alter table(:letter_drafts) do
      add :anonymous, :boolean, null: false, default: false
    end
  end
end
