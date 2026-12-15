defmodule ApologyWeb.DraftController do
  use ApologyWeb, :controller
  alias Apology.{Clerk, Draft}

  plug :private_response
  plug :authenticate when action in [:show, :save, :confirm]

  plug :parse_photos when action == :confirm
  defp parse_photos(conn, opts), do: ApologyWeb.PhotoUpload.parse(conn, opts)

  defp private_response(conn, _) do
    conn = put_resp_header(conn, "cache-control", "private, no-store")
    if Clerk.public(), do: conn, else: conn |> send_resp(404, "") |> halt()
  end

  defp authenticate(conn, _) do
    with %{id: id, sid: sid, sub: sub} <- get_session(conn, :writer),
         true <- Clerk.active?(sid, sub) do
      assign(conn, :writer_id, id)
    else
      _ -> conn |> send_resp(401, "") |> halt()
    end
  end

  def session(conn, _) do
    case Clerk.lookup(get_session(conn, :writer)) do
      :error ->
        send_resp(conn, 503, "")

      {:ok, nil} ->
        json(conn, %{account: nil})

      {:ok, user} ->
        json(conn, %{
          account: %{id: user.id, name: user.display_name, email: user.email},
          csrf: get_csrf_token()
        })
    end
  end

  def login(conn, _) do
    with ["Bearer " <> token] <- get_req_header(conn, "authorization"),
         {:ok, writer} <- Clerk.login(token) do
      conn |> configure_session(renew: true) |> put_session(:writer, writer) |> send_resp(204, "")
    else
      _ -> send_resp(conn, 401, "")
    end
  end

  def logout(conn, _) do
    writer = get_session(conn, :writer)

    result =
      case writer do
        %{sid: sid} -> Clerk.revoke(sid)
        _ -> {:ok, nil}
      end

    case result do
      {:ok, _} ->
        case writer do
          %{sid: sid} ->
            Phoenix.PubSub.broadcast(Apology.PubSub, "campaign-session:#{sid}", :signed_out)

          _ ->
            :ok
        end

        conn |> configure_session(drop: true) |> send_resp(204, "")

      :error ->
        send_resp(conn, 502, "")
    end
  end

  def show(conn, %{"id" => id}) do
    case Draft.fetch(conn.assigns.writer_id, id) do
      {:ok, draft} -> json(conn, draft)
      :missing -> send_resp(conn, 404, "")
    end
  end

  def confirm(conn, %{"id" => id}) do
    result =
      case conn.body_params do
        _ when conn.private.photo_upload ->
          ApologyWeb.PhotoUpload.confirm(conn, id)

        %{"photos" => _} ->
          {:error, :invalid_photo}

        %{"action" => "appearance"} = attrs ->
          Apology.Delivery.appearance(conn.assigns.writer_id, id, attrs)

        %{"action" => "email", "address" => address, "email_version" => version} ->
          Apology.Delivery.email(conn.assigns.writer_id, id, address, version)

        %{"action" => _} ->
          {:error, :blocked}

        params ->
          Apology.Delivery.confirm(conn.assigns.writer_id, id, params["revision"])
      end

    case result do
      {:ok, receipt} ->
        json(conn, receipt)

      {:error, :changed} ->
        send_resp(conn, 409, "")

      {:error, :limited} ->
        send_resp(conn, 429, "")

      {:error, :blocked} ->
        send_resp(conn, 422, "")

      {:error, {:invalid_photo, position}} ->
        conn |> put_status(415) |> json(%{photo: position})

      {:error, :invalid_photo} ->
        send_resp(conn, 415, "")

      {:error, reason} when reason in [:storage, :not_configured, :processing_failed] ->
        send_resp(conn, 503, "")

      _ ->
        send_resp(conn, 404, "")
    end
  end

  def save(conn, %{"id" => id}) do
    owner = conn.assigns.writer_id
    draft = conn.body_params["draft"]

    result =
      case conn.body_params do
        %{"remember_signature" => true, "owner" => expected} when is_binary(expected) ->
          if expected == to_string(owner),
            do: Draft.save_and_remember_signature(owner, id, draft),
            else: :missing

        %{"remember_signature" => true} ->
          :invalid

        _ ->
          Draft.save(owner, id, draft)
      end

    case result do
      {:ok, uuid} -> json(conn, %{id: uuid})
      :invalid -> send_resp(conn, 422, "")
      :missing -> send_resp(conn, 404, "")
    end
  end
end
