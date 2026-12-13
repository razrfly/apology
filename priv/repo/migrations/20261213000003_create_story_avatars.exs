defmodule Apology.Repo.Migrations.CreateStoryAvatars do
  use Ecto.Migration

  def change do
    create table(:story_avatars, primary_key: false) do
      add :exchange_id, references(:private_exchanges, type: :uuid, on_delete: :delete_all),
        primary_key: true

      add :role, :string, primary_key: true
      add :preset, :smallint
      add :portrait, :binary
      add :expires_at, :utc_datetime_usec, null: false
    end

    create index(:story_avatars, [:expires_at])

    create constraint(:story_avatars, :valid_avatar,
             check: """
               role IN ('sender','recipient') AND (
                 (preset IS NOT NULL AND preset BETWEEN 0 AND 3 AND portrait IS NULL) OR
                 (preset IS NULL AND portrait IS NOT NULL AND octet_length(portrait) BETWEEN 1 AND 200000)
               )
             """
           )
  end
end
