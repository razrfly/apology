defmodule Apology.ShareCard do
  @moduledoc "Public preview content. Only the opted-in display name and intent enter the artwork."
  import Ecto.Query
  alias Apology.{Private.Exchange, Repo}

  def attach(changeset, attrs) do
    theme = Map.get(attrs, :card_theme) || Map.get(attrs, "card_theme")
    share = Map.get(attrs, :share_name) || Map.get(attrs, "share_name")

    if changeset.valid? and theme in ["light", "dark"] do
      name = if share in [true, "yes"], do: Ecto.Changeset.get_field(changeset, :sender_name)
      kind = Ecto.Changeset.get_field(changeset, :kind)
      {lead, subject} = copy(name, kind)
      png = if name, do: render(theme, lead, subject)

      Ecto.Changeset.change(changeset,
        card_id: Ecto.UUID.generate(),
        card_theme: theme,
        card_title: lead <> " " <> subject,
        card_png: png
      )
    else
      changeset
    end
  end

  def copy(nil, _), do: {"A private letter", "for you."}

  def copy(name, kind) do
    short = name |> String.replace(~r/\s+/u, " ") |> String.trim()
    chars = String.codepoints(short)
    short = if length(chars) > 22, do: Enum.join(Enum.take(chars, 21)) <> "…", else: short

    if kind == "offer",
      do: {short, "sent you an apology."},
      else: {short, "asked you for an apology."}
  end

  def fetch(id, image?) do
    with {:ok, uuid} <- Ecto.UUID.cast(id) do
      query =
        from e in Exchange,
          where:
            e.card_id == ^uuid and is_nil(e.revoked_at) and e.expires_at > ^DateTime.utc_now()

      query =
        if image?,
          do: select(query, [e], {e.card_theme, e.card_png}),
          else: select(query, [e], e.card_title)

      Repo.one(query, log: false)
    else
      _ -> nil
    end
  end

  def fallback(theme),
    do: File.read!(Application.app_dir(:apology, "priv/static/brand-assets/card-#{theme}.png"))

  # Render only at creation. A crawler can never trigger a rendering job.
  def render(theme, lead, subject) do
    if executable = System.find_executable("rsvg-convert") do
      tmp = Path.join(System.tmp_dir!(), Ecto.UUID.generate())

      try do
        File.mkdir!(tmp)
        File.chmod!(tmp, 0o700)
        path = Path.join(tmp, "card.svg")
        File.write!(path, svg(theme, lead, subject))

        case System.cmd(executable, [path], stderr_to_stdout: true) do
          {<<137, "PNG", _::binary>> = png, 0} -> png
          _ -> nil
        end
      after
        File.rm(Path.join(tmp, "card.svg"))
        File.rmdir(tmp)
      end
    end
  end

  defp svg(theme, lead, subject) do
    dark = theme == "dark"

    {paper, ink, style} =
      if dark, do: {"#151617", "#f4f4eb", "dark"}, else: {"#f6f7ee", "#181b16", "lime"}

    dir = Application.app_dir(:apology, "priv/static/brand-assets")
    envelope = File.read!(Path.join(dir, "envelope-#{style}.png")) |> Base.encode64()

    logo =
      File.read!(Path.join(dir, "postscript.svg"))
      |> String.replace("#56321b", ink)
      # Older librsvg runtimes omit nested SVG image data URLs.
      |> String.replace("<svg ", ~s(<svg x="56" y="34" width="88" height="88" ), global: false)

    size =
      if subject == "for you.",
        do: 91,
        else: min(105, div(680, max(1, length(String.codepoints(lead)))))

    safe = lead |> Phoenix.HTML.html_escape() |> Phoenix.HTML.safe_to_string()

    """
    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630">
      <rect width="1200" height="630" fill="#{paper}"/>
      #{logo}
      <image x="780" y="158" width="380" height="257" xlink:href="data:image/png;base64,#{envelope}"/>
      <g fill="#{ink}" font-family="Arial, Liberation Sans, sans-serif" font-weight="bold">
        <text x="150" y="95" font-size="54" letter-spacing="-2">apolojee</text>
        <text x="66" y="273" font-size="#{size}" letter-spacing="-1">#{safe}</text>
        <text x="68" y="377" font-size="#{if String.length(subject) > 21, do: 55, else: 67}" letter-spacing="-2">#{subject}</text>
        <rect y="500" width="1200" height="130" fill="#d3ff44"/>
        <text x="70" y="579" font-size="43" fill="#181b16">Read in private. Reply if you want.</text>
      </g>
    </svg>
    """
  end
end
