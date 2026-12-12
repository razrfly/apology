"""Generate or check the editorial inventory against the static archive."""
import argparse
import csv
import hashlib
import html
import io
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
static = root / "priv/static"
photos = static / "brand-assets/portraits"
report = root / "docs/archive-audit.csv"
archive = (static / "brand-entry-archive.html").read_text()
people = json.loads((photos / "people.json").read_text())
groups = json.loads(re.search(r"const groups = (\{.*?\})", (photos / "bylines.js").read_text(), re.S)[1])
categories = set(re.findall(r'^  \["([a-z]+)", "', (photos.parent / "archive.js").read_text(), re.M))
languages = set(re.findall(r'<option value="([a-z]{2})">', archive))
no_photo = {"Elwin Wilson", "Jacqueline Roque", "Jaclyn Hill", "Chrissey Clarke"}
summaries = {
    "gerard-malanga-a-painting-offered-under-the-wrong-name": "Seek original statement beyond biography",
    "claude-monet-a-late-reply-in-purple-ink": "Check manuscript against auction catalog",
    "jacqueline-roque-a-late-letter-signed-with-pablo-picasso": "Verify Roque's wording in manuscript",
    "beethoven-to-breuning": "Seek museum transcription",
    "dickens-to-alfred": "Seek text beyond catalog",
    "twain-whittier-dinner": "Find letter beyond account of sending it",
    "gandhi-to-his-father": "Later recollection only",
    "west-to-swift": "Private call",
    "armstrong-to-andreu": "Private call",
    "obama-to-harris": "Private call",
    "elton-john-to-madonna": "Recalled private conversation",
    "larry-bird-caught-up-in-a-victory-rally": "Seek direct words beyond reported explanation",
    "ninja-to-icyfive": "Seek archived original post",
}

def portrait(name):
    return " | ".join(people[n]["source"] for n in groups.get(name, [name]) if n in people)

def clean(value):
    return html.unescape(re.sub("<[^>]+>", "", value)).strip()

def inventory():
    for name, person in people.items():
        filename = person["file"]
        if not all(person.get(k) for k in ("source", "credit", "license", "licenseUrl")):
            raise ValueError(f"{name} needs portrait attribution")
        if (hashlib.sha256((photos / filename).read_bytes()).hexdigest() != person["webpSha256"]
                or not (photos / "thumbs" / filename).stat().st_size):
            raise ValueError(f"Check portrait and thumbnail for {name}")

    seen = set()
    ids = set()
    entries = re.findall(r'<article hidden data-story="([^"]+)" data-slug="([^"]+)" data-categories="([^"]*)"[^>]*>(.*?)</article>', archive, re.S)
    if not entries or len(entries) != archive.count("<article"):
        raise ValueError("Unrecognized archive markup")
    for key, slug, tags, body in entries:
        def field(pattern):
            match = re.search(pattern, body, re.S)
            if not match or not clean(match[1]):
                raise ValueError(f"{slug} missing {pattern}")
            return clean(match[1])

        if slug in seen or key in ids or not tags.strip() or set(tags.split()) - categories:
            raise ValueError(f"Check slug, ID and categories for {slug}")
        seen.add(slug)
        ids.add(key)
        if body not in (static / "stories" / f"{slug}.html").read_text():
            raise ValueError(f"Rebuild {slug} with scripts/share.py")
        sender, recipient, year, medium = [
            field(f'class="{label}">(.*?)</span>') for label in ("sender", "recipient", "year", "medium")
        ]
        field(r"<h1[^>]*>(.*?)</h1>")
        context = field(r"<p>(.*?)</p>")
        sources = re.findall(r'href="(https://[^"]+)"', body.split("<h3>Source")[-1])
        if "<h3>Source" not in body or not sources or not year.isdigit():
            raise ValueError(f"Check date and citations for {slug}")
        organization = "brands" in tags.split()
        if not organization and not portrait(sender) and sender not in no_photo:
            raise ValueError(f"Find or document a portrait for {sender}")
        quoted = bool(re.search(r"<blockquote[^>]*>\s*\S.+?</blockquote>", body, re.S))
        if not quoted and slug not in summaries:
            raise ValueError(f"Find or document wording for {slug}")
        preview = "Excerpt" if quoted else "Summary only"
        language = re.search(r'<blockquote lang="([^"]+)"', body)
        code = language[1] if language else ("en" if quoted else "")
        if code and code not in languages:
            raise ValueError(f"Missing language filter for {slug}")
        if code and code != "en":
            field(r'<span class="translation" lang="en">(.*?)</span>')
            preview = "English translation"
        elif medium.startswith("Translated ") and quoted:
            preview = "Translated edition"
        video = ""
        caption = ""
        if 'class="recording"' in body:
            if not quoted:
                raise ValueError(f"{slug} needs a sourced excerpt for its phone preview")
            video = field(r'<figure class="recording">.*?href="(https://www.youtube.com/watch\?v=[\w-]{11})"')
            caption = field(r"<figcaption>(.*?)</figcaption>")
        elif medium in {"Video", "Video call", "Television", "Press conference"}:
            raise ValueError(f"Check original recording for {slug}")
        yield [f"https://apolojee.com/famous/{slug}", sender, recipient, year, tags, medium,
               len(context.split()), "Excerpt" if quoted else summaries[slug],
               portrait(sender) or ("Organization" if organization else "Need verified reusable portrait"),
               portrait(recipient) or "No image (may be group or private)",
               video, caption, code, preview, " | ".join(map(html.unescape, sources))]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if the saved inventory is stale")
    args = parser.parse_args()
    output = io.StringIO()
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["Page", "Sender", "Recipient", "Year", "Categories", "Medium", "Context words",
                     "Wording", "Sender portrait", "Recipient portrait", "Video", "Recording scope", "Excerpt language", "Phone preview", "Sources"])
    rows = list(inventory())
    writer.writerows(rows)
    if args.check:
        if report.read_text() != output.getvalue():
            raise SystemExit("Refresh docs/archive-audit.csv with python3 scripts/audit_archive.py")
    else:
        report.write_text(output.getvalue())
    print(f"{len(rows)} stories checked")
