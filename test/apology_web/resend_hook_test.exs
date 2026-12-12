defmodule ApologyWeb.ResendHookTest do
  use ApologyWeb.ConnCase

  test "requires a fresh signature over the exact webhook body" do
    secret = :crypto.strong_rand_bytes(32)
    previous = Application.get_env(:apology, :resend_webhook_secret)
    Application.put_env(:apology, :resend_webhook_secret, "whsec_" <> Base.encode64(secret))
    on_exit(fn -> Application.put_env(:apology, :resend_webhook_secret, previous) end)
    body = Jason.encode!(%{type: "email.opened", data: %{email_id: "ignored"}})

    for {age, suffix, code} <- [{0, "", 204}, {301, "", 400}, {0, " ", 400}] do
      time = Integer.to_string(System.system_time(:second) - age)

      signature =
        :crypto.mac(:hmac, :sha256, secret, "msg." <> time <> "." <> body) |> Base.encode64()

      conn =
        build_conn()
        |> put_req_header("content-type", "application/json")
        |> put_req_header("svix-id", "msg")
        |> put_req_header("svix-timestamp", time)
        |> put_req_header("svix-signature", "v1," <> signature)

      assert response(post(conn, "/write/resend", body <> suffix), code)
    end
  end
end
