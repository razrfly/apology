"""Rebuild the static social assets and crawlable story pages with Pillow and librsvg."""
from pathlib import Path
from html import escape, unescape
from hashlib import sha256
import io
import json
import re
import subprocess
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
static = root / "priv/static"
cards = static / "brand-assets/share"
cards.mkdir(exist_ok=True)
origin = "https://apolojee.com"
pages = []
fonts = Path("/System/Library/Fonts/Supplemental")
svg = (static / "brand-assets/postscript.svg").read_text().replace("#56321b", "#181b15")
logo = Image.open(io.BytesIO(subprocess.check_output(
    ["rsvg-convert", "-w", "88", "-h", "88"], input=svg.encode()
))).convert("RGBA")


def card(slug, headline, caption):
    ink = "#181b15"
    lime = "#d5ff3f"
    image = Image.new("RGB", (1200, 630), "#f6f7ee")
    draw = ImageDraw.Draw(image)
    bold = str(fonts / "Arial Bold.ttf")
    image.paste(logo, (60, 38), logo)
    draw.text((157, 48), "apolojee", font=ImageFont.truetype(bold, 54), fill=ink)
    draw.text((1128, 76), "apolojee.com", font=ImageFont.truetype(bold, 28), anchor="rm", fill=ink)
    for size in range(124, 48, -2):
        font = ImageFont.truetype(bold, size)
        lines = [""]
        for word in headline.split():
            line = (lines[-1] + " " + word).strip()
            if font.getlength(line) > 1050:
                lines.append(word)
            else:
                lines[-1] = line
        if len(lines) * size <= 310 and max(map(font.getlength, lines)) <= 1050:
            break
    for i, line in enumerate(lines):
        draw.text((68, 318 + (i - (len(lines)-1)/2)*size), line, anchor="lm", fill=ink, font=font)
    draw.rectangle((0, 500, 1200, 630), fill=lime)
    label = ImageFont.truetype(bold, 36)
    assert label.getlength(caption) < 1060, caption
    draw.text((72, 565), caption, anchor="lm", font=label, fill=ink)
    buffer = io.BytesIO()
    image.save(buffer, "PNG", optimize=True)
    data = buffer.getvalue()
    name = slug + "-" + sha256(data).hexdigest()[:10] + ".png"
    (cards / name).write_bytes(data)
    return "/brand-assets/share/" + name


def metadata(path, headline, description, caption, public=True, artwork=None):
    url = origin + path
    title = headline + " · Apolojee"
    story = path.startswith("/famous/") or path == "/social-media-and-apologies"
    artwork = artwork or headline
    image = card(path.split("/")[-1] or "home", artwork, caption)
    pages.append(dict(path=path, title=title, description=description, image=image))
    tags = {"description": description, "robots": "index, follow" if public else "noindex, nofollow",
            "og:type": "article" if story else "website", "og:site_name": "Apolojee", "og:url": url,
            "og:title": title, "og:description": description, "og:image": origin + image,
            "og:image:type": "image/png", "og:image:width": "1200", "og:image:height": "630",
            "og:image:alt": artwork + " — " + caption, "twitter:card": "summary_large_image"}
    for key in ["title", "description", "image", "image:alt"]:
        tags["twitter:" + key] = tags["og:" + key]
    head = [f'<title>{escape(title)}</title>', f'<link rel="canonical" href="{url}">']
    for key, value in tags.items():
        attr = "property" if key.startswith("og:") else "name"
        head.append(f'<meta {attr}="{key}" content="{escape(value)}">')
    if public:
        graph = {"@context": "https://schema.org", "@type": "Article" if story else "WebPage",
                 "name": title, "description": description, "url": url, "image": origin + image,
                 "isPartOf": {"@type": "WebSite", "name": "Apolojee", "url": origin + "/"}}
        if story:
            graph["headline"] = headline
        head.append('<script type="application/ld+json">' + json.dumps(graph, ensure_ascii=False).replace("<", "\\u003c") + '</script>')
    return "<!-- share -->\n" + "\n".join(head) + "\n<!-- /share -->"


def replace_head(source, head):
    return re.sub(r"<!-- share -->.*?<!-- /share -->|<title>.*?</title>", lambda _: head, source, count=1, flags=re.S)


