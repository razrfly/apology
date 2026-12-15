alias Apology.{Accounts, Campaigns, Repo}
alias Apology.Campaigns.Initiative

unless Mix.env() == :dev and Repo.config()[:database] == "apology_campaign_lab" do
  raise "Use CAMPAIGN_LAB=1 mix run priv/repo/anthropic.exs with the isolated development database"
end

{:ok, _} =
  Repo.transaction(fn ->
    unless Repo.get_by(Initiative, slug: "anthropic") do
      campaign = ScreenLab.Dario.seed()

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
