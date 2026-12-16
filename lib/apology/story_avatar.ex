defmodule Apology.StoryAvatar do
  @moduledoc "Per-letter Reunion portraits. Only the authenticated participant's slot is writable."
  use Ecto.Schema
  import Ecto.Query, only: [from: 2]
  alias Apology.{Private, Repo}
  alias Apology.Private.Exchange
  alias Vix.Vips.{Image, Operation}

  @primary_key false
  schema "story_avatars" do
    field :exchange_id, :binary_id, primary_key: true
    field :role, :string, primary_key: true
    field :preset, :integer
    field :portrait, :binary, redact: true
    field :expires_at, :utc_datetime_usec
  end

  def accepted?(%{kind: "offer", response: %{"choice" => choice}}),
    do: choice in ["accept", "reciprocal"]

  def accepted?(%{kind: "request", response: %{"choice" => "reply"}}), do: true

  def accepted?(%{
        kind: "request",
        response: %{"choice" => "conditional"},
        answer: %{"choice" => "agree"}
      }),
      do: true

  def accepted?(_), do: false

  def request(id, credential, params) do
    Repo.transaction(fn ->
      Private.lock_exchange(id)

      with {:ok, {exchange, role}} <- Private.fetch(id, credential),
           true <- is_nil(exchange.revoked_at) and accepted?(exchange) do
        update(id, Atom.to_string(role), params)
        now = DateTime.utc_now()

        rows =
          Repo.all(from(a in __MODULE__, where: a.exchange_id == ^id and a.expires_at > ^now),
            log: false
          )

        Map.new(rows, fn a ->
          value =
            if a.portrait, do: %{photo: Base.encode64(a.portrait)}, else: %{preset: a.preset}

          {a.role, value}
        end)
      else
        _ -> Repo.rollback(:missing)
      end
    end)
  end

  defp update(_, _, %{"operation" => "read"}), do: :ok
  defp update(id, role, %{"operation" => "reset"}), do: remove(id, role)

  defp update(id, role, %{"operation" => "preset", "preset" => preset}) when preset in 0..3,
    do: save(id, role, preset, nil)

  defp update(id, role, %{"operation" => "photo", "approved" => true, "portrait" => data})
       when is_binary(data) and byte_size(data) <= 270_000 do
    case clean_photo(data) do
      {:ok, jpeg} -> save(id, role, nil, jpeg)
      _ -> Repo.rollback(:invalid)
    end
  end

  defp update(_, _, _), do: Repo.rollback(:invalid)

  # The client sends only a square crop. Decode and re-encode to discard all metadata.
  defp clean_photo(data) do
    with {:ok, <<255, 216, 255, _::binary>> = bytes} <- Base.decode64(data),
         {:ok, {image, _}} <- Operation.jpegload_buffer(bytes, fail_on: :VIPS_FAIL_ON_WARNING),
         true <- Image.width(image) == 480 and Image.height(image) == 480,
         {:ok, jpeg} when byte_size(jpeg) <= 200_000 <-
           Operation.jpegsave_buffer(image, Q: 90, keep: []) do
      {:ok, jpeg}
    else
      _ -> :invalid
    end
  rescue
    _ -> :invalid
  end

  defp save(id, role, preset, bytes) do
    avatar = %__MODULE__{
      exchange_id: id,
      role: role,
      preset: preset,
      portrait: bytes,
      expires_at: DateTime.add(DateTime.utc_now(), 7, :day)
    }

    Repo.insert!(avatar,
      conflict_target: [:exchange_id, :role],
      on_conflict: {:replace, [:preset, :portrait, :expires_at]},
      log: false
    )
  end

  def remove(id, role) do
    Repo.delete_all(from(a in __MODULE__, where: a.exchange_id == ^id and a.role == ^role),
      log: false
    )
  end

  def sweep do
    revoked = from(e in Exchange, where: not is_nil(e.revoked_at), select: e.id)

    Repo.delete_all(
      from(a in __MODULE__,
        where: a.expires_at <= ^DateTime.utc_now() or a.exchange_id in subquery(revoked)
      ),
      log: false
    )
  end
end
