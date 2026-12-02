#!/usr/bin/env python3
"""Compute TTM revenue growth from manually researched quarterly revenue.

Used for filers whose quarterly data isn't in SEC XBRL (foreign issuers etc.).
Input: config/manual_quarters.json
  { "NVMI": {"currency": "USD", "unit": "M", "sources": ["url", ...],
             "quarters": [["2024-12-31", 194.8], ...]}, ... }
Prints TTM, prior TTM and growth (whole-number percent) for each ticker, so the
result can be pasted into growth_override in config/portfolios/<portfolio>.json.
"""
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "config" / "manual_quarters.json"


def main():
    data = json.loads(SRC.read_text(encoding="utf-8"))
    for tk, d in data.items():
        if tk.startswith("_"):
            continue
        qs = sorted((dt.date.fromisoformat(e), float(v)) for e, v in d["quarters"])
        if len(qs) < 8:
            print(f"{tk}: only {len(qs)} quarters, need 8")
            continue
        last8 = qs[-8:]
        gaps = [(b[0] - a[0]).days for a, b in zip(last8, last8[1:])]
        if any(not 75 <= g <= 105 for g in gaps):
            print(f"{tk}: quarters not consecutive {gaps}")
            continue
        ttm = sum(v for _e, v in last8[4:])
        prior = sum(v for _e, v in last8[:4])
        g = (ttm / prior - 1) * 100
        print(f"{tk}: TTM to {last8[-1][0]} = {ttm:,.2f}{d.get('unit', '')} {d.get('currency', '')}; "
              f"prior TTM = {prior:,.2f}; growth = {g:.2f}%")


if __name__ == "__main__":
    sys.exit(main())
