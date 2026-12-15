defmodule ApologyWeb.CampaignHTML do
  use ApologyWeb, :html
  embed_templates "campaign_html/*"

  defp masthead(assigns) do
    ~H"""
    <header class="campaign-head">
      <a class="word" href="/"><img src="/brand-assets/postscript.svg" alt="" />apolojee</a>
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
