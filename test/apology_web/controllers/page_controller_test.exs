defmodule ApologyWeb.PageControllerTest do
  use ApologyWeb.ConnCase

  test "accountability links to the Change.org report and back", %{conn: conn} do
    page = get(conn, ~p"/accountability") |> html_response(200) |> LazyHTML.from_document()

    assert [_] =
             LazyHTML.query(page, "#change-org a[href='/accountability/change-org']")
             |> Enum.to_list()

    report =
      get(conn, ~p"/accountability/change-org") |> html_response(200) |> LazyHTML.from_document()

    assert [_] =
             LazyHTML.query(report, "main a[href='/accountability#change-org']") |> Enum.to_list()
  end

  test "archived prototypes redirect to working design pages" do
    for {legacy, target} <- [
          {"/branding/thread.html", "/brand/mockups/thread"},
          {"/branding/logo-studies.html", "/brand/logo/studies"}
        ] do
      assert redirected_to(get(build_conn(), legacy)) == target
      assert html_response(get(build_conn(), target), 200)
    end
  end

  test "GET /", %{conn: conn} do
    conn = get(conn, ~p"/")
    page = conn |> html_response(200) |> LazyHTML.from_document()

    for route <- ["/why-we-exist", "/how-it-works", "/famous", "/accountability"] do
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
             page |> LazyHTML.query("#reasons a[href='/write?intent=offer']") |> Enum.to_list()

    for intent <- ["offer", "request"] do
      assert [_] =
               page
               |> LazyHTML.query(".hero a[href='/write?intent=#{intent}']")
               |> Enum.to_list()
    end
  end
end
