#!/usr/bin/env python3
"""Fingerprint static asset URLs; nginx caches /assets/ for one year.

Run after changing any asset: python3 scripts/version_assets.py
CI checks that every URL carries the current content hash.
"""

import hashlib
import re
import sys
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / "public_html/assets"
PUBLIC = ASSETS.parent
CHECK = "--check" in sys.argv
changed = []


def version(file: Path) -> str:
    return hashlib.sha256(file.read_bytes()).hexdigest()[:12]


def replace(file: Path, pattern: str, resolve):
    original = file.read_text(encoding="utf-8")

    def update(match):
        path = match.group("path")
        target = resolve(path)
        if not target.is_file():
            raise SystemExit(f"{file}: missing asset {path}")
        return match.group("before") + path + "?v=" + version(target) + match.group("after")

    updated = re.sub(pattern, update, original)
    if updated != original:
        changed.append(file.relative_to(PUBLIC.parent))
        if not CHECK:
            file.write_text(updated, encoding="utf-8")


# Assets referenced *inside* CSS/JS are fingerprinted first. That changes
# their content hash, which is subsequently used in the HTML URLs.
replace(
    ASSETS / "visual-system.css",
    r'(?P<before>url\(")(?P<path>visual/[^"?]+\.(?:webp|svg))(?:\?v=[^"]+)?(?P<after>"\))',
    lambda path: ASSETS / path,
)
replace(
    ASSETS / "catalog-page.js",
    r"(?P<before>['\"])(?P<path>assets/visual/[^'\"?]+\.webp)(?:\?v=[^'\"]+)?(?P<after>['\"])",
    lambda path: PUBLIC / path,
)
for page in sorted(PUBLIC.glob("*.html")):
    replace(
        page,
        r'(?P<before>(?:src|href)=")(?P<path>/?assets/[^"?]+\.(?:css|js|webp|jpg|png|svg))(?:\?v=[^"]+)?(?P<after>")',
        lambda path: PUBLIC / path.lstrip("/"),
    )

if changed:
    print(("Outdated asset URLs: " if CHECK else "Versioned assets in: ") + ", ".join(map(str, changed)))
    if CHECK:
        raise SystemExit(1)
else:
    print("Asset URLs match their content hashes.")
