defmodule ApologyWeb.ComposerController do
  use ApologyWeb, :controller

  def index(conn, %{"intent" => intent}) when intent in ["offer", "request"] do
    conn
    |> put_root_layout(false)
    |> put_layout(false)
    |> put_resp_header("cache-control", "private, no-store")
    |> put_resp_header("referrer-policy", "no-referrer")
    |> put_resp_header("x-robots-tag", "noindex, nofollow")
    |> put_resp_header("content-security-policy", "form-action 'none'; frame-ancestors 'none'")
    |> render(:index, intent: intent, form: Phoenix.Component.to_form(%{}, as: :letter))
  end

  def index(conn, _), do: redirect(conn, to: ~p"/")
end
