defmodule Apology.Campaigns.Initiative do
  @moduledoc """
  Initiative schema - campaigns demanding apologies.
  """
  use Ecto.Schema
  import Ecto.Changeset

  alias Apology.Campaigns.Initiative.Slug

  schema "initiatives" do
    field :title, :string
    field :slug, Slug.Type
    field :tagline, :string
    field :description, :string
    field :demand_summary, :string
    field :image_url, :string
    field :signature_goal, :integer, default: 10000
    field :status, :string, default: "draft"
    field :demand_type, :string, default: "public_apology"
    field :visibility, :string, default: "private"

    belongs_to :created_by, Apology.Accounts.User
    has_many :grievances, Apology.Campaigns.Grievance
    has_many :signatures, Apology.Campaigns.Signature

    many_to_many :targets, Apology.Campaigns.Target,
      join_through: Apology.Campaigns.InitiativeTarget

    timestamps(type: :utc_datetime)
  end

  @doc false
  # Staff edits must never regenerate a private draft slug from its title.
  def changeset(%__MODULE__{slug: "draft-" <> _} = initiative, _attrs) do
    initiative |> change() |> add_error(:slug, "private drafts cannot be promoted")
  end

  def changeset(initiative, attrs) do
    initiative
    |> cast(attrs, [
      :title,
      :tagline,
      :description,
      :demand_summary,
      :image_url,
      :signature_goal,
      :status,
      :demand_type,
      :visibility
    ])
    |> validate_required([:title])
    |> validate_inclusion(:status, ~w(draft active paused completed))
    |> validate_inclusion(:demand_type, ~w(public_apology private_apology))
    |> validate_inclusion(:visibility, ~w(public private unlisted))
    |> Slug.maybe_generate_slug()
    |> validate_format(:slug, ~r/^(?!draft-)/, message: "reserved for private drafts")
    |> Slug.unique_constraint()
  end
end
