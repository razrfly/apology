defmodule ApologyWeb.PageController do
  use ApologyWeb, :controller

  alias Apology.Campaigns

  plug :put_layout, html: {ApologyWeb.Layouts, :app}

  def home(conn, _params) do
    initiatives = Campaigns.list_public_initiatives()

    conn
    |> assign(:current_path, conn.request_path)
    |> assign(:initiatives, initiatives)
    |> render(:home)
  end

  def mockup(conn, %{"study" => "storyboards"}), do: brand_page(conn, "apology-brand.html")

  def mockup(conn, %{"study" => study}) when study in ~w(airmail interval signal),
    do: brand_page(conn, study <> ".html")

  def mockup(conn, _params), do: send_resp(conn, 404, "Design not found")

  def brand_hub(conn, _params), do: brand_page(conn, "brand-hub.html")
  def brand_postscript(conn, _params), do: brand_page(conn, "brand-postscript.html")
  def brand_logo(conn, _params), do: brand_page(conn, "brand-logo.html")
  def brand_thread(conn, _params), do: brand_page(conn, "brand-thread.html")
  def branding(conn, _params), do: redirect(conn, to: "/brand/logo")

  defp brand_page(conn, filename) do
    conn
    |> put_resp_content_type("text/html")
    |> send_file(200, Application.app_dir(:apology, "priv/static/#{filename}"))
  end

  def edition(conn, %{"edition" => "logo-studies.html"}), do: redirect(conn, to: "/brand/logo")
  def edition(conn, %{"edition" => "thread.html"}), do: redirect(conn, to: "/brand/flows/thread")

  def edition(conn, %{"edition" => filename})
      when filename in ~w(signal.html airmail.html interval.html) do
    conn
    |> put_resp_content_type("text/html")
    |> send_file(200, Application.app_dir(:apology, "priv/static/#{filename}"))
  end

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
