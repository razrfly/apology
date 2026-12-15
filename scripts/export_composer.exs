alias ApologyWeb.{ComposerHTML, WriterAssets}

output = "cloudflare/public/writer"
archive = "cloudflare/writer-archive"

# The production image is built separately, without Node or the assets directory.
# Pin the bytes once and verify both the inputs and the retained release on export.
sources = [
  {"app.css", "priv/static/assets/css/app.css"},
  {"app.js", "priv/static/assets/js/app.js"},
  {"account.css", "priv/static/brand-assets/account.css"},
  {"account.js", "priv/static/brand-assets/account.js"},
  {"site-header.css", "priv/static/brand-assets/site-header.css"}
]

digest = fn files ->
  files
  |> Enum.map(fn {name, path} -> [name, 0, :crypto.hash(:sha256, File.read!(path))] end)
  |> then(&:crypto.hash(:sha256, &1))
  |> Base.encode16(case: :lower)
end

version = digest.(sources)
release = Path.join([archive, "releases", version])

if System.get_env("PIN_WRITER_ASSETS") == "1" do
  File.mkdir_p!(release)
  for {name, path} <- sources, do: File.cp!(path, Path.join(release, name))
  File.write!("priv/writer-version", version <> "\n")
  IO.puts("Pinned writer #{version}. Commit priv/writer-version and #{release}.")
else
  unless version == WriterAssets.version() do
    raise "Writer inputs changed. Run PIN_WRITER_ASSETS=1 MIX_ENV=test mix composer.export and commit the release."
  end
end

for dir <- Path.wildcard(archive <> "/releases/*") do
  files = for {name, _} <- sources, do: {name, Path.join(dir, name)}
  unless digest.(files) == Path.basename(dir), do: raise("Modified writer release #{dir}")
end

for {name, hash} <- [
      {"app.css", "1939fae2351b8e51917f78493e16277c2ce1c43d490f4691c29ffe5a4951c3fb"},
      {"app.js", "350b222f2005fe896aa26a4b76bea367486f9033c8f7bc68aac9be71e4819514"}
    ] do
  bytes = File.read!(Path.join([archive, "v2", name]))

  unless Base.encode16(:crypto.hash(:sha256, bytes), case: :lower) == hash,
    do: raise("Modified legacy writer #{name}")
end

unless File.dir?(release), do: raise("Missing writer release #{version}")
File.cp_r!(archive, output)

for intent <- ~w(offer request) do
  assigns =
    Map.put(ComposerHTML.page_assigns(intent), :writer_path, "/writer/releases/" <> version)

  html = ComposerHTML.index(assigns) |> Phoenix.HTML.Safe.to_iodata()
  File.write!(Path.join(output, intent <> ".html"), html)
end
