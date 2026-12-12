defmodule Apology.LetterEmail do
  @moduledoc "Private exchange notifications. Pass a server-generated invitation or sender return URL."
  use Phoenix.Component
  import Swoosh.Email

  def build(kind, recipient, name, url, style \\ :lime)
      when style in [:lime, :dark] and is_binary(recipient) and
             (is_binary(name) or (is_nil(name) and kind in [:apology, :request])) do
    case URI.new(url) do
      {:ok, %URI{scheme: "https", host: host}} when is_binary(host) and host != "" -> :ok
      _ -> raise ArgumentError, "Expected an HTTPS letter link"
    end

    {subject, title, description, action} = copy(kind, name)

    warning =
      if kind == :response,
        do: "Sign in with the account you used to send your letter.",
        else: "Keep this link private. Anyone with it may be able to read the letter."

    assigns = %{
      theme: theme(style),
      envelope_url: "https://apolojee.com/brand-assets/envelope-#{style}.png",
      subject: subject,
      title: title,
      description: description,
      action: action,
      warning: warning,
      url: url
    }

    html = assigns |> render() |> Phoenix.HTML.Safe.to_iodata() |> IO.iodata_to_binary()

    new()
    |> from({"Apolojee", Application.get_env(:apology, :letter_sender, "letters@apolojee.com")})
    |> to(recipient)
    |> subject(subject)
    |> html_body(html)
    |> text_body("Apolojee\n\n#{title}\n\n#{description}\n\n#{action}\n#{url}\n\n#{warning}\n")
  end

  defp copy(kind, nil) when kind in [:apology, :request],
    do:
      {"A private letter for you", "A private letter for you.",
       "Open the letter to see who sent it. You can read and reply without an account.",
       "Open letter"}

  defp copy(:apology, name),
    do:
      {"A private letter for you", "#{name} sent you an apology.",
       "Read it whenever you’re ready. You can reply without an account, or leave it there.",
       "Read the apology"}

  defp copy(:request, name),
    do:
      {"A private letter for you", "#{name} asked for an apology.",
       "You can read what happened from their perspective. You decide whether to reply. No account needed.",
       "Read the request"}

  defp copy(:response, name),
    do:
      {"Your letter has a reply", "#{name} replied to your letter.",
       "You can read the reply alongside your original letter in Apolojee.", "Read the reply"}

  defp theme(:lime),
    do: %{bg: "#ffffff", ink: "#181b16", quiet: "#51594a", button: "#181b16", label: "#f6f7ee"}

  defp theme(:dark),
    do: %{bg: "#151617", ink: "#f4f4eb", quiet: "#bec1b9", button: "#d3ff44", label: "#162000"}

  defp render(assigns) do
    ~H"""
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{@subject}</title>
      </head>
      <body style={"margin:0;background:#{@theme.bg};color:#{@theme.ink};font-family:Arial,sans-serif"}>
        <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">
          Open Apolojee when you’re ready. The message stays private.
        </div>
        <table role="presentation" width="100%" bgcolor={@theme.bg} cellpadding="0" cellspacing="0">
          <tr>
            <td align="center" style="padding:32px 20px">
              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                style="max-width:480px;table-layout:fixed"
              >
                <tr>
                  <td align="center" style={"color:#{@theme.ink};overflow-wrap:anywhere"}>
                    <img
                      alt=""
                      src={@envelope_url}
                      width="160"
                      height="108"
                      style="display:block;margin:auto"
                    />
                    <h1 style="margin:22px 0 16px;font-size:34px;line-height:38px;letter-spacing:-1.3px">
                      {@title}
                    </h1>
                    <p style="font-size:17px;line-height:26px;margin:0 auto 24px;max-width:375px">
                      {@description}
                    </p>
                    <a
                      href={@url}
                      style={"display:inline-block;background:#{@theme.button};color:#{@theme.label};border:15px solid #{@theme.button};border-width:15px 28px;border-radius:32px;font-size:16px;font-weight:bold;text-decoration:none"}
                    >
                      {@action}
                    </a>
                    <p style={"margin:24px auto 18px;font-size:14px;line-height:21px;color:#{@theme.quiet};max-width:345px"}>
                      {@warning}<br />
                      <a style={"color:#{@theme.quiet};word-break:break-all"} href={@url}>{@url}</a>
                    </p>
                    <strong style="font-size:20px;letter-spacing:-1px">apolojee</strong>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
    """
  end
end
