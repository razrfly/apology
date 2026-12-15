defmodule Apology.ScreenLabAccountsTest do
  use Apology.DataCase, async: false
  alias Apology.{Clerk, Delivery, Draft, Repo, ReplyNotice}
  import Swoosh.TestAssertions

  @moduletag :screen_lab_browser

  test "verified participants can respond through My letters with local notifications" do
    key = :public_key.generate_key({:rsa, 2048, 65537})
    jwk = %{kty: "RSA", kid: "local", n: encode(:binary.encode_unsigned(elem(key, 2))), e: "AQAB"}
    prior = Application.get_env(:apology, :clerk, [])
    enabled = Application.get_env(:apology, :delivery_enabled, false)

    on_exit(fn ->
      Application.put_env(:apology, :clerk, prior)
      Application.put_env(:apology, :delivery_enabled, enabled)
    end)

    sessions = start_supervised!({Agent, fn -> MapSet.new(~w(cindy jeff other)) end})
    Application.put_env(:apology, :delivery_enabled, true)

    Application.put_env(:apology, :clerk,
      public: "test",
      secret: "test",
      static_writer: false,
      issuer: "https://example.test",
      origin: "http://localhost",
      options: [
        plug: fn conn ->
          data =
            case conn.path_info do
              ["v1", "jwks"] ->
                %{keys: [jwk]}

              ["v1", "sessions", "sess_" <> name] ->
                true = Agent.get(sessions, &MapSet.member?(&1, name))
                %{id: "sess_" <> name, user_id: "user_" <> name, status: "active"}

              ["v1", "sessions", "sess_" <> name, "revoke"] ->
                Agent.update(sessions, &MapSet.delete(&1, name))
                %{}

              ["v1", "users", "user_" <> name] when name in ~w(cindy jeff other) ->
                %{
                  id: "user_" <> name,
                  first_name: if(name != "other", do: String.capitalize(name)),
                  last_name: if(name != "other", do: "Example"),
                  primary_email_address_id: "primary",
                  email_addresses: [
                    %{
                      id: "primary",
                      email_address: name <> "@example.invalid",
                      verification: %{status: "verified"}
                    }
                  ]
                }
            end

          Req.Test.json(conn, data)
        end
      ]
    )

    tokens =
      Map.new(~w(cindy jeff other), fn name ->
        now = System.system_time(:second)

        claims = %{
          sid: "sess_" <> name,
          sub: "user_" <> name,
          iss: "https://example.test",
          azp: "http://localhost",
          nbf: now - 1,
          exp: now + 90
        }

        input =
          encode(Jason.encode!(%{alg: "RS256", kid: "local"})) <>
            "." <> encode(Jason.encode!(claims))

        {name, input <> "." <> encode(:public_key.sign(input, :sha256, key))}
      end)

    {:ok, writer} = Clerk.login(tokens["cindy"])
    draft = Ecto.UUID.generate()

    {:ok, _} =
      Draft.save(writer.id, draft, %{
        sender: "Cindy",
        recipient: "Jeff",
        intent: "request",
        channel: "link",
        message: "Can we talk about yesterday?"
      })

    {:ok, receipt} = Delivery.confirm(writer.id, draft, 1)
    id = Repo.get!(Draft, draft).exchange_id
    second = Ecto.UUID.generate()

    {:ok, _} =
      Draft.save(writer.id, second, %{
        sender: "Cindy",
        recipient: "Guest",
        intent: "offer",
        channel: "link",
        message: "I am sorry."
      })

    {:ok, guest} = Delivery.confirm(writer.id, second, 1)
    guest_id = Repo.get!(Draft, second).exchange_id
    server = start_supervised!({Bandit, plug: ApologyWeb.Endpoint, ip: {127, 0, 0, 1}, port: 0})
    {:ok, {_, port}} = ThousandIsland.listener_info(server)

    start_supervised!(Apology.PhotoStore)
    Apology.PhotoStore.enable("http://127.0.0.1:#{port}")

    env =
      for key <- Map.keys(System.get_env()),
          key not in ~w(PATH HOME USER LANG LC_ALL TMPDIR TMP TEMP XDG_CACHE_HOME PLAYWRIGHT_BROWSERS_PATH),
          do: {String.to_charlist(key), false}

    browser =
      Port.open({:spawn_executable, System.find_executable("node")}, [
        :binary,
        :exit_status,
        args: ["scripts/screen_lab/accounts.cjs"],
        env: env
      ])

    Port.command(
      browser,
      Jason.encode!(%{
        base: "http://127.0.0.1:#{port}",
        oversized:
          Vix.Vips.Operation.black!(5001, 5000)
          |> Vix.Vips.Operation.pngsave_buffer!()
          |> Base.encode64(),
        photo:
          Vix.Vips.Operation.black!(32, 24)
          |> Vix.Vips.Operation.pngsave_buffer!()
          |> Base.encode64(),
        tokens: tokens,
        guestId: guest_id,
        guestKey: Path.basename(guest.link),
        id: id,
        invite: Path.basename(receipt.link)
      }) <> "\n"
    )

    receive do
      {^browser, {:exit_status, 0}} -> :ok
      {^browser, {:exit_status, code}} -> flunk("Browser runner exited with status #{code}")
      {^browser, {:data, stage}} -> flunk("Browser failed at " <> stage)
    after
      45000 -> flunk("Browser timed out")
    end

    refute Agent.get(sessions, &MapSet.member?(&1, "jeff"))
    assert Application.fetch_env!(:apology, Apology.Mailer)[:adapter] == Swoosh.Adapters.Test
    for _ <- 1..3, do: ReplyNotice.dispatch()
    assert_email_sent(to: "cindy@example.invalid", subject: "Your letter has a reply")
    assert_email_sent(to: "jeff@example.invalid", subject: "Your letter has a reply")
    assert_no_email_sent()
  end

  defp encode(v), do: Base.url_encode64(v, padding: false)
end
