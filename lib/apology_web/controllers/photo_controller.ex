defmodule ApologyWeb.PhotoController do
  use ApologyWeb, :controller

  def show(conn, %{"id" => id, "position" => position}) do
    conn =
      conn
      |> put_resp_header("cache-control", "private, no-store")
      |> put_resp_header("x-content-type-options", "nosniff")
      |> put_resp_header("referrer-policy", "no-referrer")
      |> put_resp_header("cross-origin-resource-policy", "same-origin")

    with true <- position in ~w(1 2 3),
         {:ok, auth} <- credential(conn),
         {:ok, bytes} <- Apology.Photos.fetch(id, String.to_integer(position), auth) do
      conn |> put_resp_content_type("image/jpeg", nil) |> send_resp(200, bytes)
    else
      _ -> send_resp(conn, 404, "")
    end
  end

  defp credential(conn) do
    case get_req_header(conn, "authorization") do
      ["Bearer " <> key] when byte_size(key) == 43 ->
        {:ok, key}

      [] ->
        case Apology.Clerk.current(get_session(conn, :writer)) do
          %{id: owner} -> {:ok, {:user, owner}}
          _ -> :missing
        end

      _ ->
        :missing
    end
  end
end
