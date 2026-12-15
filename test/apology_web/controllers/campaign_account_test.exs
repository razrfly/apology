defmodule ApologyWeb.CampaignAccountTest do
  use ApologyWeb.ConnCase
  import Phoenix.LiveViewTest
  alias Apology.{Accounts, Campaigns, Repo}
  alias Apology.Campaigns.{Beta, Initiative, Drafts}

  setup do
    saved =
      for key <- [:clerk, :campaign_clerk, :campaigns_enabled],
          do: {key, Application.get_env(:apology, key)}

    on_exit(fn ->
      for {key, value} <- saved do
        if is_nil(value),
          do: Application.delete_env(:apology, key),
          else: Application.put_env(:apology, key, value)
      end
    end)

    Application.put_env(:apology, :campaign_clerk, true)

    Application.put_env(:apology, :clerk,
      public: "test",
      secret: "test",
      issuer: "https://example.test",
      options: [plug: {Req.Test, __MODULE__}]
    )

    Req.Test.stub(__MODULE__, fn conn ->
      Req.Test.json(conn, %{id: "sess_test", user_id: "user_test", status: "active"})
    end)

    {:ok, user} = Accounts.create_user(%{clerk_id: "user_test", email: "reader@example.invalid"})

    row =
      Repo.insert!(%Initiative{
        title: "Reviewed letter",
        slug: "reviewed",
        status: "active",
        visibility: "public"
      })

    %{user: user, campaign: row, writer: %{sid: "sess_test", sub: "user_test", id: user.id}}
  end

  test "Clerk handoff returns to the selected campaign and rechecks access", %{
    conn: conn,
    writer: writer,
    user: user,
    campaign: row
  } do
    assert response(post(conn, "/i/anthropic/login"), 404)
    login = get(conn, "/campaigns/sign-in?slug=reviewed")
    assert redirected_to(login) == "/write/auth?intent=campaign"
    page = get(recycle(login), redirected_to(login))
    assert html_response(page, 200) =~ "/campaigns/return"
    signed = recycle(page) |> init_test_session(writer: writer)
    assert redirected_to(get(signed, "/campaigns/return")) == "/i/reviewed#sign"
    {:ok, view, _} = live(signed, "/i/reviewed")
    assert has_element?(view, "#signature_is_anonymous[checked]")

    render_submit(view, "sign", %{
      "signature" => %{"comment" => "ignore me", "display_name" => "secret"}
    })

    assert [%{is_anonymous: true, display_name: nil, comment: nil}] =
             Campaigns.list_signatures_for_initiative(row.id)

    assert has_element?(view, "#withdraw")
    starts = Beta.totals()
    assert html_response(get(signed, "/campaigns/new"), 200)

    assert redirected_to(
             post(signed, "/campaigns/drafts", %{
               owner: to_string(user.id),
               draft: %{title: "Mine"}
             })
           )

    assert Beta.totals().starts == starts.starts + 1
    assert Beta.totals().first_saves == starts.first_saves + 1
    [draft] = Drafts.list(user.id)
    Req.Test.stub(__MODULE__, fn conn -> send_resp(conn, 404, "") end)
    path = "/campaigns/drafts/" <> draft.slug
    assert response(get(signed, path), 404)

    assert response(
             put(signed, path, %{owner: to_string(user.id), draft: %{title: "Changed"}}),
             403
           )

    assert response(delete(signed, path, %{owner: to_string(user.id)}), 403)
    assert Drafts.get(user.id, draft.slug).title == "Mine"
    render_click(view, "withdraw")
    assert has_element?(view, "a#join")
    assert Campaigns.get_signature_count(row.id) == 1
  end

  test "a public edit refreshes the open campaign in place", %{conn: conn, campaign: row} do
    {:ok, view, _} = live(conn, "/i/reviewed")
    {:ok, _} = Campaigns.update_initiative(row, %{tagline: "Revised request"})
    assert has_element?(view, ".poster p", "Revised request")
  end

  test "unpublishing closes active views and hides direct routes", %{conn: conn, campaign: row} do
    {:ok, view, _} = live(conn, "/i/reviewed")
    {:ok, _} = Campaigns.update_initiative(row, %{status: "paused"})
    assert_redirect(view, "/campaigns")
    assert response(get(conn, "/i/reviewed"), 404)
  end

  test "disabled beta hides the list, editor and public entry", %{conn: conn} do
    Application.put_env(:apology, :campaigns_enabled, false)

    for path <- ["/i/reviewed", "/campaigns", "/campaigns/new", "/write/auth?intent=campaign"] do
      assert response(get(conn, path), 404)
    end

    assert Campaigns.list_public_initiatives() == []
  end
end
