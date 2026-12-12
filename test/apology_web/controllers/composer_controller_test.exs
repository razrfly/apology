defmodule ApologyWeb.ComposerControllerTest do
  use ApologyWeb.ConnCase

  test "only the two homepage intents enter the composer" do
    for url <- ["/write", "/write?intent=other"] do
      assert redirected_to(get(build_conn(), url)) == "/"
    end
  end

  for intent <- ~w(offer request) do
    test "#{intent} renders the private guest steps without a send action", %{conn: conn} do
      intent = unquote(intent)
      conn = get(conn, ~p"/write?intent=#{intent}")
      assert get_resp_header(conn, "cache-control") == ["private, no-store"]
      assert get_resp_header(conn, "referrer-policy") == ["no-referrer"]
      page = conn |> html_response(200) |> LazyHTML.from_document()

      for selector <- [
            "#composer[data-intent='#{intent}']",
            "#name #letter_recipient[required][maxlength='60']",
            "#write #letter_message[required][maxlength='2000']",
            "#write #letter_sender[required][maxlength='60']",
            "#preview #edit",
            "#delivery #link-method[checked]",
            "#delivery #postal-method[disabled]:not([name])",
            "#delivery #handwritten-method[disabled]:not([name])",
            "#delivery #letter_email[disabled][type=email]",
            "#signin #review",
            "#clear-dialog #confirm-clear"
          ] do
        assert [_] = page |> LazyHTML.query(selector) |> Enum.to_list()
      end

      assert [] = page |> LazyHTML.query("#letter select, #letter[action]") |> Enum.to_list()
      assert 4 == page |> LazyHTML.query("#signin button[disabled]") |> Enum.count()
    end
  end
end
