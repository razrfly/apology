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
    refute has_element?(view, "#signature_is_anonymous[checked]")
    assert has_element?(view, "#signature_display_name")

    render_submit(view, "sign", %{
      "signature" => %{"comment" => "ignore me", "display_name" => "secret"}
    })

    assert %{is_anonymous: true, display_name: nil, comment: nil} =
             Campaigns.signature_for(row.id, user.id)

    assert [] == Campaigns.list_signatures_for_initiative(row.id)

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

  test "draft access stays out of logs, caches and metadata across account switches", %{
    conn: conn,
    user: user,
    writer: writer
  } do
    import ExUnit.CaptureLog
    canary = "Private body " <> Ecto.UUID.generate()
    {:ok, draft} = Drafts.create(user.id, %{"title" => canary})
    path = "/campaigns/drafts/" <> draft.slug
    owner = init_test_session(conn, writer: writer)
    previous = Logger.level()
    on_exit(fn -> Logger.configure(level: previous) end)
    Logger.configure(level: :debug)

    logs =
      capture_log([level: :debug], fn ->
        page = get(owner, path)
        assert ["private, no-store"] == get_resp_header(page, "cache-control")
        assert ["strict-origin"] == get_resp_header(page, "referrer-policy")
        assert ["noindex"] == get_resp_header(page, "x-robots-tag")
        doc = page |> html_response(200) |> LazyHTML.from_document()
        assert LazyHTML.query(doc, "meta[property^='og:'], #share, #sign") |> Enum.empty?()
        refute LazyHTML.query(doc, "title") |> LazyHTML.text() |> String.contains?(canary)

        assert redirected_to(
                 put(owner, path, %{owner: to_string(user.id), draft: %{title: canary}})
               )

        assert response(get(owner, "/i/" <> draft.slug), 404)
      end)

    Logger.configure(level: previous)
    refute logs =~ writer.sid
    refute logs =~ writer.sub
    refute logs =~ canary
    refute logs =~ draft.slug

    {:ok, second} = Accounts.create_user(%{clerk_id: "second", email: "second@example.invalid"})

    Req.Test.stub(__MODULE__, fn conn ->
      Req.Test.json(conn, %{id: "other", user_id: "second", status: "active"})
    end)

    switched = init_test_session(conn, writer: %{sid: "other", sub: "second", id: second.id})
    assert response(get(switched, path), 404)

    assert response(
             put(switched, path, %{owner: to_string(user.id), draft: %{title: "stale"}}),
             403
           )

    assert response(delete(switched, path, %{owner: to_string(second.id)}), 404)
    assert Drafts.get(user.id, draft.slug).title == canary
  end

  test "disabling the beta closes connected pages and prevents further writes", %{
    conn: conn,
    campaign: row,
    user: user
  } do
    {:ok, view, _} = live(conn, "/i/reviewed")
    Application.put_env(:apology, :campaigns_enabled, false)
    send(view.pid, :check_publication)
    assert_redirect(view, "/campaigns")
    assert {:error, :closed} = Campaigns.Support.sign(row.id, user, %{})
    assert {:error, :closed} = Campaigns.Support.withdraw(row.id, user)
    assert Campaigns.get_signature_count(row.id) == 0
    assert response(post(conn, "/campaigns/drafts", %{draft: %{title: "closed"}}), 404)
  end

  test "disabled beta hides the list, editor and public entry", %{conn: conn} do
    Application.put_env(:apology, :campaigns_enabled, false)

    for path <- ["/i/reviewed", "/campaigns", "/campaigns/new", "/write/auth?intent=campaign"] do
      assert response(get(conn, path), 404)
    end

    assert Campaigns.list_public_initiatives() == []
  end
end
