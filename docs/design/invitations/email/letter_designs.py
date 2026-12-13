"""Generate a local design review board. No live invitations or network assets."""
from pathlib import Path
from base64 import b64encode

root = Path(__file__).resolve().parents[4]
out = Path(__file__).resolve().parent
out.mkdir(parents=True, exist_ok=True)
mark = b64encode((root / "priv/static/brand-assets/postscript.svg").read_bytes()).decode()
logo = f'<b class="brand"><img alt="" src="data:image/svg+xml;base64,{mark}">apolojee</b>'
styles = """
*{box-sizing:border-box}
body{margin:0;background:#ebeff3;color:#132942;font:16px/1.5 system-ui,sans-serif}
main{width:min(1150px,94%);margin:30px auto 50px}
header,nav,.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
h1{font:normal 34px Georgia;margin:0}
nav{gap:4px;background:white;padding:5px;border-radius:28px}
nav a{font-size:14px;padding:8px 14px;border-radius:23px;color:inherit;text-decoration:none}
nav a:hover{background:#edf4fe}nav [aria-current]{background:#152f61!important;color:white}
main>p{font-size:14px;color:#506178;margin:10px 0 0}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:26px}
h2{font-size:16px;margin:20px 0 10px;font-weight:600}
article{min-height:526px;overflow:hidden;background:white;box-shadow:0 2px 6px #182f5010}
.brand{display:inline-flex;align-items:center;font:bold 23px Georgia;letter-spacing:-1.4px}
.brand img{width:37px;margin-right:3px;filter:brightness(.5) saturate(.5)}
h3{margin:0;font:normal 40px/1.08 Georgia;letter-spacing:-1.6px;text-wrap:balance}
article p{margin:16px 0 22px;max-width:39ch}
.cta{display:inline-block;font:600 16px system-ui;padding:14px 23px;text-decoration:none}
small{display:block;font:13px/1.5 system-ui}
small a{color:inherit;display:block;margin-top:5px;overflow-wrap:anywhere}
.tag{font:12px monospace;letter-spacing:1.6px;text-transform:uppercase}
.paper{background:#fffaf0;color:#52331f;padding:30px 8%;border-top:5px solid #aa492e;font-family:Georgia}
.paper .row{border-bottom:3px double #cbbba6;padding-bottom:17px;margin-bottom:32px}
.paper h3{font-style:italic;font-size:43px}
.paper p{font-size:18px}
.paper .cta{color:#943b20;padding:0 0 5px;border-bottom:1px solid;font:italic 21px Georgia}
.paper small{margin-top:32px;border-top:1px solid #dbcebb;padding-top:16px;color:#725846}
.signal .top{background:#122f66;color:white;padding:23px 7% 32px}
.signal img{filter:brightness(0) invert(1)}
.signal h3{font:650 46px/1.03 system-ui;letter-spacing:-2.3px;margin-top:32px}
.signal .tag{color:#afe2ff}
.signal .bottom{padding:10px 7% 26px}
.signal .cta{background:#104bc6;color:white;border-radius:9px;display:block;text-align:center}
.signal small{margin-top:22px;color:#53617a}
.seal{text-align:center;background:#e2f1e9;color:#123e35;padding:28px 7%}
.envelope{position:relative;margin:10px auto 28px;width:128px;height:80px;background:#fffdf6;border-radius:5px;box-shadow:0 8px 13px #164f371a;transform:rotate(-6deg)}
.envelope:before{content:"";position:absolute;inset:0;background:#c4dcca;clip-path:polygon(0 0,100% 0,50% 70%)}
.envelope:after{content:"";position:absolute;inset:0;background:#f6f3e7;clip-path:polygon(0 0,100% 0,50% 66%)}
.envelope b{position:absolute;z-index:1;top:31px;left:45px;border-radius:50%;background:#14604a;width:38px;height:38px}
.envelope img{filter:brightness(0) invert(1);width:34px}
.seal p,.seal small{margin-inline:auto;max-width:38ch}
.seal .cta{border-radius:40px;background:#124d40;color:white}
.seal small{margin-top:22px;color:#386357}
.seal strong{display:block;font:bold 19px Georgia;letter-spacing:-1px;margin-top:19px}
.note{padding:34px 9%;color:#252332}
.note .brand{color:#5633b2}
.note img{filter:brightness(0) saturate(100%) invert(26%) sepia(80%) saturate(1755%) hue-rotate(235deg)}
.note h3{font:600 24px/1.25 system-ui;letter-spacing:-.7px;margin:39px 0 16px}
.note .cta{color:#5939ae;padding:0;text-decoration:underline;text-underline-offset:5px}
.note small{border-top:1px solid #dedbe7;padding-top:16px;color:#625f71}
.note .sign{margin:28px 0;font:italic 21px Georgia;color:#583b9b}
@media(max-width:850px){.grid{grid-template-columns:1fr}main{max-width:550px}article{min-height:auto}.signal h3,.paper h3,h3{font-size:34px}nav a{padding:8px 10px}.tag{font-size:10px}}
"""
for kind, title, body, action in [
    ("Apology", "Cindy sent you an apology.", "Read it whenever you’re ready. You can reply without an account, or leave it there.", "Read the apology"),
    ("Request", "Jeff asked for an apology.", "You can read what happened from their perspective. You decide whether to reply. No account needed.", "Read the request"),
    ("Reply", "Morgan replied to your letter.", "You can read the reply alongside your original letter in Apolojee.", "Read the reply"),
]:
    nav = "".join(f'<a {"aria-current=page" if k == kind else ""} href="design-{k}.html">{k}</a>' for k in ("Apology","Request","Reply"))
    warning = "Sign in with the account you used to send your letter." if kind == "Reply" else "Keep this link private. Anyone with it may be able to read the letter."
    url = f'https://example.invalid/{kind.lower()}/sample'
    foot = f'<small>{warning}<a href="{url}">{url}</a></small>'
    cta = f'<a class="cta" href="{url}">{action}</a>'
    content = f'<h3>{title}</h3><p>{body}</p>{cta}'
    (out / f"design-{kind}.html").write_text(f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Apolojee · {kind} designs</title><style>{styles}</style>
<main><header><h1>Four ways to send a letter</h1><nav>{nav}</nav></header>
<p>Apolojee &lt;letters@apolojee.com&gt; · Design previews with inactive links</p>
<div class="grid">
<section><h2>A · Letterpress</h2><article class="paper"><div class="row">{logo}<span class="tag">Private letter</span></div>{content}{foot}</article></section>
<section><h2>B · Signal</h2><article class="signal"><div class="top"><div class="row">{logo}<span class="tag">Private</span></div><h3>{title}</h3></div><div class="bottom"><p>{body}</p>{cta}{foot}</div></article></section>
<section><h2>C · Sealed envelope</h2><article class="seal"><div class="envelope"><b><img alt="" src="data:image/svg+xml;base64,{mark}"></b></div>{content}{foot}<strong>apolojee</strong></article></section>
<section><h2>D · Personal note</h2><article class="note">{logo}<h3>{title}</h3><p>{body}</p>{cta}<div class="sign">The Apolojee team</div>{foot}</article></section>
</div></main></html>""")

    envelope_styles = """
    body{background:#e8eae2;color:#181b16}
    main>p{color:#51594a}
    nav a:hover{background:#f6f7ee}nav [aria-current]{background:#181b16!important}
    h1{font:650 clamp(25px,4vw,36px) system-ui;letter-spacing:-.05em}
    .seal{--sheet:#fff;--fold:#f6f7ee;--edge:#b8beaf;--wax:#181b16;--button:#181b16;--label:#f6f7ee;
      background:#f6f7ee;color:#181b16;min-height:0;padding:26px 6%;border-radius:14px}
    .seal .envelope{background:var(--sheet);box-shadow:0 10px 18px #15161720,0 1px 3px #15161724}
    .envelope:before{background:var(--edge)}
    .envelope:after{background:var(--fold)}
    .envelope b{background:var(--wax);box-shadow:0 2px 4px #15161730;display:grid;place-items:center}
    .seal .cta{background:var(--button);color:var(--label);min-width:190px}
    .seal small{color:#51594a}
    .seal strong{letter-spacing:-.045em;font:700 19px system-ui}
    .quiet{--wax:#d3ff44;--sheet:#222426;--fold:#44464a;--edge:#151617}
    .quiet img,.night img{filter:brightness(0)}
    .bright{background:#fff;--sheet:#d3ff44;--fold:#b0d635;--edge:#9fc91a}
    .bright .envelope{transform:rotate(5deg)}
    .bright h3,.night h3{font:650 34px/1.08 system-ui;letter-spacing:-.05em}
    .night{background:#151617;color:#f4f4eb;--button:#d3ff44;--label:#162000;--wax:#d3ff44}
    .night small{color:#bec1b9}
    .night .envelope{transform:rotate(0)}
    .band{background:linear-gradient(#d3ff44 100px,#fff 100px)}
    .band h3{font-style:italic}
    .band .envelope{transform:rotate(-10deg)}
    """
    versions = [
        ("quiet", "C1 · Charcoal on cream"),
        ("bright", "C2 · Lime envelope"),
        ("night", "C3 · After dark"),
        ("band", "C4 · Lime letterhead"),
    ]
    cards = "".join(f"""
    <section><h2>{label}</h2><article class="seal {variant}">
      <div class="envelope"><b><img alt="" src="data:image/svg+xml;base64,{mark}"></b></div>
      {content}{foot}<strong>apolojee</strong>
    </article></section>""" for variant, label in versions)
    (out / f"envelopes-{kind}.html").write_text(f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Apolojee · Sealed envelopes</title><style>{styles}{envelope_styles}</style>
<main><header><h1>Sealed envelopes</h1><nav>{nav.replace('design-', 'envelopes-')}</nav></header>
<p>Signal Direct · letters@apolojee.com · Inactive preview links</p>
<div class="grid">{cards}</div></main></html>""")
