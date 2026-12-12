defmodule ApologyWeb.SocialEssayTest do
  use ApologyWeb.ConnCase

  test "Zuckerberg stories appear in the archive and link back to the timeline" do
    feature = document("/social-media-and-apologies")
    archive = document("/famous-apologies")

    for suffix <- ~w(a-surprise-in-the-news-feed beacon cambridge-analytica families) do
      slug = "mark-zuckerberg-#{suffix}"
      path = "/famous-apologies/#{slug}"
      assert [_] = Enum.to_list(LazyHTML.query(feature, "#platform a[href='#{path}']"))
      assert [_] = Enum.to_list(LazyHTML.query(archive, "article[data-slug='#{slug}']"))
      story = document(path)

      assert [_] =
               Enum.to_list(
                 LazyHTML.query(story, "article a[href='/social-media-and-apologies#platform']")
               )
    end
  end

  defp document(path) do
    build_conn() |> get(path) |> html_response(200) |> LazyHTML.from_document()
  end
end
