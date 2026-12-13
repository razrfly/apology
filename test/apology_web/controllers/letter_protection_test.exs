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
    assert LazyHTML.query(page, ".lead") |> LazyHTML.text() =~ "readable copies"
    assert [_] = LazyHTML.query(page, "#key details[open]") |> Enum.to_list()
    assert [] = LazyHTML.query(page, "a[href='/mark']") |> Enum.to_list()
    assert [] = LazyHTML.query(page, "#ads") |> Enum.to_list()
  end

  test "the campaign has its own page and links to the encryption explainer" do
    page = build_conn() |> get(~p"/mark") |> html_response(200) |> LazyHTML.from_document()
    assert [_] = LazyHTML.query(page, "meta[name='robots'][content*='noindex']") |> Enum.to_list()
    assert [_] = LazyHTML.query(page, "nav a[href='/encryption']") |> Enum.to_list()
    assert length(Enum.to_list(LazyHTML.query(page, "#ads tbody tr"))) == 6

    assert length(
             Enum.to_list(LazyHTML.query(page, "#metadata a[href^='https://about.fb.com/']"))
           ) ==
             2

    assert [_] = LazyHTML.query(page, "#key details[open]") |> Enum.to_list()
    assert [_] = LazyHTML.query(page, "footer a[href='/privacy']") |> Enum.to_list()
  end

  test "campaign originals are available from the mockup gallery" do
    hub = build_conn() |> get("/brand") |> html_response(200) |> LazyHTML.from_document()

    assert [] =
             LazyHTML.query(hub, "#mockups a[href='/brand/mockups/encryption']") |> Enum.to_list()

    gallery =
      build_conn()
      |> get("/brand/mockups/encryption")
      |> html_response(200)
      |> LazyHTML.from_document()

    assert [] = LazyHTML.query(gallery, "a[href='/mark']") |> Enum.to_list()

    for name <- ~w(poster website) do
      path = "/brand-assets/encryption/#{name}.png"

      assert [_] =
               LazyHTML.query(gallery, "a[href='#{path}'] img[src='#{path}']") |> Enum.to_list()

      assert File.regular?(Application.app_dir(:apology, "priv/static" <> path))
    end
  end
end
