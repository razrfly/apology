defmodule Apology.Photos do
  @moduledoc "Stages private JPEGs outside the send transaction and expires them independently."
  use Ecto.Schema
  import Ecto.Query
  require Logger
  alias Apology.{Delivery, Draft, Private, Repo}
  alias Apology.Private.{Exchange, Participant}
  alias Apology.Photos.{Processor, R2}
  @queue "pending_photo_deletions"
  @primary_key {:id, :binary_id, autogenerate: true}
  schema "private_photos" do
    field :exchange_id, :binary_id
    field :position, :integer
    field :object_key, :string, redact: true
    field :width, :integer
    field :height, :integer
    field :bytes, :integer
  end

  defp store, do: Application.get_env(:apology, :photo_store, R2)

  def enabled?,
    do: Application.fetch_env!(:apology, :photos)[:enabled] == true and store().configured?()

  def confirm(owner, id, revision, files) when is_list(files) and length(files) in 1..3 do
    with true <- enabled?() and Delivery.enabled?(),
         {:ok, uuid} <- Ecto.UUID.cast(id),
         %Draft{} = draft <- Repo.get_by(Draft, [id: uuid, user_id: owner], log: false) do
      cond do
        draft.revision != revision -> {:error, :changed}
        draft.exchange_id -> {:ok, Delivery.receipt(draft)}
        true -> upload(owner, uuid, revision, files)
      end
    else
      false -> {:error, :not_configured}
      _ -> {:error, :missing}
    end
  end

  def confirm(_, _, _, _), do: {:error, :invalid_photo}

  defp upload(owner, id, revision, files) do
    keys = Enum.map(files, fn _ -> "photos/" <> Ecto.UUID.generate() <> ".jpg" end)
    # Reserve cleanup before any PUT. Even a process crash leaves a durable job.
    due = DateTime.add(DateTime.utc_now(), 1, :hour)
    Repo.insert_all(@queue, Enum.map(keys, &%{object_key: &1, next_attempt_at: due}), log: false)

    try do
      photos =
        Enum.zip(files, keys)
        |> Enum.with_index(1)
        |> Enum.reduce_while([], fn {{file, key}, position}, acc ->
          with {:ok, meta, body} <- decode(file),
               :ok <- store().put(key, body) do
            {:cont,
             [struct!(__MODULE__, Map.merge(meta, %{position: position, object_key: key})) | acc]}
          else
            {:error, :invalid_photo} -> {:halt, {:error, {:invalid_photo, position}}}
            error -> {:halt, error}
          end
        end)

      case photos do
        {:error, _} = error -> error
        staged -> Delivery.confirm(owner, id, revision, staged)
      end
    after
      # Winners consume these rows atomically. Failed and losing attempts only
      # clean up their own random keys, including PUTs with uncertain outcomes.
      {count, _} =
        Repo.update_all(
          from(q in @queue, where: q.object_key in ^keys),
          [set: [next_attempt_at: DateTime.utc_now()]],
          log: false
        )

      if count > 0, do: drain(keys)
    end
  end

  defp decode(file) do
    task = Task.Supervisor.async_nolink(Apology.PhotoTasks, Processor, :process, [file])

    Processor.await(task, 15_000)
  rescue
    error in RuntimeError ->
      case error.message do
        "reached the maximum number of tasks for this task supervisor" <> _ -> {:error, :limited}
        _ -> reraise error, __STACKTRACE__
      end
  end

  def attach(_, []), do: :ok

  def attach(exchange, photos) do
    keys = Enum.map(photos, & &1.object_key)

    {count, _} =
      Repo.delete_all(
        from(q in @queue,
          where: q.object_key in ^keys and q.next_attempt_at > ^DateTime.utc_now()
        ),
        log: false
      )

    if count != length(keys), do: Repo.rollback(:storage)

    Repo.update!(
      Ecto.Changeset.change(exchange,
        photos_expire_at: DateTime.add(exchange.created_at, 7, :day)
      ),
      log: false
    )

    for photo <- photos, do: Repo.insert!(%{photo | exchange_id: exchange.id}, log: false)
    :ok
  end

  def available_at?(deadline, instant), do: DateTime.after?(deadline, instant)

  def visible(%{photos_expire_at: nil}), do: nil

  def visible(exchange) do
    if enabled?() do
      if available_at?(exchange.photos_expire_at, DateTime.utc_now()) do
        Repo.all(
          from(p in __MODULE__,
            where: p.exchange_id == ^exchange.id,
            order_by: p.position,
            select: %{id: p.id, position: p.position}
          ),
          log: false
        )
      else
        :expired
      end
    end
  end

  def fetch(id, position, auth) do
    with true <- enabled?(),
         {:ok, uuid} <- Ecto.UUID.cast(id),
         {:ok, photo} <- authorized(uuid, position, auth),
         {:ok, bytes} <- store().get(photo.object_key),
         true <- byte_size(bytes) == photo.bytes,
         {:ok, ^photo} <- authorized(uuid, position, auth) do
      {:ok, bytes}
    else
      _ -> :missing
    end
  end

  defp authorized(id, position, auth) do
    credential =
      case auth do
        {:user, owner} ->
          {:account, owner,
           if(Participant.owner(id, "sender") == owner, do: "sent", else: "received")}

        token ->
          token
      end

    with {:ok, {%{photos_expire_at: %DateTime{} = expiry}, _}} <- Private.fetch(id, credential),
         true <- available_at?(expiry, DateTime.utc_now()),
         %__MODULE__{} = photo <-
           Repo.get_by(__MODULE__, [exchange_id: id, position: position], log: false) do
      {:ok, photo}
    end
  end

  def takedown(reference) do
    with {:ok, id} <- Ecto.UUID.cast(reference),
         {1, _} <- Repo.delete_all(from(p in __MODULE__, where: p.id == ^id), log: false) do
      drain()
      :ok
    else
      _ -> :missing
    end
  end

  def sweep do
    expired = from e in Exchange, where: e.photos_expire_at <= ^DateTime.utc_now(), select: e.id
    Repo.delete_all(from(p in __MODULE__, where: p.exchange_id in subquery(expired)), log: false)
    drain()
  end

  def drain(keys \\ nil) do
    due =
      from q in @queue,
        where: q.next_attempt_at <= ^DateTime.utc_now(),
        order_by: q.next_attempt_at,
        limit: 100,
        select: {q.object_key, q.attempts}

    query = if keys, do: from(q in due, where: q.object_key in ^keys), else: due

    for {key, attempts} <- Repo.all(query, log: false) do
      row = from q in @queue, where: q.object_key == ^key and q.attempts == ^attempts

      case store().delete(key) do
        :ok ->
          Repo.delete_all(row, log: false)

        _ ->
          Logger.warning("Private photo deletion pending retry")

          retry_at =
            DateTime.add(DateTime.utc_now(), min(24, Integer.pow(2, min(attempts, 5))), :hour)

          Repo.update_all(row, [inc: [attempts: 1], set: [next_attempt_at: retry_at]], log: false)
      end
    end

    :ok
  end
end
