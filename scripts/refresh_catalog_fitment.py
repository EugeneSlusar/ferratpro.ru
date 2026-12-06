#!/usr/bin/env python3
"""Refresh explicit product–vehicle links from the public catalog API.

Only updates products already in the local approval CSV. Does not infer
compatibility from names, model-category pages or broad generic year ranges.
"""

import csv
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSV_PATH = ROOT / "documents/Номенклатура_FerratPro_черновик_для_согласования.csv"
API = "https://titanglushitel.ru/api/agent/catalog?limit=100&offset="

products = {}
offset = 0
while True:
    request = urllib.request.Request(API + str(offset), headers={"User-Agent": "FerratPro fitment review/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        page = json.load(response)
    products.update((product["handle"], product) for product in page["products"])
    if page["next_offset"] is None:
        break
    offset = page["next_offset"]

with CSV_PATH.open(encoding="utf-8-sig", newline="") as file:
    reader = csv.DictReader(file, delimiter=";")
    fields = reader.fieldnames
    rows = list(reader)

if not fields or len(rows) < 400:
    raise SystemExit("Исходный CSV отсутствует или выглядит неполным. Обновление отменено.")
if any(row["Код записи источника"] not in products for row in rows):
    raise SystemExit("В актуальном API отсутствуют позиции из CSV. Обновление отменено.")

changed = 0
for row in rows:
    product = products[row["Код записи источника"]]
    vehicles = "; ".join(product["vehicles"])
    if row["Применимость (автомобили)"] != vehicles:
        changed += 1
        row["Применимость (автомобили)"] = vehicles

with CSV_PATH.open("w", encoding="utf-8-sig", newline="") as file:
    writer = csv.DictWriter(file, fieldnames=fields, delimiter=";")
    writer.writeheader()
    writer.writerows(rows)

print(f"Проверено {len(rows)} позиций, обновлено связей: {changed}. Новых позиций источника вне согласования: {len(products)-len(rows)}.")
