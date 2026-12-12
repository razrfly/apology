defmodule ApologyWeb.SharePicker do
  use ApologyWeb, :html
  attr :writer, :boolean, default: false

  def picker(assigns) do
    ~H"""
    <div id="share-picker">
      <fieldset id="email-styles">
        <legend>Invitation theme</legend>
        <label :for={{style, label} <- [{"light", "Light"}, {"dark", "Dark"}]}>
          <div class={"share-sample sample-#{style}"} aria-hidden="true">
            <img src={"/brand-assets/card-#{style}.png"} alt="" width="1200" height="630" />
            <svg viewBox="0 0 1200 630" focusable="false">
              <rect x="40" y="146" width="735" height="277" />
              <text data-share-from x="66" y="273" letter-spacing="-1"></text>
              <text data-share-subject x="68" y="377" letter-spacing="-2"></text>
            </svg>
          </div>
          <img
            :if={@writer}
            class="email-sample"
            src={"/brand-assets/envelope-#{if style=="dark",do: "dark",else: "lime"}.png"}
            alt=""
            width="90"
            height="61"
          />
          <span>
            <input
              type="radio"
              name={if @writer, do: "email_style", else: "card_theme"}
              id={"style-#{style}"}
              value={if @writer && style == "light", do: "lime", else: style}
              checked={style == "light"}
            />
            {label}
          </span>
        </label>
      </fieldset>
      <div id="link-preview-options">
        <label for="share-name">
          <input type="checkbox" id="share-name" name="share_name" value="yes" />
          Show my name and letter type in chat previews
        </label>
        <p id="share-caption" aria-live="polite">A private letter for you.</p>
        <small>
          Anyone who sees the preview can see this wording. Chat apps may keep it after the link expires.
        </small>
      </div>
    </div>
    """
  end
end
