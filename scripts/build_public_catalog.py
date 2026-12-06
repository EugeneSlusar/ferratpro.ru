#!/usr/bin/env python3
"""Build a public review catalog from the local (unpublished) approval CSV."""

import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "documents/Номенклатура_FerratPro_черновик_для_согласования.csv"
OUTPUT = ROOT / "public_html/assets/catalog-review.json"

TECHNICAL_KEYS = (
    "материал",
    "длина",
    "диаметр",
    "толщина",
    "размер",
    "тип",
    "резьба",
    "oem-номер",
)


def clean(value):
    return re.sub(r"\s+", " ", value or "").strip()


def neutral_name(name):
    name = re.sub(r"\b(?:TITAN|Stinger)\b", "", name, flags=re.IGNORECASE)
    name = re.sub(r"\b(?:Титан|Стингер)\b", "", name, flags=re.IGNORECASE)
    name = re.sub(r"\bподходит(?:\s+для)?\s+а/?м\b", "для", name, flags=re.IGNORECASE)
    return clean(name.strip(" —,-"))


def technical_specs(value):
    specs = []
    for pair in value.split(";"):
        key, sep, fact = pair.partition(":")
        key, fact = clean(key), clean(fact)
        if sep and key and fact and any(word in key.lower() for word in TECHNICAL_KEYS):
            # The source contains some marketing values in otherwise technical fields.
            if not re.search(r"TITAN|Титан|Stinger|Стингер", fact, re.IGNORECASE):
                specs.append([key, fact])
    return specs[:8]


with SOURCE.open(encoding="utf-8-sig", newline="") as file:
    rows = list(csv.DictReader(file, delimiter=";"))

items = []
for index, row in enumerate(rows, 1):
    name = neutral_name(row["Наименование для согласования"])
    category = neutral_name(row["Категория"])
    vehicles = [clean(code) for code in row["Применимость (автомобили)"].split(";") if clean(code)]
    years = row["Годы применимости"].split("–")
    # The source provides one year range per product, not per vehicle; show it
    # only when there is exactly one explicit vehicle and the range is specific.
    year_range = (
        years if len(vehicles) == 1 and len(years) == 2
        and all(part.isdigit() for part in years) and years != ["1984", "2026"]
        else []
    )
    specs = technical_specs(row["Технические характеристики для проверки"])
    # Packaging dimensions are not product dimensions: only show dimensions in
    # the title or explicitly named product measurements.
    dimensions = []
    for key, value in specs:
        if any(word in key.lower() for word in ("размер", "длина", "диаметр", "толщина")):
            dimensions.append(f"{key}: {value}")
    if not dimensions:
        match = re.search(r"\b(?:D\d{2,3}|\d{2,3}\s*[хx×]\s*\d{2,3}(?:\s*[хx×]\s*\d{2,3})?)\b", name, re.IGNORECASE)
        if match:
            dimensions.append(match.group())
    description = f"Предварительная позиция раздела «{category}»."
    if vehicles:
        description += " Применимость по исходным данным требует проверки для указанных автомобилей."
    else:
        description += " Применимость к конкретным автомобилям пока не определена."
    if dimensions:
        description += " Указанные размеры требуют подтверждения."
    items.append({
        "id": f"draft-{index:04d}",
        "name": name,
        "category": category,
        "description": description,
        "vehicles": vehicles,
        "years": year_range,
        "dimensions": dimensions,
        "specs": specs,
    })

OUTPUT.write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"Подготовлено {len(items)} черновых карточек: {OUTPUT}")
