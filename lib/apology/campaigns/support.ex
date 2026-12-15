defmodule Apology.Campaigns.Support do
  @moduledoc "Account-bound signing and withdrawal for active public requests."
  import Ecto.Query
  import Ecto.Changeset
  alias Apology.Accounts.User
  alias Apology.Campaigns.Signature
  alias Apology.Repo

  def subscribe(id), do: Phoenix.PubSub.subscribe(Apology.PubSub, "initiative:#{id}")

  def sign(id, %User{id: user_id}, params) when is_integer(user_id) do
    change_support(id, fn ->
      %Signature{initiative_id: id, user_id: user_id}
      |> cast(params, [:display_name, :is_anonymous])
      |> update_change(:display_name, &String.trim/1)
      |> validate_required([:is_anonymous])
      |> name()
      |> validate_length(:display_name, max: 48, count: :codepoints)
      |> validate_format(:display_name, ~r/^[^@\r\n]+$/u)
      |> unique_constraint(:user_id, name: :signatures_initiative_id_user_id_index)
      |> Repo.insert(log: false)
    end)
  end

  def withdraw(id, %User{id: user_id}) when is_integer(user_id) do
    change_support(id, fn ->
      Repo.delete_all(
        from s in Signature, where: s.initiative_id == ^id and s.user_id == ^user_id
      )

      {:ok, :removed}
    end)
  end

  defp name(changeset) do
    if get_field(changeset, :is_anonymous),
      do: put_change(changeset, :display_name, nil),
      else: validate_required(changeset, [:display_name])
  end

  defp change_support(id, action) do
    result =
      Repo.transaction(fn ->
        campaign =
          Repo.one(
            from i in Apology.Campaigns.public_query(), where: i.id == ^id, lock: "FOR SHARE"
          )

        case campaign do
          %{} ->
            case action.() do
              {:ok, value} -> value
              {:error, reason} -> Repo.rollback(reason)
            end

          _ ->
            Repo.rollback(:closed)
        end
      end)

    if match?({:ok, _}, result),
      do: Phoenix.PubSub.broadcast(Apology.PubSub, "initiative:#{id}", :support_changed)

    result
  end
end
