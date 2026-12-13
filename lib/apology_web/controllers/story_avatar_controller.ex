defmodule ApologyWeb.StoryAvatarController do
  use ApologyWeb, :controller

  def request(conn, id, credential, params) do
    case Apology.StoryAvatar.request(id, credential, params) do
      {:ok, avatars} -> json(conn, avatars)
      {:error, :invalid} -> send_resp(conn, 422, "")
      _ -> send_resp(conn, 404, "")
    end
  end
end
