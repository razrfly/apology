defmodule Apology.Campaigns.Beta do
  @moduledoc "Per-instance draft rate limit and aggregate experiment totals since startup."
  use GenServer

  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)
  def allow?(owner), do: GenServer.call(__MODULE__, {:limit, owner})
  def record(event) when event in [:starts, :first_saves], do: GenServer.cast(__MODULE__, event)
  def totals, do: GenServer.call(__MODULE__, :totals)

  @impl true
  def init(_), do: {:ok, {nil, %{}, %{starts: 0, first_saves: 0}}}

  @impl true
  def handle_cast(event, {minute, counts, totals}) do
    {:noreply, {minute, counts, Map.update!(totals, event, &(&1 + 1))}}
  end

  @impl true
  def handle_call(:totals, _, {_, _, totals} = state), do: {:reply, totals, state}

  def handle_call({:limit, owner}, _, {previous, counts, totals}) do
    minute = Integer.floor_div(System.monotonic_time(:second), 60)
    usage = if minute == previous, do: counts, else: %{}
    n = Map.get(usage, owner, 0)
    {:reply, n < 20, {minute, Map.put(usage, owner, n + 1), totals}}
  end
end
