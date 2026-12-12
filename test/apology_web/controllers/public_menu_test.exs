defmodule ApologyWeb.PublicMenuTest do
  use ApologyWeb.ConnCase

  test "public pages and archive stories include the guides and social media feature in the mobile menu" do
    guides = ~w(/psychology-of-apology /how-apologies-work /social-media-and-apologies)
    pages = ~w(/ /why-we-exist /how-it-works /accountability /accountability/change-org
               /famous-apologies /famous-apologies/ardern-to-seymour)

    for path <- guides ++ pages do
      page = build_conn() |> get(path) |> html_response(200) |> LazyHTML.from_document()

      assert [_] =
               Enum.to_list(LazyHTML.query(page, "#public-toggle[aria-controls='public-links']"))

      for guide <- guides do
        assert [_] = Enum.to_list(LazyHTML.query(page, "#public-links a[href='#{guide}']"))
      end

      if path in guides do
        assert [_] =
                 Enum.to_list(
                   LazyHTML.query(page, "#public-links [aria-current='page'][href='#{path}']")
                 )
      end
    end
  end
end
