defmodule ApologyWeb.CampaignTest do
  use ApologyWeb.ConnCase, async: true
  import Phoenix.LiveViewTest
  alias Apology.{Accounts, Campaigns, Repo}
  alias Apology.Campaigns.{Initiative, Support}

  setup do
    campaign =
      Repo.insert!(%Initiative{
        slug: "anthropic",
        status: "active",
        visibility: "public",
        title: "Test",
        description: "Letter",
        demand_summary: "Please reply."
      })

    {:ok, user} = Accounts.create_user(%{clerk_id: "lab-reader", email: "reader@example.invalid"})
    %{campaign: campaign, user: user}
  end

  test "demo login persists support across refresh and logout", %{conn: conn, campaign: campaign} do
    {:ok, guest, _} = live(conn, "/i/anthropic")
    assert has_element?(guest, "#login")
    render_click(guest, "sign", %{"signature" => %{"display_name" => "Forged"}})
    assert Campaigns.get_signature_count(campaign.id) == 0

    login = post(conn, "/i/anthropic/login")
    {:ok, signer, _} = live(recycle(login), "/i/anthropic")

    signer |> form("#signature", signature: %{is_anonymous: false}) |> render_change()

    signer
    |> form("#signature", signature: %{display_name: "Pat", is_anonymous: false})
    |> render_submit()

    assert has_element?(signer, "#signed", "You signed publicly as Pat")
    assert has_element?(signer, "#withdraw")
    assert has_element?(guest, "#supporters blockquote b", "Pat")

    {:ok, refreshed, _} = live(recycle(login), "/i/anthropic")
    assert has_element?(refreshed, "#signed")
    logout = post(recycle(login), "/i/anthropic/logout")
    assert has_element?(refreshed, "#login")
    render_click(refreshed, "withdraw")
    assert Campaigns.get_signature_count(campaign.id) == 1
    again = post(recycle(logout), "/i/anthropic/login")
    {:ok, returning, _} = live(recycle(again), "/i/anthropic")
    returning |> element("#withdraw") |> render_click()
    refute has_element?(guest, "#supporters blockquote")
    assert Campaigns.get_signature_count(campaign.id) == 0
  end

  test "anonymous support never stores the supplied name or trusts client identity", %{
    campaign: campaign,
    user: user
  } do
    params = %{
      "display_name" => "Private",
      "is_anonymous" => "true",
      "user_id" => 999,
      "verified" => true
    }

    assert {:ok, signature} = Support.sign(campaign.id, user, params)
    assert signature.user_id == user.id
    refute signature.display_name
    refute signature.verified

    assert {:ok, ^signature} =
             Support.sign(campaign.id, user, %{is_anonymous: false, display_name: "Retry"})

    assert Campaigns.get_signature_count(campaign.id) == 1
  end

  test "concurrent signatures count once even with different names", %{campaign: row, user: user} do
    results =
      ["June", "May"]
      |> Task.async_stream(fn name ->
        Support.sign(row.id, user, %{display_name: name, is_anonymous: false})
      end)
      |> Enum.to_list()

    assert [{:ok, {:ok, first}}, {:ok, {:ok, second}}] = results
    assert first.id == second.id
    assert first.display_name == second.display_name
    assert Campaigns.get_signature_count(row.id) == 1
  end

  test "public preview, staff hide, private aggregate and withdrawal update both views", %{
    conn: conn,
    campaign: row
  } do
    {:ok, guest, _} = live(conn, "/i/anthropic")
    {:ok, signer, _} = live(recycle(post(conn, "/i/anthropic/login")), "/i/anthropic")
    refute has_element?(signer, "#signature_is_anonymous[checked]")
    assert has_element?(signer, "#signature_display_name")
    fields = %{"signature" => %{"display_name" => "Taylor", "is_anonymous" => "false"}}
    render_change(signer, "validate", fields)
    assert has_element?(signer, "#submit-signature", "Sign publicly as Taylor")
    render_submit(signer, "sign", fields)
    [%{report_ref: ref}] = Campaigns.list_signatures_for_initiative(row.id)
    assert has_element?(guest, "#supporter-#{ref} a[href^='mailto:info@apolojee.com']")
    assert :ok = Support.hide_name(ref)
    assert has_element?(signer, "#signed", "Staff hid")
    refute has_element?(guest, "#supporters b")
    assert has_element?(guest, "#private-count[data-count='1']")
    assert {1, 1} == Campaigns.supporter_counts(row.id)
    render_click(signer, "withdraw")
    assert {0, 0} == Campaigns.supporter_counts(row.id)
    render_submit(signer, "sign", %{"signature" => %{"is_anonymous" => "true"}})
    assert has_element?(signer, "#signature_is_anonymous[checked]")
    assert has_element?(signer, "#signature [role=alert]", "30 seconds")
    refute has_element?(signer, "#signature_display_name")
  end

  test "private signatures and legacy null visibility cannot displace a public name", %{
    campaign: row,
    user: user
  } do
    alias Apology.Campaigns.Signature
    {:ok, _} = Support.sign(row.id, user, %{is_anonymous: false, display_name: "Older"})
    for _ <- 1..50, do: Repo.insert!(%Signature{initiative_id: row.id})
    {:ok, other} = Accounts.create_user(%{clerk_id: "legacy", email: "legacy@example.invalid"})

    legacy =
      Repo.insert!(%Signature{
        initiative_id: row.id,
        user_id: other.id,
        display_name: "Never shown"
      })

    Repo.update!(Ecto.Changeset.change(legacy, is_anonymous: nil))
    assert is_nil(Repo.reload!(legacy).is_anonymous)

    assert [%{display_name: "Older"}] = Campaigns.list_signatures_for_initiative(row.id)
    assert {52, 51} == Campaigns.supporter_counts(row.id)
  end

  test "successful signing limits re-signing, never withdrawal, and deletion removes the vote", %{
    campaign: row,
    user: user
  } do
    {:ok, _} = Support.sign(row.id, user, %{})
    assert {:ok, :removed} = Support.withdraw(row.id, user)
    assert {:ok, :removed} = Support.withdraw(row.id, user)
    assert {:error, :cooldown} = Support.sign(row.id, user, %{})

    Repo.update!(
      Ecto.Changeset.change(user,
        last_campaign_signature_at: DateTime.add(DateTime.utc_now(), -31)
      )
    )

    assert {:ok, _} = Support.sign(row.id, user, %{is_anonymous: false, display_name: "Public"})
    Repo.delete!(user)
    assert {0, 0} == Campaigns.supporter_counts(row.id)
    assert [] == Campaigns.list_signatures_for_initiative(row.id)
  end

  test "names block links, controls, phone numbers and invisible formatting", %{
    campaign: row,
    user: user
  } do
    for name <- [
          "\u3164",
          "\u115F",
          "\u1160",
          "\uFFA0",
          "Pat\u202E",
          "Pat\u200B",
          "Pat\n",
          "a.example",
          "https://example",
          "Call +1 234 567 8901"
        ] do
      assert {:error, %Ecto.Changeset{}} =
               Support.sign(row.id, user, %{is_anonymous: false, display_name: name})
    end

    assert {:ok, _} =
             Support.sign(row.id, user, %{is_anonymous: false, display_name: "Zoë O’Neill"})
  end

  test "invalid goals hide progress without hiding signatures", %{conn: conn, campaign: row} do
    {:ok, view, _} = live(conn, "/i/anthropic")

    for value <- [nil, 0, -1] do
      {:ok, _} = Campaigns.update_initiative(row, %{signature_goal: value})
      refute has_element?(view, "progress")
      assert has_element?(view, "#count", "0")
    end
  end

  test "rejects invalid names and closed campaigns", %{
    campaign: campaign,
    user: user
  } do
    assert {:error, _} =
             Support.sign(campaign.id, user, %{"display_name" => " ", "is_anonymous" => "false"})

    assert {:error, _} =
             Support.sign(campaign.id, user, %{
               "display_name" => "pat@example.org",
               "is_anonymous" => "false"
             })

    {:ok, _} = Campaigns.update_initiative(campaign, %{status: "paused"})
    assert {:error, :closed} = Support.sign(campaign.id, user, %{"display_name" => "Pat"})
    assert Campaigns.get_signature_count(campaign.id) == 0
  end

  test "brand preview matches the preserved file and never signs", %{
    conn: conn,
    campaign: campaign
  } do
    preview = get(conn, "/brand/mockups/anthropic") |> html_response(200)
    original = File.read!("docs/mockups/anthropic/index.html")
    assert preview == String.replace(original, "../../../priv/static/", "/")
    assert Campaigns.get_signature_count(campaign.id) == 0
  end
end
