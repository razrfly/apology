defmodule Apology.Private.Expiry do
  use GenServer
  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  def init(nil) do
    Process.send_after(self(), :purge, :timer.hours(1))
    {:ok, nil}
  end

  def handle_info(:purge, nil) do
    Apology.Private.purge_expired()
    Process.send_after(self(), :purge, :timer.hours(1))
    {:noreply, nil}
  end
end
