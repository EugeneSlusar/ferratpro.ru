#!/usr/bin/env python3
"""Post-deploy smoke check; no credentials or product data written to disk."""

import json
import sys
from urllib.request import urlopen

base = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "https://ferratpro.ru"
paths = (
    "/", "/catalog.html", "/category.html", "/product.html",
    "/selection-guide.html", "/cart.html",
    "/assets/visual/hero-exhaust.webp",
    "/assets/visual/promo-abstract.webp",
    "/assets/visual/category-exhaust.webp",
    "/assets/visual/hero-moscow.svg",
    "/assets/visual/hero-road.svg",
    "/assets/visual/hero-sedan.svg",
    "/assets/visual/hero-vesta-motion.webp",
    "/assets/visual/hero-vesta-motion-8edd4579fa6a.webp",
    "/assets/visual/hero-vesta-exhaust-xray-37884cfab6ae.webp",
    "/assets/visual/hero-moscow-background.webp",
    "/assets/visual/hero-tolyatti.webp",
    "/assets/visual/hero-vladikavkaz.webp",
    "/assets/hero-slideshow.js",
    "/assets/hero-xray.js",
)

for path in paths:
    with urlopen(base + path, timeout=20) as response:
        body = response.read()
        if response.status != 200 or not body:
            raise SystemExit(f"{path}: no content")
        if path.endswith(".webp") and (body[:4] != b"RIFF" or body[8:12] != b"WEBP"):
            raise SystemExit(f"{path}: invalid WebP")
        if path.endswith(".svg") and b"<svg" not in body[:200]:
            raise SystemExit(f"{path}: invalid SVG")
        print(f"{path}: HTTP {response.status}, {len(body)} bytes")

with urlopen(base + "/api/catalog.php", timeout=20) as response:
    products = json.load(response)
if not isinstance(products, list) or not products:
    raise SystemExit("Catalog API did not return products")
private = {"source_sku", "source_url", "source_price_rub", "stock_quantity"}
if any(private.intersection(item) for item in products):
    raise SystemExit("Private catalog fields exposed in the public API")
if any(not item["approved"] and (item["price_rub"] is not None or item["available"]) for item in products):
    raise SystemExit("Draft products expose a price or cart availability")
print(f"Catalog API: {len(products)} products, {sum(len(item['vehicles']) for item in products)} fitments")
