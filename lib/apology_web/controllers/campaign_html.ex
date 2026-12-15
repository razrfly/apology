defmodule ApologyWeb.CampaignHTML do
  use ApologyWeb, :html
  embed_templates "campaign_html/*"

  def masthead(assigns) do
    ~H"""
    <header class="site-header campaign-head">
      <ApologyWeb.SiteHeader.logo />
      <a href="/campaigns">Campaigns</a>
      <a href="/campaigns/drafts">My drafts</a>
    </header>
    """
  end

  defp notice(assigns) do
    ~H"""
    <p class="notice">
      Public campaigns are in beta. Your draft is private and won’t be published during the beta.
    </p>
    """
  end
end
