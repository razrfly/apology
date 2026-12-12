defmodule ApologyWeb.LetterProtectionTest do
  use ApologyWeb.ConnCase

  test "private letter notices lead to the encryption explanation" do
    for route <- [~p"/", ~p"/privacy"] do
      page = build_conn() |> get(route) |> html_response(200) |> LazyHTML.from_document()

      assert [_] =
               LazyHTML.query(page, ".letter-protection a[href='/encryption']") |> Enum.to_list()
    end
  end

  test "the explanation distinguishes planned encryption and links back to privacy", %{conn: conn} do
    page = conn |> get(~p"/encryption") |> html_response(200) |> LazyHTML.from_document()
    assert LazyHTML.query(page, ".letter-protection small") |> LazyHTML.text() =~ "Planned"
    assert [_] = LazyHTML.query(page, "#key details[open]") |> Enum.to_list()
    assert [_] = LazyHTML.query(page, "footer a[href='/privacy']") |> Enum.to_list()
  end
end
