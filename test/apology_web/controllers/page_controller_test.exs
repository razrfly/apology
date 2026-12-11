defmodule ApologyWeb.PageControllerTest do
  use ApologyWeb.ConnCase

  test "GET /", %{conn: conn} do
    conn = get(conn, ~p"/")
    assert html_response(conn, 200) =~ "Active Initiatives"
  end
end
