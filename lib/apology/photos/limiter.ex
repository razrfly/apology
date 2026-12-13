defmodule Apology.Photos.Limiter do
  @moduledoc "Per-instance admission limits before reading multipart requests."
  use GenServer
  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)
  def allow?(owner, ip, size), do: GenServer.call(__MODULE__, {owner, ip, size})

  @impl true
  def init(_), do: {:ok, {nil, %{}}}

  @impl true
  def handle_call(request, _, state) do
    minute = Integer.floor_div(System.monotonic_time(:second), 60)
    {allowed, state} = admit(request, minute, state)
    {:reply, allowed, state}
  end

  @doc false
  def admit({owner, ip, size}, minute, {previous, counts}) do
    usage = if previous == minute, do: counts, else: %{}
    keys = [{:writer, owner}, {:ip, ip}]

    allowed =
      Enum.all?(keys, fn key ->
        {n, bytes} = Map.get(usage, key, {0, 0})

        {max_count, max_bytes} =
          if elem(key, 0) == :writer, do: {8, 96_000_000}, else: {60, 640_000_000}

        n < max_count and bytes + size <= max_bytes
      end)

    updated =
      if allowed do
        Enum.reduce(keys, usage, fn key, acc ->
          Map.update(acc, key, {1, size}, fn {n, bytes} -> {n + 1, bytes + size} end)
        end)
      else
        usage
      end

    {allowed, {minute, updated}}
  end
end
