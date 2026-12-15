defmodule ApologyWeb.WriterAssets do
  @moduledoc "The writer release shared by Phoenix and the static Worker fallback."
  @manifest Path.expand("../../priv/writer-version", __DIR__)
  @external_resource @manifest
  @version File.read!(@manifest) |> String.trim()

  def version, do: @version
  def path, do: "/writer/releases/" <> @version
end
