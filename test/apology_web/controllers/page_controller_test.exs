defmodule ApologyWeb.PageControllerTest do
  use ApologyWeb.ConnCase

  test "GET /", %{conn: conn} do
    conn = get(conn, ~p"/")
    page = conn |> html_response(200) |> LazyHTML.from_document()

    for route <- ["/why-we-exist", "/how-it-works", "/famous-apologies", "/accountability"] do
      assert [_] = page |> LazyHTML.query("nav a[href='#{route}']") |> Enum.to_list()
      destination = build_conn() |> get(route) |> html_response(200) |> LazyHTML.from_document()

      assert [_] =
               destination
               |> LazyHTML.query("nav a[aria-current='page'][href='#{route}']")
               |> Enum.to_list()
    end

    for panel <- ["#offer-examples", "#request-examples[hidden]"] do
      assert length(Enum.to_list(LazyHTML.query(page, panel <> " article"))) == 6
    end

    assert [_] =
             page |> LazyHTML.query("#reasons a[href='/thread?intent=offer']") |> Enum.to_list()

    for intent <- ["offer", "request"] do
      assert [_] =
               page
               |> LazyHTML.query(".hero a[href='/thread?intent=#{intent}']")
               |> Enum.to_list()
    end
  end
end
