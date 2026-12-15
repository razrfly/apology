defmodule ApologyWeb.CampaignControllerTest do
  use ApologyWeb.ConnCase, async: true
  alias Apology.{Campaigns, Repo}
  alias Apology.Campaigns.{Drafts, Initiative, Support}

  defp demo do
    login = post(build_conn(), "/i/anthropic/login")
    user = ApologyWeb.CampaignSession.user({:demo, get_session(login, :campaign_ticket)})
    {recycle(login), user}
  end

  test "lab sign-in keeps the selected public campaign", %{conn: conn} do
    Repo.insert!(%Initiative{
      slug: "second",
      title: "Second",
      status: "active",
      visibility: "public"
    })

    page = get(conn, "/campaigns/sign-in?slug=second")
    form = html_response(page, 200) |> LazyHTML.from_document() |> LazyHTML.query("#demo-login")
    assert [slug] = form |> LazyHTML.query("input[name=slug]") |> LazyHTML.attribute("value")
    assert [to] = form |> LazyHTML.query("input[name=to]") |> LazyHTML.attribute("value")
    login = post(recycle(page), "/i/anthropic/login", %{to: to, slug: slug})
    assert redirected_to(login) == "/i/second#sign"
  end

  test "only an owner can read, edit or remove a private draft" do
    {a, alice} = demo()
    {b, bob} = demo()

    forged = %{
      "title" => "Private title",
      "status" => "active",
      "created_by_id" => bob.id,
      "visibility" => "public",
      "slug" => "leaked",
      "tagline" => "Private addressee"
    }

    response = post(a, "/campaigns/drafts", %{owner: to_string(alice.id), draft: forged})
    assert redirected_to(response) == "/campaigns/drafts?saved=1"
    assert [%{slug: "draft-" <> uuid = slug}] = Drafts.list(alice.id)
    assert {:ok, _} = Ecto.UUID.cast(uuid)
    assert %{status: "draft", visibility: "private"} = draft = Drafts.get(alice.id, slug)
    assert draft.created_by_id == alice.id
    assert Drafts.list(bob.id) == []
    assert Campaigns.list_public_initiatives() == []
    assert Campaigns.list_targets() == []
    assert {:error, :closed} = Support.sign(draft.id, bob, %{})
    path = "/campaigns/drafts/" <> slug

    for visitor <- [b, build_conn()] do
      assert response(get(visitor, path), 404)
      assert response(get(visitor, "/i/" <> slug), 404)
    end

    assert response(get(a, "/i/" <> slug), 404)
    assert response(put(b, path, %{owner: to_string(bob.id), draft: forged}), 404)
    assert response(delete(b, path, %{owner: to_string(bob.id)}), 404)
    assert response(put(b, path, %{owner: to_string(alice.id), draft: forged}), 403)
    assert response(post(build_conn(), "/campaigns/drafts", %{draft: forged}), 403)

    page = get(a, path)
    assert ["private, no-store"] == get_resp_header(page, "cache-control")

    assert html_response(page, 200)
           |> LazyHTML.from_document()
           |> LazyHTML.query("#campaign-editor")
           |> Enum.any?()

    assert redirected_to(
             put(a, path, %{owner: to_string(alice.id), draft: %{forged | "title" => "Edited"}})
           )

    assert %{title: "Edited", status: "draft", visibility: "private"} = Drafts.get(alice.id, slug)
    assert redirected_to(delete(a, path, %{owner: to_string(alice.id)})) == "/campaigns/drafts"
    assert Drafts.list(alice.id) == []
  end

  test "logout invalidates the original lab session, even after the browser signs back in" do
    {owner, user} = demo()
    {:ok, draft} = Drafts.create(user.id, %{"title" => "Private"})
    path = "/campaigns/drafts/" <> draft.slug
    params = %{owner: to_string(user.id), draft: %{title: "Changed"}}
    logged_out = post(owner, "/i/anthropic/logout")

    for visitor <- [owner, recycle(logged_out), build_conn()] do
      assert response(get(visitor, path), 404)
      assert response(put(visitor, path, params), 403)
      assert response(delete(visitor, path, params), 403)
    end

    returning = recycle(post(recycle(logged_out), "/i/anthropic/login"))
    assert response(get(returning, path), 200)
    assert response(get(owner, path), 404)
    assert response(delete(owner, path, params), 403)
    assert Drafts.get(user.id, draft.slug).title == "Private"
  end

  test "staff helpers and public lookups reject user drafts, including inconsistent flags" do
    {owner, user} = demo()
    {:ok, draft} = Drafts.create(user.id, %{"title" => "Private", "description" => "No preview"})

    assert {:error, _} =
             Campaigns.update_initiative(draft, %{
               title: "Renamed",
               status: "active",
               visibility: "public"
             })

    assert_raise Ecto.NoResultsError, fn -> Campaigns.get_initiative!(draft.id) end
    assert {:error, :not_found} = Campaigns.get_initiative_by_slug(draft.slug)
    assert_raise Ecto.NoResultsError, fn -> Campaigns.get_initiative_by_slug!(draft.slug) end
    assert {:error, :closed} = Support.sign(draft.id, user, %{})
    assert {:error, :closed} = Support.withdraw(draft.id, user)
    assert response(get(owner, "/i/#{draft.id}"), 404)
    assert response(get(owner, "/campaigns/drafts/#{draft.id}"), 404)
    assert response(get(owner, "/i/" <> draft.slug), 404) == "Not found"

    assert html_response(get(owner, "/campaigns"), 200)
           |> LazyHTML.from_document()
           |> LazyHTML.query("a.entry")
           |> Enum.empty?()

    Repo.update_all(Initiative, set: [status: "active", visibility: "public"])
    refute Campaigns.published?(draft.slug)
    assert Campaigns.list_public_initiatives() == []
    assert response(get(owner, "/i/" <> draft.slug), 404)
    assert {:error, :closed} = Support.sign(draft.id, user, %{})
    assert {:error, :missing} = Drafts.delete(user.id, draft.slug)
    assert {:error, :missing} = Drafts.update(user.id, draft.slug, %{"title" => "Edit"})
  end

  test "defaults and invalid forms never produce public records" do
    {conn, user} = demo()
    assert html_response(get(conn, "/campaigns/new"), 200) =~ "Save private draft"

    assert html_response(
             post(conn, "/campaigns/drafts", %{owner: to_string(user.id), draft: %{title: ""}}),
             422
           )

    assert Drafts.list(user.id) == []
    row = Repo.insert!(%Initiative{title: "Draft", slug: "closed"})
    assert row.visibility == "private" and row.status == "draft"

    for {status, visibility} <- [
          {"draft", "public"},
          {"active", "private"},
          {"paused", "public"},
          {"active", "unlisted"}
        ] do
      Repo.update_all(Initiative, set: [status: status, visibility: visibility])
      assert response(get(conn, "/i/closed"), 404)
      refute Campaigns.published?("closed")
    end
  end
end
