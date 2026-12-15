defmodule ApologyWeb.InitiativeLive.Campaign do
  use ApologyWeb, :live_view
  alias Apology.Campaigns
  alias Apology.Campaigns.Support
  alias ApologyWeb.CampaignSession

  @impl true
  def mount(%{"slug" => slug}, session, socket) do
    case Campaigns.get_initiative_by_slug(slug) do
      {:ok, initiative} ->
        identity = CampaignSession.identity(session)

        if connected?(socket) do
          Support.subscribe(initiative.id)
          CampaignSession.subscribe(identity)
          Process.send_after(self(), :check_publication, 30_000)
        end

        {:ok,
         socket
         |> assign(
           initiative: initiative,
           poster: Campaigns.Artwork.poster(initiative),
           goal: goal(initiative.signature_goal),
           page_title: initiative.title,
           identity: identity,
           user: CampaignSession.user(identity),
           lab: CampaignSession.lab?(),
           account_form: to_form(%{}, as: :account),
           error: nil,
           form: blank_form()
         )
         |> refresh(), layout: false}

      _ ->
        {:ok, redirect(socket, to: "/campaigns")}
    end
  end

  defp goal(n) when is_integer(n) and n > 0, do: n
  defp goal(_), do: nil

  defp blank_form, do: to_form(%{"is_anonymous" => "true"}, as: :signature)

  defp refresh(socket) do
    id = socket.assigns.initiative.id
    user = socket.assigns.user

    socket
    |> assign(
      count: Campaigns.get_signature_count(id),
      signed: Campaigns.user_has_signed?(id, user && user.id)
    )
    |> stream(:supporters, Campaigns.list_signatures_for_initiative(id), reset: true)
  end

  @impl true
  def handle_info(:signed_out, socket) do
    {:noreply,
     assign(socket, identity: nil, user: nil, signed: false, error: nil, form: blank_form())}
  end

  def handle_info(:campaign_changed, socket) do
    %{id: id, slug: slug} = socket.assigns.initiative

    case Campaigns.get_initiative_by_slug(slug) do
      {:ok, %{id: ^id} = updated} ->
        {:noreply,
         assign(socket,
           initiative: updated,
           poster: Campaigns.Artwork.poster(updated),
           goal: goal(updated.signature_goal),
           page_title: updated.title
         )}

      _ ->
        {:noreply, redirect(socket, to: "/campaigns")}
    end
  end

  def handle_info(event, socket) when event in [:check_publication, :support_changed] do
    if event == :check_publication, do: Process.send_after(self(), :check_publication, 30_000)

    if not Campaigns.published?(socket.assigns.initiative.slug) do
      {:noreply, redirect(socket, to: "/campaigns")}
    else
      {:noreply, if(event == :support_changed, do: refresh(socket), else: socket)}
    end
  end

  @impl true
  def handle_event(_, _, %{assigns: %{user: nil}} = socket), do: {:noreply, socket}

  def handle_event("validate", %{"signature" => params}, socket) when is_map(params) do
    {:noreply,
     assign(socket,
       form: to_form(Map.take(params, ~w(is_anonymous display_name)), as: :signature),
       error: nil
     )}
  end

  def handle_event(action, params, socket) when action in ["sign", "withdraw"] do
    id = socket.assigns.initiative.id
    user = socket.assigns.user

    case CampaignSession.user(socket.assigns.identity) do
      %{id: current} when current == user.id ->
        case {action, params} do
          {"sign", %{"signature" => attrs}} when is_map(attrs) ->
            finish(socket, Support.sign(id, user, attrs))

          {"withdraw", _} ->
            finish(socket, Support.withdraw(id, user))

          _ ->
            {:noreply, socket}
        end

      _ ->
        handle_info(:signed_out, socket)
    end
  end

  defp finish(socket, {:ok, _}) do
    {:noreply, socket |> assign(error: nil, form: blank_form()) |> refresh()}
  end

  defp finish(socket, {:error, :closed}), do: {:noreply, redirect(socket, to: "/campaigns")}

  defp finish(socket, {:error, changeset}) do
    {:noreply,
     socket
     |> assign(
       error: "Use a public name without an email address or stay anonymous.",
       form: to_form(changeset)
     )
     |> refresh()}
  end
end
