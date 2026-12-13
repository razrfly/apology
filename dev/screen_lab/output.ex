defmodule ScreenLab.Output do
  @moduledoc "Publish complete captures only. Keep the last working pair after a failed attempt."
  def publish(dir, fun) do
    stage = dir <> ".pending-" <> Ecto.UUID.generate()
    backup = stage <> ".previous"
    File.mkdir_p!(stage)

    try do
      fun.(stage)

      for name <- ~w(index.html manifest.json 390.png 1240.png) do
        unless File.regular?(Path.join(stage, name)), do: raise("Incomplete capture")
      end

      if File.dir?(dir), do: File.rename!(dir, backup)

      case File.rename(stage, dir) do
        :ok ->
          File.rm_rf(backup)
          :ok

        {:error, _} ->
          if File.dir?(backup), do: File.rename!(backup, dir)
          raise "Could not publish capture"
      end
    rescue
      error ->
        mark_stale(dir)
        reraise error, __STACKTRACE__
    after
      File.rm_rf(stage)
    end
  end

  defp mark_stale(dir) do
    File.mkdir_p!(dir)
    index = Path.join(dir, "index.html")
    manifest = Path.join(dir, "manifest.json")
    data = if File.exists?(manifest), do: Jason.decode!(File.read!(manifest)), else: %{}

    if data["result"] != "failed" do
      old = if File.exists?(index), do: File.read!(index), else: ""

      warning =
        "<p role=\"alert\" style=\"background:#ffe5ba;color:#321b00;padding:16px\">Capture failed. Any images below are from an earlier run.</p>"

      File.write!(
        index,
        String.replace_prefix(old, "<!doctype html>", "")
        |> then(&("<!doctype html>" <> warning <> &1))
      )
    end

    File.write!(
      manifest,
      Jason.encode!(Map.merge(data, %{"result" => "failed", "failed_at" => DateTime.utc_now()}))
    )
  end
end
