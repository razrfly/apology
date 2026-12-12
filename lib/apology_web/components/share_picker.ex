defmodule ApologyWeb.SharePicker do
  use ApologyWeb, :html
  attr :group, :string, required: true

  def privacy(assigns) do
    ~H"""
    <div role="radiogroup" aria-labelledby={@group <> "-title"} class="invitation-privacy">
      <strong id={@group <> "-title"}>Invitation privacy</strong>
      <div class="identity-options">
        <label :for={{value, label} <- [{"personal", "Personal"}, {"private", "Private"}]}>
          <input
            type="radio"
            name={@group}
            id={@group <> "-" <> value}
            value={value}
            checked={value == "personal"}
          />
          {label}
        </label>
      </div>
      <small aria-live="polite" id={@group <> "-hint"}></small>
    </div>
    """
  end

  attr :writer, :boolean, default: false

  def picker(assigns) do
    ~H"""
    <div id="share-picker">
      <.privacy group="visibility" />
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
      <span class="sr-only" id="share-caption" aria-live="polite"></span>
    </div>
    """
  end
end
