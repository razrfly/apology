defmodule Apology.DispatchWorker do
  use GenServer
  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  def init(nil) do
    if Apology.Delivery.enabled?(), do: Process.send_after(self(), :tick, 1000)
    {:ok, nil}
  end

  def handle_info(:tick, nil) do
    Apology.Delivery.dispatch()
    Apology.ReplyNotice.dispatch()
    Process.send_after(self(), :tick, 1000)
    {:noreply, nil}
  end
end
