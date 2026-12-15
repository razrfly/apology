defmodule ApologyWeb.DraftControllerTest do
  use ApologyWeb.ConnCase
  alias Apology.{Repo, Draft, Accounts}

  @letter %{
    intent: "offer",
    sender: "Jeff",
    recipient: "Cindy",
    message: "Sorry",
    channel: "link",
    email: "discard@example.com"
  }
  setup do
    previous = Application.get_env(:apology, :clerk)

    on_exit(fn ->
      if previous,
        do: Application.put_env(:apology, :clerk, previous),
        else: Application.delete_env(:apology, :clerk)
    end)

    Application.put_env(:apology, :clerk,
      public: "test",
      static_writer: true,
      secret: "test",
      issuer: "https://example.test",
      origin: "http://localhost",
      options: [plug: {Req.Test, __MODULE__}]
    )

    Req.Test.stub(__MODULE__, fn conn ->
      case conn.request_path do
        "/v1/sessions/sess_test" ->
          Req.Test.json(conn, %{id: "sess_test", user_id: "user_test", status: "active"})

        "/v1/sessions/sess_unavailable" ->
          send_resp(conn, 503, "")

        "/v1/sessions/sess_test/revoke" ->
          Req.Test.json(conn, %{})

        _ ->
          send_resp(conn, 404, "")
      end
    end)

    {:ok, user} = Accounts.create_user(%{clerk_id: "user_test", email: "writer@example.com"})

    %{
      writer: %{id: user.id, sid: "sess_test", sub: "user_test"},
      path: "/write/drafts/" <> Ecto.UUID.generate()
    }
  end

  test "account navigation returns only the active writer and protects My letters", %{
    writer: writer
  } do
    for session <- [nil, %{writer | sid: "sess_expired"}] do
      conn = init_test_session(build_conn(), writer: session)
      assert json_response(get(conn, "/write/session"), 200) == %{"account" => nil}
      assert redirected_to(get(conn, "/write?view=letters")) == "/write/auth?intent=letters"
    end

    conn = init_test_session(build_conn(), writer: writer)
    info = get(conn, "/write/session")
    assert ["private, no-store"] = get_resp_header(info, "cache-control")

    assert %{"account" => %{"email" => "writer@example.com"}, "csrf" => token} =
             json_response(info, 200)

    assert is_binary(token)

    for {path, from} <- [
          {"/", "home"},
          {"/write?view=letters", "letters"},
          {"/write?intent=request", "writer"}
        ] do
      page = conn |> get(path) |> html_response(200) |> LazyHTML.from_document()
      assert [_] = page |> LazyHTML.query("#account[data-from='#{from}']") |> Enum.to_list()
    end
  end

  test "failed session checks are distinct from guests", %{writer: writer} do
    conn = init_test_session(build_conn(), writer: %{writer | sid: "sess_unavailable"})
    assert response(get(conn, "/write/session"), 503) == ""

    for path <- ["/write?view=letters", "/write?intent=request"] do
      assert html_response(get(conn, path), 503) =~ "Try again"
    end
  end

  test "only verified writers receive a signature, preserving multiword given names", %{
    writer: writer
  } do
    Repo.get!(Accounts.User, writer.id)
    |> Ecto.Changeset.change(display_name: "Mary Jane Smith")
    |> Repo.update!()

    for {session, expected} <- [
          {writer, ["Mary"]},
          {Map.put(writer, :first_name, "Mary Jane"), ["Mary Jane"]},
          {nil, []},
          {%{writer | sid: "expired"}, []}
        ] do
      page =
        build_conn()
        |> init_test_session(writer: session)
        |> get("/write?intent=offer")
        |> html_response(200)
        |> LazyHTML.from_document()

      assert LazyHTML.attribute(LazyHTML.query(page, "#composer"), "data-signature") == expected
    end
  end

  test "saved links hide the wizard from first paint while new letters start immediately" do
    for intent <- ~w(offer request) do
      path = "/write?intent=" <> intent

      saved =
        get(build_conn(), path <> "&draft=" <> Ecto.UUID.generate())
        |> html_response(200)
        |> LazyHTML.from_document()

      assert [_] = LazyHTML.query(saved, "#composer[hidden] #journey") |> Enum.to_list()
      assert [_] = LazyHTML.query(saved, "#opening-letter [role=status]") |> Enum.to_list()
      new = get(build_conn(), path) |> html_response(200) |> LazyHTML.from_document()
      assert [_] = LazyHTML.query(new, "#composer:not([hidden])") |> Enum.to_list()
    end
  end

  test "header sign-in has fixed destinations independent of the delivery callback" do
    for {query, target} <- [
          {"intent=home", "/"},
          {"intent=letters", "/write?view=letters"},
          {"intent=request&from=writer", "/write?intent=request"},
          {"intent=offer&from=thread", "/write?intent=offer"}
        ] do
      page =
        build_conn()
        |> get("/write/auth?" <> query)
        |> html_response(200)
        |> LazyHTML.from_document()

      assert [_] =
               page
               |> LazyHTML.query("#writer-auth[data-destination='#{target}']")
               |> Enum.to_list()
    end
  end

  test "an invitation is saved explicitly, at most once, and only by its recipient", %{
    writer: writer
  } do
    id = Ecto.UUID.generate()
    key = Base.url_encode64(:crypto.strong_rand_bytes(32), padding: false)
    invite = Apology.Private.invite(key)

    assert {:ok, _} =
             Apology.Private.create(
               id,
               key,
               %{
                 kind: "request",
                 sender_name: "Pat",
                 recipient_name: "Jeff",
                 message: "Private example"
               },
               {127, 0, 0, 1}
             )

    {:ok, other} = Accounts.create_user(%{clerk_id: "user_other", email: "other@example.com"})
    conn = init_test_session(build_conn(), writer: writer)
    save = %{action: "save", owner: to_string(writer.id), letter: id, key: invite}
    assert response(post(build_conn(), "/write", save), 401)
    assert response(post(conn, "/write", %{save | owner: to_string(other.id)}), 401)
    assert response(post(conn, "/write", %{save | key: key}), 409)
    assert Apology.Letters.list(writer.id, "received", nil).rows == []
    for _ <- 1..2, do: assert(response(post(conn, "/write", save), 204))
    assert :unavailable = Apology.Letters.save(other.id, id, invite)
    assert %{rows: [], detail: nil} = Apology.Letters.list(other.id, "received", id)

    assert %{rows: [%{status: "Awaiting your reply"}]} =
             Apology.Letters.list(writer.id, "received", nil)

    page =
      conn
      |> get("/write?view=letters&box=received&letter=" <> id)
      |> html_response(200)
      |> LazyHTML.from_document()

    assert [_] = page |> LazyHTML.query("#reader #respond") |> Enum.to_list()
    assert [] = page |> LazyHTML.query("#reader #return, #reader #invite") |> Enum.to_list()

    reply = %{
      action: "reply",
      owner: to_string(writer.id),
      letter: id,
      box: "received",
      choice: "reply",
      note: "Sorry"
    }

    assert response(post(conn, "/write", %{reply | box: "sent"}), 409)
    assert response(post(conn, "/write", reply), 204)
    assert response(post(conn, "/write", reply), 409)

    assert %{rows: [%{status: "You apologized"}]} =
             Apology.Letters.list(writer.id, "received", nil)

    Repo.get!(Apology.Private.Exchange, id)
    |> Ecto.Changeset.change(expires_at: DateTime.add(DateTime.utc_now(), -10))
    |> Repo.update!()

    assert response(post(conn, "/write", save), 409)

    assert %{rows: [%{status: "You apologized"}], detail: %{role: :recipient}} =
             Apology.Letters.list(writer.id, "received", id)
  end

  test "rejects unsigned login and guest reads and writes", %{path: path} do
    assert response(post(build_conn(), "/write/session"), 401)
    assert response(get(build_conn(), path), 401)
    assert response(put(build_conn(), path, %{draft: @letter}), 401)

    assert response(
             get(
               init_test_session(build_conn(),
                 writer: %{sid: "sess_bad", sub: "user_test", id: 1}
               ),
               path
             ),
             401
           )
  end

  test "only an explicit successful save for the current account remembers a signature", %{
    writer: writer,
    path: path
  } do
    conn = init_test_session(build_conn(), writer: Map.put(writer, :first_name, "Profile"))

    request = %{
      draft: %{@letter | sender: "  Jay Lee  "},
      owner: to_string(writer.id),
      remember_signature: true
    }

    save = fn params ->
      conn
      |> put_req_header("content-type", "application/json")
      |> put(path, Jason.encode!(params))
    end

    assert response(save.(%{request | owner: "different"}), 404)
    assert response(save.(%{request | draft: %{@letter | sender: "   "}}), 422)

    assert response(
             save.(%{request | draft: %{@letter | sender: String.duplicate("x", 61)}}),
             422
           )

    assert Accounts.get_user!(writer.id).preferred_signature == nil
    assert Repo.all(Draft) == []

    assert response(save.(request), 200)
    assert Accounts.get_user!(writer.id).preferred_signature == "Jay Lee"
    assert response(save.(%{request | draft: @letter, remember_signature: false}), 200)
    assert Accounts.get_user!(writer.id).preferred_signature == "Jay Lee"
    assert json_response(get(conn, path), 200)["sender"] == "Jeff"

    page = get(conn, "/write?intent=request") |> html_response(200) |> LazyHTML.from_document()
    assert LazyHTML.attribute(LazyHTML.query(page, "#composer"), "data-signature") == ["Jay Lee"]
    assert response(save.(%{request | draft: @letter}), 200)
    assert Accounts.get_user!(writer.id).preferred_signature == "Jeff"
  end

  test "saves once, restores, edits and signs out", %{writer: writer, path: path} do
    conn = init_test_session(build_conn(), writer: writer)

    for message <- ["Sorry", "Revised"] do
      assert response(
               put(conn, path, %{draft: Map.merge(@letter, %{message: message, user_id: 999})}),
               200
             )
    end

    assert [%{user_id: owner}] = Repo.all(Draft)
    assert owner == writer.id
    assert %{"message" => "Revised", "email" => nil} = json_response(get(conn, path), 200)
    signed_out = delete(conn, "/write/session")
    assert response(signed_out, 204)
    assert response(get(recycle(signed_out), path), 401)
  end

  test "another owner cannot read or overwrite", %{writer: writer, path: path} do
    {:ok, other} = Accounts.create_user(%{clerk_id: "user_other", email: "other@example.com"})
    id = Path.basename(path)
    assert {:ok, ^id} = Draft.save(other.id, id, @letter)
    conn = init_test_session(build_conn(), writer: writer)
    assert response(get(conn, path), 404)
    assert response(put(conn, path, %{draft: %{@letter | message: "changed"}}), 404)
    assert {:ok, %{message: "Sorry"}} = Draft.fetch(other.id, id)
  end

  test "validates request destination and content", %{writer: writer, path: path} do
    conn = init_test_session(build_conn(), writer: writer)
    request = %{@letter | intent: "request", channel: "email"}

    for invalid <- [
          %{email: nil},
          %{message: " "},
          %{recipient: ""},
          %{channel: "postal"},
          %{message: String.duplicate("x", 2001)}
        ] do
      assert response(put(conn, path, %{draft: Map.merge(request, invalid)}), 422)
    end

    assert response(put(conn, path, %{draft: request}), 200)

    assert %{"intent" => "request", "email" => "discard@example.com"} =
             json_response(get(conn, path), 200)
  end

  test "a verified Clerk identity creates one local account and restores a session", %{path: path} do
    key = :public_key.generate_key({:rsa, 2048, 65537})
    encode = fn value -> Base.url_encode64(value, padding: false) end

    jwk = %{
      kty: "RSA",
      kid: "local",
      n: encode.(:binary.encode_unsigned(elem(key, 2))),
      e: "AQAB"
    }

    Req.Test.stub(__MODULE__, fn conn ->
      case conn.request_path do
        "/v1/jwks" ->
          Req.Test.json(conn, %{keys: [jwk]})

        "/v1/sessions/sess_local" ->
          Req.Test.json(conn, %{id: "sess_local", user_id: "user_local", status: "active"})

        "/v1/users/user_local" ->
          Req.Test.json(conn, %{
            id: "user_local",
            primary_email_address_id: "primary",
            email_addresses: [
              %{
                id: "primary",
                email_address: "local@example.com",
                verification: %{status: "verified"}
              }
            ]
          })
      end
    end)

    now = System.system_time(:second)

    claims = %{
      sid: "sess_local",
      sub: "user_local",
      iss: "https://example.test",
      azp: "http://localhost",
      nbf: now - 1,
      exp: now + 60
    }

    login = fn payload ->
      input =
        encode.(Jason.encode!(%{alg: "RS256", kid: "local"})) <>
          "." <> encode.(Jason.encode!(payload))

      token = input <> "." <> encode.(:public_key.sign(input, :sha256, key))

      build_conn()
      |> put_req_header("authorization", "Bearer " <> token)
      |> post("/write/session")
    end

    assert response(login.(%{claims | exp: now - 1}), 401)
    assert response(login.(%{claims | azp: "https://other.example"}), 401)

    for _ <- 1..2 do
      conn = login.(claims)
      assert response(conn, 204)
      assert response(put(recycle(conn), path, %{draft: @letter}), 200)
    end

    assert Accounts.get_user_by_clerk_id("user_local").email == "local@example.com"
  end

  test "production writer assets and the cancellation URL are independent" do
    for intent <- ~w(offer request) do
      for path <- ["/write", "/write/auth"] do
        conn = get(build_conn(), path <> "?intent=" <> intent)
        page = conn |> html_response(200) |> LazyHTML.from_document()

        for selector <- [
              "script[src='#{ApologyWeb.WriterAssets.path()}/app.js']",
              "link[href='#{ApologyWeb.WriterAssets.path()}/app.css']",
              "meta[name='csrf-token']"
            ] do
          assert [_] = page |> LazyHTML.query(selector) |> Enum.to_list()
        end

        if path == "/write/auth" do
          assert [_] =
                   page
                   |> LazyHTML.query("a[href='/write?intent=#{intent}&cancel=1']")
                   |> Enum.to_list()
        end
      end
    end
  end

  describe "final delivery" do
    setup do
      Application.put_env(:apology, :delivery_enabled, true)
      on_exit(fn -> Application.put_env(:apology, :delivery_enabled, false) end)
      :ok
    end

    test "three full-size originals fit the authenticated multipart route", %{
      writer: writer,
      path: path
    } do
      start_supervised!(Apology.PhotoStore)
      Apology.PhotoStore.enable(ApologyWeb.Endpoint.url())
      conn = init_test_session(build_conn(), writer: writer)
      assert response(put(conn, path, %{draft: %{@letter | intent: "request"}}), 200)
      # Pad a valid PNG with a private ancillary chunk and its checksum.
      png = Vix.Vips.Operation.black!(20, 30) |> Vix.Vips.Operation.pngsave_buffer!()
      <<header::binary-size(33), rest::binary>> = png
      size = 10_000_000 - byte_size(png) - 12
      chunk = "paDd" <> :binary.copy(<<0>>, size)
      full = <<header::binary, size::32, chunk::binary, :erlang.crc32(chunk)::32, rest::binary>>
      assert byte_size(full) == 10_000_000

      part = [
        "--sep\r\ncontent-disposition: form-data; name=\"photos[]\"; filename=\"photo\"\r\ncontent-type: image/png\r\n\r\n",
        full,
        "\r\n"
      ]

      body =
        IO.iodata_to_binary([
          "--sep\r\ncontent-disposition: form-data; name=\"revision\"\r\n\r\n1\r\n",
          List.duplicate(part, 3),
          "--sep--\r\n"
        ])

      result =
        conn
        |> put_req_header("content-type", "multipart/form-data; boundary=sep")
        |> put_req_header("content-length", to_string(byte_size(body)))
        |> put_req_header("origin", ApologyWeb.Endpoint.url())
        |> post(path, body)

      assert response(result, 200)
      assert Repo.aggregate(Apology.Photos, :count) == 3
    end

    test "multipart send, authenticated reads, revocation and cleanup", %{
      writer: writer,
      path: path
    } do
      alias Apology.{PhotoStore, Photos, Letters}
      start_supervised!(PhotoStore)
      PhotoStore.enable(ApologyWeb.Endpoint.url())
      conn = init_test_session(build_conn(), writer: writer)
      assert response(put(conn, path, %{draft: @letter}), 200)
      png = Vix.Vips.Operation.black!(2000, 1000) |> Vix.Vips.Operation.pngsave_buffer!()

      body =
        "--sep\r\ncontent-disposition: form-data; name=\"revision\"\r\n\r\n1\r\n--sep\r\ncontent-disposition: form-data; name=\"photos[]\"; filename=\"photo\"\r\ncontent-type: image/png\r\n\r\n" <>
          png <> "\r\n--sep--\r\n"

      upload = fn c ->
        c
        |> put_req_header("content-type", "multipart/form-data; boundary=sep")
        |> put_req_header("content-length", to_string(byte_size(body)))
        |> put_req_header("origin", ApologyWeb.Endpoint.url())
        |> post(path, body)
      end

      assert response(upload.(build_conn()), 401)

      for size <- [nil, "32000001"] do
        raw =
          conn
          |> put_req_header("content-type", "multipart/form-data; boundary=sep")
          |> put_req_header("origin", ApologyWeb.Endpoint.url())

        raw = if size, do: put_req_header(raw, "content-length", size), else: raw
        assert response(post(raw, path, body), 413)
      end

      PhotoStore.fail(:put)
      assert response(upload.(conn), 503)
      assert is_nil(Repo.get!(Draft, Path.basename(path)).exchange_id)
      PhotoStore.fail(nil)
      result = json_response(upload.(conn), 200)
      assert result == json_response(upload.(conn), 200)
      key = Path.basename(result["link"])
      [%{exchange_id: id, width: 1600, height: 800}] = Repo.all(Photos)
      [<<255, 216, _::binary>> = jpeg] = Map.values(PhotoStore.objects())
      url = "/api/thread/#{id}/photos/1"
      assert response(get(build_conn(), url), 404)
      guest = put_req_header(build_conn(), "authorization", "Bearer " <> key)
      res = get(guest, url)
      assert response(res, 200) == jpeg
      assert ["private, no-store"] == get_resp_header(res, "cache-control")
      assert ["nosniff"] == get_resp_header(res, "x-content-type-options")
      assert response(get(conn, url), 200) == jpeg
      opts = Application.fetch_env!(:apology, :photos)
      Application.put_env(:apology, :photos, enabled: false)
      assert response(get(conn, url), 404)
      assert response(get(guest, url), 404)
      assert is_nil(Photos.visible(Repo.get!(Apology.Private.Exchange, id)))

      assert [] ==
               get(conn, "/write?intent=offer")
               |> html_response(200)
               |> LazyHTML.from_document()
               |> LazyHTML.query("#photo-picker")
               |> Enum.to_list()

      assert response(upload.(conn), 503)
      Application.put_env(:apology, :photos, opts)
      for _ <- 1..8, do: Apology.Photos.Limiter.allow?(writer.id, {127, 0, 0, 1}, 1)
      assert response(upload.(conn), 429)

      {:ok, user} =
        Accounts.create_user(%{clerk_id: "user_recipient", email: "guest@example.com"})

      assert :missing == Photos.fetch(id, 1, {:user, user.id})
      assert :ok == Letters.save(user.id, id, key)
      assert {:ok, _} = Letters.delete(writer.id, id, "sent")
      assert response(get(guest, url), 404)
      assert response(get(conn, url), 404)
      assert {:ok, ^jpeg} = Photos.fetch(id, 1, {:user, user.id})
      assert {:ok, _} = Letters.delete(user.id, id, "received")
      assert Repo.all(Photos) == []
      Photos.drain()
      assert PhotoStore.objects() == %{}
    end

    test "old anonymous tabs must review before sending", %{writer: writer, path: path} do
      conn = init_test_session(build_conn(), writer: writer)
      assert response(put(conn, path, %{draft: Map.put(@letter, :anonymous, true)}), 422)
    end

    for intent <- ["offer", "request"] do
      test "private #{intent} invitations conceal identity and type until opening", %{
        writer: writer,
        path: path
      } do
        conn = init_test_session(build_conn(), writer: writer)

        attrs =
          Map.merge(@letter, %{intent: unquote(intent), channel: "email", share_name: false})

        assert response(put(conn, path, %{draft: attrs}), 200)
        assert %{"sender" => "Jeff", "share_name" => false} = json_response(get(conn, path), 200)
        %{"link" => url} = json_response(post(conn, path, %{revision: 1}), 200)
        assert {_, "A private letter for you."} = Apology.Private.preview(Path.basename(url))
        Apology.Delivery.dispatch()
        assert_received {:email, mail}

        for part <- [mail.subject, mail.html_body, mail.text_body] do
          refute part =~ "Jeff"
          refute part =~ ~r/apology|request/i
          assert part =~ "A private letter for you"
        end

        assert %{"exchange" => %{"sender_name" => "Jeff", "message" => "Sorry"}} =
                 json_response(post(build_conn(), URI.parse(url).path), 200)
      end
    end

    test "appearance edits preserve old links and clear personalized artwork", %{
      writer: writer,
      path: path
    } do
      conn = init_test_session(build_conn(), writer: writer)
      assert response(put(conn, path, %{draft: Map.put(@letter, :share_name, true)}), 200)
      %{"link" => url} = json_response(post(conn, path, %{revision: 1}), 200)
      key = Path.basename(url)
      {card, _} = Apology.Private.preview(key)

      settings = %{
        action: "appearance",
        email_style: "dark",
        share_name: false,
        revision: 1,
        message: "changed",
        sender: "changed",
        anonymous: true
      }

      assert {:error, :missing} =
               Apology.Delivery.appearance(
                 writer.id + 1,
                 Path.basename(path),
                 Jason.decode!(Jason.encode!(settings))
               )

      assert %{"link" => ^url, "revision" => 2} = json_response(post(conn, path, settings), 200)
      assert {^card, "A private letter for you."} = Apology.Private.preview(key)
      assert {"dark", nil} = Apology.ShareCard.fetch(card, true)

      assert {:ok, {%{sender_name: "Jeff", message: "Sorry"}, :recipient}} =
               Apology.Private.open_invitation(key)

      assert response(post(conn, path, settings), 409)
    end

    test "a saved link keeps its theme and consent through confirmation", %{
      writer: writer,
      path: path
    } do
      conn = init_test_session(build_conn(), writer: writer)
      letter = Map.merge(@letter, %{email_style: "dark", share_name: true})
      assert response(put(conn, path, %{draft: letter}), 200)

      assert %{"email_style" => "dark", "share_name" => true} =
               json_response(get(conn, path), 200)

      %{"link" => url} = json_response(post(conn, path, %{revision: 1}), 200)
      assert %URI{path: "/letter/" <> key, fragment: nil} = URI.parse(url)
      {id, _} = Apology.Private.preview(key)
      preview = html_response(get(build_conn(), "/letter/" <> key), 200)
      refute preview =~ "Sorry"
      assert preview =~ "open-letter"
      assert %{"role" => "recipient"} = json_response(post(build_conn(), "/letter/" <> key), 200)
      assert %{"link" => ^url} = json_response(get(conn, path), 200)
      assert {"dark", _} = Apology.ShareCard.fetch(id, true)
      assert Apology.ShareCard.fetch(id, false) == "Jeff sent you an apology."
    end

    test "confirmation requires a current session and reviewed revision and is idempotent", %{
      writer: writer,
      path: path
    } do
      conn = init_test_session(build_conn(), writer: writer)
      assert response(put(conn, path, %{draft: @letter}), 200)
      assert response(post(build_conn(), path, %{revision: 1}), 401)

      assert response(
               post(init_test_session(build_conn(), writer: %{writer | sid: "sess_bad"}), path, %{
                 revision: 1
               }),
               401
             )

      assert response(put(conn, path, %{draft: @letter}), 200)
      assert response(post(conn, path, %{revision: 1}), 409)
      assert Repo.aggregate(Apology.Private.Exchange, :count) == 0
      assert Apology.Letters.list(writer.id, "sent", nil).rows == []
      result = json_response(post(conn, path, %{revision: 2}), 200)
      assert %{"link" => url, "status" => "ready"} = result
      secret = Path.basename(URI.parse(url).path)
      id = Repo.get!(Draft, Path.basename(path)).exchange_id
      assert {:ok, {%{message: "Sorry"}, :recipient}} = Apology.Private.fetch(id, secret)

      assert %{rows: [%{status: "Link created"}], detail: %{role: :sender}} =
               Apology.Letters.list(writer.id, "sent", id)

      assert :unavailable = Apology.Letters.save(writer.id, id, secret)
      assert %{detail: nil} = Apology.Letters.list(writer.id + 1, "sent", id)
      assert {:ok, _} = Apology.Private.respond(id, secret, %{"choice" => "accept"})

      assert %{rows: [%{status: "They accepted your apology"}]} =
               Apology.Letters.list(writer.id, "sent", id)

      assert URI.decode_query(URI.parse(result["return_link"]).query)["letter"] == id
      assert result == json_response(post(conn, path, %{revision: 2}), 200)
      assert response(put(conn, path, %{draft: @letter}), 404)
      assert Repo.aggregate(Apology.Private.Exchange, :count) == 1
    end

    test "additional email and intentional resend share a conversation", %{
      writer: writer,
      path: path
    } do
      conn = init_test_session(build_conn(), writer: writer)
      assert response(put(conn, path, %{draft: @letter}), 200)
      %{"link" => url} = json_response(post(conn, path, %{revision: 1}), 200)
      first = %{action: "email", address: "pilot@example.invalid", email_version: 0}

      for _ <- 1..2 do
        assert %{"link" => ^url, "email_version" => 1} =
                 json_response(post(conn, path, first), 200)
      end

      Apology.Delivery.dispatch()
      assert_received {:email, mail}
      assert mail.text_body =~ url
      refute mail.text_body =~ "Jeff"

      assert %{"link" => ^url} =
               json_response(
                 post(conn, path, %{
                   action: "appearance",
                   email_style: "dark",
                   share_name: true,
                   revision: 1
                 }),
                 200
               )

      next = %{first | email_version: 1}
      assert response(post(conn, path, next), 429)
      assert response(post(conn, path, %{next | address: "different@example.invalid"}), 422)
      draft = Repo.get!(Draft, Path.basename(path))
      Repo.update!(Ecto.Changeset.change(draft, queued_at: DateTime.add(draft.queued_at, -61)))
      assert %{"link" => ^url, "email_version" => 2} = json_response(post(conn, path, next), 200)
      Apology.Delivery.dispatch()
      assert_received {:email, second}
      assert second.text_body =~ url
      assert second.text_body =~ "Jeff sent you an apology."
      assert second.html_body =~ "Jeff sent you an apology."
      refute second.provider_options.idempotency_key == mail.provider_options.idempotency_key
      assert Repo.aggregate(Apology.PreviousMailing, :count) == 1
      assert Repo.aggregate(Apology.Private.Exchange, :count) == 1
    end

    test "queue, send once, record events and suppress bounced addresses", %{
      writer: writer,
      path: path
    } do
      import Swoosh.TestAssertions
      conn = init_test_session(build_conn(), writer: writer)
      email = Map.merge(@letter, %{channel: "email", email_style: "dark", intent: "request"})
      assert response(put(conn, path, %{draft: email}), 200)
      assert %{"email_style" => "dark"} = json_response(get(conn, path), 200)

      assert %{"status" => "queued", "return_link" => sender_url} =
               json_response(post(conn, path, %{revision: 1}), 200)

      assert %{rows: [%{status: "Email queued"}]} = Apology.Letters.list(writer.id, "sent", nil)
      assert_no_email_sent()
      Apology.Delivery.dispatch()
      assert_received {:email, mail}
      assert mail.html_body =~ "https://apolojee.com/brand-assets/envelope-dark.png"
      assert mail.text_body =~ "https://example.invalid/letter/"
      refute mail.text_body =~ sender_url
      refute mail.html_body =~ sender_url
      assert mail.provider_options.idempotency_key
      Apology.Delivery.dispatch()
      assert_no_email_sent()
      draft = Repo.get!(Draft, Path.basename(path))
      assert draft.status == "sent"
      Repo.update!(Ecto.Changeset.change(draft, provider_id: "mail-id"))

      for event <- ~w(delivered clicked opened bounced delivered) do
        assert {:ok, _} = Apology.Delivery.event("mail-id", event)
      end

      assert %{status: "bounced", opened: true, clicked: true} = Repo.get!(Draft, draft.id)
      other = "/write/drafts/" <> Ecto.UUID.generate()
      assert response(put(conn, other, %{draft: email}), 200)
      assert response(post(conn, other, %{revision: 1}), 422)
    end
  end
end
