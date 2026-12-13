defmodule Apology.LetterEmailTest do
  use ExUnit.Case, async: true
  import Swoosh.TestAssertions

  for {style, bg} <- [lime: "#f6f7ee", dark: "#151617"],
      {kind, action} <- [
        apology: "Read the apology",
        request: "Read the request",
        response: "Read the reply"
      ] do
    test "#{style} #{kind} renders both formats and delivers to one address" do
      url = "https://example.invalid/letter/demo"

      email =
        Apology.LetterEmail.build(
          unquote(kind),
          "test@example.org",
          "<Cindy>",
          url,
          unquote(style)
        )

      assert email.from == {"Apolojee", "letters@apolojee.com"}
      assert email.to == [{"", "test@example.org"}]
      refute email.subject =~ "Cindy"
      assert email.text_body =~ unquote(action)
      assert email.text_body =~ url
      doc = LazyHTML.from_document(email.html_body)
      assert email.attachments == []
      filename = "envelope-#{unquote(style)}.png"
      assert File.regular?(Application.app_dir(:apology, "priv/static/brand-assets/" <> filename))
      assert LazyHTML.attribute(LazyHTML.query(doc, "table[bgcolor]"), "bgcolor") == [unquote(bg)]

      assert LazyHTML.attribute(LazyHTML.query(doc, "img"), "src") == [
               "https://apolojee.com/brand-assets/" <> filename
             ]

      if unquote(kind) == :response do
        refute email.text_body =~ "Cindy"
        refute email.html_body =~ "Cindy"
      else
        assert LazyHTML.text(LazyHTML.query(doc, "h1")) =~ "<Cindy>"
      end

      assert LazyHTML.text(LazyHTML.query(doc, "a")) =~ unquote(action)
      assert LazyHTML.attribute(LazyHTML.query(doc, "a"), "href") == [url, url]
      assert {:ok, _} = Apology.Mailer.deliver(email)
      assert_email_sent(email)
    end
  end
end
