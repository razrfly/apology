defmodule ApologyWeb.CampaignLabSessions do
  @moduledoc "Single-use browser tickets for the isolated demo. Never started in production."
  use Agent

  def start_link(_), do: Agent.start_link(fn -> %{} end, name: __MODULE__)

  def rotate(previous, state) do
    ticket = Ecto.UUID.generate()

    Agent.get_and_update(__MODULE__, fn sessions ->
      {prior, rest} = Map.pop(sessions, previous)

      key =
        case prior do
          {key, _} -> key
          nil -> Ecto.UUID.generate()
        end

      {{ticket, key}, Map.put(rest, ticket, {key, state})}
    end)
  end

  def active_key(ticket) do
    case Agent.get(__MODULE__, &Map.get(&1, ticket)) do
      {key, :signed_in} -> key
      _ -> nil
    end
  end
end
