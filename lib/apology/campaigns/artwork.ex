defmodule Apology.Campaigns.Artwork do
  @moduledoc "Staff artwork for reviewed campaigns. Only the current public version can be read."
  import Ecto.Query
  alias Apology.{Campaigns, Repo}

  def poster(row) do
    case Repo.one(
           from a in "campaign_artwork",
             where: a.initiative_id == ^row.id,
             select: map(a, [:version, :alt, :credit])
         ) do
      nil ->
        if row.image_url == "/brand-assets/campaign/claw.svg",
          do: %{version: "claw", src: row.image_url, small: nil, alt: "", credit: nil}

      art ->
        path = "/i/#{row.slug}/art/#{art.version}/"

        %{
          version: art.version,
          src: path <> "large",
          small: path <> "small",
          alt: art.alt,
          credit: art.credit
        }
    end
  end

  def read("draft-" <> _, _, _), do: nil

  def read(slug, version, size) when size in [:small, :large] do
    Repo.one(
      from i in Campaigns.public_query(),
        join: a in "campaign_artwork",
        on: a.initiative_id == i.id,
        where: i.slug == ^slug and a.version == ^version,
        select: field(a, ^size)
    )
  end
end
