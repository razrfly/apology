defmodule ScreenLab.Artwork do
  @moduledoc "Operator-only import. No web write endpoint or private storage access."
  import Ecto.Query
  alias Apology.{Campaigns, Repo}
  alias Vix.Vips.Operation

  def replace(slug, file, %{rights: true, credit: credit, alt: alt})
      when is_binary(credit) and is_binary(alt) do
    with true <- String.length(String.trim(credit)) in 1..120 and String.length(alt) <= 240,
         {:ok, image} <- Apology.Photos.Processor.decode(file),
         {:ok, large} <- encode(image, 1200),
         {:ok, small} <- encode(image, 480) do
      write(slug, %{
        version: Ecto.UUID.generate(),
        credit: String.trim(credit),
        alt: alt,
        rights_confirmed_at: DateTime.utc_now() |> DateTime.truncate(:second),
        large: large,
        small: small
      })
    else
      _ -> {:error, :invalid_artwork}
    end
  rescue
    _ -> {:error, :import_failed}
  end

  def replace(_, _, _), do: {:error, :permission_required}
  def remove(slug), do: write(slug, nil)

  defp encode(image, edge) do
    with {:ok, small} <-
           Operation.thumbnail_image(image, edge, height: edge, size: :VIPS_SIZE_DOWN),
         {:ok, bytes} when byte_size(bytes) <= 1_000_000 <-
           Operation.webpsave_buffer(small, Q: 86, keep: []) do
      {:ok, bytes}
    else
      _ -> :invalid
    end
  end

  defp write(slug, attrs) do
    result =
      Repo.transaction(fn ->
        row =
          Repo.one(from i in Campaigns.public_query(), where: i.slug == ^slug, lock: "FOR UPDATE") ||
            Repo.rollback(:closed)

        Repo.delete_all(from a in "campaign_artwork", where: a.initiative_id == ^row.id)

        if attrs,
          do: Repo.insert_all("campaign_artwork", [Map.put(attrs, :initiative_id, row.id)])

        row.id
      end)

    with {:ok, id} <- result do
      Phoenix.PubSub.broadcast(Apology.PubSub, "initiative:#{id}", :campaign_changed)
    end
  end
end
