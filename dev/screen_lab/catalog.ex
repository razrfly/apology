defmodule ScreenLab.Catalog do
  @moduledoc "Fictional exchanges shared by the interactive launcher and screenshot runner."
  alias Apology.{Private, Repo}
  alias Apology.Private.Exchange
  import Ecto.Query

  @scenarios [
    %{
      id: "recipient.read",
      kind: "offer",
      title: "Read an apology",
      message:
        "I’m sorry I missed your concert. I promised I’d be there, and I didn’t call to tell you I couldn’t make it.\n\nYou worked hard for that night. I understand why it hurt to look out and see an empty seat."
    },
    %{
      id: "recipient.request",
      kind: "request",
      title: "Read an apology request",
      message:
        "I felt left out when the plans changed and nobody told me. I waited outside the café for half an hour.\n\nI’d appreciate an apology and a chance to talk about what happened."
    }
  ]
  def all,
    do:
      [
        %{
          id: "campaign.dario",
          title: "Dario campaign",
          viewer: "Supporter and spectator · public names, private counts, races and reconnects"
        }
      ] ++
        Enum.map(
          @scenarios,
          &Map.merge(&1, %{
            viewer: "Jeff (guest)",
            ready: "#reader #reply-start",
            forbidden: "#return, #invite, #story-open"
          })
        )

  def find(id), do: Enum.find(all(), &(&1.id == id))

  def seed(scenario) do
    id = Ecto.UUID.generate()
    secret = Base.url_encode64(:crypto.strong_rand_bytes(32), padding: false)

    attrs = %{
      kind: scenario.kind,
      message: scenario.message,
      sender_name: "Cindy",
      recipient_name: "Jeff",
      card_theme: "light"
    }

    {:ok, _} = Private.create(id, secret, attrs, {:screen_lab, id})
    %{id: id, secret: secret, invite: Private.invite(secret)}
  end

  def remove(id), do: Repo.delete_all(from(e in Exchange, where: e.id == ^id), log: false)
end
