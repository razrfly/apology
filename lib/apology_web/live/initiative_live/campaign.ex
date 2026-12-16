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
         |> stream_configure(:supporters, dom_id: &("supporter-" <> &1.report_ref))
         |> refresh(), layout: false}

      _ ->
        {:ok, redirect(socket, to: "/campaigns")}
    end
  end

  defp goal(n) when is_integer(n) and n > 0, do: n
  defp goal(_), do: nil

  defp blank_form, do: to_form(%{"is_anonymous" => "false"}, as: :signature)

  defp refresh(socket) do
    id = socket.assigns.initiative.id
    user = socket.assigns.user

    {total, private} = Campaigns.supporter_counts(id)

    socket
    |> assign(
      count: total,
      private_count: private,
      signed: Campaigns.signature_for(id, user && user.id)
    )
    |> stream(:supporters, Campaigns.list_signatures_for_initiative(id), reset: true)
  end

  @impl true
  def handle_info(:signed_out, socket) do
    {:noreply,
     assign(socket, identity: nil, user: nil, signed: nil, error: nil, form: blank_form())}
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
      {:noreply, refresh(socket)}
    end
  end

  @impl true
  def handle_event(_, _, %{assigns: %{user: nil}} = socket), do: {:noreply, socket}

  def handle_event("validate", %{"signature" => params}, socket) when is_map(params) do
    {:noreply,
     assign(socket,
       form: signing_form(params),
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
            finish(assign(socket, form: signing_form(attrs)), Support.sign(id, user, attrs))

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

  defp finish(socket, {:error, :cooldown}) do
    {:noreply,
     assign(socket, error: "Please wait 30 seconds between signatures, then try again.")}
  end

  defp finish(socket, {:error, _changeset}) do
    {:noreply,
     assign(socket,
       error:
         "Use a name with letters and up to 48 characters, without links or contact details. Or keep your name private."
     )}
  end

  defp signing_form(%{"is_anonymous" => flag, "display_name" => name})
       when flag in [false, "false"] and is_binary(name) do
    to_form(%{"is_anonymous" => "false", "display_name" => name}, as: :signature)
  end

  defp signing_form(%{"is_anonymous" => flag}) when flag in [false, "false"], do: blank_form()
  defp signing_form(_), do: to_form(%{"is_anonymous" => "true"}, as: :signature)

  defp account_hint(email) do
    case String.split(email || "", "@", parts: 2) do
      [local, domain] -> String.first(local) <> "•••@" <> domain
      _ -> "Verified account"
    end
  end
end
