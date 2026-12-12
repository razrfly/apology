defmodule ApologyWeb.ComposerController do
  use ApologyWeb, :controller

  def auth(conn, %{"intent" => intent} = params)
      when intent in ["offer", "request", "home", "letters"] do
    destination =
      case params["from"] do
        "thread" when intent in ["offer", "request"] -> "/thread?intent=" <> intent
        "writer" when intent in ["offer", "request"] -> "/write?intent=" <> intent
        _ when intent == "home" -> "/"
        _ when intent == "letters" -> "/write?view=letters"
        _ -> nil
      end

    if public = Apology.Clerk.public() do
      conn
      |> put_root_layout(false)
      |> put_layout(false)
      |> put_resp_header("cache-control", "private, no-store")
      |> put_resp_header("referrer-policy", "no-referrer")
      |> put_resp_header("content-security-policy", "frame-ancestors 'none'")
      |> writer_assets()
      |> render(:auth,
        destination: destination,
        intent: intent,
        public: public,
        issuer: Apology.Clerk.config()[:issuer]
      )
    else
      send_resp(conn, 404, "")
    end
  end

  def auth(conn, _), do: redirect(conn, to: ~p"/")

  def index(conn, %{"view" => "letters"}) do
    conn =
      conn
      |> put_resp_header("cache-control", "private, no-store")
      |> put_resp_header("referrer-policy", "no-referrer")

    cond do
      !Apology.Clerk.public() ->
        redirect(conn, to: "/")

      Apology.Clerk.current(get_session(conn, :writer)) ->
        conn |> put_root_layout(false) |> put_layout(false) |> render(:letters)

      true ->
        redirect(conn, to: "/write/auth?intent=letters")
    end
  end

  def index(conn, %{"intent" => intent}) when intent in ["offer", "request"] do
    user = Apology.Clerk.current(get_session(conn, :writer))

    conn
    |> put_root_layout(false)
    |> put_layout(false)
    |> put_resp_header("cache-control", "private, no-store")
    |> put_resp_header("referrer-policy", "no-referrer")
    |> put_resp_header("x-robots-tag", "noindex, nofollow")
    |> put_resp_header("content-security-policy", "form-action 'none'; frame-ancestors 'none'")
    |> assign(:auth_enabled, !!Apology.Clerk.public())
    |> assign(:signed_in, !!user)
    |> assign(:owner, user && user.id)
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
