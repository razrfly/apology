defmodule Apology.LetterEmailTest do
  use ExUnit.Case, async: true
  import Swoosh.TestAssertions

  for {style, bg} <- [lime: "#ffffff", dark: "#151617"],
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
          "<Alex>",
          url,
          unquote(style)
        )

      assert email.from == {"Apolojee", "letters@apolojee.com"}
      assert email.to == [{"", "test@example.org"}]
      refute email.subject =~ "Alex"
      assert email.text_body =~ unquote(action)
      assert email.text_body =~ url
      doc = LazyHTML.from_document(email.html_body)
      assert [%{type: :inline, cid: "envelope", filename: filename}] = email.attachments
      assert filename == "envelope-#{unquote(style)}.png"
      assert LazyHTML.attribute(LazyHTML.query(doc, "table[bgcolor]"), "bgcolor") == [unquote(bg)]
      assert LazyHTML.attribute(LazyHTML.query(doc, "img"), "src") == ["cid:envelope"]
      assert LazyHTML.text(LazyHTML.query(doc, "h1")) =~ "<Alex>"
      assert LazyHTML.text(LazyHTML.query(doc, "a")) =~ unquote(action)
      assert LazyHTML.attribute(LazyHTML.query(doc, "a"), "href") == [url, url]
      assert {:ok, _} = Apology.Mailer.deliver(email)
      assert_email_sent(email)
    end
  end
end
