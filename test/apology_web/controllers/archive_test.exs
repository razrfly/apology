defmodule ApologyWeb.ArchiveTest do
  use ApologyWeb.ConnCase

  test "the archive includes categorized stories and filters", %{conn: conn} do
    page = conn |> get(~p"/famous-apologies") |> html_response(200) |> LazyHTML.from_document()

    for id <- ~w(categories era quoted recorded story-search clear result-count) do
      assert [_] = page |> LazyHTML.query("##{id}") |> Enum.to_list()
    end

    for category <- ~w(art creators writers philosophy love music sport science) do
      assert [_ | _] =
               page |> LazyHTML.query("article[data-categories~='#{category}']") |> Enum.to_list()
    end

    stories = LazyHTML.query(page, "article[data-story]")
    recordings = LazyHTML.query(page, "article .recording")
    assert Enum.count(recordings) >= 12

    for article <- stories do
      if Enum.any?(LazyHTML.query(article, ".recording")) do
        assert Enum.any?(LazyHTML.query(article, "blockquote"))
      end

      if Enum.any?(LazyHTML.query(article, "blockquote[lang]:not([lang=en])")) do
        assert [translation] =
                 article |> LazyHTML.query(".translation[lang=en]") |> Enum.to_list()

        assert String.trim(LazyHTML.text(translation)) != ""
      end
    end

    slugs = LazyHTML.attribute(stories, "data-slug")
    assert length(Enum.uniq(slugs)) >= 243
    assert length(slugs) == length(Enum.uniq(slugs))
    assert length(slugs) == length(LazyHTML.attribute(stories, "data-categories"))

    years = stories |> LazyHTML.query(".year") |> Enum.map(&LazyHTML.text/1)
    assert Enum.count(years, &(String.to_integer(&1) < 2000)) >= 200

    for slug <- slugs do
      route = ~p"/famous-apologies/#{slug}"
      story = build_conn() |> get(route) |> html_response(200) |> LazyHTML.from_document()
      assert [_ | _] = story |> LazyHTML.query("article p") |> Enum.to_list()
      assert [] = story |> LazyHTML.query("article iframe") |> Enum.to_list()
      assert [_ | _] = story |> LazyHTML.query("article a[href^='https://']") |> Enum.to_list()

      assert [_] =
               story |> LazyHTML.query("link[rel=canonical][href$='#{route}']") |> Enum.to_list()
    end
  end
end
