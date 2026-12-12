defmodule ApologyWeb.ResendHook do
  @moduledoc "Verify Resend's Svix signature against the unparsed request body."
  import Plug.Conn
  def init(opts), do: opts

  def call(%{request_path: "/write/resend", method: "POST"} = conn, _) do
    with "whsec_" <> encoded <- Application.get_env(:apology, :resend_webhook_secret),
         {:ok, secret} when byte_size(secret) > 0 <- Base.decode64(encoded, padding: false),
         [id] <- get_req_header(conn, "svix-id"),
         [timestamp] <- get_req_header(conn, "svix-timestamp"),
         {time, ""} <- Integer.parse(timestamp),
         true <- abs(System.system_time(:second) - time) <= 300,
         [signature] <- get_req_header(conn, "svix-signature"),
         {:ok, body, conn} <- read_body(conn, length: 262_144),
         mac = :crypto.mac(:hmac, :sha256, secret, id <> "." <> timestamp <> "." <> body),
         true <-
           Enum.any?(
             String.split(signature),
             &Plug.Crypto.secure_compare(&1, "v1," <> Base.encode64(mac))
           ),
         {:ok, %{"type" => "email." <> event, "data" => %{"email_id" => provider}}}
         when is_binary(provider) <- Jason.decode(body) do
      case Apology.Delivery.event(provider, event) do
        {:ok, :unknown} when event in ~w(bounced complained delivered suppressed failed) ->
          send_resp(conn, 503, "")

        _ ->
          send_resp(conn, 204, "")
      end
    else
      _ -> send_resp(conn, 400, "")
    end
    |> halt()
  end

  def call(conn, _), do: conn
end
