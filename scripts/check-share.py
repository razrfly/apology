"""Check rendered crawler responses against the brand gallery, without executing JavaScript."""
import json
import re
import struct
import subprocess
import sys
import xml.etree.ElementTree as ET
from html import unescape

base = sys.argv[1].rstrip("/")
origin = "https://apolojee.com"


def fetch(path):
    return subprocess.check_output(["curl", "-fsSL", "--max-time", "15", "-A", "facebookexternalhit/1.1", base + path])


pages = json.loads(fetch("/brand-assets/share/pages.json"))
sitemap = {item.text for item in ET.fromstring(fetch("/sitemap.xml")).findall("./{*}url/{*}loc")}
if "--archive" in sys.argv:
    pages = [p for p in pages if p["path"].startswith("/famous-apologies")]
    assert len(pages) > 1
    assert {origin + p["path"] for p in pages} == {url for url in sitemap if url.startswith(origin + "/famous-apologies")}
else:
    assert sitemap == {origin + p["path"] for p in pages if p["path"] not in ["/brand", "/thread"]}
assert "Sitemap: " + origin + "/sitemap.xml" in fetch("/robots.txt").decode()
assert len(set(p["image"] for p in pages)) == len(pages)
for page in pages:
    path = page["path"]
    html = fetch(path).decode()
    head = html.split("</head>")[0]
    assert len(re.findall("<title>", head)) == 1, path
    assert re.findall('rel="canonical" href="([^"]+)"', head) == [origin + path], path
    for key, value in {
        "description": page["description"], "og:url": origin + path,
        "og:title": page["title"], "twitter:title": page["title"],
        "og:description": page["description"], "twitter:description": page["description"],
        "og:image": origin + page["image"], "twitter:image": origin + page["image"],
        "twitter:card": "summary_large_image", "og:image:width": "1200", "og:image:height": "630",
        "robots": "index, follow" if origin + path in sitemap else "noindex, nofollow"
    }.items():
        values = re.findall(f'(?:property|name)="{key}" content="([^"]+)"', head)
        assert list(map(unescape, values)) == [value], (path, key, values)
    if origin + path in sitemap:
        graph = json.loads(re.search(r'application/ld\+json">(.+?)</script>', head)[1])
        assert graph["url"] == origin + path
    image = fetch(page["image"])
    assert image.startswith(b"\x89PNG") and struct.unpack(">II", image[16:24]) == (1200, 630), path
    print("OK", path)
