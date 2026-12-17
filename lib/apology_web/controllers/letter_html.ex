defmodule ApologyWeb.LetterHTML do
  use ApologyWeb, :html
  embed_templates "letter_html/*"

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

    assigns =
      assigns
      |> assign(:inbox, !!assigns[:inbox])
      |> assign(:latest, e.answer || e.response)
      |> assign(:mine, if(e.answer, do: sender, else: !sender))

    ~H"""
    <div class="exchange">
      <div id={if @inbox, do: "letter-panel", else: "reader"} data-letter-panel tabindex="-1">
        <header>
          <small :if={@sender}>Viewing as {@me}</small>
          <strong :if={!@sender && !@latest}>
            {if @exchange.kind == "offer", do: "An apology", else: "A request"} from {@other}
          </strong>
        </header>
        <div role="log" aria-label={"Viewing as #{@me}"}>
          <%= if @latest do %>
            <div class="message">
              <small>{if @mine, do: "You", else: @other} · {outcome(@latest["choice"])}</small>
              <h1>{headline(@latest["choice"], @other, @mine, @exchange.kind)}</h1>
              <p :if={@latest["note"] != ""} class="words">{@latest["note"]}</p>
              <p :if={!@mine && @latest["note"] == ""}>{@other} didn’t add a note.</p>
              <div :if={@latest["condition"]} class="terms">
                <strong>What {if @mine, do: "you", else: @other} asked for</strong>
                <p class="words">{@latest["condition"]}</p>
              </div>
            </div>
            <p :if={@choices == [] && !@inbox} class="next-step">
              {cond do
                @latest["choice"] == "conditional" ->
                  "#{@other} can answer your condition. Check back here for a reply."

                @mine ->
                  "#{@other} can now read your reply. There’s nothing else you need to do."

                true ->
                  "No further reply is needed."
              end}
            </p>
            <details :if={@exchange.answer}>
              <summary>Conditional apology</summary>
              <p class="words">{@exchange.response["note"]}</p>
              <strong>Condition</strong>
              <p class="words">{@exchange.response["condition"]}</p>
            </details>
          <% else %>
            <h1 :if={@sender}>
              {if @inbox, do: "To #{@other}", else: "Waiting for #{@other}’s reply"}
            </h1>
          <% end %>
          <%= if @latest || @sender do %>
            <details>
              <summary>Original letter</summary>
              <.original exchange={@exchange} />
            </details>
          <% else %>
            <.original exchange={@exchange} />
          <% end %>
        </div>
        <.private_photos photos={Apology.Photos.visible(@exchange)} exchange={@exchange} />
        <button :if={@choices != []} id="reply-start" class="primary" data-panel="choices">
          Reply to {@other} →
        </button>
        <.story_picker
          :if={Apology.StoryAvatar.accepted?(@exchange)}
          exchange={@exchange}
          role={@role}
        />
        <button :if={!@inbox && !@sender} id="close-letter" class="quiet">Close letter</button>
        <button :if={@sender && !@inbox} type="button" id="share-invite" hidden>
          Share private link with {@other}
        </button>
        <details :if={@sender && !@inbox}>
          <summary>Your private links</summary>
          <label>Share with {@other}<input id="invite" readonly /></label>
          <button data-copy="invite">Copy private link</button>
          <label>Keep for yourself<input id="return" readonly /></label>
          <button data-copy="return">Copy my return link</button>
        </details>
        <div :if={!@sender && !@inbox} id="save-slot"></div>
        <footer :if={!@inbox}>
          <span :if={!@sender}>Anyone with this link can read the exchange.</span>
          <span :if={@sender}>
            Links expire {Date.to_iso8601(DateTime.to_date(@exchange.expires_at))}.
          </span>
        </footer>
      </div>
      <div :if={@choices != []} id="choices" tabindex="-1" hidden>
        <button class="quiet" data-panel="reader">← Back to letter</button>
        <h1>How would you like to respond?</h1>
        <p>You can come back later. Nothing is sent when you choose an option.</p>
        <button
          :for={choice <- @choices}
          type="button"
          class="choice"
          data-choice={choice}
          data-decision={decision(choice, @exchange.kind)}
        >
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
          <small>To {@other} · Review your reply</small>
          <h1 id="decision"></h1>
          <article id="review-note"></article>
          <div id="review-condition" hidden>
            <strong>What I need in return</strong>
            <article></article>
          </div>
          <p class="notice">
            <%= if @sender && is_nil(Apology.Private.Participant.owner(@exchange.id, "recipient")) do %>
              {@other} can check the original invitation for your answer. No email will be sent.
            <% else %>
              {@other} can read your reply here. If they have an account linked to this letter and email updates enabled, we’ll send a notice without names, your decision or your message.
            <% end %>
          </p>
          <button type="submit" class="primary">Send to {@other}</button>
          <button type="button" class="quiet" data-panel="reader">Decide later</button>
        </div>
      </form>
    </div>
    """
  end

  defp first_name(name) do
    name |> String.split() |> List.first()
  end

  defp story_picker(assigns) do
    assigns =
      assign(assigns, :cards, [
        {"halfway", "Halfway", "We met halfway."},
        {"reunion", "Reunion", "We’re good again."},
        {"starlight", "Starlight", "We talked. We listened."},
        {"fresh-start", "Fresh start", "Here’s to a fresh start."}
      ])

    ~H"""
    <button id="story-open" type="button" aria-haspopup="dialog">Make a Story</button>
    <dialog
      id="story-picker"
      aria-labelledby="story-title"
      data-avatar-role={@role}
      data-avatar-pair={:erlang.phash2(@exchange.id, 16)}
    >
      <div class="story-heading">
        <h2 id="story-title">Make a Story</h2>
        <button type="button" id="story-playback" aria-controls="story-video" hidden>Play</button>
        <button type="button" id="story-close" autofocus>Close</button>
      </div>
      <p>
        The video includes <strong id="story-names">{first_name(@exchange.sender_name)} &amp; {first_name(@exchange.recipient_name)}</strong>.
        Check that you both want to share it.
      </p>
      <video id="story-video" muted loop playsinline controls width="1080" height="1920"></video>
      <div class="story-options" role="group" aria-label="Story styles">
        <button
          :for={{id, name, caption} <- @cards}
          type="button"
          id={"story-#{id}"}
          data-card={id}
          data-caption={caption}
          aria-pressed="false"
        >
          <img alt="" width="45" height="80" referrerpolicy="no-referrer" />{name}
        </button>
      </div>
      <button id="avatar-edit" type="button" hidden aria-haspopup="dialog">
        Change my avatar
      </button>
      <div class="story-actions">
        <button id="story-share" type="button" disabled aria-describedby="story-status">
          <.icon name="hero-share" class="size-5" />Share video
        </button>
        <button id="story-save" type="button" disabled aria-describedby="story-status">
          Save video
        </button>
      </div>
      <div role="status" id="story-status"></div>
    </dialog>
    <dialog id="avatar-editor" aria-labelledby="avatar-title">
      <div class="avatar-heading">
        <h2 id="avatar-title">Your Reunion avatar</h2>
        <button id="avatar-cancel" type="button" autofocus>Cancel</button>
      </div>
      <p>
        You’re {first_name(
          if @role == :sender, do: @exchange.sender_name, else: @exchange.recipient_name
        )} on the {if @role == :sender, do: "left", else: "right"}.
      </p>
      <canvas id="avatar-preview" width="480" height="480" aria-label="Your cropped portrait">
      </canvas>
      <div id="avatar-crop" hidden>
        <.input
          type="range"
          id="avatar-zoom"
          name="zoom"
          label="Zoom"
          min="1"
          max="3"
          step="0.05"
          value="1"
        />
        <small>Drag the photo or use the arrow keys to position it.</small>
      </div>
      <div id="avatar-options" role="group" aria-label="DiceBear avatars">
        <button
          :for={i <- 0..3}
          type="button"
          id={"avatar-#{i}"}
          data-preset={i}
          aria-label={"DiceBear avatar #{i+1}"}
        >
          <canvas width="96" height="96"></canvas>
        </button>
      </div>
      <.input
        type="file"
        id="avatar-file"
        name="avatar"
        accept="image/jpeg,image/png,image/webp"
        hidden
      />
      <button type="button" id="avatar-upload">Upload a photo</button>
      <div id="avatar-permission" hidden>
        <.input
          type="checkbox"
          id="avatar-approve"
          name="approve"
          value={false}
          label="I allow anyone with this letter link to use this photo in a shared video."
        />
        <small>Removing it later won’t change videos already saved.</small>
      </div>
      <p id="avatar-info">
        Your choice appears for both people for 7 days, then returns to DiceBear.
      </p>
      <div id="avatar-error" role="alert"></div>
      <button type="button" id="avatar-apply">Save avatar</button>
      <button type="button" id="avatar-reset">Restore default</button>
    </dialog>
    """
  end

  defp description("accept"), do: "Accept with or without a note."
  defp description("reciprocal"), do: "Accept and share what you’re sorry for."
  defp description("reply"), do: "Say what you’re sorry for in your own words."
  defp description("conditional"), do: "Explain what you acknowledge and what you need in return."
  defp description("decline"), do: "Say no, with or without a note."

  defp description("agree"), do: "Agree to the condition, with or without a note."
  defp description("disagree"), do: "Say no to the condition. A note is optional."
  defp description("own"), do: "Write a final answer without accepting or declining."

  defp private_photos(assigns) do
    ~H"""
    <%= case @photos do %>
      <% :expired -> %>
        <p id="photos-expired">
          Photos expired ·
          <time datetime={DateTime.to_iso8601(@exchange.photos_expire_at)}>
            {Date.to_iso8601(DateTime.to_date(@exchange.photos_expire_at))}
          </time>
        </p>
      <% [_|_] -> %>
        <div id="letter-photos" data-photos>
          <div class="photo-row">
            <strong>{length(@photos)} {if length(@photos) == 1, do: "photo", else: "photos"}</strong>
            <button
              type="button"
              id="reveal-photos"
              aria-controls="photo-gallery"
              aria-expanded="false"
            >
              Show photos
            </button>
          </div>
          <div role="status"></div>
          <div id="photo-gallery" data-gallery hidden>
            <button
              :for={photo <- @photos}
              type="button"
              disabled
              aria-haspopup="dialog"
              aria-label={"Enlarge photo #{photo.position}"}
              data-report={"mailto:info@apolojee.com?subject=Report%20photo%20#{photo.id}"}
            >
              <img data-source={~p"/api/thread/#{@exchange.id}/photos/#{photo.position}"} alt="" />
            </button>
          </div>
          <div class="photo-expiry">
            Photos expire
            <time datetime={DateTime.to_iso8601(@exchange.photos_expire_at)}>
              {Date.to_iso8601(DateTime.to_date(@exchange.photos_expire_at))}
            </time>
          </div>
          <dialog id="photo-viewer" aria-labelledby="photo-counter">
            <div class="photo-row">
              <strong id="photo-counter" aria-live="polite"></strong>
              <button type="button" id="photo-close" autofocus>Close ×</button>
            </div>
            <img alt="" />
            <div class="photo-row">
              <button type="button" id="photo-prev">← Previous</button>
              <a rel="noreferrer">Report photo</a>
              <button type="button" id="photo-next">Next →</button>
            </div>
          </dialog>
        </div>
      <% _ -> %>
    <% end %>
    """
  end

  defp original(assigns) do
    ~H"""
    <article class="original">
      <p>{@exchange.recipient_name},</p>
      <p class="words">{@exchange.message}</p>
      <p>{@exchange.sender_name}</p>
    </article>
    """
  end

  defp decision("decline", "offer"), do: "I don’t accept this apology."
  defp decision("decline", "request"), do: "I’m declining this request."
  defp decision("accept", _), do: "I accept your apology."
  defp decision("reciprocal", _), do: "I accept and want to apologize too."
  defp decision("reply", _), do: "My apology"
  defp decision("conditional", _), do: "My conditional apology"
  defp decision("agree", _), do: "I accept your condition."
  defp decision("disagree", _), do: "I don’t accept your condition."
  defp decision("own", _), do: "My answer"

  defp headline(choice, name, true, _) when choice in ~w(agree disagree own),
    do: "You’ve answered #{name}"

  defp headline(_, name, true, _), do: "You’ve replied to #{name}"
  defp headline("decline", name, false, "offer"), do: "#{name} declined your apology"
  defp headline("decline", name, false, _), do: "#{name} declined your request"

  defp headline(choice, name, false, _) do
    name <>
      " " <>
      Map.fetch!(
        %{
          "accept" => "accepted your apology",
          "reciprocal" => "accepted and apologized back",
          "reply" => "sent you an apology",
          "conditional" => "offered a conditional apology",
          "agree" => "accepted your condition",
          "disagree" => "declined your condition",
          "own" => "wrote back"
        },
        choice
      )
  end
end
