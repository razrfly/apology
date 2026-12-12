# mix run --no-start scripts/portraits.exs
# Add --rebuild to recover missing WebPs from Commons, or --rebuild DIR
# to regenerate from a directory of original JPEGs. Requires ImageMagick.
Application.ensure_all_started(:req)
root = Path.expand("../priv/static/brand-assets/portraits", __DIR__)
people = root |> Path.join("people.json") |> File.read!() |> Jason.decode!()
digest = fn bytes -> :crypto.hash(:sha256, bytes) |> Base.encode16(case: :lower) end
args = System.argv()

originals =
  case args do
    ["--rebuild", dir] ->
      Map.new(Path.wildcard(Path.join(dir, "*.jpg")), fn path ->
        {digest.(File.read!(path)), path}
      end)

    [] ->
      %{}

    ["--rebuild"] ->
      %{}
  end

for {name, person} <- people do
  file = person["file"]
  true = Regex.match?(~r/^[a-z-]+\.webp$/, file)
  path = Path.join(root, file)

  if length(args) == 2 or (args == ["--rebuild"] and not File.exists?(path)) do
    bytes =
      if args == ["--rebuild"] do
        "https://upload.wikimedia.org/" <> _ = url = person["originalUrl"]
        Process.sleep(1000)

        %{status: 200, body: body} =
          Req.get!(url, headers: [{"user-agent", "ApolojeeArchive/1.0 (https://apolojee.com)"}])

        body
      else
        File.read!(Map.fetch!(originals, person["originalSha256"]))
      end

    unless digest.(bytes) == person["originalSha256"],
      do: raise("Review changed source for #{name}")

    temp = Path.join(System.tmp_dir!(), "apolojee-#{System.pid()}-#{file}.jpg")

    try do
      File.write!(temp, bytes, [:exclusive])

      {webp, 0} =
        System.cmd("magick", [
          temp,
          "-auto-orient",
          "-resize",
          "850x1050>",
          "-strip",
          "-quality",
          "85",
          "webp:-"
        ])

      unless digest.(webp) == person["webpSha256"],
        do: raise("Check ImageMagick version or output for #{name}")

      File.write!(path, webp)
    after
      File.rm(temp)
    end
  end

  unless digest.(File.read!(path)) == person["webpSha256"],
    do: raise("Unexpected WebP for #{name}")
end

IO.puts("Verified #{map_size(people)} portraits")

# Serve compact bylines without downloading the larger editorial copies.
thumbs = Path.join(root, "thumbs")
File.mkdir_p!(thumbs)

for {_name, person} <- people do
  file = person["file"]

  {_, 0} =
    System.cmd("magick", [
      Path.join(root, file),
      "-resize",
      "192x192^",
      "-strip",
      "-quality",
      "85",
      Path.join(thumbs, file)
    ])
end
