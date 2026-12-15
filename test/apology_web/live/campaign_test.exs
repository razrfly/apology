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
    assert {:error, %Ecto.Changeset{}} = Support.sign(campaign.id, user, params)
    assert Campaigns.get_signature_count(campaign.id) == 1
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
