defmodule ApologyWeb.ComposerHTML do
  use ApologyWeb, :html
  embed_templates "composer_html/*"

  def page_assigns(intent) when intent in ["offer", "request"] do
    %{
      intent: intent,
      type: if(intent == "request", do: "Apology request", else: "Apology"),
      noun: if(intent == "request", do: "request", else: "apology"),
      form: to_form(%{}, as: :letter)
    }
  end

  defp account(assigns) do
    assigns =
      assign(
        assigns,
        :parts,
        String.split((assigns.user && assigns.user.display_name) || "Account")
      )

    ~H"""
    <div id="account" data-from={@from}>
      <span :if={@user} class="account-preview">
        <span>{Enum.map_join(Enum.take(@parts, 2), &String.first/1) |> String.upcase()}</span>
        <strong>{List.first(@parts) || "Account"}</strong>
      </span>
    </div>
    """
  end

  attr :type, :string, required: true

  defp letterhead(assigns) do
    ~H"""
    <div class="letterhead">
      <img src="/brand-assets/postscript.svg" alt="" width="40" height="40" />
      <div>
        <strong>{@type}</strong>
        <small>From <span data-sender></span> to <span data-recipient></span></small>
      </div>
    </div>
    """
  end
end
