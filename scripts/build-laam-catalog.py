#!/usr/bin/env python3
"""Build Laam lookup catalogs from the official Octain/Laam Excel templates."""

from __future__ import annotations

import json
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
TEMPLATES = {
    "women": {
        "path": ROOT / "lib/laam/templates/women-kurta-set.xlsx",
        "sheet": "Women-Kurta Set",
        "prefix": "Women_Kurta_Set",
        "out": ROOT / "lib/laam/catalog-women.json",
        "has_lining": True,
    },
    "kids": {
        "path": ROOT / "lib/laam/templates/girl-kurta-set.xlsx",
        "sheet": "Girl-Kurta Set",
        "prefix": "Girl_Kurta_Set",
        "out": ROOT / "lib/laam/catalog-kids.json",
        "has_lining": False,
    },
}


def col_pairs(ws, name_col: int, id_col: int) -> list[dict]:
    rows = []
    for r in range(2, ws.max_row + 1):
        name = ws.cell(r, name_col).value
        ident = ws.cell(r, id_col).value
        if name is None or str(name).strip() == "":
            continue
        rows.append({"name": str(name).strip(), "id": ident})
    return rows


def header_map(ws) -> dict[str, int]:
    out = {}
    for c in range(1, ws.max_column + 1):
        value = ws.cell(1, c).value
        if value:
            out[str(value).strip()] = c
    return out


def find_header(headers: dict[str, int], name: str) -> int:
    if name not in headers:
        raise KeyError(name)
    return headers[name]


def option_list(data_ws, data_headers: dict[str, int], header: str) -> list[dict]:
    name_col = find_header(data_headers, header)
    id_header = f"{header}_ID"
    if id_header not in data_headers:
        id_header = f"{header}ID" if f"{header}ID" in data_headers else f"{header}_IDs"
    # Data sheet uses Name / NameID or Header / Header_ID depending on column.
    id_col = None
    for candidate in (f"{header}_ID", f"{header}ID", f"{header}_IDs"):
        if candidate in data_headers:
            id_col = data_headers[candidate]
            break
    if id_col is None:
        # Adjacent ID column is the usual layout.
        id_col = name_col + 1
    return col_pairs(data_ws, name_col, id_col)


def fabric_block(data_ws, data_headers: dict[str, int], prefix: str, kind: str) -> dict:
    header = f"{prefix}_{kind}"
    parents = option_list(data_ws, data_headers, header)
    details = {}
    for parent in parents:
        slug = (
            parent["name"]
            .replace("&", "_")
            .replace("/", "_")
            .replace(" ", "_")
        )
        detail_header = f"{header}_{slug}"
        if detail_header in data_headers:
            details[parent["name"]] = option_list(data_ws, data_headers, detail_header)
        else:
            details[parent["name"]] = []
    return {"options": parents, "details": details}


def color_block(data_ws, data_headers: dict[str, int], prefix: str) -> dict:
    header = f"{prefix}_Color_Type"
    parents = option_list(data_ws, data_headers, header)
    details = {}
    for parent in parents:
        detail_header = f"{header}_{parent['name']}"
        details[parent["name"]] = (
            option_list(data_ws, data_headers, detail_header) if detail_header in data_headers else []
        )
    return {"options": parents, "details": details}


def product_headers(ws) -> list[str]:
    headers = []
    for c in range(1, ws.max_column + 1):
        value = ws.cell(1, c).value
        headers.append("" if value is None else str(value).strip())
    return headers


def build(kind: str) -> dict:
    spec = TEMPLATES[kind]
    wb = openpyxl.load_workbook(spec["path"], data_only=False)
    data = wb["Data"]
    product = wb[spec["sheet"]]
    headers = header_map(data)
    prefix = spec["prefix"]

    brands = col_pairs(data, headers["BrandName"], headers["BrandID"])
    category = col_pairs(data, headers["CategoryName"], headers["CategoryNodeID"])[0]

    attributes = {
        "bottomStyle": {
            "nameId": 4,
            "options": option_list(data, headers, f"{prefix}_Bottom_Style"),
        },
        "colorType": {
            "nameId": 5,
            **color_block(data, headers, prefix),
        },
        "dupattaFabrics": {
            "nameId": 6,
            **fabric_block(data, headers, prefix, "Dupatta_Fabrics"),
        },
        "numberOfPieces": {
            "nameId": 12,
            "options": option_list(data, headers, f"{prefix}_Number_of_Pieces"),
        },
        "productType": {
            "nameId": 13,
            "options": option_list(data, headers, f"{prefix}_Product_Type"),
        },
        "season": {
            "nameId": 14,
            "options": option_list(data, headers, f"{prefix}_Season"),
        },
        "shirtFabrics": {
            "nameId": 15,
            **fabric_block(data, headers, prefix, "Shirt_Fabrics"),
        },
        "topFit": {
            "nameId": 19,
            "options": option_list(data, headers, f"{prefix}_Top_Fit"),
        },
        "topStyle": {
            "nameId": 21,
            "options": option_list(data, headers, f"{prefix}_Top_Style"),
        },
        "trouserFabrics": {
            "nameId": 22,
            **fabric_block(data, headers, prefix, "Trouser_Fabrics"),
        },
        "workTechnique": {
            "nameId": 23,
            "options": option_list(data, headers, f"{prefix}_Work_Technique"),
        },
    }
    if spec["has_lining"]:
        attributes["liningAttached"] = {
            "nameId": 10,
            "options": option_list(data, headers, f"{prefix}_Lining_Attached"),
        }

    return {
        "category": "Women" if kind == "women" else "Kids",
        "sheetName": spec["sheet"],
        "templateFile": spec["path"].name,
        "categoryName": category["name"],
        "categoryNodeId": category["id"],
        "maxRows": 1000,
        "brands": brands,
        "stores": {
            "subrang": col_pairs(data, headers["Sub_Rang_Stores"], headers["Sub_Rang_StoreID"]),
            "shaposh": col_pairs(data, headers["Shaposh_Stores"], headers["Shaposh_StoreID"]),
        },
        "cod": col_pairs(data, headers["CODName"], headers["CODID"]),
        "variantTypes": col_pairs(data, headers["VariantType"], headers["VariantTypeID"]),
        "sizeValues": col_pairs(data, headers["Size_Values"], headers["Size_ValueID"]),
        "kidsSizeValues": col_pairs(data, headers["Kids_Size_Values"], headers["Kids_Size_ValueID"]),
        "sizecharts": col_pairs(data, headers["Sizechart"], headers["SizechartID"]),
        "productHeaders": product_headers(product),
        "attributes": attributes,
    }


def main() -> None:
    for kind, spec in TEMPLATES.items():
        catalog = build(kind)
        spec["out"].write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"wrote {spec['out'].relative_to(ROOT)} charts={len(catalog['sizecharts'])} headers={len(catalog['productHeaders'])}")


if __name__ == "__main__":
    main()
