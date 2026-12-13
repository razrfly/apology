defmodule ApologyWeb.PhotoUpload do
  @moduledoc "Defer multipart draft confirmation until browser CSRF and writer authentication have run."
  import Plug.Conn
  require Ecto.Query
  @limit 32_000_000
  @multipart Plug.Parsers.init(parsers: [:multipart], length: @limit, read_timeout: 15_000)

  def init(opts), do: Plug.Parsers.init(opts)

  def call(%{method: "POST", path_info: ["write", "drafts", _]} = conn, opts) do
    case get_req_header(conn, "content-type") do
      [type] ->
        case Plug.Conn.Utils.content_type(type) do
          {:ok, "multipart", "form-data", _} ->
            conn |> fetch_query_params() |> put_private(:photo_upload, true)

          _ ->
            Plug.Parsers.call(conn, opts)
        end

      _ ->
        Plug.Parsers.call(conn, opts)
    end
  end

  def call(conn, opts), do: Plug.Parsers.call(conn, opts)

  def parse(%{private: %{photo_upload: true}, path_params: %{"id" => id}} = conn, _) do
    owner = conn.assigns.writer_id

    with :ok <- configured(),
         [origin] <- get_req_header(conn, "origin"),
         true <-
           origin ==
             (Application.fetch_env!(:apology, :photos)[:origin] || ApologyWeb.Endpoint.url()),
         {:ok, size} <- request_size(get_req_header(conn, "content-length")),
         {:ok, uuid} <- Ecto.UUID.cast(id),
         true <-
           Apology.Repo.exists?(Apology.Draft |> Ecto.Query.where(id: ^uuid, user_id: ^owner),
             log: false
           ),
         :ok <- admit(owner, client_ip(conn), size),
         parsed <- Plug.Parsers.call(conn, @multipart) do
      parsed
    else
      {:error, :too_large} -> reject(conn, 413)
      {:error, :limited} -> reject(conn, 429)
      {:error, :not_configured} -> reject(conn, 503)
      _ -> reject(conn, 403)
    end
  rescue
    Plug.Parsers.RequestTooLargeError -> reject(conn, 413)
    Plug.Parsers.ParseError -> reject(conn, 415)
  end

  def parse(conn, _), do: conn
  defp reject(conn, code), do: conn |> send_resp(code, "") |> halt()

  def confirm(%{body_params: %{"revision" => revision, "photos" => files}} = conn, id)
      when is_binary(revision) and byte_size(revision) in 1..10 do
    case Integer.parse(revision) do
      {version, ""} when version > 0 ->
        Apology.Photos.confirm(conn.assigns.writer_id, id, version, files)

      _ ->
        {:error, :invalid_photo}
    end
  end

  def confirm(_, _), do: {:error, :invalid_photo}

  defp configured do
    if Apology.Photos.enabled?(), do: :ok, else: {:error, :not_configured}
  end

  defp request_size([value]) do
    case Integer.parse(value) do
      {size, ""} when size in 1..@limit -> {:ok, size}
      _ -> {:error, :too_large}
    end
  end

  defp request_size(_), do: {:error, :too_large}

  # Only the production Worker can reach the private ingress.
  defp client_ip(conn) do
    with true <- Application.fetch_env!(:apology, :photos)[:private_ingress],
         [ip] when byte_size(ip) in 2..45 <- get_req_header(conn, "x-apolojee-photo-ip"),
         {:ok, address} <- :inet.parse_strict_address(String.to_charlist(ip)) do
      address
    else
      _ -> conn.remote_ip
    end
  end

  defp admit(owner, ip, size) do
    if Apology.Photos.Limiter.allow?(owner, ip, size), do: :ok, else: {:error, :limited}
  end
end
