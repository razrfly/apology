defmodule Apology.PhotoStore do
  use Agent
  def start_link(_), do: Agent.start_link(fn -> %{} end, name: __MODULE__)
  def configured?, do: true
  def objects, do: Agent.get(__MODULE__, &Map.drop(&1, [:fail]))
  def fail(action), do: Agent.update(__MODULE__, &Map.put(&1, :fail, action))
  def get(key), do: Map.fetch(objects(), key)
  def put(key, bytes), do: change(:put, &Map.put(&1, key, bytes))
  def delete(key), do: change(:delete, &Map.delete(&1, key))

  defp change(action, fun) do
    Agent.get_and_update(__MODULE__, fn state ->
      if state[:fail] == action or
           (action == :put and state[:fail] == :second and map_size(state) == 2),
         do: {{:error, :storage}, state},
         else: {:ok, fun.(state)}
    end)
  end

  def enable(origin) do
    old = Application.fetch_env!(:apology, :photos)
    Application.put_env(:apology, :photos, enabled: true, origin: origin)
    Application.put_env(:apology, :photo_store, __MODULE__)

    ExUnit.Callbacks.on_exit(fn ->
      Application.put_env(:apology, :photos, old)
      Application.delete_env(:apology, :photo_store)
    end)
  end
end
