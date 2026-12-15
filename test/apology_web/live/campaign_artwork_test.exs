defmodule ApologyWeb.CampaignArtworkTest do
  use ApologyWeb.ConnCase, async: true
  import Phoenix.LiveViewTest
  alias Apology.{Campaigns, Repo}
  alias Apology.Campaigns.{Artwork, Initiative}
  alias Vix.Vips.Operation

  @approval %{rights: true, credit: "Studio", alt: "The horizon"}

  @tag :tmp_dir
  test "only approved, current, public poster variants can be read", %{conn: conn, tmp_dir: dir} do
    row =
      Repo.insert!(%Initiative{
        slug: "review",
        status: "active",
        visibility: "public",
        title: "Test",
        image_url: "https://example.invalid/unreviewed"
      })

    draft = Repo.insert!(%Initiative{slug: "draft-private", title: "Private"})
    {:ok, view, _} = live(conn, "/i/review")
    refute has_element?(view, ".poster img")
    file = %Plug.Upload{path: Path.join(dir, "test.png"), content_type: "image/png"}
    File.write!(file.path, Operation.black!(240, 720) |> Operation.pngsave_buffer!())
    assert {:error, :closed} = ScreenLab.Artwork.replace(draft.slug, file, @approval)
    assert {:error, :permission_required} = ScreenLab.Artwork.replace(row.slug, file, %{})
    assert :ok = ScreenLab.Artwork.replace(row.slug, file, @approval)
    assert has_element?(view, ".poster img[alt='The horizon']")
    first = Artwork.poster(row)

    for path <- [first.src, first.small] do
      assert <<"RIFF", _::32, "WEBP", _::binary>> = get(conn, path) |> response(200)
      assert response(get(conn, String.replace(path, "/review/", "/draft-private/")), 404)
      assert post(conn, path, %{}).status in [404, 405]
    end

    File.write!(file.path, "<svg/>")
    assert {:error, :invalid_artwork} = ScreenLab.Artwork.replace(row.slug, file, @approval)
    assert Artwork.poster(row) == first
    File.write!(file.path, Operation.black!(1000, 100) |> Operation.pngsave_buffer!())
    assert :ok = ScreenLab.Artwork.replace(row.slug, file, %{@approval | alt: ""})
    refute first.src == Artwork.poster(row).src
    assert response(get(conn, first.src), 404)
    assert has_element?(view, ".poster img[alt='']")
    second = Artwork.poster(row)
    assert :ok = ScreenLab.Artwork.remove(row.slug)
    refute has_element?(view, ".poster img")
    assert response(get(conn, second.src), 404)
    assert :ok = ScreenLab.Artwork.replace(row.slug, file, @approval)
    third = Artwork.poster(row)
    {:ok, _} = Campaigns.update_initiative(row, %{status: "paused"})
    assert response(get(conn, third.src), 404)
  end
end
