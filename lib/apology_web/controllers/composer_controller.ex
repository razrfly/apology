defmodule ApologyWeb.ComposerController do
  use ApologyWeb, :controller

  plug :load_account when action == :index

  defp load_account(conn, _) do
    case Apology.Clerk.lookup(get_session(conn, :writer)) do
      {:ok, user} ->
        assign(conn, :account_user, user)

      :error ->
        # A guest render would discard the signed-in writer’s tab draft.
        conn
        |> put_resp_header("cache-control", "private, no-store")
        |> put_status(:service_unavailable)
        |> put_root_layout(false)
        |> put_layout(false)
        |> render(:account_unavailable)
        |> halt()
    end
  end

  def auth(conn, %{"intent" => "campaign"} = params) do
    if Apology.Campaigns.enabled?(), do: auth_page(conn, params), else: send_resp(conn, 404, "")
  end

  def auth(conn, %{"intent" => intent} = params)
      when intent in ["offer", "request", "home", "letters"],
      do: auth_page(conn, params)

  def auth(conn, _), do: redirect(conn, to: ~p"/")

  defp auth_page(conn, %{"intent" => intent} = params) do
    destination =
      case params["from"] do
        "thread" when intent in ["offer", "request"] -> "/write?intent=" <> intent
        "writer" when intent in ["offer", "request"] -> "/write?intent=" <> intent
        _ when intent == "campaign" -> "/campaigns/return"
        _ when intent == "home" -> "/"
        _ when intent == "letters" -> "/write?view=letters" <> letter_query(params)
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

  defp letter_query(%{"box" => box, "letter" => id})
       when box in ["sent", "received"] and is_binary(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> "&box=#{box}&letter=#{uuid}"
      _ -> ""
    end
  end

  defp letter_query(_), do: ""

  def letter(conn, %{"action" => "reply_emails", "enabled" => enabled, "owner" => owner})
      when is_boolean(enabled) do
    with %{id: id} = user <- Apology.Clerk.current(get_session(conn, :writer)),
         true <- owner == to_string(id) do
      user |> Ecto.Changeset.change(reply_emails: enabled) |> Apology.Repo.update!(log: false)
      send_resp(conn, 204, "")
    else
      _ -> send_resp(conn, 401, "")
    end
  end

  def letter(conn, params) do
    conn = put_resp_header(conn, "cache-control", "private, no-store")

    with %{id: owner} <- Apology.Clerk.current(get_session(conn, :writer)),
         true <- params["owner"] == to_string(owner),
         {:ok, id} <- Ecto.UUID.cast(params["letter"]) do
      case params do
        %{"action" => "delete", "box" => box} when box in ["sent", "received"] ->
          case Apology.Letters.delete(owner, id, box) do
            {:ok, :ok} -> send_resp(conn, 204, "")
            _ -> send_resp(conn, 404, "")
          end

        %{"action" => "save", "key" => key} ->
          case Apology.Letters.save(owner, id, key) do
            :ok -> send_resp(conn, 204, "")
            _ -> send_resp(conn, 409, "")
          end

        %{"action" => "story_avatar", "box" => box} when box in ["sent", "received"] ->
          ApologyWeb.StoryAvatarController.request(conn, id, {:account, owner, box}, params)

        %{"action" => "reply", "box" => box} when box in ["sent", "received"] ->
          case Apology.Private.respond(id, {:account, owner, box}, params) do
            {:ok, _} -> send_resp(conn, 204, "")
            {:error, :invalid} -> send_resp(conn, 422, "")
            _ -> send_resp(conn, 409, "")
          end

        _ ->
          send_resp(conn, 400, "")
      end
    else
      _ -> send_resp(conn, 401, "")
    end
  end

  def index(conn, %{"view" => "letters"} = params) do
    conn =
      conn
      |> put_resp_header("cache-control", "private, no-store")
      |> put_resp_header("referrer-policy", "no-referrer")

    cond do
      !Apology.Clerk.public() ->
        redirect(conn, to: "/")

      user = conn.assigns.account_user ->
        box = if params["box"] == "sent", do: "sent", else: "received"

        conn
        |> put_root_layout(false)
        |> put_layout(false)
        |> assign(:reply_emails, user.reply_emails)
        |> render(:letters, Apology.Letters.list(user.id, box, params["letter"]))

      true ->
        redirect(conn, to: "/write/auth?intent=letters" <> letter_query(params))
    end
  end

  def index(conn, %{"intent" => intent}) when intent in ["offer", "request"] do
    writer = get_session(conn, :writer)
    user = conn.assigns.account_user

    signature =
      if user do
        # Older sessions predate the separate given name.
        user.preferred_signature ||
          Map.get_lazy(writer, :first_name, fn ->
            List.first(String.split(user.display_name || ""))
          end)
      end

    conn
    |> assign(:signature, signature)
    |> put_root_layout(false)
    |> put_layout(false)
    |> put_resp_header("cache-control", "private, no-store")
    |> put_resp_header("referrer-policy", "no-referrer")
    |> put_resp_header("x-robots-tag", "noindex, nofollow")
    |> put_resp_header(
      "content-security-policy",
      "img-src 'self' blob: data:; form-action 'none'; frame-ancestors 'none'"
    )
    |> assign(:restoring, Map.has_key?(conn.query_params, "draft"))
    |> assign(:auth_enabled, !!Apology.Clerk.public())
    |> assign(:signed_in, !!user)
    |> assign(:owner, user && user.id)
    |> writer_assets()
    |> render(:index, ApologyWeb.ComposerHTML.page_assigns(intent))
  end

  def index(conn, _), do: redirect(conn, to: ~p"/")

  defp writer_assets(conn) do
    if Apology.Clerk.config()[:static_writer] do
      assign(conn, :writer_path, ApologyWeb.WriterAssets.path())
    else
      conn
    end
  end
end
