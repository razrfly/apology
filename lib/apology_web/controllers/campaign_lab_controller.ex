defmodule ApologyWeb.CampaignLabController do
  use ApologyWeb, :controller

  def login(conn, params) do
    destination =
      case params["to"] do
        "new" ->
          "/campaigns/new"

        "drafts" ->
          "/campaigns/drafts"

        _ ->
          slug = params["slug"] || "anthropic"

          if is_binary(slug) and Apology.Campaigns.published?(slug),
            do: "/i/" <> URI.encode_www_form(slug) <> "#sign",
            else: "/campaigns"
      end

    {ticket, key} =
      ApologyWeb.CampaignLabSessions.rotate(get_session(conn, :campaign_ticket), :signed_in)

    {:ok, _} =
      Apology.Accounts.find_or_create_user_by_clerk_id("lab-" <> key, %{
        email: key <> "@example.invalid"
      })

    conn
    |> put_session(:campaign_ticket, ticket)
    |> redirect(to: destination)
  end

  def logout(conn, _) do
    {ticket, key} =
      ApologyWeb.CampaignLabSessions.rotate(get_session(conn, :campaign_ticket), :signed_out)

    Phoenix.PubSub.broadcast(Apology.PubSub, "lab:#{key}", :signed_out)

    conn
    |> put_session(:campaign_ticket, ticket)
    |> put_flash(:demo_logout, "signed out")
    |> redirect(to: "/campaigns")
  end
end
