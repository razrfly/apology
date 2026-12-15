defmodule ApologyWeb.CampaignSession do
  @moduledoc "Use the existing verified writer session. Only the isolated lab can use demo identities."
  @lab_build Mix.env() in [:dev, :test]
  def lab?,
    do:
      @lab_build and Application.get_env(:apology, :campaign_lab, false) and
        not Application.get_env(:apology, :campaign_clerk, false)

  def identity(%{"writer" => %{} = writer}), do: {:clerk, writer}

  def identity(%{"campaign_ticket" => ticket}) when is_binary(ticket),
    do: if(lab?(), do: {:demo, ticket})

  def identity(_), do: nil

  def user({:clerk, writer}), do: Apology.Clerk.current(writer)

  def user({:demo, ticket}) do
    if key = lab?() && ApologyWeb.CampaignLabSessions.active_key(ticket) do
      Apology.Accounts.get_user_by_clerk_id("lab-" <> key)
    end
  end

  def user(_), do: nil

  def subscribe({:clerk, %{sid: sid}}),
    do: Phoenix.PubSub.subscribe(Apology.PubSub, "campaign-session:#{sid}")

  def subscribe({:demo, ticket}) do
    if key = ApologyWeb.CampaignLabSessions.active_key(ticket) do
      Phoenix.PubSub.subscribe(Apology.PubSub, "lab:#{key}")
    end
  end

  def subscribe(nil), do: :ok
end
