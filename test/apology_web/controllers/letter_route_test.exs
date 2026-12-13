defmodule ApologyWeb.LetterRouteTest do
  use ApologyWeb.ConnCase, async: false
  alias Apology.Private

  setup do
    previous = Application.get_env(:apology, :invite_cutoff)
    on_exit(fn -> Application.put_env(:apology, :invite_cutoff, previous) end)
  end

  for kind <- ~w(request offer) do
    test "#{kind} old and new addresses share one deadline, then only /letter works" do
      id = Ecto.UUID.generate()
      secret = Base.url_encode64(:crypto.strong_rand_bytes(32), padding: false)

      {:ok, {letter, _}} =
        Private.create(
          id,
          secret,
          %{
            kind: unquote(kind),
            sender_name: "Pat",
            recipient_name: "Sam",
            message: "Private example"
          },
          :guest
        )

      key = Private.invite(secret)
      Application.put_env(:apology, :invite_cutoff, DateTime.add(DateTime.utc_now(), 7, :day))

      for prefix <- ["/invite/", "/letter/"] do
        conn = get(build_conn(), prefix <> key)
        assert get_resp_header(conn, "cache-control") == ["no-store"]

        assert [_] =
                 html_response(conn, 200)
                 |> LazyHTML.from_document()
                 |> LazyHTML.query("#open-letter")
                 |> Enum.to_list()

        assert %{"exchange" => %{"id" => ^id, "expires_at" => deadline}} =
                 json_response(post(build_conn(), prefix <> key), 200)

        assert deadline == DateTime.to_iso8601(letter.expires_at)
      end

      Application.put_env(:apology, :invite_cutoff, DateTime.utc_now())
      assert response(get(build_conn(), "/invite/" <> key), 404)
      assert response(post(build_conn(), "/invite/" <> key), 404)
      forwarded = put_req_header(build_conn(), "x-apolojee-invitation", key)
      assert response(post(put_req_header(forwarded, "x-apolojee-legacy", "1"), "/thread"), 404)
      assert response(post(forwarded, "/thread"), 200)
      assert response(post(build_conn(), "/letter/" <> key), 200)
    end
  end
end
