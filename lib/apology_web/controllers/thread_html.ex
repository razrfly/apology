defmodule ApologyWeb.ThreadHTML do
  use ApologyWeb, :html
  embed_templates "thread_html/*"

  def label(key),
    do:
      %{
        "reply" => "Write an apology",
        "conditional" => "Offer a conditional apology",
        "decline" => "Decline",
        "accept" => "Accept the apology",
        "reciprocal" => "Accept and apologize back",
        "agree" => "Accept the conditional apology",
        "disagree" => "Decline the conditional apology",
        "own" => "Reply in my own words"
      }[key]

  defp outcome(key),
    do:
      %{
        "reply" => "Apology",
        "conditional" => "Conditional apology",
        "decline" => "Declined",
        "accept" => "Accepted",
        "reciprocal" => "Accepted and apologized back",
        "agree" => "Accepted the conditional apology",
        "disagree" => "Declined the conditional apology",
        "own" => "Reply"
      }[key]

  def participant(assigns) do
    e = assigns.exchange
    sender = assigns.role == :sender

    assigns =
      assigns
      |> assign(:sender, sender)
      |> assign(:me, if(sender, do: e.sender_name, else: e.recipient_name))
      |> assign(:other, if(sender, do: e.recipient_name, else: e.sender_name))

    if sender || assigns[:inbox], do: standard_participant(assigns), else: recipient(assigns)
  end

  defp recipient(assigns) do
    ~H"""
    <div id="reader" tabindex="-1">
      <header>
        <strong>
          {if @exchange.kind == "offer", do: "An apology", else: "A request"} from {@other}
        </strong>
        <div id="save-slot"></div>
      </header>
      <div role="log" aria-label={"Viewing as #{@me}"}>
        <article>
          <p>{@me},</p>
          <p>{@exchange.message}</p>
          <p>{@other}</p>
        </article>
        <.message
          :for={
            {entry, name, mine} <- [
              {@exchange.response, @me, true},
              {@exchange.answer, @other, false}
            ]
          }
          :if={entry}
          mine={mine}
          name={name}
          title={outcome(entry["choice"])}
          note={entry["note"]}
          condition={entry["condition"]}
        />
      </div>
      <button :if={@choices != []} id="reply-start" class="primary" data-panel="choices">
        Reply to {@other} →
      </button>
      <button id="close-letter" class="quiet">Close letter</button>
      <footer>
        Anyone with this link can read and reply. It expires on {Date.to_iso8601(
          DateTime.to_date(@exchange.expires_at)
        )}.
      </footer>
    </div>
    <div :if={@choices != []} id="choices" tabindex="-1" hidden>
      <button class="quiet" data-panel="reader">← Back to letter</button>
      <h1>How would you like to respond?</h1>
      <p>You can come back later. Nothing is sent when you choose an option.</p>
      <button :for={choice <- @choices} type="button" class="choice" data-choice={choice}>
        <strong>{label(choice)}</strong>
        <small>{description(choice)}</small>
      </button>
    </div>
    <form :if={@choices != []} id="respond" method="post" autocomplete="off">
      <input type="hidden" name="choice" />
      <div id="compose" tabindex="-1" hidden>
        <button type="button" class="quiet" data-panel="choices">← Back to options</button>
        <h1 id="reply-title"></h1>
        <label><span id="prompt"></span><textarea name="note" maxlength="2000"></textarea></label>
        <label id="condition" hidden>
          What I need in return<textarea name="condition" maxlength="2000"></textarea>
        </label>
        <button type="button" class="primary" id="review-reply">Review reply →</button>
      </div>
      <div id="review" tabindex="-1" hidden>
        <button type="button" class="quiet" data-panel="compose">← Edit reply</button>
        <h1>Review your reply</h1>
        <h2 id="decision"></h2>
        <article id="review-note"></article>
        <div id="review-condition" hidden>
          <strong>What I need in return</strong>
          <article></article>
        </div>
        <button type="submit" class="primary">Send to {@other}</button>
        <button type="button" class="quiet" data-panel="reader">Decide later</button>
      </div>
    </form>
    """
  end

  defp description("accept"), do: "Accept with or without a note."
  defp description("reciprocal"), do: "Accept and share what you’re sorry for."
  defp description("reply"), do: "Say what you’re sorry for in your own words."
  defp description("conditional"), do: "Explain what you acknowledge and what you need in return."
  defp description("decline"), do: "Say no, with or without a note."

  defp standard_participant(assigns) do
    ~H"""
    <header>
      <small>Viewing as {@me}</small>
      <h1>{@other}</h1>
    </header>
    <div role="log" aria-label="Conversation">
      <.message
        mine={@sender}
        name={@exchange.sender_name}
        title={if @exchange.kind == "offer", do: "Apology", else: "Apology request"}
        note={@exchange.message}
      />
      <.message
        :for={
          {entry, name, mine} <- [
            {@exchange.response, @exchange.recipient_name, !@sender},
            {@exchange.answer, @exchange.sender_name, @sender}
          ]
        }
        :if={entry}
        mine={mine}
        name={name}
        title={outcome(entry["choice"])}
        note={entry["note"]}
        condition={entry["condition"]}
      />
    </div>
    <details :if={@sender && !assigns[:inbox]} open={is_nil(@exchange.response)}>
      <summary>Your private links</summary>
      <label>Share with {@other}<input id="invite" readonly /></label><button data-copy="invite">Copy invitation</button>
      <label>Keep for yourself<input id="return" readonly /></label><button data-copy="return">Copy my return link</button>
    </details>
    <form :if={@choices != []} id="respond" method="post" autocomplete="off">
      <label>
        Your response<select name="choice"><option :for={choice <- @choices} value={choice}>{label(choice)}</option></select>
      </label>
      <label>
        <span id="prompt">Your message</span><textarea name="note" maxlength="2000"></textarea>
      </label>
      <label id="condition" hidden>
        What I need in return<textarea name="condition" maxlength="2000"></textarea>
      </label>
      <button type="submit">Send to {@other}</button>
    </form>
    <p :if={@choices == []}>
      {if is_nil(@exchange.response) or
            (@exchange.response["choice"] == "conditional" and is_nil(@exchange.answer)),
          do: "Waiting for #{@other} to respond.",
          else: "This exchange is complete."}
    </p>
    <footer>Links expire {Date.to_iso8601(DateTime.to_date(@exchange.expires_at))}.</footer>
    """
  end

  attr :mine, :boolean, required: true
  attr :name, :string, required: true
  attr :title, :string, required: true
  attr :note, :string, required: true
  attr :condition, :string, default: nil

  defp message(assigns) do
    ~H"""
    <article class={["message", @mine && "mine"]}>
      <small>{if @mine, do: "You", else: @name} · {@title}</small>
      <div class="bubble">
        <strong :if={@condition}>What I acknowledge</strong>{if @note == "", do: @title, else: @note}<div
          :if={@condition}
          class="condition"
        ><strong>What I need in return</strong>{@condition}</div>
      </div>
    </article>
    """
  end
end
