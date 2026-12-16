defmodule Mix.Tasks.Playground do
  use Mix.Task
  alias ScreenLab.{Catalog, Local}
  @shortdoc "Launch or capture a fictional letter or campaign on loopback"
  @moduledoc """
  Run a dev-only Screen Lab session from the repository root.

  ## Usage and examples

      mix playground list
      mix playground setup
      mix playground campaign.dario
      mix playground verify campaign.dario
      mix playground capture campaign.dario
      mix playground recipient.read
      mix playground recipient.request --port 4201
      mix playground capture recipient.read
      mix playground verify recipient.request
      mix playground cleanup
      mix playground cleanup --apply

  Campaigns open two separate profiles. Use sign (private), name Alex (public), withdraw, switch,
  batch 9, pause, resume, reset, art or quit. Campaign changes roll back on exit.
  Verify uses a temporary PostgreSQL schema to race independent browser sessions.
  Set CAMPAIGN_NGINX to an absolute Nginx executable path for the loopback proxy
  rehearsal with the Worker handlers and pinned writer JavaScript.
  Type art for import syntax. See docs/screen-lab.md for rights and image limits.

  List shows scenario IDs offline. Setup creates and migrates only the local
  apology_screen_lab database. A letter opens Jeff's reader in Chromium.
  Enter sender, guest, reset or quit in this terminal. Reset replaces this
  exchange. Quit removes it. Capture writes a local index and two images in
  tmp/screen_lab/<scenario>. Verify covers all reply paths, Story previews,
  participant avatar edits, MP4 fallback downloads and simulated file sharing. Accept an apology in launch mode
  to try Make a Story. Sharing stays inside the lab and downloads are temporary.
  Cleanup counts lab runs older than 24 hours.
  Only --apply deletes them. --port selects a free loopback port (default 4198).
  Use a clean shell without database overrides, delivery or provider credentials.
  For missing dependencies or setup errors see docs/screen-lab.md.
  """
  def run(args) do
    if Mix.env() != :dev, do: Mix.raise("Use MIX_ENV=dev for Screen Lab.")
    {opts, words} = OptionParser.parse!(args, strict: [port: :integer, apply: :boolean])
    port = Keyword.get(opts, :port, 4198)
    if opts[:apply] && words != ["cleanup"], do: usage()

    case words do
      ["list"] ->
        for s <- Catalog.all(), do: IO.puts("#{s.id}  #{s.title} — #{s.viewer}")

      ["setup"] ->
        start(:setup, port)
        IO.puts("apology_screen_lab ready")

      ["cleanup"] ->
        start(:cleanup, port)
        apply? = Keyword.get(opts, :apply, false)

        IO.puts(
          "#{Local.cleanup(apply?)} stale runs #{if apply?, do: "removed", else: "found (dry run)"}"
        )

      [id] ->
        launch("launch", id, port)

      [mode, id] when mode in ["capture", "verify"] ->
        launch(mode, id, port)

      _ ->
        usage()
    end
  end

  defp usage,
    do: Mix.raise("Use mix playground list or mix help playground for supported commands.")

  defp start(mode, port) do
    Local.guard_env!()
    Mix.Task.run("app.config")
    Local.start(mode, port)
  end

  defp launch(mode, id, port) do
    scenario = Catalog.find(id) || usage()

    if mode == "capture" do
      dir = Path.expand("tmp/screen_lab/" <> id)
      ScreenLab.Output.publish(dir, fn stage -> execute(mode, scenario, port, stage) end)
      IO.puts("Open " <> Path.join(dir, "index.html"))
    else
      execute(mode, scenario, port, nil)
    end
  end

  defp execute(mode, scenario, port, stage) do
    if port not in 1024..65535, do: Mix.raise("--port must be between 1024 and 65535.")
    Local.guard_env!()
    node = System.find_executable("node") || Mix.raise("Install Node.js first.")

    unless File.exists?("scripts/screen_lab/node_modules/playwright/package.json"),
      do: Mix.raise("Run npm ci in scripts/screen_lab first.")

    case :gen_tcp.listen(port, [:binary, reuseaddr: true, ip: {127, 0, 0, 1}]) do
      {:ok, socket} -> :gen_tcp.close(socket)
      _ -> Mix.raise("Port #{port} unavailable. Choose another with --port.")
    end

    if scenario.id == "campaign.dario" and not File.regular?("priv/static/assets/js/app.js"),
      do: Mix.raise("Run mix assets.setup and mix assets.build for the campaign LiveView first.")

    server =
      case {scenario.id, mode} do
        {"campaign.dario", "verify"} -> :campaign_verify
        {"campaign.dario", _} -> :campaign
        _ -> :server
      end

    nginx = if server == :campaign_verify, do: System.get_env("CAMPAIGN_NGINX")

    if nginx && (Path.type(nginx) != :absolute or not File.regular?(nginx)),
      do: Mix.raise("Set CAMPAIGN_NGINX to an absolute Nginx executable path.")

    start(server, port)

    session(
      node,
      %{
        nginx: nginx,
        stageDir: stage,
        mode: mode,
        scenario: scenario,
        base: "http://127.0.0.1:#{port}"
      },
      0
    )
  end

  # No inherited debug channels or Node preload flags. Playwright protocol logs
  # contain both bearer URLs and bypass the normal application logger.
  defp browser_env do
    keep =
      ~w(PATH HOME USER LANG LC_ALL TMPDIR TMP TEMP DISPLAY XAUTHORITY WAYLAND_DISPLAY XDG_RUNTIME_DIR XDG_CACHE_HOME PLAYWRIGHT_BROWSERS_PATH)

    for name <- Map.keys(System.get_env()),
        name not in keep,
        do: {String.to_charlist(name), false}
  end

  defp session(node, %{scenario: %{id: "campaign.dario"}} = opts, _) do
    ScreenLab.Campaign.run(node, opts, browser_env())
  end

  defp session(node, opts, iteration) do
    run = Local.create(opts.scenario)

    action =
      try do
        child =
          Port.open({:spawn_executable, node}, [
            :binary,
            :exit_status,
            {:line, 4096},
            env: browser_env(),
            args: ["scripts/screen_lab/run.cjs"]
          ])

        Port.command(child, [
          Jason.encode!(Map.merge(opts, %{run: run, iteration: iteration})),
          "\n"
        ])

        listen(child, opts.mode)
      after
        Catalog.remove(run.id)
      end

    if action == :reset, do: session(node, opts, iteration + 1)
  end

  defp listen(child, mode) do
    receive do
      {^child, {:data, {:eol, "READY"}}} when mode == "launch" ->
        input = Task.async(fn -> IO.gets("Enter sender / guest / reset / quit > ") end)

        receive do
          {ref, line} when ref == input.ref ->
            Process.demonitor(ref, [:flush])
            command = if is_binary(line), do: String.trim(line), else: "quit"

            Port.command(child, [
              if(command in ~w(sender guest reset quit), do: command, else: "help"),
              "\n"
            ])

            listen(child, mode)

          {^child, {:exit_status, status}} ->
            Task.shutdown(input, :brutal_kill)
            finish(status)
        end

      {^child, {:data, {:eol, msg}}} ->
        IO.puts(msg)
        listen(child, mode)

      {^child, {:exit_status, status}} ->
        finish(status)
    after
      60000 ->
        Port.close(child)
        Mix.raise("Screen Lab timed out.")
    end
  end

  defp finish(0), do: :ok
  defp finish(42), do: :reset
  defp finish(_), do: Mix.raise("Screen Lab browser failed. See docs/screen-lab.md.")
end
