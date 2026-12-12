defmodule ApologyWeb.ArchiveTest do
  use ApologyWeb.ConnCase

  test "the archive includes categorized stories and filters", %{conn: conn} do
    page = conn |> get(~p"/famous-apologies") |> html_response(200) |> LazyHTML.from_document()

    for id <- ~w(categories era quoted story-search clear result-count) do
      assert [_] = page |> LazyHTML.query("##{id}") |> Enum.to_list()
    end

    for category <- ~w(art creators writers philosophy love music sport science) do
      assert [_ | _] =
               page |> LazyHTML.query("article[data-categories~='#{category}']") |> Enum.to_list()
    end

    stories = LazyHTML.query(page, "article[data-story]")
    slugs = LazyHTML.attribute(stories, "data-slug")
    assert length(Enum.uniq(slugs)) >= 200
    assert length(slugs) == length(Enum.uniq(slugs))
    assert length(slugs) == length(LazyHTML.attribute(stories, "data-categories"))

    years = stories |> LazyHTML.query(".year") |> Enum.map(&LazyHTML.text/1)
    assert Enum.count(years, &(String.to_integer(&1) < 2000)) >= 200

    for slug <- slugs do
      route = ~p"/famous-apologies/#{slug}"
      story = build_conn() |> get(route) |> html_response(200) |> LazyHTML.from_document()
      assert [_ | _] = story |> LazyHTML.query("article a[href^='https://']") |> Enum.to_list()

      assert [_] =
               story |> LazyHTML.query("link[rel=canonical][href$='#{route}']") |> Enum.to_list()
    end
  end
end
