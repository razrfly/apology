defmodule Apology.Repo.Migrations.RetainLetters do
  use Ecto.Migration

  def up do
    alter table(:private_exchanges) do
      add :created_at, :utc_datetime_usec
      add :revoked_at, :utc_datetime_usec
    end

    execute "UPDATE private_exchanges SET created_at = expires_at - interval '90 days'"
    execute "ALTER TABLE private_exchanges ALTER COLUMN created_at SET NOT NULL"

    create table(:exchange_participants) do
      add :exchange_id, references(:private_exchanges, type: :uuid, on_delete: :delete_all),
        null: false

      add :user_id, references(:users, on_delete: :nilify_all)
      add :role, :string, null: false
      add :deleted_at, :utc_datetime_usec
    end

    create unique_index(:exchange_participants, [:exchange_id, :role])
    create unique_index(:exchange_participants, [:user_id, :exchange_id])

    create constraint(:exchange_participants, :participant_role,
             check: "role IN ('sender','recipient')"
           )

    execute """
    INSERT INTO exchange_participants(exchange_id, user_id, role)
    SELECT exchange_id, user_id, 'sender' FROM letter_drafts WHERE exchange_id IS NOT NULL
    UNION ALL
    SELECT id, saved_by_id, 'recipient' FROM private_exchanges WHERE saved_by_id IS NOT NULL
    """

    alter table(:private_exchanges) do
      remove :saved_by_id
    end

    # Both explicit deletion and the users FK's ON DELETE SET NULL must close
    # guest access in the same transaction, even for direct account removal.
    execute """
    CREATE FUNCTION close_letter() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      UPDATE private_exchanges SET revoked_at = COALESCE(revoked_at, timezone('UTC', now())),
        card_id = NULL, card_theme = NULL, card_title = NULL, card_png = NULL
        WHERE id = NEW.exchange_id;
      IF NEW.role = 'sender' THEN
        DELETE FROM letter_drafts WHERE exchange_id = NEW.exchange_id;
      ELSE
        UPDATE letter_drafts SET status = 'expired', next_attempt = NULL
          WHERE exchange_id = NEW.exchange_id AND status IN ('queued','pending');
      END IF;
      DELETE FROM private_exchanges e WHERE e.id = NEW.exchange_id
        AND NOT EXISTS (SELECT 1 FROM exchange_participants p
          WHERE p.exchange_id = e.id AND p.user_id IS NOT NULL);
      RETURN NULL;
    END $$
    """

    execute """
    CREATE TRIGGER participant_removed AFTER UPDATE OF user_id ON exchange_participants
      FOR EACH ROW WHEN (OLD.user_id IS NOT NULL AND NEW.user_id IS NULL)
      EXECUTE FUNCTION close_letter()
    """
  end

  def down do
    alter table(:private_exchanges) do
      add :saved_by_id, references(:users, on_delete: :nilify_all)
    end

    create index(:private_exchanges, [:saved_by_id, :expires_at])

    execute """
    UPDATE private_exchanges e SET saved_by_id = p.user_id FROM exchange_participants p
    WHERE p.exchange_id = e.id AND p.role = 'recipient'
    """

    execute "UPDATE private_exchanges SET expires_at = LEAST(expires_at, revoked_at) WHERE revoked_at IS NOT NULL"

    drop table(:exchange_participants)
    execute "DROP FUNCTION close_letter()"

    alter table(:private_exchanges) do
      remove :revoked_at
      remove :created_at
    end
  end
end
