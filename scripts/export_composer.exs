# The guest writer has no server-side state. Export the same HEEx Phoenix
# renders locally, without running a database or creating a browser session.
alias ApologyWeb.ComposerHTML

output = "cloudflare/public/writer"
File.mkdir_p!(output)

for {source, ext} <- [
      {"priv/static/assets/css/app.css", "css"},
      {"priv/static/assets/js/app.js", "js"}
    ] do
  File.cp!(source, Path.join(output, "app." <> ext))
end

for intent <- ~w(offer request) do
  assigns =
    ComposerHTML.page_assigns(intent)
    |> Map.merge(%{css_path: "/writer/app.css", js_path: "/writer/app.js"})

  html = ComposerHTML.index(assigns) |> Phoenix.HTML.Safe.to_iodata()
  File.write!(Path.join(output, intent <> ".html"), html)
end
