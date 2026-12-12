defmodule ApologyWeb.PageControllerTest do
  use ApologyWeb.ConnCase

  test "GET /", %{conn: conn} do
    conn = get(conn, ~p"/")
    page = conn |> html_response(200) |> LazyHTML.from_document()

    for intent <- ["offer", "request"] do
      assert [_] = page |> LazyHTML.query("a[href='/thread?intent=#{intent}']") |> Enum.to_list()
    end
  end
end