for file, path, title, description, caption in [
    ("public-home", "/", "Write or request an apology", "Write a private letter to one person, share it by link and give them time to respond. Start with an example or use your own words.", "Say it directly."),
    ("public-why", "/why-we-exist", "Why we exist", "Discover why Apolojee gives two people a private place to acknowledge hurt, take responsibility and respond in their own time.", "Room for a private conversation."),
    ("public-guide", "/how-apologies-work", "How apologies work", "Compare apology drafts, explore conditional apologies and learn how timing and responsibility affect acceptance.", "The words, the timing and the response"),
    ("public-psychology", "/psychology-of-apology", "The psychology of apology", "Explore guilt, repair, forgiveness and trust through one broken promise, from Freud and Kant to modern apology research.", "Guilt, repair and forgiveness"),
    ("public-social", "/social-media-and-apologies", "Did the internet make us worse at saying sorry?", "Explore research on public apologies, online outrage and forgiveness through interactive charts and Mark Zuckerberg’s public statements.", "Social media and apologies"),
    ("public-how", "/how-it-works", "How Apolojee works", "Learn how to write an apology or request one, share a private invitation and keep your return link to read a reply.", "Write. Share. Respond."),
    ("entry-comparison", "/accountability", "Public accountability", "Compare a Change.org petition, a BBB complaint and a CFPB complaint. Learn who receives each one and what a response can mean.", "Where does a complaint go?"),
    ("entry-change-org", "/accountability/change-org", "Who gets your money on Change.org?", "Follow the history of Change.org’s business model and learn what paid petition promotion buys and who receives the money.", "A history of paid petition promotion"),
    ("entry-archive", "/famous", "Famous apologies", "Explore historical letters, public statements and personal accounts of apologies, with the context and sources behind each exchange.", "Letters and stories from 1653 to 2025"),
    ("hub", "/brand", "Brand and design", "Explore the Postscript logo, design studies and social card previews for Apolojee.", "Design and social cards"),
]:
    file = static / ("brand-" + file + ".html")
    file.write_text(replace_head(file.read_text(), metadata(path, title, description, caption, path != "/brand")))

archive = (static / "brand-entry-archive.html").read_text()
entries = re.findall(r'<article hidden data-story="[a-z-]+" data-slug="([a-z-]+)"[^>]*>(.*?)</article>', archive, re.S)
stories = dict(entries)
if len(entries) != len(stories) or len(entries) != archive.count("<article hidden data-story="):
    raise ValueError("Check archive story slugs for duplicates or unsupported characters")
def listing(slug, body):
    people = re.search(r"<h2>(.*?)</h2>", body)[1]
    title = re.search(r"<h1.*?>(.*?)</h1>", body)[1]
    return f'<li><a href="/famous/{slug}">{people} · {title}</a></li>'


links = "".join(listing(slug, body) for slug, body in stories.items())
archive = re.sub(r"<noscript>.*?</noscript>", "", archive, flags=re.S)
archive = archive.replace('<div class="shelf">', '<noscript><ul>' + links + '</ul></noscript><div class="shelf">')
(static / "brand-entry-archive.html").write_text(archive)
out = static / "stories"
out.mkdir(exist_ok=True)
for slug, content in stories.items():
    def field(name):
        return unescape(re.search(f'class="{name}">(.*?)</span>', content)[1])
    sender, recipient = field("sender"), field("recipient")
    title = f"{sender}’s Apology to {recipient}"
    if slug in {"conor-mcgregor-absolutely-nobody", "apple-samsung-a-court-ordered-notice", "lizzo-a-new-version-of-grrrls"}:
        title = sender + " · " + unescape(re.search(r'<h1.*?>(.*?)</h1>', content)[1])
    attribution = f"{sender} · {field('year')}"
    if slug == "lincoln-to-grant":
        attribution = "Abraham Lincoln to Ulysses S. Grant · 13 July 1863"
    caption = unescape(re.search(r'<h1.*?>(.*?)</h1>', content)[1])
    summary = re.search(r'<p>(.*?)</p>', content)
    description = unescape(summary[1]) if summary else caption
    if len(description) > 165:
        description = description[:160].rsplit(" ", 1)[0].rstrip(".,") + "…"
    excerpt = re.search(r'<span class="excerpt">([^<]+)</span>|<blockquote(?: lang="[a-z-]+")?>([^<]+)</blockquote>', content)
    if excerpt and slug != "apple-samsung-a-court-ordered-notice":
        quote = unescape(excerpt[1] or excerpt[2])
        description = f"“{quote}”"
        if len(description) <= 140:
            caption = description
        if len(description) < 100:
            description += f" — {attribution}"
    head = metadata("/famous/" + slug, title, description, attribution, artwork=caption)
    nxt = list(stories)[(list(stories).index(slug)+1) % len(stories)]
    body = f'<article><a href="/famous">← All apologies</a>{content}<a class="next-story" href="/famous/{nxt}">Next story →</a></article>'
    page = archive.split('<section id="catalog">')[0] + body + '</main>' + archive.split('</main>')[1]
    preview = '<script defer src="/brand-assets/story-summary.js"></script>'
    page = re.sub(r'<script[^>]+src="/brand-assets/archive.js"></script>', preview, page)
    (out / (slug + ".html")).write_text(replace_head(page, head))

urls = [origin + page["path"] for page in pages if page["path"] != "/brand"]
(static / "sitemap.xml").write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    "".join(f"<url><loc>{url}</loc></url>\n" for url in urls) + "</urlset>\n")
thread = metadata("/thread", "A private exchange", "Open Apolojee to write or respond to a private letter.", "Say it directly.", False)
(cards / "thread.html").write_text(thread)
(cards / "pages.json").write_text(json.dumps(pages, ensure_ascii=False, indent=2) + "\n")
