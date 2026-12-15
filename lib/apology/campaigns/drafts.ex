defmodule Apology.Campaigns.Drafts do
  @moduledoc "Owner-scoped beta drafts. No target, public slug or publication writes."
  import Ecto.Query
  import Ecto.Changeset, except: [change: 1, change: 2]
  alias Apology.Campaigns.{Initiative, Beta}
  alias Apology.Repo

  defp owned(owner) when is_integer(owner) do
    from i in Initiative,
      where:
        i.created_by_id == ^owner and i.status == "draft" and i.visibility == "private" and
          i.demand_type == "public_apology" and like(i.slug, "draft-%")
  end

  def list(owner) do
    Repo.all(
      from(i in owned(owner),
        order_by: [desc: i.updated_at, desc: i.id],
        select: %{title: i.title, slug: i.slug, updated_at: i.updated_at}
      ),
      log: false
    )
  end

  def get(owner, slug), do: Repo.get_by(owned(owner), [slug: slug], log: false)

  def change(draft, params \\ %{}) do
    draft
    |> cast(params, [:title, :tagline, :description, :demand_summary])
    |> validate_required([:title])
    |> validate_length(:title, max: 160, count: :codepoints)
    |> validate_length(:tagline, max: 160, count: :codepoints)
    |> validate_length(:description, max: 10000, count: :codepoints)
    |> validate_length(:demand_summary, max: 2000, count: :codepoints)
  end

  def create(owner, params) when is_integer(owner) do
    %Initiative{
      created_by_id: owner,
      status: "draft",
      visibility: "private",
      slug: "draft-" <> Ecto.UUID.generate()
    }
    |> change(params)
    |> Repo.insert(log: false)
    |> tap(fn
      {:ok, _} -> Beta.record(:first_saves)
      _ -> :ok
    end)
  end

  def update(owner, slug, params),
    do: mutate(owner, slug, &Repo.update(change(&1, params), log: false))

  def delete(owner, slug), do: mutate(owner, slug, &Repo.delete(&1, log: false))

  defp mutate(owner, slug, action) do
    Repo.transaction(
      fn ->
        case Repo.one(from(i in owned(owner), where: i.slug == ^slug, lock: "FOR UPDATE"),
               log: false
             ) do
          nil ->
            Repo.rollback(:missing)

          draft ->
            case action.(draft) do
              {:ok, result} -> result
              {:error, changeset} -> Repo.rollback(changeset)
            end
        end
      end,
      log: false
    )
  end
end
