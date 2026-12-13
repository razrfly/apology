defmodule Apology.Repo.Migrations.PrivatePhotos do
  use Ecto.Migration

  def up do
    alter table(:private_exchanges) do
      add :photos_expire_at, :utc_datetime_usec
    end

    create index(:private_exchanges, [:photos_expire_at], where: "photos_expire_at IS NOT NULL")

    create table(:private_photos, primary_key: false) do
      add :id, :uuid, primary_key: true

      add :exchange_id, references(:private_exchanges, type: :uuid, on_delete: :delete_all),
        null: false

      add :position, :smallint, null: false
      add :object_key, :string, null: false
      add :width, :integer, null: false
      add :height, :integer, null: false
      add :bytes, :integer, null: false
    end

    create unique_index(:private_photos, [:exchange_id, :position])
    create unique_index(:private_photos, [:object_key])

    create constraint(:private_photos, :bounded_photo,
             check:
               "position BETWEEN 1 AND 3 AND bytes BETWEEN 1 AND 1000000 AND width BETWEEN 1 AND 1600 AND height BETWEEN 1 AND 1600"
           )

    create table(:pending_photo_deletions, primary_key: false) do
      add :object_key, :string, primary_key: true
      add :attempts, :integer, null: false, default: 0
      add :next_attempt_at, :utc_datetime_usec, null: false
    end

    create index(:pending_photo_deletions, [:next_attempt_at])

    # The final participant can disappear through a database cascade.
    execute """
    CREATE FUNCTION enqueue_photo_removal() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      INSERT INTO pending_photo_deletions (object_key, next_attempt_at)
      VALUES (OLD.object_key, timezone('UTC', now()))
      ON CONFLICT (object_key) DO NOTHING;
      RETURN OLD;
    END $$
    """

    execute """
    CREATE TRIGGER photo_removed AFTER DELETE ON private_photos
    FOR EACH ROW EXECUTE FUNCTION enqueue_photo_removal()
    """
  end

  def down do
    execute """
    DO $$ BEGIN
      IF EXISTS(SELECT FROM private_photos) OR EXISTS(SELECT FROM pending_photo_deletions) THEN
        RAISE EXCEPTION 'Drain private photo storage before rollback';
      END IF;
    END $$
    """

    drop table(:private_photos)
    execute "DROP FUNCTION enqueue_photo_removal()"
    drop table(:pending_photo_deletions)
    alter table(:private_exchanges), do: remove(:photos_expire_at)
  end
end
