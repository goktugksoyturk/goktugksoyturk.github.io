#!/usr/bin/env python3
"""Check search metadata, links and data files for the research pages.

Run from anywhere: python3 tools/check-research-seo.py
"""
import csv, html, json, re, struct, sys
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://goktugsoyturk.dev"
errors = []


def local(path):
    p = ROOT / unquote(path).lstrip("/")
    return p / "index.html" if path.endswith("/") else p


def data_rows(page):
    table = page.split("<table data-source>")[1].split("</table>")[0]
    rows = [re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", r) for r in re.findall(r"<tr>(.*?)</tr>", table)]
    return [[html.unescape(c).replace(",", "").replace("%", "") for c in r] for r in rows[1:]]


pages = sorted((ROOT / "research").rglob("index.html"))
urls, titles, descs = set(), set(), set()
for f in pages:
    t = f.read_text(encoding="utf-8")
    rel = f.parent.relative_to(ROOT).as_posix()
    url = f"{BASE}/{rel}/"
    urls.add(url)

    def check(ok, msg):
        if not ok:
            errors.append(f"{rel}: {msg}")

    def meta(key):
        found = re.findall(rf'<meta (?:name|property)="{re.escape(key)}" content="([^"]*)"', t)
        check(len(found) == 1, f"{key} appears {len(found)} times")
        return html.unescape(found[0]) if found else ""

    title = html.unescape(re.search(r"<title>(.*?)</title>", t).group(1))
    desc = meta("description")
    check(25 <= len(title) <= 65, f"title has {len(title)} characters")
    check(70 <= len(desc) <= 165, f"description has {len(desc)} characters")
    check(title not in titles and desc not in descs, "title or description is not unique")
    titles.add(title)
    descs.add(desc)
    check(re.findall(r'rel="canonical" href="([^"]+)"', t) == [url], "wrong canonical")
    check(meta("og:url") == url, "wrong og:url")
    check("noindex" not in meta("robots"), "page is noindex")
    check(len(re.findall(r"<h1[ >]", t)) == 1, "needs exactly one h1")

    img = local(urlsplit(meta("og:image")).path)
    check(img.is_file() and struct.unpack(">II", img.read_bytes()[16:24]) == (1200, 630), "share image missing or not 1200x630")

    blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', t, re.S)
    check(len(blocks) == 1, "needs one JSON-LD block")
    graph = json.loads(blocks[0])["@graph"]
    types = {n["@type"] for n in graph}
    check({"Person", "BreadcrumbList"} <= types, "missing Person or BreadcrumbList")
    check(("CollectionPage" if rel == "research" else "Article") in types, "missing main type")
    check("Dataset" in types or "<table data-source>" not in t, "data table without Dataset")
    for n in graph:
        if n["@type"] == "Dataset":
            file = local(urlsplit(n["distribution"][0]["contentUrl"]).path)
            check(file.is_file(), "CSV is missing")
            if file.is_file():
                check(list(csv.reader(file.open()))[1:] == data_rows(t), "CSV does not match the table")

    ids = re.findall(r'\bid="([^"]+)"', t)
    check(len(ids) == len(set(ids)), "duplicate id")
    for link in re.findall(r'(?:href|src)="([^"]+)"', t):
        if link.startswith("#"):
            check(link[1:] in ids, f"broken anchor {link}")
        elif link.startswith("/"):
            check(local(urlsplit(link).path).is_file(), f"broken link {link}")

sitemap = set(re.findall(r"<loc>(.*?)</loc>", (ROOT / "sitemap.xml").read_text()))
if sitemap != urls:
    errors.append(f"sitemap does not match pages: {sitemap ^ urls}")
if f"Sitemap: {BASE}/sitemap.xml" not in (ROOT / "robots.txt").read_text():
    errors.append("robots.txt does not link the sitemap")

print("\n".join(errors) if errors else f"OK: {len(pages)} pages checked")
sys.exit(bool(errors))
