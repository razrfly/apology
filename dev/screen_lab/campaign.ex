defmodule ScreenLab.Campaign do
  @moduledoc "Disposable Dario session. The browser has no HTTP fixture API."
  import Ecto.Query
  alias Apology.{Campaigns, Repo}
  alias Apology.Accounts.User
  alias Apology.Campaigns.{Signature, Support}
  alias Ecto.Adapters.SQL.Sandbox

  def run(node, opts, env) do
    unless Repo.config()[:database] == "apology_screen_lab" and ApologyWeb.CampaignSession.lab?(),
      do: raise("Expected isolated Screen Lab")

    if opts.mode == "verify" do
      ScreenLab.CampaignRace.isolate(fn -> session(node, opts, env) end)
    else
      owner = Sandbox.start_owner!(Repo, shared: true, ownership_timeout: :infinity)

      try do
        unless Repo.query!("SELECT pg_try_advisory_xact_lock(840083)").rows == [[true]],
          do: Mix.raise("Close the other Dario playground first.")

        session(node, opts, env)
      after
        Sandbox.stop_owner(owner)
      end
    end
  end

  defp session(node, opts, env) do
    row = ScreenLab.Dario.seed()

    child =
      Port.open({:spawn_executable, node}, [
        :binary,
        :exit_status,
        {:line, 4096},
        env: env,
        args: ["scripts/screen_lab/campaign.cjs"]
      ])

    try do
      options =
        if opts.mode == "launch" do
          opts
        else
          {:ok, draft} =
            Campaigns.Drafts.create(row.created_by_id, %{"title" => "Private lab canary"})

          Map.put(opts, :privateSlug, draft.slug)
        end

      send_line(child, Jason.encode!(options))
      listen(child, row, opts.mode)
    after
      if Port.info(child), do: Port.close(child)
    end
  end

  defp send_line(child, line), do: Port.command(child, [line, "\n"])

  defp listen(child, row, mode) do
    receive do
      {^child, {:data, {:eol, "READY"}}} when mode == "launch" ->
        task =
          Task.async(fn ->
            IO.gets(
              "sign / name Alex / withdraw / switch / batch N / pause / resume / reset / art / quit > "
            )
          end)

        receive do
          {ref, line} when ref == task.ref ->
            Process.demonitor(ref, [:flush])
            command = if is_binary(line), do: String.trim(line), else: "quit"
            send_line(child, operator(command, row))
            listen(child, row, mode)

          {^child, {:exit_status, status}} ->
            Task.shutdown(task, :brutal_kill)
            finish(status)
        end

      {^child, {:data, {:eol, "RACE " <> action}}} when mode == "verify" ->
        ScreenLab.CampaignRace.hold(row, action, fn -> send_line(child, "LOCKED") end)
        send_line(child, "RELEASED")
        listen(child, Repo.reload!(row), mode)

      {^child, {:data, {:eol, "FIXTURE " <> command}}} ->
        updated = fixture(row, command)
        send_line(child, Integer.to_string(Campaigns.get_signature_count(row.id)))
        listen(child, updated, mode)

      {^child, {:data, {:eol, message}}} ->
        IO.puts(message)
        listen(child, row, mode)

      {^child, {:exit_status, status}} ->
        finish(status)
    after
      120_000 -> Mix.raise("Campaign browser timed out")
    end
  end

  defp operator("art", row), do: operator("art ", row)

  defp operator("art remove", row) do
    IO.inspect(ScreenLab.Artwork.remove(row.slug), label: "Remove artwork")
    "reload"
  end

  defp operator("art " <> details, row) do
    case String.split(details, "|") |> Enum.map(&String.trim/1) do
      [path, credit, alt, "rights confirmed"] ->
        file = %Plug.Upload{path: path, content_type: MIME.from_path(path)}

        result =
          ScreenLab.Artwork.replace(row.slug, file, %{credit: credit, rights: true, alt: alt})

        IO.inspect(result, label: "Import artwork")

      _ ->
        IO.puts("art path | credit | alt text | rights confirmed")
    end

    "reload"
  end

  defp operator(command, _), do: command

  defp finish(0), do: :ok
  defp finish(_), do: Mix.raise("Campaign browser failed")

  defp fixture(row, "stress") do
    {:ok, edited} =
      Campaigns.update_initiative(row, %{title: String.duplicate("Unbroken", 20), image_url: nil})

    edited
  end

  defp fixture(row, "restore") do
    {:ok, edited} =
      Campaigns.update_initiative(row, %{
        title: ScreenLab.Dario.title(),
        image_url: "/brand-assets/campaign/claw.svg"
      })

    edited
  end

  defp fixture(row, "reset") do
    Repo.delete_all(from s in Signature, where: s.initiative_id == ^row.id)
    fixture(row, "resume")
  end

  defp fixture(row, action) when action in ["pause", "resume"] do
    {:ok, updated} =
      Campaigns.update_initiative(row, %{
        status: if(action == "pause", do: "paused", else: "active")
      })

    Phoenix.PubSub.broadcast(Apology.PubSub, "initiative:#{row.id}", :support_changed)
    updated
  end

  defp fixture(%{status: "active"} = row, "batch " <> number) do
    {n, ""} = Integer.parse(number)
    true = n in 1..10001
    now = DateTime.utc_now() |> DateTime.truncate(:second)
    start = Campaigns.get_signature_count(row.id)

    users =
      for i <- 1..n do
        key = Ecto.UUID.generate()

        %{
          clerk_id: key,
          email: key <> "@example.invalid",
          display_name: "Reader #{start + i}",
          inserted_at: now,
          updated_at: now
        }
      end

    {^n, accounts} = Repo.insert_all(User, users, returning: [:id, :display_name])

    if n <= 100 do
      for user <- accounts do
        {:ok, _} =
          Support.sign(row.id, user, %{is_anonymous: false, display_name: user.display_name})
      end
    else
      # Bulk fixtures avoid 10,000 redundant LiveView refreshes for a single snapshot.
      rows =
        for user <- accounts do
          %{
            initiative_id: row.id,
            user_id: user.id,
            display_name: user.display_name,
            is_anonymous: false,
            inserted_at: now,
            updated_at: now
          }
        end

      {^n, _} = Repo.insert_all(Signature, rows)
      Phoenix.PubSub.broadcast(Apology.PubSub, "initiative:#{row.id}", :support_changed)
    end

    row
  end
end
