defmodule ApologyWeb.LetterControllerTest do
  use ApologyWeb.ConnCase, async: true

  alias Apology.Private
  alias Apology.Private.Exchange
  alias Apology.Repo
  import Ecto.Query

  defp token, do: Base.url_encode64(:crypto.strong_rand_bytes(32), padding: false)

  defp client(key),
    do:
      build_conn()
      |> put_req_header("authorization", "Bearer " <> key)
      |> put_req_header("accept", "application/json")

  defp attrs(kind),
    do: %{
      kind: kind,
      sender_name: "Jeff",
      recipient_name: "Cindy",
      message: "Can we talk about yesterday?"
    }

  defp open_exchange(kind, names \\ %{}) do
    key = token()
    path = "/api/thread/" <> Ecto.UUID.generate()

    created =
      client(key)
      |> put("/api/fixtures/letters/" <> Path.basename(path), Map.merge(attrs(kind), names))
      |> json_response(200)

    {path, key, created["invite"]}
  end

  defp send_reply(key, path, choice, note \\ "", condition \\ "") do
    post(client(key), path, %{choice: choice, note: note, condition: condition})
  end

  test "new page uses first-party Thread assets and carries no private data" do
    conn = get(build_conn(), "/thread")

    for intent <- ~w(offer request) do
      assert redirected_to(get(build_conn(), "/thread?intent=" <> intent)) ==
               "/write?intent=" <> intent
    end

    doc = conn |> html_response(200) |> LazyHTML.from_document()
    assert [] == Enum.to_list(LazyHTML.query(doc, "#create"))
    assert [_] = Enum.to_list(LazyHTML.query(doc, "#view"))
    assert [_] = Enum.to_list(LazyHTML.query(doc, ".site-header > a.word[href='/'] .aj"))
    assert get_resp_header(conn, "cache-control") == ["no-store"]
  end

  test "both participants can make a Story for every successful outcome" do
    for {kind, choice} <- [
          {"offer", "accept"},
          {"offer", "reciprocal"},
          {"request", "reply"},
          {"request", "conditional"}
        ] do
      {path, sender, guest} = open_exchange(kind)
      result = send_reply(guest, path, choice, "I’m sorry.", "Let’s talk.") |> json_response(200)

      if choice == "conditional" do
        assert_story_access(path, sender, false)
        assert json_response(send_reply(sender, path, "agree"), 200)
      else
        assert [_] =
                 result["html"]
                 |> LazyHTML.from_fragment()
                 |> LazyHTML.query("#story-open")
                 |> Enum.to_list()
      end

      for key <- [sender, guest], do: assert_story_access(path, key, true)
    end
  end

  test "pending and declined letters cannot make a Story" do
    for kind <- ~w(offer request) do
      {path, sender, guest} = open_exchange(kind)
      assert_story_access(path, sender, false)
      assert json_response(send_reply(guest, path, "decline"), 200)
      assert_story_access(path, sender, false)
    end
  end

  defp assert_story_access(path, key, allowed) do
    result = get(client(key), path) |> json_response(200)
    doc = LazyHTML.from_fragment(result["html"])
    assert Enum.any?(LazyHTML.query(doc, "#story-open")) == allowed
    conn = post(client(key), path, %{action: "story_avatar", operation: "read"})
    assert conn.status == if(allowed, do: 200, else: 404)
  end

  test "Story names use only the first word in sender order for both participants" do
    {path, sender, guest} =
      open_exchange("offer", %{sender_name: "Ana-María López", recipient_name: "Renée O’Neil"})

    accepted = send_reply(guest, path, "accept") |> json_response(200)
    reopened = get(client(sender), path) |> json_response(200)

    pairs =
      for result <- [accepted, reopened] do
        names =
          result["html"]
          |> LazyHTML.from_fragment()
          |> LazyHTML.query("#story-names")
          |> LazyHTML.text()
          |> String.trim()

        assert names == "Ana-María & Renée"

        result["html"]
        |> LazyHTML.from_fragment()
        |> LazyHTML.query("#story-picker")
        |> LazyHTML.attribute("data-avatar-pair")
      end

    assert [[pair], [pair]] = pairs
    assert String.to_integer(pair) in 0..15
  end

  test "Reunion only lets each authorized participant update their own accepted-letter portrait" do
    {path, sender, guest} = open_exchange("offer")

    request = fn key, params ->
      post(client(key), path, Map.put(params, :action, "story_avatar"))
    end

    preset = %{operation: "preset", preset: 2, role: "sender"}
    assert response(request.(guest, preset), 404)
    assert json_response(send_reply(guest, path, "accept"), 200)
    assert response(request.(token(), preset), 404)
    assert response(request.(guest, %{preset | preset: 4}), 422)
    assert json_response(request.(guest, preset), 200) == %{"recipient" => %{"preset" => 2}}

    assert json_response(request.(sender, %{preset | preset: 0}), 200) ==
             %{"recipient" => %{"preset" => 2}, "sender" => %{"preset" => 0}}

    assert response(request.(guest, %{operation: "photo", portrait: "abc"}), 422)
    assert response(request.(guest, %{operation: "photo", portrait: "abc", approved: true}), 422)

    assert json_response(request.(sender, %{operation: "reset"}), 200) == %{
             "recipient" => %{"preset" => 2}
           }

    assert json_response(request.(sender, %{operation: "read"}), 200) == %{
             "recipient" => %{"preset" => 2}
           }

    Repo.update_all(Apology.StoryAvatar, set: [expires_at: DateTime.add(DateTime.utc_now(), -1)])
    assert json_response(request.(guest, %{operation: "read"}), 200) == %{}
    Apology.StoryAvatar.sweep()
    refute Repo.exists?(Apology.StoryAvatar)
  end

  for {kind, choices} <- [
        {"offer", ~w(accept decline reciprocal)},
        {"request", ~w(reply decline)}
      ],
      choice <- choices do
    test "#{kind} to #{choice} is visible to both and closes the exchange" do
      {path, jeff, cindy} = open_exchange(unquote(kind))
      first = send_reply(cindy, path, unquote(choice), "Message from Cindy") |> json_response(200)
      assert first["revision"] == 1
      refute first["invite"]
      assert first["html"] =~ "Viewing as Cindy"
      result = get(client(jeff), path) |> json_response(200)
      assert result["html"] =~ "Viewing as Jeff"
      assert result["html"] =~ "Message from Cindy"
      assert result["invite"] == cindy
      assert send_reply(cindy, path, unquote(choice)) |> json_response(409)
      assert send_reply(jeff, path, "own", "another turn") |> json_response(409)
    end
  end

  for decision <- ~w(agree disagree own) do
    test "conditional reply and #{decision} persist across independent clients" do
      {path, jeff, cindy} = open_exchange("request")

      assert send_reply(jeff, path, "conditional", "My part", "My condition")
             |> json_response(409)

      assert send_reply(cindy, path, "conditional", "My part", " ") |> json_response(422)
      assert send_reply(cindy, path, "accept") |> json_response(422)

      assert send_reply(cindy, path, "conditional", "My part", "My condition")
             |> json_response(200)

      assert send_reply(cindy, path, unquote(decision), "My answer") |> json_response(409)
      assert send_reply(jeff, path, unquote(decision), "My answer") |> json_response(200)
      cindy_page = get(client(cindy), path) |> json_response(200)
      assert cindy_page["revision"] == 2

      for message <- ["My part", "My condition", "My answer"],
          do: assert(cindy_page["html"] =~ message)

      assert send_reply(jeff, path, unquote(decision), "duplicate") |> json_response(409)
    end
  end

  test "same-key creation retries are stable; other keys cannot claim an exchange" do
    {path, jeff, cindy} = open_exchange("offer")
    assert (put(client(jeff), path, attrs("request")) |> json_response(200))["invite"] == cindy
    assert put(client(token()), path, attrs("request")) |> json_response(404)
    assert get(client(token()), path) |> json_response(404)
    assert get(build_conn(), path) |> json_response(404)
    assert put(client(cindy), path, attrs("request")) |> json_response(404)
  end

  test "expired links are inaccessible before cleanup and then purged" do
    {path, jeff, cindy} = open_exchange("request")
    id = Path.basename(path)

    Repo.update_all(from(e in Exchange, where: e.id == ^id),
      set: [expires_at: DateTime.add(DateTime.utc_now(), -1, :second)]
    )

    assert get(client(jeff), path) |> json_response(404)
    assert send_reply(cindy, path, "decline") |> json_response(404)
    Private.purge_expired()
    refute Repo.get(Exchange, id)
  end

  test "creation quota and invalid content" do
    assert put(client(token()), "/api/fixtures/letters/" <> Ecto.UUID.generate(), %{kind: "bad"})
           |> json_response(422)

    for _ <- 1..8, do: open_exchange("offer")

    assert put(client(token()), "/api/fixtures/letters/" <> Ecto.UUID.generate(), attrs("offer"))
           |> json_response(429)
  end

  test "legacy PUT cannot create letters and fixtures require loopback" do
    id = Ecto.UUID.generate()
    path = "/api/thread/" <> id
    key = token()
    assert json_response(put(client(key), path, attrs("offer")), 404)
    remote = %{client(key) | remote_ip: {192, 0, 2, 1}}
    assert json_response(put(remote, "/api/fixtures/letters/" <> id, attrs("offer")), 404)
    assert json_response(get(client(key), path), 404)
  end
end
