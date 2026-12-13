defmodule Apology.Private.Expiry do
  use GenServer
  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  def init(nil) do
    Process.send_after(self(), :purge, :timer.minutes(1))
    Process.send_after(self(), :drain_photos, :timer.minutes(2))
    {:ok, nil}
  end

  def handle_info(:drain_photos, nil) do
    Apology.Photos.drain()
    Process.send_after(self(), :drain_photos, :timer.minutes(1))
    {:noreply, nil}
  end

  def handle_info(:purge, nil) do
    Apology.Private.purge_expired()
    Apology.StoryAvatar.sweep()
    Apology.Photos.sweep()
    Process.send_after(self(), :purge, :timer.hours(1))
    {:noreply, nil}
  end
end
