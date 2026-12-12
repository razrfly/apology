defmodule ApologyWeb.ComposerController do
  use ApologyWeb, :controller

  def auth(conn, %{"intent" => intent}) when intent in ["offer", "request"] do
    if public = Apology.Clerk.public() do
      conn
      |> put_root_layout(false)
      |> put_layout(false)
      |> put_resp_header("cache-control", "private, no-store")
      |> put_resp_header("referrer-policy", "no-referrer")
      |> put_resp_header("content-security-policy", "frame-ancestors 'none'")
      |> writer_assets()
      |> render(:auth, intent: intent, public: public, issuer: Apology.Clerk.config()[:issuer])
    else
      send_resp(conn, 404, "")
    end
  end

  def auth(conn, _), do: redirect(conn, to: ~p"/")

  def index(conn, %{"intent" => intent}) when intent in ["offer", "request"] do
    conn
    |> put_root_layout(false)
    |> put_layout(false)
    |> put_resp_header("cache-control", "private, no-store")
    |> put_resp_header("referrer-policy", "no-referrer")
    |> put_resp_header("x-robots-tag", "noindex, nofollow")
    |> put_resp_header("content-security-policy", "form-action 'none'; frame-ancestors 'none'")
    |> assign(:auth_enabled, !!Apology.Clerk.public())
    |> assign(:signed_in, !!get_session(conn, :writer))
    |> writer_assets()
    |> render(:index, ApologyWeb.ComposerHTML.page_assigns(intent))
  end

  def index(conn, _), do: redirect(conn, to: ~p"/")

  defp writer_assets(conn) do
    if Apology.Clerk.config()[:static_writer] do
      conn |> assign(:css_path, "/writer/app.css") |> assign(:js_path, "/writer/app.js")
    else
      conn
    end
  end
end
