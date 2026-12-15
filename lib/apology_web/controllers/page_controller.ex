defmodule ApologyWeb.PageController do
  use ApologyWeb, :controller

  plug :put_layout, html: {ApologyWeb.Layouts, :app}

  def home(conn, _params), do: brand_page(conn, "brand-public-home.html")

  def privacy(conn, _params), do: brand_page(conn, "brand-privacy.html")
  def mark(conn, _params), do: brand_page(conn, "brand-mark.html")
  def encryption(conn, _params), do: brand_page(conn, "brand-encryption.html")
  def data_deletion(conn, _params), do: brand_page(conn, "brand-data-deletion.html")

  def change_org(conn, _params), do: brand_page(conn, "brand-entry-change-org.html")
  def accountability(conn, _params), do: brand_page(conn, "brand-entry-comparison.html")

  def old_archive(conn, _params) do
    path = String.replace_prefix(conn.request_path, "/famous-apologies", "/famous")
    query = if conn.query_string == "", do: "", else: "?" <> conn.query_string
    conn |> put_status(:moved_permanently) |> redirect(to: path <> query)
  end

  def archive_story(conn, %{"slug" => slug}) do
    filename = "stories/#{slug}.html"

    if Regex.match?(~r/^[a-z-]+$/, slug) and
         File.regular?(Application.app_dir(:apology, "priv/static/" <> filename)) do
      brand_page(conn, filename)
    else
      send_resp(conn, 404, "Story not found")
    end
  end

  def archive(conn, _params), do: brand_page(conn, "brand-entry-archive.html")
  def why_we_exist(conn, _params), do: brand_page(conn, "brand-public-why.html")
  def psychology(conn, _params), do: brand_page(conn, "brand-public-psychology.html")
  def apology_guide(conn, _params), do: brand_page(conn, "brand-public-guide.html")
  def social_essay(conn, _params), do: brand_page(conn, "brand-public-social.html")
  def how_it_works(conn, _params), do: brand_page(conn, "brand-public-how.html")

  def old_thread(conn, _), do: redirect(conn, to: "/brand/mockups/thread")

  def old_mockup(conn, %{"study" => study}) when study in ~w(storyboards signal airmail interval),
    do: redirect(conn, to: "/brand/mockups/" <> study)

  def old_mockup(conn, _), do: send_resp(conn, 404, "Design not found")
  def brand_explorations(conn, _), do: brand_page(conn, "brand-explorations.html")
  def mockup(conn, %{"study" => "anthropic"}), do: brand_page(conn, "brand-anthropic.html")
  def mockup(conn, %{"study" => "thread"}), do: brand_page(conn, "brand-thread.html")
  def mockup(conn, %{"study" => "storyboards"}), do: brand_page(conn, "apology-brand.html")

  def mockup(conn, %{"study" => study}) when study in ~w(airmail interval signal),
    do: brand_page(conn, study <> ".html")

  def mockup(conn, %{"study" => study})
      when study in ~w(home why how flows handsets history archive encryption comparison change-org reasons recipient-previews),
      do: brand_page(conn, "brand-entry-" <> study <> ".html")

  def mockup(conn, _params), do: send_resp(conn, 404, "Design not found")

  def signal_editions(conn, _), do: brand_page(conn, "brand-signal-editions.html")
  def brand_hub(conn, _params), do: brand_page(conn, "brand-hub.html")
  def brand_postscript(conn, _params), do: brand_page(conn, "brand-postscript.html")
  def brand_logo(conn, _params), do: brand_page(conn, "brand-logo.html")
  def branding(conn, _params), do: redirect(conn, to: "/brand")

  defp brand_page(conn, filename) do
    conn
    |> put_resp_content_type("text/html")
    |> send_file(200, Application.app_dir(:apology, "priv/static/#{filename}"))
  end

  def edition(conn, %{"edition" => "logo-studies.html"}),
    do: redirect(conn, to: "/brand/logo/studies")

  def edition(conn, %{"edition" => "thread.html"}),
    do: redirect(conn, to: "/brand/mockups/thread")

  def edition(conn, %{"edition" => "apology-brand.html"}),
    do: redirect(conn, to: "/brand/mockups/storyboards")

  def edition(conn, %{"edition" => filename})
      when filename in ~w(signal.html interval.html airmail.html),
      do: redirect(conn, to: "/brand/mockups/" <> Path.rootname(filename))

  def edition(conn, _params), do: send_resp(conn, 404, "Design not found")

  def about(conn, _params) do
    conn
    |> assign(:current_path, conn.request_path)
    |> assign(:page_title, "About")
    |> render(:about)
  end

  def story(conn, _params) do
    conn
    |> assign(:current_path, conn.request_path)
    |> assign(:page_title, "Our Story")
    |> render(:story)
  end
end
