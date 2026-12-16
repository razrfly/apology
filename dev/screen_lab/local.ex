defmodule ScreenLab.Local do
  @moduledoc "Own a separate local Repo and optional HTTP endpoint without starting the application workers."
  alias Apology.Repo
  alias ApologyWeb.Endpoint
  @db "apology_screen_lab"
  @credentials ~w(DATABASE_URL CLERK_PUBLISHABLE_KEY CLERK_SECRET_KEY RESEND_API_KEY RESEND_WEBHOOK_SECRET PGHOST PGHOSTADDR PGSERVICE)
  def safe?(env, repo, mailer) do
    Enum.all?(@credentials, &(env[&1] in [nil, ""])) and
      env["RESEND_LIVE"] in [nil, "", "false"] and env["LETTER_DELIVERY"] in [nil, "", "disabled"] and
      repo[:hostname] == "127.0.0.1" and repo[:database] == @db and
      repo[:port] == 5432 and mailer == Swoosh.Adapters.Local
  end

  def guard_env! do
    unless safe?(
             System.get_env(),
             config(),
             Application.fetch_env!(:apology, Apology.Mailer)[:adapter]
           ),
           do:
             raise(
               "Screen Lab requires a local database, local mailer and a clean shell without provider keys, database overrides or delivery enabled."
             )
  end

  defp config do
    Application.fetch_env!(:apology, Repo)
    |> Keyword.take([:username, :password])
    |> Keyword.merge(hostname: "127.0.0.1", port: 5432, database: @db, log: false, pool_size: 4)
  end

  def start(mode, port) do
    guard_env!()

    if Process.whereis(Repo) || Process.whereis(Endpoint),
      do: raise("Run Screen Lab in its own Mix process.")

    Logger.configure(level: :error)

    if mode in [:campaign, :campaign_verify] do
      if System.get_env("CAMPAIGN_CLERK") == "1",
        do: raise("Disable CAMPAIGN_CLERK for Screen Lab.")

      Application.put_env(:apology, :campaign_lab, true)
      Application.put_env(:apology, :screen_lab_rapid_signing, true)
      Application.put_env(:apology, :campaigns_enabled, true)

      repo =
        if mode == :campaign_verify do
          schema = "screen_lab_" <> Base.encode16(:crypto.strong_rand_bytes(12), case: :lower)
          Keyword.put(config(), :parameters, search_path: schema)
        else
          Keyword.put(config(), :pool, Ecto.Adapters.SQL.Sandbox)
        end

      Application.put_env(:apology, Repo, repo)
    else
      Application.put_env(:apology, Repo, config())
    end

    endpoint =
      Application.fetch_env!(:apology, Endpoint)
      |> Keyword.merge(
        http: [ip: {127, 0, 0, 1}, port: port],
        url: [host: "127.0.0.1", port: port],
        server: true,
        watchers: [],
        live_reload: [patterns: []],
        debug_errors: false,
        secret_key_base: Base.encode64(:crypto.strong_rand_bytes(64))
      )

    Application.put_env(:apology, Endpoint, endpoint)

    for app <- Application.spec(:apology, :applications),
        do: {:ok, _} = Application.ensure_all_started(app)

    if mode == :setup do
      case Repo.__adapter__().storage_up(config()) do
        :ok ->
          :ok

        {:error, :already_up} ->
          :ok

        _ ->
          raise "Cannot create local apology_screen_lab. Check PostgreSQL and database creation permissions."
      end
    end

    {:ok, _} = Repo.start_link()

    if mode == :setup do
      Ecto.Migrator.run(Repo, :up, all: true)

      Repo.query!(
        "CREATE TABLE IF NOT EXISTS screen_lab_runs (id uuid PRIMARY KEY REFERENCES private_exchanges(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now())"
      )
    else
      if Repo.query!("SELECT to_regclass('public.screen_lab_runs')").rows == [[nil]],
        do: raise("Run mix playground setup first.")

      if mode != :cleanup do
        extra =
          if mode in [:campaign, :campaign_verify],
            do: [ApologyWeb.CampaignLabSessions, Apology.Campaigns.Beta],
            else: []

        {:ok, _} =
          Supervisor.start_link(
            extra ++ [ApologyWeb.Telemetry, {Phoenix.PubSub, name: Apology.PubSub}, Endpoint],
            strategy: :one_for_one
          )
      end
    end
  end

  def create(scenario) do
    {:ok, run} =
      Repo.transaction(fn ->
        run = ScreenLab.Catalog.seed(scenario)
        Repo.query!("INSERT INTO screen_lab_runs(id) VALUES ($1)", [Ecto.UUID.dump!(run.id)])
        run
      end)

    run
  end

  def cleanup(apply?) do
    filter = "SELECT id FROM screen_lab_runs WHERE created_at < now() - interval '24 hours'"

    sql =
      if apply?, do: "DELETE FROM private_exchanges WHERE id IN (" <> filter <> ")", else: filter

    Repo.query!(sql).num_rows
  end
end
