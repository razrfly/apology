defmodule Apology.Campaigns.Support do
  @moduledoc "Account-bound signing and withdrawal for active public requests."
  import Ecto.Query
  import Ecto.Changeset
  alias Apology.Accounts.User
  alias Apology.Campaigns
  alias Apology.Campaigns.Signature
  alias Apology.Repo

  def subscribe(id), do: Phoenix.PubSub.subscribe(Apology.PubSub, "initiative:#{id}")

  def sign(id, %User{id: user_id}, params) when is_integer(user_id) do
    change_support(id, fn ->
      # Serialize across campaigns. A retry returns the original visibility even during cooldown.
      user = Repo.one(from(u in User, where: u.id == ^user_id, lock: "FOR UPDATE"), log: false)

      cond do
        is_nil(user) -> {:error, :closed}
        existing = Campaigns.signature_for(id, user_id) -> {:unchanged, existing}
        cooling_down?(user.last_campaign_signature_at) -> {:error, :cooldown}
        true -> insert(id, user, params)
      end
    end)
  end

  defp cooling_down?(nil), do: false

  defp cooling_down?(last) do
    DateTime.diff(DateTime.utc_now(), last, :second) < cooldown()
  end

  if Mix.env() == :dev do
    defp cooldown,
      do: if(Application.get_env(:apology, :screen_lab_rapid_signing, false), do: 0, else: 30)
  else
    defp cooldown, do: 30
  end

  defp insert(id, user, params) do
    changeset =
      %Signature{initiative_id: id, user_id: user.id}
      |> cast(params, [:is_anonymous])
      |> validate_required([:is_anonymous])
      |> name(params)
      |> unique_constraint(:user_id, name: :signatures_initiative_id_user_id_index)

    with {:ok, signature} <- Repo.insert(changeset, log: false) do
      Repo.update!(change(user, last_campaign_signature_at: DateTime.utc_now()), log: false)
      {:ok, signature}
    end
  end

  defp name(changeset, params) do
    if changeset.valid? and get_field(changeset, :is_anonymous) == false do
      changeset
      |> cast(params, [:display_name])
      |> validate_required([:display_name])
      |> validate_format(
        :display_name,
        ~r/\A[^@:\/\\\p{C}\p{Zl}\p{Zp}\x{115F}\x{1160}\x{3164}\x{FFA0}]+\z/u
      )
      |> validate_change(:display_name, fn field, value ->
        if Regex.match?(~r/[.。．]\p{L}{2,}\b|(?:\d[\s()+.-]*){7}/u, value),
          do: [{field, "cannot include a link or phone number"}],
          else: []
      end)
      |> update_change(:display_name, &String.trim/1)
      |> validate_length(:display_name, max: 48, count: :codepoints)
      |> validate_format(:display_name, ~r/\p{L}/u)
    else
      changeset
    end
  end

  def withdraw(id, %User{id: user_id}) when is_integer(user_id) do
    change_support(id, fn ->
      case Repo.delete_all(
             from(s in Signature, where: s.initiative_id == ^id and s.user_id == ^user_id),
             log: false
           ) do
        {0, _} -> {:unchanged, :removed}
        _ -> {:ok, :removed}
      end
    end)
  end

  @doc "Operator only. Run from a trusted release console after reviewing the report."
  def hide_name(ref) do
    with {:ok, uuid} <- Ecto.UUID.cast(ref),
         {1, [id]} <-
           Repo.update_all(
             from(s in Signature,
               where:
                 s.report_ref == ^uuid and s.is_anonymous == false and is_nil(s.name_hidden_at),
               select: s.initiative_id
             ),
             [set: [name_hidden_at: DateTime.utc_now(:second), display_name: nil]],
             log: false
           ) do
      notify(id)
    else
      _ -> {:error, :not_found}
    end
  end

  defp notify(id),
    do: Phoenix.PubSub.broadcast(Apology.PubSub, "initiative:#{id}", :support_changed)

  defp change_support(id, action) do
    result =
      Repo.transaction(fn ->
        case Repo.one(from i in Campaigns.public_query(), where: i.id == ^id, lock: "FOR SHARE") do
          nil ->
            Repo.rollback(:closed)

          _ ->
            case action.() do
              {:error, reason} -> Repo.rollback(reason)
              result -> result
            end
        end
      end)

    case result do
      {:ok, {:ok, value}} ->
        notify(id)
        {:ok, value}

      {:ok, {:unchanged, value}} ->
        {:ok, value}

      error ->
        error
    end
  end
end
