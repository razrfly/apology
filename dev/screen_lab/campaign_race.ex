defmodule ScreenLab.CampaignRace do
  @moduledoc "Run the browser race on independent connections in a disposable local schema."
  alias Apology.Repo

  def isolate(run) do
    schema = Repo.config()[:parameters][:search_path]
    true = Repo.config()[:database] == "apology_screen_lab"
    true = Regex.match?(~r/\Ascreen_lab_[0-9a-f]{24}\z/, schema)
    Repo.query!("CREATE SCHEMA " <> schema)

    try do
      [[^schema]] = Repo.query!("SELECT current_schema()").rows
      Ecto.Migrator.run(Repo, :up, all: true)
      run.()
    after
      Repo.query!("DROP SCHEMA " <> schema <> " CASCADE")
    end
  end

  # Readers can mount while the signing transaction waits for its FOR SHARE lock.
  def hold(row, action, ready) when action in ["duplicate", "pause"] do
    {:ok, _} =
      Repo.transaction(fn ->
        Repo.query!("LOCK TABLE initiatives IN EXCLUSIVE MODE")
        ready.()
        wait_for_writers(if(action == "duplicate", do: 2, else: 1), 400)
        if action == "pause", do: Repo.update!(Ecto.Changeset.change(row, status: "paused"))
      end)

    if action == "pause",
      do: Phoenix.PubSub.broadcast(Apology.PubSub, "initiative:#{row.id}", :campaign_changed)
  end

  defp wait_for_writers(_, 0), do: raise("Expected concurrent signers did not reach PostgreSQL")

  defp wait_for_writers(expected, attempts) do
    [[count]] =
      Repo.query!("""
      SELECT count(DISTINCT pid) FROM pg_locks
      WHERE relation = 'initiatives'::regclass AND database = (SELECT oid FROM pg_database WHERE datname=current_database())
      AND mode = 'RowShareLock' AND NOT granted
      """).rows

    if count < expected do
      Process.sleep(20)
      wait_for_writers(expected, attempts - 1)
    end
  end
end
