#!/usr/bin/env python3
"""Build the database seed from the public review catalog and local source CSV.

Only factual source SKU, price and URL are added to the already rewritten
public cards. No source descriptions or photos are copied into the seed.
"""

import csv
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
public_cards = json.loads((root / "public_html/assets/catalog-review.json").read_text(encoding="utf-8"))
with (root / "documents/Номенклатура_FerratPro_черновик_для_согласования.csv").open(
    encoding="utf-8-sig", newline=""
) as file:
    source = list(csv.DictReader(file, delimiter=";"))

if len(public_cards) != len(source):
    raise SystemExit("Число карточек не совпадает с исходным CSV. Сборка остановлена.")

seed = []
for index, (card, row) in enumerate(zip(public_cards, source), 1):
    if card["id"] != f"draft-{index:04d}":
        raise SystemExit(f"Неправильный порядок карточек: {index}")
    url = row["Источник"]
    if not url.startswith("https://titanglushitel.ru/product/") or not url.endswith(
        "/" + row["Код записи источника"]
    ):
        raise SystemExit(f"Неверная ссылка источника у карточки {index}")
    item = {
        **card,
        "source_sku": row["Артикул источника (временный)"],
        "source_url": url,
        "source_price_rub": row["Цена источника, ₽"],
    }
    seed.append(item)

output = root / "data/catalog-seed.json"
output.parent.mkdir(exist_ok=True)
output.write_text(json.dumps(seed, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"Подготовлено {len(seed)} черновиков для импорта в MySQL.")
