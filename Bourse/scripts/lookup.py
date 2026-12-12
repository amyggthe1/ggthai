#!/usr/bin/env python3
"""Yahoo Finance look-ups for the regression channel tool (channel.html).

For tickers that are not in a portfolio, the page asks for Yahoo data by adding the symbol to
config/lookups.json (a commit from the page, with the saved GitHub token). That commit starts the
"Lookup" workflow, which runs this script. It reuses update_data.py, so the graph, the fundamentals
panel and "About the company" match the portfolio pages exactly.

Output, one file per symbol: data/lookup/<SYMBOL>.json
  {symbol, company, currency, price_trend, fundamentals, business, generated_at}
or, when Yahoo has nothing for the symbol:
  {symbol, error, generated_at}
so the page can fall back to Twelve Data right away instead of waiting.

Usage:
  python scripts/lookup.py            process requests newer than their saved result
  python scripts/lookup.py MSFT MC.PA  look up these symbols now
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import update_data as U  # noqa: E402  (also sets up the Windows CA bundle before yfinance)

REQUESTS = U.ROOT / "config" / "lookups.json"
OUT_DIR = U.DATA_DIR / "lookup"
SYMBOL_RE = re.compile(r"^[A-Z0-9.\-^=]{1,15}$")


def file_for(symbol: str) -> Path:
    """Same rule as channel-page.js: characters outside A-Z 0-9 . - become _."""
    return OUT_DIR / (re.sub(r"[^A-Z0-9.\-]", "_", symbol) + ".json")


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def look_up(symbol: str, edgar) -> dict:
    y = U.fetch_yahoo(symbol)
    if not y.get("price_trend"):
        raise RuntimeError("Yahoo Finance has no price history for this symbol")
    sec, revenue_years = None, y.get("a_revenue")
    # SEC adds older fiscal years for US filers (plain US symbols only, no exchange suffix).
    if edgar and "." not in symbol.replace("-", "") and "^" not in symbol and "=" not in symbol:
        try:
            ed = edgar.revenue(symbol)
            if ed and ed["currency"] == (y["financial_currency"] or ed["currency"]):
                sec, revenue_years = ed.get("fundamentals"), ed["annual"]
        except Exception as exc:
            print(f"   [warn] EDGAR failed for {symbol}: {exc}")
    return {
        "symbol": symbol,
        "company": y["company"],
        "currency": y["currency"],
        "price_trend": y["price_trend"],
        "fundamentals": U.fundamentals(y, sec, revenue_years),
        "business": y.get("business"),
        "exchange": y.get("exchange"),
        "source": "Yahoo Finance",
        "generated_at": now_iso(),
    }


def pending() -> list[str]:
    """Symbols requested after their last result was written."""
    if not REQUESTS.exists():
        return []
    reqs = json.loads(REQUESTS.read_text(encoding="utf-8")).get("requests", {})
    out = []
    for sym, at in reqs.items():
        f = file_for(sym)
        try:
            done = json.loads(f.read_text(encoding="utf-8")).get("generated_at", "")
        except Exception:
            done = ""
        if done < at:
            out.append(sym)
    return out


def main(argv: list[str]) -> int:
    symbols = [s.strip().upper() for s in argv] if argv else pending()
    symbols = [s for s in symbols if SYMBOL_RE.match(s)]
    if not symbols:
        print("Nothing to look up.")
        return 0
    # SEC contact from the environment (GitHub secret) or the saved file; never prompts.
    ua = os.environ.get("SEC_USER_AGENT", "").strip()
    if not ua and U.UA_FILE.exists():
        ua = U.UA_FILE.read_text(encoding="utf-8").strip()
    edgar = U.Edgar(ua) if ua and U._valid_ua(ua) else None
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    failed = 0
    for sym in symbols:
        print(f"-> {sym}")
        try:
            rec = look_up(sym, edgar)
            print(f"   {rec['company']}: {len(rec['price_trend'].get('weekly') or [])} weekly points")
        except Exception as exc:
            traceback.print_exc()
            rec = {"symbol": sym, "error": str(exc) or exc.__class__.__name__, "generated_at": now_iso()}
            failed += 1
        file_for(sym).write_text(json.dumps(rec, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Done: {len(symbols)} symbols, {failed} without Yahoo data.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
