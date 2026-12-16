defmodule Apology.Campaigns do
  @moduledoc """
  The Campaigns context - initiatives, targets, grievances, and signatures.
  """
  import Ecto.Query

  alias Apology.Repo
  alias Apology.Campaigns.{Initiative, Target, Grievance, Signature, InitiativeTarget}

  # Initiatives

  def list_public_initiatives do
    public_query() |> order_by(desc: :inserted_at) |> Repo.all()
  end

  def enabled?, do: Application.get_env(:apology, :campaigns_enabled, false)

  def public_query do
    from i in Initiative,
      where:
        ^enabled?() and not like(i.slug, "draft-%") and i.status == "active" and
          i.visibility == "public" and i.demand_type == "public_apology"
  end

  def published?("draft-" <> _), do: false

  def published?(slug) do
    Repo.exists?(from i in public_query(), where: i.slug == ^slug)
  end

  def get_initiative!(id), do: Repo.get!(public_query(), id)

  def get_initiative_by_slug!(slug) do
    public_query()
    |> Repo.get_by!(slug: slug)
    |> Repo.preload([:targets, :grievances])
  end

  def get_initiative_by_slug(slug) do
    case Repo.get_by(public_query(), [slug: slug], log: false) do
      nil -> {:error, :not_found}
      initiative -> {:ok, Repo.preload(initiative, [:targets, :grievances])}
    end
  end

  def create_initiative(attrs \\ %{}) do
    %Initiative{}
    |> Initiative.changeset(attrs)
    |> Repo.insert()
  end

  def update_initiative(%Initiative{} = initiative, attrs) do
    initiative
    |> Initiative.changeset(attrs)
    |> Repo.update()
    |> tap(fn
      {:ok, updated} ->
        Phoenix.PubSub.broadcast(Apology.PubSub, "initiative:#{updated.id}", :campaign_changed)

      _ ->
        :ok
    end)
  end

  def get_signature_count(initiative_id) do
    Signature
    |> where([s], s.initiative_id == ^initiative_id)
    |> Repo.aggregate(:count)
  end

  # Targets

  def list_targets do
    Repo.all(Target)
  end

  def get_target!(id), do: Repo.get!(Target, id)

  def get_target_by_slug!(slug), do: Repo.get_by!(Target, slug: slug)

  def create_target(attrs \\ %{}) do
    %Target{}
    |> Target.changeset(attrs)
    |> Repo.insert()
  end

  def update_target(%Target{} = target, attrs) do
    target
    |> Target.changeset(attrs)
    |> Repo.update()
  end

  # Grievances

  def list_grievances_for_initiative(initiative_id) do
    Grievance
    |> where([g], g.initiative_id == ^initiative_id)
    |> preload(:target)
    |> Repo.all()
  end

  def create_grievance(attrs \\ %{}) do
    %Grievance{}
    |> Grievance.changeset(attrs)
    |> Repo.insert()
  end

  # Signatures

  def list_signatures_for_initiative(initiative_id, opts \\ []) do
    limit = Keyword.get(opts, :limit, 50)

    public_signatures(initiative_id)
    |> order_by([s], desc: s.inserted_at, desc: s.id)
    |> limit(^limit)
    |> select([s], %{display_name: s.display_name, report_ref: s.report_ref})
    |> Repo.all(log: false)
  end

  defp public_signatures(id) do
    from s in Signature,
      where:
        s.initiative_id == ^id and s.is_anonymous == false and
          is_nil(s.name_hidden_at) and not is_nil(s.display_name) and not is_nil(s.user_id)
  end

  def supporter_counts(id) do
    visible = public_signatures(id) |> select([s], s.id)

    Repo.one(
      from s in Signature,
        where: s.initiative_id == ^id,
        select: {count(s.id), count(s.id) - filter(count(s.id), s.id in subquery(visible))}
    )
  end

  def signature_for(_id, nil), do: nil

  def signature_for(id, user_id) do
    Repo.get_by(Signature, [initiative_id: id, user_id: user_id], log: false)
  end

  # Initiative Targets

  def add_target_to_initiative(initiative_id, target_id, position \\ 0) do
    %InitiativeTarget{}
    |> InitiativeTarget.changeset(%{
      initiative_id: initiative_id,
      target_id: target_id,
      position: position
    })
    |> Repo.insert()
  end
end
