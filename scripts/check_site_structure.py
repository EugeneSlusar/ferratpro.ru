#!/usr/bin/env python3
"""Offline deploy preflight: pages, local assets, catalog draft integrity."""

import json
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1] / "public_html"


class References(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if values.get("id"):
            self.ids.add(values["id"])
        for attr in ("href", "src"):
            if values.get(attr):
                self.refs.append((tag, attr, values[attr]))


for page in sorted(ROOT.glob("*.html")):
    html = References()
    html.feed(page.read_text(encoding="utf-8"))
    for tag, attr, url in html.refs:
        parts = urlsplit(url)
        if parts.scheme or parts.netloc or url.startswith(("mailto:", "tel:", "data:")):
            continue
        if parts.path:
            target = ROOT / unquote(parts.path).lstrip("/") if parts.path.startswith("/") else page.parent / unquote(parts.path)
            if not target.is_file() and not (target.is_dir() and (target / "index.html").is_file()):
                raise SystemExit(f"{page.name}: missing {attr}={url}")
        if parts.fragment and (not parts.path or parts.path in (page.name, "/" if page.name == "index.html" else "")):
            if parts.fragment not in html.ids:
                raise SystemExit(f"{page.name}: missing #{parts.fragment}")
    print(f"{page.name}: {len(html.refs)} links/assets OK")

for image in ("hero-exhaust.webp", "promo-abstract.webp", "category-exhaust.webp", "hero-vesta-motion.webp", "hero-vesta-motion-8edd4579fa6a.webp", "hero-vesta-exhaust-xray-37884cfab6ae.webp", "hero-moscow-background.webp", "hero-tolyatti.webp", "hero-vladikavkaz.webp"):
    file = ROOT / "assets/visual" / image
    data = file.read_bytes()
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise SystemExit(f"{image}: invalid WebP")
    if image.startswith("hero-vesta-") and (data[12:16] != b"VP8X" or not data[20] & 0x10):
        raise SystemExit(f"{image}: no transparent alpha channel")
    if image in ("hero-vesta-motion-8edd4579fa6a.webp", "hero-vesta-exhaust-xray-37884cfab6ae.webp"):
        width = int.from_bytes(data[24:27], "little") + 1
        height = int.from_bytes(data[27:30], "little") + 1
        if (width, height) != (1774, 887):
            raise SystemExit(f"{image}: unexpected image dimensions")

for image in ("model-granta-20261207.webp", "model-vesta-20261207.webp", "model-priora-20261207.webp", "model-kalina-20261207.webp", "model-niva-legend-20261207.webp", "model-largus-20261207.webp", "model-xray-20261207.webp", "model-chevrolet-niva-20261207.webp"):
    data = (ROOT / "assets/visual" / image).read_bytes()
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP" or data[12:16] != b"VP8X" or not data[20] & 0x10:
        raise SystemExit(f"{image}: invalid transparent WebP")
    width = int.from_bytes(data[24:27], "little") + 1
    height = int.from_bytes(data[27:30], "little") + 1
    if (width, height) != (480, 240):
        raise SystemExit(f"{image}: unexpected image dimensions")

drafts = json.loads((ROOT / "assets/catalog-review.json").read_text(encoding="utf-8"))
seed = json.loads((ROOT.parent / "data/catalog-seed.json").read_text(encoding="utf-8"))
if len(drafts) != 446 or len(seed) != 446 or sum(len(item["vehicles"]) for item in drafts) != 323:
    raise SystemExit("Draft catalog count or fitments changed unexpectedly")
if [item["id"] for item in drafts] != [item["id"] for item in seed]:
    raise SystemExit("Draft catalog and seed no longer match")
print("Images and 446 draft products / 323 fitments OK")
