defmodule ApologyWeb.ShareCardTest do
  use ApologyWeb.ConnCase, async: true
  alias Apology.{Private, Repo}
  import Ecto.Query

  for theme <- ~w(light dark), kind <- ~w(offer request), personalized <- [true, false] do
    test "#{theme} #{kind} personalized=#{personalized}" do
      check_card(unquote(theme), unquote(kind), unquote(personalized))
    end
  end

  defp check_card(theme, kind, visible) do
    key = Base.url_encode64(:crypto.strong_rand_bytes(32), padding: false)
    id = Ecto.UUID.generate()
    api = "/api/thread/" <> id
    sender = put_req_header(build_conn(), "authorization", "Bearer " <> key)

    attrs = %{
      sender_name: "Jeff & Co",
      recipient_name: "Hidden recipient",
      message: "Private contents",
      kind: kind,
      card_theme: theme,
      share_name: visible
    }

    result =
      json_response(put(sender, "/api/fixtures/letters/" <> Path.basename(api), attrs), 200)

    card_id = result["card_id"]
    assert card_id != id
    assert json_response(put(sender, api, attrs), 200)["card_id"] == card_id
    path = "/thread/card/" <> card_id
    conn = get(build_conn(), path)
    assert ["no-store"] == get_resp_header(conn, "cache-control")
    doc = html_response(conn, 200) |> LazyHTML.from_document()

    meta = fn prop ->
      LazyHTML.query(doc, "meta[property='og:#{prop}']")
      |> LazyHTML.attribute("content")
      |> List.first()
    end

    title =
      cond do
        !visible -> "A private letter for you."
        kind == "offer" -> "Jeff & Co sent you an apology."
        true -> "Jeff & Co asked you for an apology."
      end

    assert meta.("title") == title
    assert meta.("image") == ApologyWeb.Endpoint.url() <> path <> "/image.png"

    for hidden <- [id, key, result["invite"], attrs.recipient_name, attrs.message] do
      refute conn.resp_body =~ hidden
    end

    png = response(get(build_conn(), path <> "/image.png"), 200)
    assert <<137, "PNG", _::binary-size(12), 1200::32, 630::32, _::binary>> = png

    if visible and System.find_executable("rsvg-convert") != nil do
      refute png == Apology.ShareCard.fallback(theme)
    else
      assert png == Apology.ShareCard.fallback(theme)
    end

    assert {:ok, {%{response: nil}, :recipient}} = Private.fetch(id, result["invite"])

    Repo.update_all(from(e in Private.Exchange, where: e.id == ^id),
      set: [expires_at: DateTime.add(DateTime.utc_now(), -1)]
    )

    assert response(get(build_conn(), path), 404)
    assert response(get(build_conn(), path <> "/image.png"), 404)
  end
end
