# MIX_ENV=test mix run --no-start scripts/preview_letters.exs
dir = Path.expand("tmp/letter-emails")
File.mkdir_p!(dir)

cards =
  for style <- [:lime, :dark],
      {kind, label, name} <- [
        {:apology, "Apology", "Cindy"},
        {:request, "Request", "Jeff"},
        {:response, "Reply", nil}
      ] do
    email =
      Apology.LetterEmail.build(
        kind,
        "demo@example.invalid",
        name,
        if(kind == :response,
          do:
            "https://example.invalid/write?view=letters&box=sent&letter=00000000-0000-4000-8000-000000000000",
          else: "https://example.invalid/letter/sample"
        ),
        style
      )

    file = if style == :lime, do: Atom.to_string(kind), else: "#{kind}-dark"
    File.write!(Path.join(dir, "#{file}.html"), email.html_body)
    File.write!(Path.join(dir, "#{kind}.txt"), email.text_body)

    """
    <section>
      <h2>#{label} · #{style}</h2>
      <p>#{email.subject}</p>
      <iframe title="#{label} #{style} email" sandbox src="#{file}.html"></iframe>
      <a href="#{file}.html">Full width</a> · <a href="#{kind}.txt">Plain text</a>
    </section>
    """
  end

File.write!(Path.join(dir, "index.html"), """
<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Apolojee · Email previews</title>
<style>
body{max-width:1320px;margin:4% auto;padding:0 2%;background:#f6f7ee;color:#181b16;font:16px system-ui}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:32px}
h1{font:600 clamp(32px,4vw,46px) system-ui;margin:20px 0}
h2{font-size:20px;margin-bottom:0}p{margin:6px 0 16px;color:#51594a}
iframe{width:100%;height:615px;border:0;border-radius:16px;display:block;margin-bottom:14px}
a{color:#181b16;text-underline-offset:4px}a:hover{color:#152f61}
</style>
<h1>Private letters</h1><p>Apolojee email previews · Fictional examples with inactive links</p>
<main>#{cards}</main></html>
""")

IO.puts(Path.join(dir, "index.html"))
