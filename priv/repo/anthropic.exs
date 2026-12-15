alias Apology.{Accounts, Campaigns, Repo}
alias Apology.Campaigns.Initiative

unless Mix.env() == :dev and Repo.config()[:database] == "apology_campaign_lab" do
  raise "Use CAMPAIGN_LAB=1 mix run priv/repo/anthropic.exs with the isolated development database"
end

{:ok, _} =
  Repo.transaction(fn ->
    unless Repo.get_by(Initiative, slug: "anthropic") do
      {:ok, organizer} =
        Accounts.create_user(%{
          clerk_id: "lab-organizer",
          email: "organizer@example.invalid",
          display_name: "The undersigned"
        })

      campaign =
        Repo.insert!(%Initiative{
          slug: "anthropic",
          status: "active",
          visibility: "public",
          created_by_id: organizer.id,
          signature_goal: 10,
          title: "Dear Dario, please don’t end the world.",
          tagline:
            "And while we’re here, how about an apology for taking that risk on our behalf?",
          image_url: "/brand-assets/campaign/claw.svg",
          description: """
          We read your prospectus. Most of us were never going to buy the stock. We were a little surprised to find ourselves in the risk factors.

          You warn that without adequate safeguards, advanced AI could pose “catastrophic or existential risks to humanity”.

          That’s us. We’re humanity.

          You describe systems acting without instructions and the possibility that AI could speed up research faster than people can keep up. Dario, in your own essay you worry about people losing jobs and economic power ending up in very few hands.

          We know you test your models and publish risk reports. We also know you think these outcomes are avoidable. Good. So do we.
          """,
          demand_summary: """
          Apologize publicly for asking people who never got a vote to bear these risks. Tell us which decisions you’d make differently.
          Tell us what would stop a release. Publish the test results that would trigger a pause and name who can call it.
          Actually pause when you can’t show the risks are under control, even if a competitor ships first.
          """
        })

      sources = [
        {"Anthropic", "Anthropic’s IPO prospectus",
         "Risk Factors, pp. 30–123. Search for “existential risks” for the passage quoted above.",
         "https://www.sec.gov/Archives/edgar/data/2130357/000162828026074944/anthropicpbc-424b4.htm"},
        {"Dario Amodei", "The Adolescence of Technology",
         "In section four, Amodei discusses jobs, wealth and ways to reduce economic disruption.",
         "https://darioamodei.com/essay/the-adolescence-of-technology"}
      ]

      for {{name, summary, description, url}, position} <- Enum.with_index(sources) do
        {:ok, target} = Campaigns.create_target(%{name: name})
        {:ok, _} = Campaigns.add_target_to_initiative(campaign.id, target.id, position)

        {:ok, _} =
          Campaigns.create_grievance(%{
            initiative_id: campaign.id,
            target_id: target.id,
            summary: summary,
            description: description,
            evidence_url: url
          })
      end

      for name <- ["Sam R.", "Alex M."] do
        {:ok, user} =
          Accounts.create_user(%{
            clerk_id: "lab-" <> name,
            email: String.first(name) <> "@example.invalid",
            display_name: name
          })

        {:ok, _} =
          Campaigns.Support.sign(campaign.id, user, %{
            "is_anonymous" => "false",
            "display_name" => name
          })
      end
    end
  end)

IO.puts("Local campaign ready at /i/anthropic")
