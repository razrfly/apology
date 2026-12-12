defmodule ApologyWeb.ThreadControllerTest do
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
      sender_name: "Sam",
      recipient_name: "Alex",
      message: "Can we talk about yesterday?"
    }

  defp open_exchange(kind) do
    key = token()
    path = "/api/thread/" <> Ecto.UUID.generate()
    created = client(key) |> put(path, attrs(kind)) |> json_response(200)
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
    assert html_response(conn, 200) =~ ~s(src="/brand-assets/postscript.svg")
    assert get_resp_header(conn, "cache-control") == ["no-store"]
  end

  for {kind, choices} <- [
        {"offer", ~w(accept decline reciprocal)},
        {"request", ~w(reply decline)}
      ],
      choice <- choices do
    test "#{kind} to #{choice} is visible to both and closes the exchange" do
      {path, sam, alex} = open_exchange(unquote(kind))
      first = send_reply(alex, path, unquote(choice), "Message from Alex") |> json_response(200)
      assert first["revision"] == 1
      refute first["invite"]
      assert first["html"] =~ "Viewing as Alex"
      result = get(client(sam), path) |> json_response(200)
      assert result["html"] =~ "Viewing as Sam"
      assert result["html"] =~ "Message from Alex"
      assert result["invite"] == alex
      assert send_reply(alex, path, unquote(choice)) |> json_response(409)
      assert send_reply(sam, path, "own", "another turn") |> json_response(409)
    end
  end

  for decision <- ~w(agree disagree own) do
    test "conditional reply and #{decision} persist across independent clients" do
      {path, sam, alex} = open_exchange("request")
      assert send_reply(sam, path, "conditional", "My part", "My condition") |> json_response(409)
      assert send_reply(alex, path, "conditional", "My part", " ") |> json_response(422)
      assert send_reply(alex, path, "accept") |> json_response(422)

      assert send_reply(alex, path, "conditional", "My part", "My condition")
             |> json_response(200)

      assert send_reply(alex, path, unquote(decision), "My answer") |> json_response(409)
      assert send_reply(sam, path, unquote(decision), "My answer") |> json_response(200)
      alex_page = get(client(alex), path) |> json_response(200)
      assert alex_page["revision"] == 2

      for message <- ["My part", "My condition", "My answer"],
          do: assert(alex_page["html"] =~ message)

      assert send_reply(sam, path, unquote(decision), "duplicate") |> json_response(409)
    end
  end

  test "same-key creation retries are stable; other keys cannot claim an exchange" do
    {path, sam, alex} = open_exchange("offer")
    assert (put(client(sam), path, attrs("request")) |> json_response(200))["invite"] == alex
    assert put(client(token()), path, attrs("request")) |> json_response(404)
    assert get(client(token()), path) |> json_response(404)
    assert get(build_conn(), path) |> json_response(404)
    assert put(client(alex), path, attrs("request")) |> json_response(404)
  end

  test "expired links are inaccessible before cleanup and then purged" do
    {path, sam, alex} = open_exchange("request")
    id = Path.basename(path)

    Repo.update_all(from(e in Exchange, where: e.id == ^id),
      set: [expires_at: DateTime.add(DateTime.utc_now(), -1, :second)]
    )

    assert get(client(sam), path) |> json_response(404)
    assert send_reply(alex, path, "decline") |> json_response(404)
    Private.purge_expired()
    refute Repo.get(Exchange, id)
  end

  test "creation quota and invalid content" do
    assert put(client(token()), "/api/thread/" <> Ecto.UUID.generate(), %{kind: "bad"})
           |> json_response(422)

    for _ <- 1..8, do: open_exchange("offer")

    assert put(client(token()), "/api/thread/" <> Ecto.UUID.generate(), attrs("offer"))
           |> json_response(429)
  end
end
