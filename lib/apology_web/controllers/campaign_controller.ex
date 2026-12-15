defmodule ApologyWeb.CampaignController do
  use ApologyWeb, :controller
  alias Apology.Campaigns
  alias Apology.Campaigns.{Beta, Drafts, Initiative}
  alias ApologyWeb.CampaignSession
  import Phoenix.Component, only: [to_form: 2]

  plug :put_layout, false
  plug :authenticate when action in [:drafts, :new, :create, :edit, :update, :delete]

  defp authenticate(conn, _) do
    identity = CampaignSession.identity(get_session(conn))
    user = CampaignSession.user(identity)

    cond do
      user && conn.method == "GET" ->
        assign(conn, :user, user)

      user && conn.body_params["owner"] == to_string(user.id) ->
        if Beta.allow?(user.id) do
          assign(conn, :user, user)
        else
          conn |> send_resp(429, "Too many changes. Try again in a minute.") |> halt()
        end

      conn.method != "GET" ->
        conn |> send_resp(403, "Please sign in again.") |> halt()

      conn.path_params["slug"] ->
        conn |> send_resp(404, "Not found") |> halt()

      true ->
        to = if conn.request_path == "/campaigns/new", do: "new", else: "drafts"
        conn |> redirect(to: "/campaigns/sign-in?to=" <> to) |> halt()
    end
  end

  def artwork(conn, %{"slug" => slug, "version" => version, "size" => size}) do
    with key when not is_nil(key) <- %{"small" => :small, "large" => :large}[size],
         bytes when is_binary(bytes) <- Campaigns.Artwork.read(slug, version, key) do
      conn |> put_resp_content_type("image/webp", nil) |> send_resp(200, bytes)
    else
      _ -> send_resp(conn, 404, "")
    end
  end

  def index(conn, _) do
    render(conn, :index,
      page_title: "Public campaigns",
      campaigns: Campaigns.list_public_initiatives()
    )
  end

  def login(conn, params) do
    {to, destination} =
      case params do
        %{"to" => "new"} ->
          {"new", "/campaigns/new"}

        %{"slug" => slug} when is_binary(slug) ->
          if Campaigns.published?(slug),
            do: {"sign", "/i/" <> URI.encode_www_form(slug) <> "#sign"},
            else: {"drafts", "/campaigns/drafts"}

        _ ->
          {"drafts", "/campaigns/drafts"}
      end

    cond do
      CampaignSession.lab?() ->
        render(conn, :login,
          page_title: "Campaign lab",
          to: to,
          slug: if(to == "sign", do: params["slug"]),
          form: to_form(%{}, as: :account)
        )

      Apology.Clerk.public() ->
        conn
        |> put_session(:campaign_return, destination)
        |> redirect(to: "/write/auth?intent=campaign")

      true ->
        send_resp(conn, 503, "Account sign-in is unavailable.")
    end
  end

  def resume(conn, _) do
    destination = get_session(conn, :campaign_return) || "/campaigns"
    conn |> delete_session(:campaign_return) |> redirect(to: destination)
  end

  def drafts(conn, _) do
    render(conn, :drafts,
      page_title: "My campaign drafts",
      account_form: to_form(%{}, as: :account),
      drafts: Drafts.list(conn.assigns.user.id),
      saved: conn.query_params["saved"] == "1"
    )
  end

  def new(conn, _) do
    Beta.record(:starts)
    editor(conn, Drafts.change(%Initiative{}))
  end

  def edit(conn, %{"slug" => slug}) do
    case Drafts.get(conn.assigns.user.id, slug) do
      nil -> send_resp(conn, 404, "Not found")
      draft -> editor(conn, Drafts.change(draft))
    end
  end

  def create(conn, _) do
    finish(conn, Drafts.create(conn.assigns.user.id, fields(conn)))
  end

  def update(conn, %{"slug" => slug}) do
    finish(conn, Drafts.update(conn.assigns.user.id, slug, fields(conn)))
  end

  def delete(conn, %{"slug" => slug}) do
    case Drafts.delete(conn.assigns.user.id, slug) do
      {:ok, _} -> redirect(conn, to: "/campaigns/drafts")
      _ -> send_resp(conn, 404, "Not found")
    end
  end

  defp fields(%{body_params: %{"draft" => params}}) when is_map(params), do: params
  defp fields(_), do: %{}
  defp finish(conn, {:ok, _}), do: redirect(conn, to: "/campaigns/drafts?saved=1")
  defp finish(conn, {:error, :missing}), do: send_resp(conn, 404, "Not found")
  defp finish(conn, {:error, changeset}), do: editor(put_status(conn, 422), changeset)

  defp editor(conn, changeset) do
    slug = if changeset.data.id, do: changeset.data.slug

    render(conn, :editor,
      page_title: "Private campaign draft",
      slug: slug,
      form: to_form(changeset, as: :draft),
      delete_form: to_form(%{}, as: :remove)
    )
  end
end
