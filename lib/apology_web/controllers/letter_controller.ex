defmodule ApologyWeb.LetterController do
  use ApologyWeb, :controller
  alias Apology.Private
  alias ApologyWeb.LetterHTML

  plug :private_headers
  plug :authenticate when action in [:retry, :create_fixture, :show, :respond]

  def index(conn, %{"intent" => intent}) when intent in ["offer", "request"],
    do: redirect(conn, to: ~p"/write?intent=#{intent}")

  def index(conn, _params) do
    case invitation(conn) do
      nil ->
        page(conn)

      :unavailable ->
        unavailable(conn)

      key ->
        case Private.preview(key) do
          nil ->
            unavailable(conn)

          {card_id, title} ->
            image =
              if card_id,
                do: "/thread/card/" <> card_id <> "/image.png",
                else: "/brand-assets/card-light.png"

            conn
            |> assign(:invitation, true)
            |> assign(:card_title, title || "A private letter for you.")
            |> assign(:image_url, ApologyWeb.Endpoint.url() <> image)
            |> page()
        end
    end
  end

  def open(conn, _) do
    case invitation(conn) do
      nil -> result(conn, {:error, :missing})
      :unavailable -> result(conn, {:error, :missing})
      key -> result(conn, Private.open_invitation(key))
    end
  end

  defp unavailable(conn), do: conn |> put_status(404) |> assign(:unavailable, true) |> page()

  defp invitation(conn) do
    legacy =
      String.starts_with?(conn.request_path, "/invite/") or
        get_req_header(conn, "x-apolojee-legacy") == ["1"]

    cutoff = Application.get_env(:apology, :invite_cutoff)

    if legacy and (is_nil(cutoff) or not DateTime.before?(DateTime.utc_now(), cutoff)),
      do: :unavailable,
      else: invitation_key(conn)
  end

  defp invitation_key(conn) do
    key =
      conn.path_params["invitation"] || List.first(get_req_header(conn, "x-apolojee-invitation"))

    if is_binary(key) and Regex.match?(~r/\A[A-Za-z0-9_-]{43}\z/, key), do: key
  end

  defp page(conn), do: conn |> put_layout(false) |> put_root_layout(false) |> render("index.html")

  def card(conn, %{"id" => id}) do
    case Apology.ShareCard.fetch(id, false) do
      nil ->
        send_resp(conn, 404, "This invitation is unavailable.")

      title ->
        url = ApologyWeb.Endpoint.url() <> "/thread/card/" <> id

        conn
        |> assign(:card_title, title)
        |> assign(:card_url, url)
        |> assign(:image_url, url <> "/image.png")
        |> page()
    end
  end

  def image(conn, %{"id" => id}) do
    case Apology.ShareCard.fetch(id, true) do
      nil ->
        send_resp(conn, 404, "")

      {theme, png} ->
        conn
        |> put_resp_content_type("image/png", nil)
        |> send_resp(200, png || Apology.ShareCard.fallback(theme))
    end
  end

  def retry(conn, _) do
    case Private.fetch(conn.assigns.letter_id, conn.assigns.secret) do
      {:ok, {_, :sender}} = found -> result(conn, found)
      _ -> result(conn, {:error, :missing})
    end
  end

  def create_fixture(%{remote_ip: ip} = conn, _)
      when ip not in [{127, 0, 0, 1}, {0, 0, 0, 0, 0, 0, 0, 1}],
      do: result(conn, {:error, :missing})

  def create_fixture(conn, %{"photos" => _}), do: send_resp(conn, 415, "")

  def create_fixture(conn, params),
    do:
      result(
        conn,
        Private.create(conn.assigns.letter_id, conn.assigns.secret, params, conn.remote_ip)
      )

  def show(conn, _params),
    do: result(conn, Private.fetch(conn.assigns.letter_id, conn.assigns.secret))

  def respond(conn, %{"action" => "story_avatar"} = params),
    do:
      ApologyWeb.StoryAvatarController.request(
        conn,
        conn.assigns.letter_id,
        conn.assigns.secret,
        params
      )

  def respond(conn, params),
    do: result(conn, Private.respond(conn.assigns.letter_id, conn.assigns.secret, params))

  defp result(conn, {:ok, {exchange, role}}) do
    revision =
      cond do
        exchange.answer -> 2
        exchange.response -> 1
        true -> 0
      end

    fragment =
      Phoenix.Template.render_to_string(LetterHTML, "conversation", "html", %{
        exchange: exchange,
        role: role,
        choices: Private.choices(exchange, role)
      })

    payload = %{
      revision: revision,
      role: role,
      choices: Private.choices(exchange, role),
      exchange:
        Map.take(exchange, [
          :id,
          :kind,
          :sender_name,
          :recipient_name,
          :message,
          :response,
          :answer,
          :expires_at
        ]),
      html: fragment
    }

    json(
      conn,
      if(role == :sender,
        do:
          Map.merge(payload, %{
            invite: Private.invite(conn.assigns.secret),
            invitation_url: Apology.Delivery.invitation_url(Private.invite(conn.assigns.secret)),
            card_id: exchange.card_id
          }),
        else: payload
      )
    )
  end

  defp result(conn, {:error, reason}) do
    {status, message} =
      case reason do
        :missing -> {404, "This link is invalid or expired."}
        :conflict -> {409, "The conversation has moved on. Refresh to see the latest reply."}
        :invalid -> {422, "Check the names and required message fields (up to 2,000 characters)."}
        :limited -> {429, "Please wait a minute before starting another exchange."}
      end

    conn |> put_status(status) |> json(%{error: message})
  end

  defp authenticate(conn, _) do
    with {:ok, id} <- Ecto.UUID.cast(conn.path_params["id"]),
         ["Bearer " <> key] <- get_req_header(conn, "authorization"),
         true <- byte_size(key) == 43 and Regex.match?(~r/\A[A-Za-z0-9_-]+\z/, key) do
      conn |> assign(:letter_id, id) |> assign(:secret, key)
    else
      _ -> conn |> result({:error, :missing}) |> halt()
    end
  end

  defp private_headers(conn, _),
    do:
      conn
      |> put_resp_header("cache-control", "no-store")
      |> put_resp_header("referrer-policy", "no-referrer")
      |> put_resp_header("x-robots-tag", "noindex, nofollow")
      |> put_resp_header(
        "content-security-policy",
        "default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
      )
      |> put_resp_header("x-content-type-options", "nosniff")
end
