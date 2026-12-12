#!/usr/bin/env python3
"""Refresh the GARP Quotient watchlist data.

GARP Quotient = (Price / Sales) / TTM revenue growth (whole number, 20% -> 20).

Sources
  - Yahoo Finance (yfinance): price, market cap, P/E, consensus revenue estimates,
    5 quarters + 4 fiscal years of revenue.
  - SEC EDGAR companyfacts (US filers): full quarterly/annual revenue history, so
    TTM growth is a true trailing-twelve-months vs prior-twelve-months figure and
    3y/5y CAGR can be computed. Needs a contact in the User-Agent (SEC rule):
    env SEC_USER_AGENT, or config/sec_user_agent.txt, or an interactive prompt.

Outputs: data/<portfolio>.json/.js for each config/portfolios/<portfolio>.json,
         data/portfolios.json/.js (index for the home page), watchlist.md
"""
from __future__ import annotations

import datetime as dt
import json
import math
import os
import re
import ssl
import statistics
import sys
import tempfile
import time
import traceback
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORTFOLIO_DIR = ROOT / "config" / "portfolios"   # one <id>.json per portfolio
DATA_DIR = ROOT / "data"                          # writes <id>.json/.js and portfolios.json/.js
UA_FILE = ROOT / "config" / "sec_user_agent.txt"
OUT_MD = ROOT / "watchlist.md"
MANUAL_FILE = ROOT / "config" / "manual_quarters.json"
MANUAL: dict = {}
MANUAL_DATE = ""
MANUAL_ANNUAL_FILE = ROOT / "config" / "manual_annual.json"
MANUAL_ANNUAL: dict = {}
MANUAL_ANNUAL_DATE = ""
# Revenue history kept between runs (Yahoo quarters and fiscal years). Yahoo returns only the last
# ~5 quarters and 4 years, and sometimes nothing at all (it stopped serving statements in Dec 2026):
# each run merges what Yahoo sends into this file, and uses the file when Yahoo sends nothing.
REV_HISTORY_FILE = DATA_DIR / "revenue_history.json"


# --------------------------------------------------------------------------- #
# Windows: antivirus HTTPS scanning (Avast, Kaspersky...) re-signs traffic with
# a root that lives in the Windows store but not in curl_cffi's bundle, which
# breaks yfinance. Build a bundle = certifi + Windows store. No-op elsewhere.
# --------------------------------------------------------------------------- #
def _windows_ca_bundle() -> None:
    if sys.platform != "win32" or os.environ.get("CURL_CA_BUNDLE"):
        return
    try:
        import certifi

        pems = [Path(certifi.where()).read_text(encoding="ascii")]
        for store in ("ROOT", "CA"):
            for der, enc, _trust in ssl.enum_certificates(store):
                if enc == "x509_asn":
                    pems.append(ssl.DER_cert_to_PEM_cert(der))
        path = Path(tempfile.gettempdir()) / "garp_ca_bundle.pem"
        path.write_text("\n".join(pems), encoding="ascii")
        os.environ["CURL_CA_BUNDLE"] = str(path)
    except Exception as exc:  # pragma: no cover - best effort
        print(f"[warn] could not build Windows CA bundle: {exc}")


_windows_ca_bundle()

import yfinance as yf  # noqa: E402  (after CA setup on purpose)

# --------------------------------------------------------------------------- #
# Tiers (CLAUDE.md)
# --------------------------------------------------------------------------- #
TIERS = {
    1: ("Caution warranted", "Growth may not justify the valuation"),
    2: ("Good", "Yellow light; candidate if growth holds or accelerates"),
    3: ("Great", "Green light; attractively priced relative to growth"),
    4: ("Extremely promising", "Conditional on sustainable growth"),
}


def tier_for(q: float) -> int:
    if q > 1.0:
        return 1
    if q >= 0.5:
        return 2
    if q >= 0.3:
        return 3
    return 4


def growth_label(g_pct: float) -> str:
    if g_pct >= 40:
        return "Very fast"
    if g_pct >= 15:
        return "Fast"
    return "Slow"


def num(x):
    """float or None (drops NaN/inf)."""
    try:
        f = float(x)
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) else None


def rnd(x, n=4):
    return None if x is None else round(x, n)


# --------------------------------------------------------------------------- #
# SEC EDGAR
# --------------------------------------------------------------------------- #
REVENUE_CONCEPTS = [
    ("us-gaap", "RevenueFromContractWithCustomerExcludingAssessedTax"),
    ("us-gaap", "Revenues"),
    ("us-gaap", "SalesRevenueNet"),
    ("us-gaap", "RevenueFromContractWithCustomerIncludingAssessedTax"),
    ("us-gaap", "SalesRevenueGoodsNet"),
    ("us-gaap", "SalesRevenueServicesNet"),
    ("ifrs-full", "Revenue"),
]


def _valid_ua(ua: str) -> bool:
    """SEC rejects contacts without an email address (HTTP 403)."""
    return "@" in ua and "." in ua.split("@")[-1] and " " in ua.strip()


def sec_user_agent() -> str | None:
    ua = os.environ.get("SEC_USER_AGENT", "").strip()
    if ua:
        if not _valid_ua(ua):
            print("[warn] SEC_USER_AGENT should be 'Name email@domain.com': SEC may refuse it.")
        return ua
    if UA_FILE.exists():
        ua = UA_FILE.read_text(encoding="utf-8").strip()
        if _valid_ua(ua):
            return ua
        if ua:
            print(f"[warn] Saved SEC contact '{ua}' has no email address: asking again.")
    if sys.stdin and sys.stdin.isatty():
        print(
            "\nSEC EDGAR asks every client to identify itself with a name AND an email,\n"
            "e.g. 'Jane Doe jane@example.com'. It is sent only to sec.gov and saved to\n"
            f"{UA_FILE.relative_to(ROOT)} (git-ignored). Leave blank to skip EDGAR."
        )
        for _ in range(3):
            try:
                ua = input("SEC contact (Name email): ").strip()
            except EOFError:
                return None
            if not ua:
                return None
            if _valid_ua(ua):
                UA_FILE.write_text(ua + "\n", encoding="utf-8")
                return ua
            print("  Needs a name and an email address, e.g. 'Jane Doe jane@example.com'.")
    return None


class Edgar:
    def __init__(self, ua: str):
        self.ua = ua
        self._tickers = None

    def _get(self, url: str):
        req = urllib.request.Request(url, headers={"User-Agent": self.ua})
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.load(r)
        time.sleep(0.15)  # SEC limit is 10 req/s
        return data

    def cik(self, ticker: str):
        if self._tickers is None:
            raw = self._get("https://www.sec.gov/files/company_tickers.json")
            self._tickers = {v["ticker"].upper(): int(v["cik_str"]) for v in raw.values()}
        return self._tickers.get(ticker.upper().replace(".", "-"))

    def revenue(self, ticker: str):
        """Return dict(quarters=[(end, val)], annual=[(end, val)], currency, concept) or None."""
        cik = self.cik(ticker)
        if not cik:
            return None
        facts = self._get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json")
        out = parse_revenue_facts(facts.get("facts", {}))
        if out is not None:
            out["fundamentals"] = parse_fundamental_facts(facts.get("facts", {}))
        return out


def _d(s: str) -> dt.date:
    return dt.date.fromisoformat(s)


# Per-share and cash-flow concepts, in order of preference.
EPS_CONCEPTS = ["EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted", "EarningsPerShareBasic"]
OCF_CONCEPTS = ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"]
CAPEX_CONCEPTS = ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"]
SHARES_CONCEPTS = ["WeightedAverageNumberOfDilutedSharesOutstanding",
                   "WeightedAverageNumberOfShareOutstandingBasicAndDiluted", "WeightedAverageNumberOfSharesOutstandingBasic"]
NI_CONCEPTS = ["NetIncomeLoss", "NetIncomeLossAvailableToCommonStockholdersBasic", "ProfitLoss"]
EQUITY_CONCEPTS = ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"]


def parse_instant_concept(facts: dict, names, unit_pref):
    """Fiscal-year-end balances (instant values from annual reports) of the first concept that has
    data: [(end, val, filed)], one per year (latest filing wins; ends within 3 weeks are the same year)."""
    gaap = facts.get("us-gaap", {})
    for name in names:
        units = gaap.get(name, {}).get("units", {})
        unit = unit_pref if unit_pref in units else next((u for u in units if u.startswith(unit_pref)), None)
        if not unit:
            continue
        per = {}
        for e in units[unit]:
            if "start" in e or e.get("fp") != "FY" or not str(e.get("form", "")).startswith(("10-K", "20-F", "40-F")):
                continue
            dup = next((k for k in per if abs((_d(k) - _d(e["end"])).days) <= 21), None)
            if dup is not None:
                if e.get("filed", "") <= per[dup][1]:
                    continue
                del per[dup]
            per[e["end"]] = (float(e["val"]), e.get("filed", ""))
        if per:
            return sorted((k, v, f) for k, (v, f) in per.items())
    return []


def parse_annual_concept(facts: dict, names, unit_pref):
    """Full-fiscal-year values of the first concept that has data: [(end, val, filed)], one per year
    (the latest filing wins; years ending within 3 weeks of each other count as the same year)."""
    gaap = facts.get("us-gaap", {})
    for name in names:
        units = gaap.get(name, {}).get("units", {})
        unit = unit_pref if unit_pref in units else next((u for u in units if u.startswith(unit_pref.split("/")[0])), None)
        if not unit:
            continue
        per = {}
        for e in units[unit]:
            if "start" not in e or "end" not in e or not 350 <= (_d(e["end"]) - _d(e["start"])).days <= 380:
                continue
            dup = next((k for k in per if abs((_d(k) - _d(e["end"])).days) <= 21), None)
            if dup is not None:
                if e.get("filed", "") <= per[dup][1]:
                    continue
                del per[dup]
            per[e["end"]] = (float(e["val"]), e.get("filed", ""))
        if per:
            return sorted((k, v, f) for k, (v, f) in per.items())
    return []


def parse_fundamental_facts(facts: dict):
    return {
        "eps": parse_annual_concept(facts, EPS_CONCEPTS, "USD/shares"),
        "ocf": parse_annual_concept(facts, OCF_CONCEPTS, "USD"),
        "capex": parse_annual_concept(facts, CAPEX_CONCEPTS, "USD"),
        "shares": parse_annual_concept(facts, SHARES_CONCEPTS, "shares"),
        "ni": parse_annual_concept(facts, NI_CONCEPTS, "USD"),
        "equity": parse_instant_concept(facts, EQUITY_CONCEPTS, "USD"),
    }


def _periods_for(units: dict):
    """Pick a currency unit and return {(start, end): (val, filed)} keeping the latest filing."""
    if not units:
        return None, {}
    unit = "USD" if "USD" in units else next(iter(units))
    out = {}
    for e in units[unit]:
        if "start" not in e or "end" not in e:
            continue
        key = (e["start"], e["end"])
        filed = e.get("filed", "")
        if key not in out or filed > out[key][1]:
            out[key] = (float(e["val"]), filed)
    return unit, out


def parse_revenue_facts(facts: dict):
    candidates = []
    for ns, name in REVENUE_CONCEPTS:
        node = facts.get(ns, {}).get(name)
        if not node:
            continue
        unit, periods = _periods_for(node.get("units", {}))
        if not periods:
            continue
        latest = max(e for _s, e in periods)
        candidates.append((latest, len(periods), name, unit, periods))
    if not candidates:
        return None
    # primary concept = most recent data; older concepts only fill earlier history
    candidates.sort(key=lambda c: (c[0], c[1]), reverse=True)
    _latest, _n, concept, unit, merged = candidates[0]
    merged = dict(merged)
    earliest = min(e for _s, e in merged)
    for _l, _n2, _name, u2, periods in candidates[1:]:
        if u2 != unit:
            continue
        for key, v in periods.items():
            if key[1] < earliest and key not in merged:
                merged[key] = v

    quarters, annual, ytd9 = {}, {}, {}
    annual_filed = {}
    for (s, e), (val, filed) in sorted(merged.items(), key=lambda kv: kv[0][1]):
        days = (_d(e) - _d(s)).days
        if 80 <= days <= 100:
            quarters[e] = (s, val)
        elif 350 <= days <= 380:
            # Two fiscal years ending within 3 weeks of each other are the same year reported
            # twice (e.g. pre-merger figures of the legal and the accounting acquirer, as for
            # ONTO in 2018). Keep the one from the most recent filing.
            dup = next((e2 for e2 in annual if abs((_d(e2) - _d(e)).days) <= 21), None)
            if dup is not None:
                if filed <= annual_filed[dup]:
                    continue
                del annual[dup]
            annual[e] = (s, val)
            annual_filed[e] = filed
        elif 260 <= days <= 285:
            ytd9[(s, e)] = val

    # Derive Q4 (10-Ks report the year, not the 4th quarter)
    for fy_end, (fy_start, fy_val) in annual.items():
        if fy_end in quarters:
            continue
        nine = [v for (s, e), v in ytd9.items() if s == fy_start and 80 <= (_d(fy_end) - _d(e)).days <= 100]
        if nine:
            q4_start = (_d(fy_end) - dt.timedelta(days=91)).isoformat()
            quarters[fy_end] = (q4_start, fy_val - nine[0])
            continue
        inside = [v for e, (s, v) in quarters.items() if fy_start <= s and e < fy_end]
        if len(inside) == 3:
            q4_start = (_d(fy_end) - dt.timedelta(days=91)).isoformat()
            quarters[fy_end] = (q4_start, fy_val - sum(inside))

    q_list = sorted((e, v) for e, (_s, v) in quarters.items())
    a_list = sorted((e, v) for e, (_s, v) in annual.items())
    return {"quarters": q_list, "annual": a_list, "currency": unit, "concept": concept}


def consecutive(qs) -> bool:
    """Quarter-end dates spaced ~3 months apart."""
    for (e1, _), (e2, _) in zip(qs, qs[1:]):
        if not 75 <= (_d(e2) - _d(e1)).days <= 105:
            return False
    return True


# --------------------------------------------------------------------------- #
# Yahoo
# --------------------------------------------------------------------------- #
def _row(df, *names):
    """The first of the named rows that has values: [(end, value)], oldest first. Yahoo renames rows
    now and then (e.g. "Total Revenue" became "Operating Revenue" in Dec 2026), hence the fallbacks."""
    if df is None or getattr(df, "empty", True):
        return []
    for name in names:
        if name in df.index:
            out = sorted((c.date().isoformat(), num(v)) for c, v in df.loc[name].items())
            out = [(e, v) for e, v in out if v is not None]
            if out:
                return out
    return []


def merge_saved_revenue(y: dict, saved: dict | None, today: str) -> dict | None:
    """Merge Yahoo's revenue rows with the saved history (Yahoo wins on the same period end).
    Fills y["q_revenue"] / y["a_revenue"] in place, notes in y["revenue_kept"] what came from the
    file, and returns the entry to save (None when there is nothing to save)."""
    saved = saved or {}
    fin = y.get("financial_currency")
    if saved.get("currency") and fin and saved["currency"] != fin:
        saved = {}                                    # reporting currency changed: start again
    kept = {}
    yahoo_had = bool(y.get("q_revenue") or y.get("a_revenue"))
    for key, ykey in (("quarters", "q_revenue"), ("annual", "a_revenue")):
        fresh = {e: v for e, v in y.get(ykey) or []}
        old = {e: v for e, v in saved.get(key) or [] if v is not None}
        # A saved period within 3 weeks of a fresh one is the same period (fiscal calendars shift a few days).
        extra = {e: v for e, v in old.items() if all(abs((_d(e) - _d(f)).days) > 21 for f in fresh)}
        if extra:
            kept[key] = len(extra)
        y[ykey] = sorted({**extra, **fresh}.items())
    if kept:
        y["revenue_kept"] = {"saved": saved.get("updated"), "yahoo_empty": not yahoo_had, **kept}
    if not (y["q_revenue"] or y["a_revenue"]):
        return None
    changed = (y["q_revenue"] != [tuple(p) for p in saved.get("quarters") or []]
               or y["a_revenue"] != [tuple(p) for p in saved.get("annual") or []])
    return {"currency": fin or saved.get("currency"), "updated": today if changed else (saved.get("updated") or today),
            "quarters": y["q_revenue"][-24:], "annual": y["a_revenue"][-15:]}


def fetch_yahoo(ticker: str, chart_symbol: str | None = None) -> dict:
    t = yf.Ticker(ticker)
    info = t.info or {}
    price = num(info.get("currentPrice")) or num(info.get("regularMarketPrice"))
    price_date = None
    try:
        h = t.history(period="5d", auto_adjust=False)
        if not h.empty:
            price = num(h["Close"].iloc[-1]) or price
            price_date = h.index[-1].date().isoformat()
    except Exception:
        pass
    try:
        # chart_symbol: a longer-listed line of the same stock (e.g. the home market) for the regression channel graph
        ct = yf.Ticker(chart_symbol) if chart_symbol else t
        ph = ct.history(period="max", auto_adjust=False)
        price_trend = price_regression(ph)
        if price_trend:
            price_trend["symbol"] = chart_symbol or ticker
            price_trend["currency"] = ((ct.info or {}).get("currency") if chart_symbol else info.get("currency"))
            # With dividends reinvested ("Adj Close"): only for stocks that paid dividends, i.e. where
            # the adjusted and plain closes drift apart over the history.
            if "Adj Close" in ph:
                both = ph[["Close", "Adj Close"]].dropna()
                both = both[(both["Close"] > 0) & (both["Adj Close"] > 0)]
                if len(both) > 120:
                    r0 = both["Adj Close"].iloc[0] / both["Close"].iloc[0]
                    r1 = both["Adj Close"].iloc[-1] / both["Close"].iloc[-1]
                    if abs(r0 / r1 - 1) > 0.005:
                        tr = price_regression(ph, "Adj Close")
                        if tr:
                            price_trend["with_dividends"] = {k: tr[k] for k in ("weekly", "ma200", "fits")}
    except Exception as exc:
        print(f"   [warn] price history failed for {ticker}: {exc}")
        price_trend = None
    qis = t.quarterly_income_stmt
    ais = t.income_stmt
    acf, qcf = t.cashflow, t.quarterly_cashflow
    try:
        abs_, qbs = t.balance_sheet, t.quarterly_balance_sheet
    except Exception as exc:
        print(f"   [warn] balance sheet failed for {ticker}: {exc}")
        abs_ = qbs = None
    try:
        divs = [(d.date().isoformat(), float(v)) for d, v in t.dividends.items() if v > 0]
    except Exception:
        divs = []
    try:
        splits = [(d.date().isoformat(), float(v)) for d, v in t.splits.items() if v > 0]
    except Exception:
        splits = []
    est = {}
    try:
        re_ = t.revenue_estimate
        if re_ is not None and not re_.empty:
            for period in ("0y", "+1y"):
                if period in re_.index:
                    est[period] = {
                        "avg": num(re_.loc[period, "avg"]),
                        "growth": num(re_.loc[period, "growth"]),
                    }
    except Exception:
        pass
    return {
        # False when Yahoo refused the company data (rate limit, "Invalid Crumb"): prices alone are not enough.
        "info_ok": bool(info.get("longName") or info.get("shortName") or info.get("marketCap") or info.get("quoteType")),
        "company": info.get("longName") or info.get("shortName") or ticker,
        "sector": info.get("sector"),
        "industry": info.get("industry"),
        "business": {
            "summary": info.get("longBusinessSummary") or info.get("description"),
            "website": info.get("website"),
            "employees": num(info.get("fullTimeEmployees")),
            "city": info.get("city"),
            "country": info.get("country"),
            "source": "Yahoo Finance",
        },
        # Where this listing trades (Yahoo code, e.g. NMS = Nasdaq, NYQ = NYSE, PAR = Paris): the
        # regression channel picks the matching index for its market seasonality option.
        "exchange": ({"code": info.get("exchange"), "name": info.get("fullExchangeName")}
                     if info.get("exchange") else None),
        "currency": info.get("currency"),
        "financial_currency": info.get("financialCurrency") or info.get("currency"),
        "price": price,
        "price_date": price_date,
        "market_cap": num(info.get("marketCap")),
        "ps": num(info.get("priceToSalesTrailing12Months")),
        "pe_trailing": num(info.get("trailingPE")),
        "pe_forward": num(info.get("forwardPE")),
        "ttm_revenue": num(info.get("totalRevenue")),
        "q_revenue": _row(qis, "Total Revenue", "Operating Revenue"),
        "a_revenue": _row(ais, "Total Revenue", "Operating Revenue"),
        # Equity per share and return on equity: shareholders' equity at each period end, period-end
        # share count, and net income attributable to common shareholders.
        "a_equity": _row(abs_, "Stockholders Equity", "Common Stock Equity"),
        "q_equity": _row(qbs, "Stockholders Equity", "Common Stock Equity"),
        "a_shares_end": _row(abs_, "Ordinary Shares Number", "Share Issued"),
        "q_shares_end": _row(qbs, "Ordinary Shares Number", "Share Issued"),
        "a_ni_common": _row(ais, "Net Income Common Stockholders", "Net Income"),
        "q_ni_common": _row(qis, "Net Income Common Stockholders", "Net Income"),
        "book_value_ps": num(info.get("bookValue")),
        "roe": num(info.get("returnOnEquity")),
        "a_op_income": _row(ais, "Operating Income"),
        "a_net_income": _row(ais, "Net Income"),
        "a_eps": _row(ais, "Diluted EPS"),
        "a_shares": _row(ais, "Diluted Average Shares"),
        "q_shares": _row(qis, "Diluted Average Shares"),
        "shares_out": num(info.get("sharesOutstanding")),
        "q_eps": _row(qis, "Diluted EPS"),
        "a_ocf": _row(acf, "Operating Cash Flow"),
        "q_ocf": _row(qcf, "Operating Cash Flow"),
        "a_fcf": _row(acf, "Free Cash Flow"),
        "q_fcf": _row(qcf, "Free Cash Flow"),
        "dividends": divs,
        "splits": splits,
        "q_op_income": _row(qis, "Operating Income"),
        "q_net_income": _row(qis, "Net Income"),
        "estimates": est,
        "price_trend": price_trend,
    }


# --------------------------------------------------------------------------- #
# Price regression channel (log-linear trend ±1σ / ±2σ, as on Hiboo's "droite")
# --------------------------------------------------------------------------- #
TREND_PERIODS = {"max": None, "10y": 10, "5y": 5, "3y": 3}


def _zone(z):
    if z is None:
        return None
    if z >= 2:
        return "Far above trend (beyond +2σ)"
    if z >= 1:
        return "Well above trend (+1σ to +2σ)"
    if z >= 0:
        return "Slightly above trend (0 to +1σ)"
    if z >= -1:
        return "Slightly below trend (0 to -1σ)"
    if z >= -2:
        return "Well below trend (-1σ to -2σ)"
    return "Far below trend (beyond -2σ)"


def _fit(dates, closes):
    """OLS of ln(price) on time in years. Returns the line and the residual standard deviation."""
    t0 = dates[0]
    xs = [(d - t0).days / 365.25 for d in dates]
    ys = [math.log(c) for c in closes]
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    b = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx
    a = my - b * mx
    sigma = math.sqrt(sum((y - (a + b * x)) ** 2 for x, y in zip(xs, ys)) / (n - 2))
    fit_end = a + b * xs[-1]
    z = (ys[-1] - fit_end) / sigma if sigma else None
    return {
        "start": t0.isoformat(),
        "end": dates[-1].isoformat(),
        "years": round(xs[-1], 2),
        "n_days": n,
        "a": round(a, 6),            # ln(price) at start
        "b": round(b, 6),            # ln growth per year
        "sigma": round(sigma, 6),    # std of ln residuals
        "trend_cagr": rnd(math.exp(b) - 1),      # annual growth of the trend line
        "sigma_pct": rnd(math.exp(sigma) - 1),   # one σ as a % move
        "z": rnd(z, 3),                          # distance from the line in σ
        "zone": _zone(z),
        "levels": {k: rnd(math.exp(fit_end + k * sigma), 4) for k in (-2, -1, 0, 1, 2)},
        "last_close": rnd(closes[-1], 4),
    }


def _sig(v, n=6):
    """Round to n significant digits (dividend-adjusted prices from decades ago can be tiny)."""
    return float(f"{v:.{n}g}") if v == v and v else v


def price_regression(hist, column="Close"):
    """Daily close history → weekly series for the chart, 200-day moving average, and a log-linear
    regression channel for several look-back periods. column "Close" = split-adjusted, dividends
    not reinvested; "Adj Close" = dividends reinvested (total return)."""
    if hist is None or hist.empty or column not in hist:
        return None
    close = hist[column].dropna()
    close = close[close > 0]
    if len(close) < 120:
        return None
    close.index = close.index.tz_localize(None) if close.index.tz is not None else close.index
    ma = close.rolling(200, min_periods=200).mean()
    weekly = close.resample("W-FRI").last().dropna()
    ma_w = ma.resample("W-FRI").last()
    # keep the true last day so the chart ends on the latest price
    pts = [[d.date().isoformat(), _sig(float(v))] for d, v in weekly.items()]
    last_d = close.index[-1].date().isoformat()
    if pts and pts[-1][0] != last_d:
        pts[-1] = [last_d, _sig(float(close.iloc[-1]))]
    ma_pts = [[d.date().isoformat(), _sig(float(v))] for d, v in ma_w.items() if v == v]
    dates = [d.date() for d in close.index]
    vals = [float(v) for v in close.values]
    fits = {}
    for key, yrs in TREND_PERIODS.items():
        if yrs is None:
            i0 = 0
        else:
            cutoff = dates[-1] - dt.timedelta(days=round(365.25 * yrs))
            if dates[0] > cutoff + dt.timedelta(days=60):
                continue          # not enough history for this period
            i0 = next(i for i, d in enumerate(dates) if d >= cutoff)
        if len(dates) - i0 >= 120:
            fits[key] = _fit(dates[i0:], vals[i0:])
    return {"weekly": pts, "ma200": ma_pts, "fits": fits,
            "history_years": round((dates[-1] - dates[0]).days / 365.25, 1)}


_FX_CACHE: dict = {}


def fx_rate(from_ccy: str, to_ccy: str):
    """Units of to_ccy per 1 from_ccy, e.g. fx_rate('CAD', 'USD') ~ 0.72."""
    key = (from_ccy, to_ccy)
    if key not in _FX_CACHE:
        rate = None
        try:
            h = yf.Ticker(f"{from_ccy}{to_ccy}=X").history(period="5d")
            if not h.empty:
                rate = num(h["Close"].iloc[-1])
        except Exception as exc:
            print(f"   [warn] FX {from_ccy}->{to_ccy} failed: {exc}")
        _FX_CACHE[key] = rate
    return _FX_CACHE[key]


# --------------------------------------------------------------------------- #
# Analysis
# --------------------------------------------------------------------------- #
def _years_before(series, end, years):
    """Value of the fiscal year ending ~`years` years before `end` (±45 days), else None."""
    target = _d(end) - dt.timedelta(days=round(365.25 * years))
    return next((v for e, v in series if abs((_d(e) - target).days) <= 45), None)


def cagr(series, years):
    """series: sorted [(end, val)] annual. Compares with the fiscal year `years` years back (by date)."""
    if not series:
        return None
    a, b = _years_before(series, series[-1][0], years), series[-1][1]
    if not a or a <= 0 or b <= 0:
        return None
    return (b / a) ** (1 / years) - 1


def fiscal_label(end: str) -> str:
    """'FY2025' for a year ending 2025-12-27 or 2026-01-03 (52/53-week years), FY2026 for 2026-01-31."""
    d = _d(end)
    return f"FY{d.year - 1 if (d.month == 1 and d.day <= 10) else d.year}"


def with_yoy(series):
    """Annual series with YoY against the fiscal year ~1 year earlier (no YoY across a missing year)."""
    out = []
    for e, v in series:
        prev = _years_before(series, e, 1)
        yoy = (v / prev - 1) if prev and prev > 0 else None
        out.append({"end": e, "fy": fiscal_label(e), "revenue": v, "yoy": rnd(yoy)})
    return out


def merge_manual_annual(annual, man):
    """Researched fiscal years (config/manual_annual.json) fill gaps and replace matching auto years.
    Returns (merged series, list of (fy, auto, manual) where they differ by >5%)."""
    scale = 1e6 if man.get("unit") == "M" else 1
    out = dict(annual)
    diffs = []
    for e, v in man.get("years", []):
        v = float(v) * scale
        dup = next((e2 for e2 in out if abs((_d(e2) - _d(e)).days) <= 21), None)
        if dup is not None:
            if out[dup] and abs(v / out[dup] - 1) > 0.05:
                diffs.append((fiscal_label(e), out[dup], v))
            del out[dup]
        out[e] = v
    return sorted(out.items()), diffs


def quarterly_yoy(series):
    """YoY by matching the quarter ~1 year earlier (robust to gaps)."""
    by_end = {_d(e): v for e, v in series}
    out = []
    for e, v in series:
        de = _d(e)
        prev = next((pv for pe, pv in by_end.items() if 350 <= (de - pe).days <= 380), None)
        yoy = (v / prev - 1) if prev and prev > 0 else None
        out.append({"end": e, "revenue": v, "yoy": rnd(yoy)})
    return out


def fundamentals(y: dict, sec: dict | None, revenue_years=None, years: int = 10) -> dict:
    """Per fiscal year: diluted EPS, dividends per share, operating and free cash flow, plus TTM.
    Yahoo covers the last ~4 years; SEC (US filers) adds older years, but only when it agrees with
    Yahoo on the years both cover (it doesn't after a SPAC merger or for pre-IPO share counts),
    and only for years with revenue on record (a SPAC shell has none). EPS from old SEC filings is
    restated for any stock split made after it was filed, so years stay comparable."""
    sec = dict(sec or {})
    splits = sorted(y.get("splits") or [])
    rev_ends = [e for e, v in (revenue_years or []) if v and v > 0]

    def near(a, b):
        return abs((_d(a) - _d(b)).days) <= 21

    def agrees(sec_series, y_series, tol_abs):
        both = [(sv, yv) for se, sv, _f in sec_series for ye, yv in (y_series or []) if near(se, ye)]
        return all(abs(sv - yv) <= max(tol_abs, 0.05 * abs(yv)) for sv, yv in both)

    for key, ykey, tol in (("eps", "a_eps", 0.02), ("ocf", "a_ocf", 1e5), ("capex", "a_ocf", None), ("shares", "a_shares", 1.0),
                           ("ni", "a_ni_common", 1e5), ("equity", "a_equity", 1e5)):
        if tol is not None and not agrees(sec.get(key, []), y.get(ykey), tol):
            sec[key] = []                     # different basis from Yahoo: don't mix
        sec[key] = [x for x in sec.get(key, []) if any(near(x[0], e) for e in rev_ends)]
    if not sec.get("ocf"):
        sec["capex"] = []

    def split_factor(filed):
        f = 1.0
        for d, ratio in splits:
            if d > filed:
                f *= ratio
        return f

    rows = {}   # end -> dict

    def slot(end):
        k = next((e for e in rows if near(e, end)), None)
        if k is None:
            k = end
            rows[k] = {"end": end, "fy": fiscal_label(end)}
        return rows[k]

    src = set()
    # Yahoo first: it is the source for every year it covers.
    for key, series in (("eps", y.get("a_eps")), ("ocf", y.get("a_ocf")), ("fcf", y.get("a_fcf")), ("shares", y.get("a_shares")),
                        ("ni", y.get("a_ni_common")), ("equity", y.get("a_equity")), ("shares_end", y.get("a_shares_end"))):
        for end, v in series or []:
            slot(end)[key] = v; src.add("Yahoo")
    for key in ("ni", "equity"):
        for end, v, _f in sec.get(key, []):
            r = slot(end)
            if r.get(key) is None:
                r[key] = v; src.add("SEC")
    # SEC fills older years only.
    for end, v, filed in sec.get("eps", []):
        r = slot(end)
        if r.get("eps") is None:
            r["eps"] = v / split_factor(filed); src.add("SEC")
    capex = {e: v for e, v, _f in sec.get("capex", [])}
    for end, v, _f in sec.get("ocf", []):
        r = slot(end)
        if r.get("ocf") is None:
            r["ocf"] = v; src.add("SEC")
            cx = next((c for e, c in capex.items() if near(e, end)), None)
            if cx is not None and r.get("fcf") is None:
                r["fcf"] = v - cx
    # Diluted share counts from old filings are restated for later splits (the inverse of EPS).
    for end, v, filed in sec.get("shares", []):
        r = slot(end)
        if r.get("shares") is None:
            r["shares"] = v * split_factor(filed)

    ordered = sorted(rows.values(), key=lambda r: r["end"])[-years:]
    # Share basis check: the statement's diluted share count should match the listed units implied
    # by market cap / price. With several share classes (e.g. SYM: Class A only) or an ADR basis it
    # doesn't; then every year is rescaled to the market-cap basis so FCF/share isn't overstated.
    share_note, k = None, 1.0
    implied = (y.get("market_cap") / y["price"]) if y.get("market_cap") and y.get("price") else None
    latest_sh = next((r["shares"] for r in reversed(ordered) if r.get("shares")), None)
    q_sh = (y.get("q_shares") or [[None, None]])[-1][1] or latest_sh
    if implied and q_sh and abs(implied / q_sh - 1) > 0.25:
        k = implied / q_sh
        if 500 <= k <= 2000:
            share_note = (f"Some filings report the diluted share count in thousands ({q_sh:,.0f} against "
                          f"{implied/1e6:,.0f}M listed units): those years are scaled to the market-cap basis.")
        else:
            share_note = (f"The statements' diluted share count ({q_sh/1e6:,.1f}M) differs from the listed units implied by "
                          f"market cap ÷ price ({implied/1e6:,.1f}M), e.g. several share classes or an ADR basis: per-share "
                          f"figures use the market-cap basis.")
    # Filings don't all use one basis (NVMI: recent SEC counts in thousands, older ones in units), so
    # each year takes the rescaling (kk) or none, whichever lands nearer the listed units.
    def scaled(sh, kk):
        if not sh:
            return None
        if not implied or kk == 1.0:
            return sh * kk
        return min((sh * kk, sh), key=lambda v: abs(math.log(v / implied)))

    # Free cash flow per share: FCF / diluted average shares of the same fiscal year, in the reporting
    # currency, per listed unit (per ADR for ADRs, like Yahoo's EPS).
    for r in ordered:
        sh = scaled(r.get("shares"), k)
        r["fcf_ps"] = r["fcf"] / sh if r.get("fcf") is not None and sh else None
    # Equity per share: shareholders' equity at the fiscal year end ÷ shares outstanding at that date
    # (diluted average shares as a fallback), rescaled to listed units like FCF/share (per ADR for ADRs).
    end_sh = (y.get("q_shares_end") or [[None, None]])[-1][1] or next(
        (r["shares_end"] for r in reversed(ordered) if r.get("shares_end")), None)
    k_end = implied / end_sh if implied and end_sh and abs(implied / end_sh - 1) > 0.25 else 1.0

    def per_share(equity, shares_end, shares_avg):
        if equity is None:
            return None
        sh = scaled(shares_end, k_end) or scaled(shares_avg, k)
        return equity / sh if sh else None

    # Return on equity: net income to common shareholders ÷ average equity over the year (opening and
    # closing balance; the closing one alone for the first year). Undefined when equity is negative.
    def roe(ni, eq_open, eq_close):
        if ni is None or eq_close is None:
            return None
        base = (eq_open + eq_close) / 2 if eq_open is not None and eq_open > 0 else eq_close
        return ni / base if base > 0 and eq_close > 0 else None

    for i, r in enumerate(ordered):
        r["bvps"] = per_share(r.get("equity"), r.get("shares_end"), r.get("shares"))
        prev = ordered[i - 1] if i and 300 <= (_d(r["end"]) - _d(ordered[i - 1]["end"])).days <= 430 else {}
        r["roe"] = roe(r.get("ni"), prev.get("equity"), r.get("equity"))
    # Dividends per share: payments (by ex-date) falling inside each fiscal year.
    divs = y.get("dividends") or []
    for i, r in enumerate(ordered):
        start = ordered[i - 1]["end"] if i else (_d(r["end"]) - dt.timedelta(days=365)).isoformat()
        r["dps"] = sum(v for d, v in divs if start < d <= r["end"])

    def last4(series):
        s = (series or [])[-4:]
        return sum(v for _e, v in s) if len(s) == 4 and consecutive(s) else None

    today = dt.date.today()
    ttm = {"eps": last4(y.get("q_eps")), "ocf": last4(y.get("q_ocf")), "fcf": last4(y.get("q_fcf")),
           "dps": sum(v for d, v in divs if (today - _d(d)).days <= 365),
           "end": (y.get("q_eps") or [[None]])[-1][0]}
    # TTM FCF per share: TTM free cash flow / diluted shares of the latest quarter (shares outstanding
    # only as a fallback, and only when quote and reporting currency match, i.e. not an ADR).
    q_last = (y.get("q_shares") or [[None, None]])[-1][1]
    sh = q_last * k if q_last else (implied or (y.get("shares_out") if y.get("currency") == y.get("financial_currency") else None))
    ttm["fcf_ps"] = ttm["fcf"] / sh if ttm.get("fcf") is not None and sh else None
    # Latest quarter's equity per share, and TTM net income ÷ average equity (latest quarter and a year
    # before). Yahoo's own figures only as a fallback: its book value per share is wrong for ADRs.
    q_eq = y.get("q_equity") or []
    ttm["bvps"] = per_share(q_eq[-1][1], (y.get("q_shares_end") or [[None, None]])[-1][1], None) if q_eq else None
    if ttm["bvps"] is None and y.get("currency") == y.get("financial_currency"):
        ttm["bvps"] = y.get("book_value_ps")
    eq_year_ago = next((v for e, v in q_eq if q_eq and 330 <= (_d(q_eq[-1][0]) - _d(e)).days <= 400), None)
    ttm["roe"] = roe(last4(y.get("q_ni_common")), eq_year_ago, q_eq[-1][1]) if q_eq else None
    if ttm["roe"] is None:
        ttm["roe"] = y.get("roe")
    ttm["bvps_end"] = q_eq[-1][0] if q_eq else None
    for r in ordered:
        for k in ("eps", "dps", "fcf_ps", "bvps", "roe"):
            r[k] = rnd(r.get(k), 4)
        for k in ("shares", "shares_end", "equity", "ni"):
            r.pop(k, None)
    for k in ("eps", "dps", "fcf_ps", "bvps", "roe"):
        ttm[k] = rnd(ttm[k], 4)
    return {
        "currency": y["financial_currency"],
        "div_currency": y["currency"],
        "source": " + ".join(sorted(src)) or "Yahoo",
        "pays_dividends": bool(divs),
        "share_note": share_note,
        "rows": ordered,
        "ttm": ttm,
    }


# --------------------------------------------------------------------------- #
# Free official sources outside the US
# --------------------------------------------------------------------------- #
def _get_json(url, timeout=40):
    req = urllib.request.Request(url, headers={"User-Agent": "garp-dashboard/1.0 (research script)",
                                               "Accept": "application/json, application/vnd.api+json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


# ESEF: EU/EEA-listed companies file annual reports in tagged (XBRL) form; filings.xbrl.org
# collects them with a free API. Countries whose listed companies file ESEF reports:
ESEF_COUNTRIES = {"Austria", "Belgium", "Bulgaria", "Croatia", "Cyprus", "Czech Republic", "Denmark", "Estonia",
                  "Finland", "France", "Germany", "Greece", "Hungary", "Iceland", "Ireland", "Italy", "Latvia",
                  "Liechtenstein", "Lithuania", "Luxembourg", "Malta", "Netherlands", "Norway", "Poland", "Portugal",
                  "Romania", "Slovakia", "Slovenia", "Spain", "Sweden"}
ESEF_REVENUE = ["ifrs-full:Revenue", "ifrs-full:RevenueFromContractsWithCustomers"]
XBRL_FILINGS = "https://filings.xbrl.org"


LEGAL_FORMS = {"nv", "sa", "se", "plc", "ag", "ab", "asa", "oyj", "spa", "ltd", "inc", "kgaa", "co", "gmbh", "as", "bv",
               "societe", "europeenne", "anonyme", "holding", "group", "the", "and", "de", "et"}


def _name_tokens(s):
    """Company name -> set of significant words: accents, punctuation and legal forms removed."""
    import unicodedata
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\b(n\.v\.|s\.a\.|s\.p\.a\.|s\.e\.)", " ", s)
    words = re.sub(r"[^a-z0-9]+", " ", s).split()
    return {w for w in words if w not in LEGAL_FORMS}


def _norm_name(s):
    return " ".join(sorted(_name_tokens(s)))


def _same_company(a, b):
    """Equal significant words, or one name's words all inside the other's (at least two words)."""
    ta, tb = _name_tokens(a), _name_tokens(b)
    if not ta or not tb:
        return False
    small, big = sorted((ta, tb), key=len)
    return ta == tb or (len(small) >= 2 and small <= big)


def esef_lei(company, known=None):
    """LEI of a company with ESEF filings: the known one, else a GLEIF name search whose name
    matches and that has filings on filings.xbrl.org. None if not found."""
    if known:
        return known
    tokens = _name_tokens(company)
    if not tokens:
        return None
    # Try the full name, then its significant words only (GLEIF's search misses names with accents
    # or legal forms written differently, e.g. "Société Européenne" for "SE").
    import unicodedata
    plain = unicodedata.normalize("NFKD", company).encode("ascii", "ignore").decode()
    words = [w for w in re.sub(r"[^A-Za-z0-9]+", " ", plain).split() if w.lower() not in LEGAL_FORMS and len(w) > 1]
    queries = list(dict.fromkeys([company, " ".join(words), " ".join(words[:2])]))
    checked = set()
    for qtext in queries:
        if not qtext.strip():
            continue
        try:
            cands = _get_json("https://api.gleif.org/api/v1/fuzzycompletions?field=entity.legalName&q="
                              + urllib.parse.quote(qtext)).get("data", [])
        except Exception as exc:
            print(f"   [warn] GLEIF search failed for {qtext!r}: {exc}")
            continue
        for c in cands[:10]:
            lei = (c.get("relationships", {}).get("lei-records", {}).get("data", {}) or {}).get("id")
            name = c.get("attributes", {}).get("value", "")
            if not lei or lei in checked or not _same_company(name, company):
                continue                                  # only name matches cost a filings lookup
            checked.add(lei)
            try:
                time.sleep(0.5)                           # filings.xbrl.org rate-limits bursts
                if _get_json(f"{XBRL_FILINGS}/api/entities/{lei}/filings").get("data"):
                    return lei
            except Exception:
                continue
    return None


def fetch_esef(lei):
    """Annual revenue from every ESEF report of this LEI: {"years": [(end, value)], "currency", "lei",
    "reports": n}. Each report holds the current and prior year; the latest report wins."""
    filings = _get_json(f"{XBRL_FILINGS}/api/entities/{lei}/filings").get("data", [])
    filings = sorted(filings, key=lambda f: (f["attributes"]["period_end"], f["attributes"].get("date_added") or ""))
    per, ccy, used = {}, None, 0
    for f in filings:
        a = f["attributes"]
        if not a.get("json_url"):
            continue
        try:
            facts = _get_json(XBRL_FILINGS + a["json_url"], timeout=90).get("facts", {})
        except Exception as exc:
            print(f"   [warn] ESEF report {a.get('period_end')} unreadable: {exc}")
            continue
        found = {}
        for fa in facts.values():
            d = fa.get("dimensions", {})
            c = d.get("concept")
            if c not in ESEF_REVENUE or set(d) - {"concept", "entity", "period", "unit", "language"}:
                continue                               # only the consolidated total, no segment breakdowns
            per_s = d.get("period", "")
            if "/" not in per_s:
                continue
            s, e = per_s.split("/")
            days = (_d(e[:10]) - _d(s[:10])).days
            if not 350 <= days <= 380:
                continue
            end = (_d(e[:10]) - dt.timedelta(days=1)).isoformat()     # XBRL period end is exclusive
            try:
                val = float(fa["value"])
            except (TypeError, ValueError):
                continue
            # prefer ifrs-full:Revenue over RevenueFromContractsWithCustomers within a report
            rank = ESEF_REVENUE.index(c)
            if end not in found or rank < found[end][1]:
                found[end] = (val, rank, (d.get("unit") or "").split(":")[-1])
        for end, (val, _r, unit) in found.items():
            per[end] = val                                # later reports overwrite earlier ones
            ccy = ccy or unit
        used += 1 if found else 0
    return {"years": sorted(per.items()), "currency": ccy, "lei": lei, "reports": used}


# Taiwan: listed companies publish revenue every month. FinMind (free) has the history; the official
# Taiwan Stock Exchange open data has the latest month and year-to-date totals, used to verify it.
def fetch_tw_monthly(code):
    start = (dt.date.today().replace(day=1) - dt.timedelta(days=3 * 366)).isoformat()
    fm = _get_json(f"https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockMonthRevenue&data_id={code}&start_date={start}")
    months = sorted({(int(r["revenue_year"]), int(r["revenue_month"])): float(r["revenue"]) for r in fm.get("data", [])}.items())
    out = {"months": [(f"{y}-{m:02d}", v) for (y, m), v in months], "code": code, "verified": False, "checks": []}
    try:
        tw = _get_json("https://openapi.twse.com.tw/v1/opendata/t187ap05_L")
        row = next((r for r in tw if r.get("公司代號") == str(code)), None)
    except Exception as exc:
        out["checks"].append(f"TWSE open data unreachable ({exc})")
        return out
    if not row:
        out["checks"].append("company not found in TWSE open data")
        return out
    roc = row["資料年月"]                                  # e.g. 11510 = year 115 of the ROC calendar (2026), month 10
    y, m = int(roc[:-2]) + 1911, int(roc[-2:])
    k = lambda v: float(v) * 1000                          # TWSE figures are in thousands of TWD
    by = dict(((yy, mm), v) for (yy, mm), v in months)
    checks = [
        (f"{y}-{m:02d} revenue", by.get((y, m)), k(row["營業收入-當月營收"])),
        (f"{y}-{m - 1 if m > 1 else 12:02d} revenue", by.get((y, m - 1) if m > 1 else (y - 1, 12)), k(row["營業收入-上月營收"])),
        (f"{y - 1}-{m:02d} revenue", by.get((y - 1, m)), k(row["營業收入-去年當月營收"])),
        (f"{y} Jan–{m:02d} total", sum(by.get((y, i), float("nan")) for i in range(1, m + 1)), k(row["累計營業收入-當月累計營收"])),
        (f"{y - 1} Jan–{m:02d} total", sum(by.get((y - 1, i), float("nan")) for i in range(1, m + 1)), k(row["累計營業收入-去年累計營收"])),
    ]
    ok = True
    for label, mine, official in checks:
        good = mine is not None and mine == mine and abs(mine - official) <= max(1000.0, 1e-6 * official)
        ok &= good
        out["checks"].append(f"{label}: {'matches' if good else 'MISMATCH'} the official TWSE figure")
    out["verified"] = ok and (y, m) == months[-1][0]
    if ok and (y, m) != months[-1][0]:
        out["checks"].append(f"FinMind's latest month differs from TWSE's ({y}-{m:02d})")
    return out


def months_to_quarters(months):
    """[(YYYY-MM, value)] -> [(quarter end date, value)] for complete calendar quarters only."""
    q = {}
    for ym, v in months:
        y, m = int(ym[:4]), int(ym[5:])
        q.setdefault((y, (m - 1) // 3), []).append(v)
    ends = {0: "03-31", 1: "06-30", 2: "09-30", 3: "12-31"}
    return [(f"{y}-{ends[i]}", sum(vs)) for (y, i), vs in sorted(q.items()) if len(vs) == 3]


def analyse(entry: dict, y: dict, ed: dict | None, manual: dict | None = None,
            manual_annual: dict | None = None, esef: dict | None = None, monthly: dict | None = None) -> dict:
    ticker = entry["ticker"].upper()
    flags = []

    def flag(level, text):
        flags.append({"level": level, "text": text})

    # ---- revenue history --------------------------------------------------
    kept = y.get("revenue_kept")
    if kept and kept["yahoo_empty"]:
        flag("warn", f"Yahoo sent no revenue history this run: using the history saved on {kept['saved']} "
                     f"(data/revenue_history.json). Price and market value are current.")
    # Use SEC data only when it is in the reporting currency AND as recent as Yahoo's
    # (some foreign filers stopped tagging quarters years ago).
    def fresh(ed_series, y_series):
        if not ed_series:
            return False
        if not y_series:
            return True
        return (_d(y_series[-1][0]) - _d(ed_series[-1][0])).days <= 100

    use_edgar = bool(ed) and (ed["currency"] == (y["financial_currency"] or ed["currency"]))
    annual = ed["annual"] if use_edgar and fresh(ed["annual"], y["a_revenue"]) and len(ed["annual"]) >= len(y["a_revenue"]) else y["a_revenue"]
    quarters = ed["quarters"] if use_edgar and fresh(ed["quarters"], y["q_revenue"]) else y["q_revenue"]
    rev_source = "SEC EDGAR" if use_edgar and quarters is ed["quarters"] else "Yahoo"
    annual_source = "SEC EDGAR" if use_edgar and annual is ed["annual"] else "Yahoo"

    # ESEF annual reports (EU/EEA filers): official figures replace Yahoo's for the years they cover.
    esef_info = None
    if esef and esef.get("years"):
        fin = y["financial_currency"]
        if esef.get("currency") and fin and esef["currency"] != fin:
            flag("info", f"ESEF reports are in {esef['currency']} but Yahoo reports {fin}: ESEF figures not used.")
        else:
            merged = dict(annual)
            for e, v in esef["years"]:
                dup = next((e2 for e2 in merged if abs((_d(e2) - _d(e)).days) <= 21), None)
                if dup is not None:
                    if merged[dup] and abs(v / merged[dup] - 1) > 0.02:
                        flag("info", f"{fiscal_label(e)} revenue: ESEF annual report {v/1e6:,.1f}M vs Yahoo {merged[dup]/1e6:,.1f}M; the report's figure is used.")
                    del merged[dup]
                merged[e] = v
            annual = sorted(merged.items())
            annual_source += f" + ESEF annual reports ({esef['reports']})"
            esef_info = {"lei": esef["lei"], "years": len(esef["years"]), "reports": esef["reports"],
                         "url": f"{XBRL_FILINGS}/entity/{esef['lei']}"}

    # Researched fiscal years (config/manual_annual.json) fill the history back to 5+ years.
    if manual_annual and manual_annual.get("years"):
        annual, diffs = merge_manual_annual(annual, manual_annual)
        annual_source += f" + researched years ({MANUAL_ANNUAL_DATE})"
        for fy, auto_v, man_v in diffs:
            flag("info", f"{fy} revenue: researched {man_v/1e6:,.1f}M replaces {auto_v/1e6:,.1f}M from {annual_source.split(' +')[0]}.")

    # Researched quarters (config/manual_quarters.json) win when at least as recent.
    man = manual or {}
    man_q = sorted((e, float(v) * (1e6 if man.get("unit") == "M" else 1)) for e, v in man.get("quarters", []))
    if man_q:
        auto_latest = quarters[-1][0] if quarters else "0000"
        if man_q[-1][0] >= auto_latest:
            quarters, rev_source = man_q, f"Manual research ({MANUAL_DATE})"
            if man.get("currency") and man["currency"] != (y["financial_currency"] or man["currency"]):
                flag("warn", f"Researched quarters are in {man['currency']} but Yahoo reports {y['financial_currency']}.")
        else:
            flag("warn", f"A newer quarter ({auto_latest}) exists than in config/manual_quarters.json "
                         f"({man_q[-1][0]}): update the researched quarters.")

    # Monthly revenue (Taiwan): verified against the official exchange figures, it gives quarters and
    # a true trailing-12-month figure up to the latest month.
    mon = None
    if monthly:
        ms = monthly.get("months") or []
        fin = y["financial_currency"]
        if not monthly.get("verified"):
            flag("warn", "Monthly revenue not used: " + "; ".join(c for c in monthly.get("checks", []) if "match" not in c or "MISMATCH" in c)
                 + (" " if monthly.get("checks") else "") + "Falling back to the usual sources.")
        elif fin and fin != "TWD":
            flag("warn", f"Monthly revenue is in TWD but Yahoo reports {fin}: not used.")
        elif len(ms) >= 24:
            mon = ms
            mq = months_to_quarters(ms)
            if mq and (not quarters or mq[-1][0] >= quarters[-1][0]):
                quarters = mq
            rev_source = "Monthly revenue, TWSE-verified"

    ttm = ttm_prior = None
    last4 = quarters[-4:]
    if len(last4) == 4 and consecutive(last4):
        ttm = sum(v for _e, v in last4)
        prev4 = quarters[-8:-4]
        if len(prev4) == 4 and consecutive(quarters[-8:]):
            ttm_prior = sum(v for _e, v in prev4)
    ttm_end = last4[-1][0] if last4 else None
    ttm_quarters = ttm                                     # last 4 complete quarters, for the Yahoo cross-check
    if mon:
        ttm, ttm_prior = sum(v for _m, v in mon[-12:]), sum(v for _m, v in mon[-24:-12])
        ym = mon[-1][0]
        last_day = (dt.date(int(ym[:4]) + (ym[5:] == "12"), int(ym[5:]) % 12 + 1, 1) - dt.timedelta(days=1)).isoformat()
        ttm_end = last_day
        flag("info", f"TTM uses monthly revenue to {ym} (12 months vs the 12 before), checked against the official "
                     f"Taiwan Stock Exchange figures: " + "; ".join(monthly["checks"]) + ".")
    if ttm is None:
        ttm = y["ttm_revenue"]
    q_yoy = quarterly_yoy(quarters)
    latest_q_yoy = q_yoy[-1]["yoy"] if q_yoy else None

    # ---- growth -----------------------------------------------------------
    growth, growth_source = None, None
    if ttm and ttm_prior:
        growth, growth_source = ttm / ttm_prior - 1, f"TTM vs prior TTM ({rev_source})"
    elif len(annual) >= 2 and annual[-2][1] > 0:
        growth = annual[-1][1] / annual[-2][1] - 1
        if ttm_end and annual[-1][0] == ttm_end:
            growth_source = "TTM = latest fiscal year (Yahoo)"
        else:
            growth_source = f"Fiscal year ending {annual[-1][0]} (fallback: not true TTM)"
            lq = f" Latest quarter YoY: {latest_q_yoy*100:.1f}%." if latest_q_yoy is not None else ""
            flag("warn", f"True TTM growth unavailable from free sources for this filer: using the last fiscal year.{lq} "
                         "Check the latest filings and set growth_override.")
    override = num(entry.get("growth_override"))
    if override is not None:
        computed = growth
        growth, growth_source = override / 100, "Manual override"
        if computed is not None and abs(computed * 100 - override) > 5:
            flag("info", f"Override {override:.0f}% vs computed {computed*100:.1f}%.")

    # ---- cross-check sources -----------------------------------------------
    y_ttm_q = None
    yq4 = y["q_revenue"][-4:]
    if len(yq4) == 4 and consecutive(yq4):
        y_ttm_q = sum(v for _e, v in yq4)
    y_ttm = y["ttm_revenue"] or y_ttm_q
    cmp_ttm = ttm_quarters if mon else ttm                 # monthly TTM runs past Yahoo's last quarter
    if cmp_ttm and y_ttm and abs(cmp_ttm / y_ttm - 1) > 0.05:
        src = "SEC" if rev_source == "SEC EDGAR" else "the monthly figures' last 4 quarters" if mon else "the last 4 quarters"
        flag("warn", f"TTM revenue from {src} ({cmp_ttm/1e6:,.1f}M) differs from Yahoo's TTM figure ({y_ttm/1e6:,.1f}M) by "
                     f"{abs(cmp_ttm/y_ttm-1)*100:.0f}%: check which is right.")

    # ---- price ratios -----------------------------------------------------
    mcap = y["market_cap"]
    quote_ccy, fin_ccy = y["currency"] or "USD", y["financial_currency"] or y["currency"] or "USD"
    fx = 1.0 if quote_ccy == fin_ccy else fx_rate(fin_ccy, quote_ccy)
    ps = mcap / (ttm * fx) if (mcap and ttm and fx) else y["ps"]
    if quote_ccy != fin_ccy:
        how = f"converted at {fx:.4f} {quote_ccy}/{fin_ccy}" if fx else "no FX rate, P/S taken from Yahoo"
        flag("info", f"Quote in {quote_ccy}, reports in {fin_ccy}: revenue {how}.")
    if ps and y["ps"] and abs(ps / y["ps"] - 1) > 0.15:
        if quote_ccy != fin_ccy and fx and abs(ps * fx / y["ps"] - 1) < 0.05:
            flag("info", f"Yahoo's P/S {y['ps']:.2f} divides a {quote_ccy} market cap by {fin_ccy} revenue "
                         f"(no currency conversion); the converted P/S is {ps:.2f}.")
        else:
            flag("warn", f"Computed P/S {ps:.2f} vs Yahoo {y['ps']:.2f} (>15% apart).")

    est_ny = y["estimates"].get("+1y", {})
    est_cy = y["estimates"].get("0y", {})
    ps_fwd = mcap / (est_ny["avg"] * fx) if (mcap and est_ny.get("avg") and fx) else None

    # ---- scorable? --------------------------------------------------------
    scorable, reason = True, None
    if not ttm or ttm <= 0:
        scorable, reason = False, "Zero or missing revenue: P/S undefined. Use EV/resource, P/B or cash runway."
    elif not ps:
        scorable, reason = False, "Market value unavailable: P/S undefined."
    elif growth is None:
        scorable, reason = False, "Revenue growth unavailable."
    elif growth <= 0:
        if "fallback" in (growth_source or ""):
            lq = f", but the latest quarter is {latest_q_yoy*100:+.1f}% YoY" if latest_q_yoy is not None else ""
            reason = (f"Last fiscal year shrank ({growth*100:.1f}%){lq}. True TTM growth unavailable: "
                      "check the filings and set growth_override.")
        else:
            reason = f"TTM revenue shrinking ({growth*100:.1f}%): Quotient undefined."
        scorable = False

    g_pct = growth * 100 if growth is not None else None
    q = ps / g_pct if (scorable and ps and g_pct) else None
    tier = tier_for(q) if q is not None else None

    # ---- sustainability tests ----------------------------------------------
    a_yoy = with_yoy(annual)
    # Year-over-year growth for the last 5 fiscal years (as many as the history allows).
    yoy_5y = [{"fy": a["fy"], "end": a["end"], "yoy": a["yoy"]} for a in a_yoy if a["yoy"] is not None][-5:]
    if len(a_yoy) >= 2 and a_yoy[-2]["yoy"] is not None and a_yoy[-2]["yoy"] < 0:
        flag("warn", f"Prior fiscal year declined ({a_yoy[-2]['yoy']*100:.1f}%): current growth may be a rebound.")
    if ttm and ttm_prior and ttm_prior < 0.25 * ttm:
        flag("warn", f"Prior-year TTM revenue was tiny ({ttm_prior/1e6:,.1f}M vs {ttm/1e6:,.1f}M now): "
                     "growth is a base effect, not a sustainable rate.")
    c3, c5 = cagr(annual, 3), cagr(annual, 5)
    if g_pct and c3 and c3 > 0 and growth > 1.5 * c3:
        flag("warn", f"TTM growth {g_pct:.1f}% is >1.5x the 3-yr CAGR ({c3*100:.1f}%): possible one-year spike.")
    if growth and est_ny.get("growth") is not None and est_ny["growth"] < growth * 0.67:
        flag("warn", f"Consensus implies deceleration: next-FY growth {est_ny['growth']*100:.1f}% vs TTM {g_pct:.1f}%.")
    if ps and ps_fwd and ps_fwd < 0.6 * ps:
        flag("warn", f"Forward P/S {ps_fwd:.2f} far below trailing {ps:.2f}: consensus assumes a lot.")

    ni = y["a_net_income"][-1][1] if y["a_net_income"] else None
    oi = y["a_op_income"][-1][1] if y["a_op_income"] else None
    ttm_ni = sum(v for _e, v in y["q_net_income"][-4:]) if len(y["q_net_income"]) >= 4 else ni
    ttm_oi = sum(v for _e, v in y["q_op_income"][-4:]) if len(y["q_op_income"]) >= 4 else oi
    pe = y["pe_trailing"]
    if ttm_ni is not None and ttm_ni <= 0:
        pe_note = "Not meaningful (net loss)."
        pe = None
    elif ttm_ni is not None and ttm_oi is not None and ttm_oi != 0 and (ttm_ni > 1.5 * ttm_oi or (ttm_oi < 0 < ttm_ni)):
        pe_note = "Possibly distorted: net income well above operating income (one-offs, tax, fair-value?)."
        flag("warn", "Net income diverges from operating income: check P/E for one-time items.")
    elif pe is None:
        pe_note = "Unavailable."
    elif pe > 60:
        pe_note = "Very high: earnings small relative to price."
    elif pe > 25:
        pe_note = "Elevated."
    else:
        pe_note = "Moderate."

    # ---- sensitivity ------------------------------------------------------
    sens = None
    if ps:
        sens = {
            "tier1_below": rnd(ps / 1.0, 2),   # growth (%) below which Q > 1.0
            "tier2_below": rnd(ps / 0.5, 2),   # below which Q > 0.5
            "tier3_below": rnd(ps / 0.3, 2),   # below which Q > 0.3
        }

    return {
        "ticker": ticker,
        "company": y["company"],
        "sector": y["sector"],
        "industry": y["industry"],
        "status": entry.get("status", "active"),
        "removed_reason": entry.get("removed_reason"),
        "notes": entry.get("notes", ""),
        "currency": y["currency"],
        "financial_currency": y["financial_currency"],
        "price": rnd(y["price"], 2),
        "price_date": y["price_date"],
        "market_cap": mcap,
        "ttm_revenue": ttm,
        "ttm_revenue_prior": ttm_prior,
        "ttm_end": ttm_end,
        "ttm_revenue_yahoo": y_ttm,
        "revenue_source": rev_source,
        "revenue_concept": ed["concept"] if use_edgar else None,
        "ps": rnd(ps, 3),
        "ps_yahoo": rnd(y["ps"], 3),
        "ps_forward": rnd(ps_fwd, 3),
        "pe_trailing": rnd(pe, 1),
        "pe_forward": rnd(y["pe_forward"], 1),
        "pe_note": pe_note,
        "net_income_ttm": ttm_ni,
        "operating_income_ttm": ttm_oi,
        "ttm_growth": rnd(growth),
        "growth_label": growth_label(g_pct) if g_pct is not None else None,
        "growth_source": growth_source,
        "est_growth_cy": rnd(est_cy.get("growth")),
        "est_growth_ny": rnd(est_ny.get("growth")),
        "cagr3": rnd(c3),
        "cagr5": rnd(c5),
        "garp_q": rnd(q),
        "tier": tier,
        "tier_name": TIERS[tier][0] if tier else None,
        "tier_verdict": TIERS[tier][1] if tier else None,
        "scorable": scorable,
        "unscorable_reason": reason,
        "sensitivity": sens,
        "latest_q_yoy": latest_q_yoy,
        "fx_rate": rnd(fx, 6) if quote_ccy != fin_ccy else None,
        "price_trend": y.get("price_trend"),
        "business": y.get("business"),
        "exchange": y.get("exchange"),
        "fundamentals": fundamentals(y, ed.get("fundamentals") if use_edgar else None, annual),
        "annual_source": annual_source,
        "esef": esef_info,
        "monthly_revenue": [{"month": m, "revenue": v} for m, v in (mon or [])[-24:]] or None,
        "yoy_5y": yoy_5y,
        "annual": a_yoy[-10:],
        "quarterly": q_yoy[-12:],
        "flags": flags,
        "as_of": dt.date.today().isoformat(),
        "stale": False,
    }


# --------------------------------------------------------------------------- #
# Outputs
# --------------------------------------------------------------------------- #
def pct(x, d=1):
    return "n/a" if x is None else f"{x*100:.{d}f}%"


def write_markdown(portfolios, generated):
    """One watchlist.md with a section per portfolio (CLAUDE.md: keep the watchlist in watchlist.md)."""
    def notes(r):
        parts = [r.get("notes") or ""] + [f["text"] for f in r.get("flags", []) if f["level"] == "warn"]
        return " ".join(p for p in parts if p).replace("|", "/")

    lines = [
        "# GARP Quotient watchlist",
        "",
        f"_Generated {generated} by `scripts/update_data.py`. Do not edit by hand: edit `config/portfolios/<portfolio>.json`._",
    ]
    for pf in portfolios:
        records = pf["records"]
        active = sorted([r for r in records if r["status"] != "removed" and r.get("scorable") and r.get("garp_q") is not None],
                        key=lambda r: r["garp_q"])
        unscorable = [r for r in records if r["status"] != "removed" and r not in active]
        removed = [r for r in records if r["status"] == "removed"]
        lines += [
            "",
            f"## {pf['name']}",
            "",
            "| Ticker | Company | P/S | TTM growth | GARP Q | Tier | Sustainability notes | As of |",
            "|---|---|---|---|---|---|---|---|",
        ]
        for r in active:
            lines.append(
                f"| {r['ticker']} | {r['company']} | {r['ps']:.2f} | {pct(r['ttm_growth'])} | "
                f"{r['garp_q']:.3f} | {r['tier']} {r['tier_name']} | {notes(r)} | {r['as_of']}{' (stale)' if r.get('stale') else ''} |"
            )
        lines += ["", f"### {pf['name']}: Not scorable", "", "| Ticker | Company | Reason | As of |", "|---|---|---|---|"]
        for r in unscorable:
            lines.append(f"| {r['ticker']} | {r['company']} | {r.get('unscorable_reason') or ''} | {r['as_of']} |")
        lines += ["", f"### {pf['name']}: Removed", "", "| Ticker | Company | Reason | GARP Q at last update | As of |", "|---|---|---|---|---|"]
        for r in removed:
            q = f"{r['garp_q']:.3f}" if r.get("garp_q") is not None else "n/a"
            lines.append(f"| {r['ticker']} | {r['company']} | {r.get('removed_reason') or ''} | {q} | {r['as_of']} |")
    lines += ["", "_Not financial advice. The Quotient is a screen, not a verdict._", ""]
    OUT_MD.write_text("\n".join(lines), encoding="utf-8")


def load_portfolios():
    """config/portfolios/<id>.json, ordered by their "order" field, then file name."""
    out = []
    for f in sorted(PORTFOLIO_DIR.glob("*.json")):
        cfg = json.loads(f.read_text(encoding="utf-8"))
        out.append({"id": f.stem.lower(), "name": cfg.get("name") or f.stem.upper(), "order": cfg.get("order", 99), "cfg": cfg})
    return sorted(out, key=lambda p: (p["order"], p["id"]))


def special_record(entry, kind):
    """Instruments with no revenue that we don't download: options."""
    return {"ticker": entry["ticker"].upper(), "company": entry.get("name") or entry["ticker"].upper(),
            "kind": kind, "status": entry.get("status", "active"), "removed_reason": entry.get("removed_reason"),
            "notes": entry.get("notes", ""), "scorable": False, "stale": False,
            "unscorable_reason": "Option contract: no revenue, so P/S and the GARP Quotient don't apply.",
            "flags": [], "annual": [], "quarterly": [], "yoy_5y": [], "as_of": dt.date.today().isoformat()}


def portfolio_js(pid, text):
    return ("window.GARP_PORTFOLIOS = window.GARP_PORTFOLIOS || {};\n"
            f"window.GARP_PORTFOLIOS[{json.dumps(pid)}] = " + text + ";\n")


def main():
    global MANUAL, MANUAL_DATE, MANUAL_ANNUAL, MANUAL_ANNUAL_DATE
    portfolios = load_portfolios()
    if not portfolios:
        raise SystemExit("No portfolios in config/portfolios/.")
    if MANUAL_FILE.exists():
        raw = json.loads(MANUAL_FILE.read_text(encoding="utf-8"))
        MANUAL = {k.upper(): v for k, v in raw.items() if not k.startswith("_")}
        MANUAL_DATE = raw.get("_researched", "see config/manual_quarters.json")
    if MANUAL_ANNUAL_FILE.exists():
        raw = json.loads(MANUAL_ANNUAL_FILE.read_text(encoding="utf-8"))
        MANUAL_ANNUAL = {k.upper(): v for k, v in raw.items() if not k.startswith("_")}
        MANUAL_ANNUAL_DATE = raw.get("_researched", "see config/manual_annual.json")

    ua = sec_user_agent()
    edgar = Edgar(ua) if ua else None
    if not edgar:
        print("[info] No SEC contact set: using Yahoo only (growth falls back to fiscal-year YoY).")

    # Download each instrument once, even if several portfolios hold it.
    fetched = {}   # yahoo symbol (+ chart symbol) -> (y, ed) or Exception
    rev_history = {}   # yahoo symbol -> saved revenue history (see REV_HISTORY_FILE)
    if REV_HISTORY_FILE.exists():
        try:
            rev_history = {k: v for k, v in json.loads(REV_HISTORY_FILE.read_text(encoding="utf-8")).items()
                           if not k.startswith("_")}
        except Exception as exc:
            print(f"[warn] {REV_HISTORY_FILE.name} unreadable, starting a new one: {exc}")

    def fetch(entry):
        tk = entry["ticker"].upper()
        sym = (entry.get("yahoo") or tk).upper()
        key = (sym, entry.get("chart_symbol"))
        if key not in fetched:
            print(f"-> {tk}" + (f" ({sym})" if sym != tk else ""))
            try:
                y = fetch_yahoo(sym, entry.get("chart_symbol"))
                if not y["price"] and not y["q_revenue"]:
                    raise RuntimeError("Yahoo returned no data")
                if not y["info_ok"]:
                    # Keep the last good figures (marked stale) rather than overwrite them with a half-empty record.
                    raise RuntimeError("Yahoo refused the company data (rate-limited?)")
                if entry.get("kind") not in ("crypto", "option"):
                    upd = merge_saved_revenue(y, rev_history.get(sym), dt.date.today().isoformat())
                    if upd:
                        rev_history[sym] = upd
                    if (y.get("revenue_kept") or {}).get("yahoo_empty"):
                        print(f"   [warn] Yahoo sent no revenue history: using the copy saved on {y['revenue_kept']['saved']}")
                ed = None
                if edgar and entry.get("kind") != "crypto":
                    try:
                        ed = edgar.revenue(tk)
                    except Exception as exc:
                        hint = " (SEC refused the User-Agent: use 'Name email@domain.com')" if "403" in str(exc) else ""
                        print(f"   [warn] EDGAR failed for {tk}: {exc}{hint}")
                # European filers: official annual revenue from their ESEF reports.
                es = None
                country = (y.get("business") or {}).get("country")
                if entry.get("kind") != "crypto" and (entry.get("lei") or country in ESEF_COUNTRIES):
                    try:
                        lei = esef_lei(y["company"], entry.get("lei") or known_lei.get(tk))
                        if lei:
                            es = fetch_esef(lei)
                            print(f"   ESEF: LEI {lei}, {len(es['years'])} years from {es['reports']} reports")
                        else:
                            print(f"   ESEF: no LEI with filings found for {y['company']!r} (set \"lei\" in the portfolio file)")
                    except Exception as exc:
                        print(f"   [warn] ESEF failed for {tk}: {exc}")
                # Taiwan filers: monthly revenue, verified against the exchange's official figures.
                mo = None
                if entry.get("tw_monthly"):
                    try:
                        mo = fetch_tw_monthly(str(entry["tw_monthly"]))
                        print(f"   Monthly revenue: {len(mo['months'])} months, verified={mo['verified']}")
                    except Exception as exc:
                        print(f"   [warn] monthly revenue failed for {tk}: {exc}")
                fetched[key] = (y, ed, es, mo)
            except Exception as exc:
                traceback.print_exc()
                fetched[key] = exc
        return fetched[key]

    # LEIs found in earlier runs (saved in the data files), so the name search runs only once.
    known_lei = {}
    for f in DATA_DIR.glob("*.json"):
        try:
            for r in json.loads(f.read_text(encoding="utf-8")).get("tickers", []):
                if (r.get("esef") or {}).get("lei"):
                    known_lei[r["ticker"]] = r["esef"]["lei"]
        except Exception:
            pass

    generated = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    total, failures, index = 0, [], []
    for pf in portfolios:
        print(f"== {pf['name']} ==")
        out_json = DATA_DIR / f"{pf['id']}.json"
        previous = {}
        if out_json.exists():
            try:
                previous = {r["ticker"]: r for r in json.loads(out_json.read_text(encoding="utf-8"))["tickers"]}
            except Exception:
                previous = {}
        records = []
        for entry in pf["cfg"]["tickers"]:
            tk = entry["ticker"].upper()
            kind = entry.get("kind")
            if kind == "option":
                records.append(special_record(entry, kind))
                continue
            res = fetch(entry)
            if isinstance(res, Exception):
                failures.append(f"{pf['id']}:{tk}")
                if tk in previous:
                    old = dict(previous[tk])
                    old.update(stale=True, status=entry.get("status", "active"),
                               notes=entry.get("notes", ""), removed_reason=entry.get("removed_reason"))
                    records.append(old)
                else:
                    records.append({"ticker": tk, "company": tk, "status": entry.get("status", "active"),
                                    "notes": entry.get("notes", ""), "scorable": False, "stale": True,
                                    "unscorable_reason": f"Fetch failed: {res}", "flags": [],
                                    "annual": [], "quarterly": [], "as_of": dt.date.today().isoformat()})
                continue
            y, ed, es, mo = res
            rec = analyse(entry, y, ed, MANUAL.get(tk), MANUAL_ANNUAL.get(tk), es, mo)
            if kind:
                rec["kind"] = kind
            if kind == "crypto" and not rec["scorable"]:
                rec["unscorable_reason"] = ("Cryptocurrency: no revenue, so P/S and the GARP Quotient don't apply. "
                                            "The regression channel graph still works on its price.")
            records.append(rec)

        # Outlier check (BZAI lesson): Q far below this portfolio's median = likely broken input
        qs = [r["garp_q"] for r in records if r.get("garp_q") and r["status"] != "removed"]
        if len(qs) >= 3:
            med = statistics.median(qs)
            for r in records:
                if r.get("garp_q") and r["garp_q"] < med / 5:
                    r["flags"].append({"level": "warn", "text": f"Quotient is >5x below the portfolio median ({med:.3f}): check inputs."})

        payload = {"id": pf["id"], "name": pf["name"], "generated_at": generated, "sec_used": bool(edgar), "tickers": records}
        text = json.dumps(payload, indent=1, ensure_ascii=False)
        out_json.write_text(text, encoding="utf-8")
        (DATA_DIR / f"{pf['id']}.js").write_text(portfolio_js(pf["id"], text), encoding="utf-8")
        pf["records"] = records
        live = [r for r in records if r["status"] != "removed"]
        tiers = {str(t): sum(1 for r in live if r.get("tier") == t) for t in (4, 3, 2, 1)}
        index.append({"id": pf["id"], "name": pf["name"], "count": len(live), "tiers": tiers,
                      "not_scorable": sum(1 for r in live if not r.get("scorable")),
                      "top": [r["ticker"] for r in sorted([r for r in live if r.get("garp_q")], key=lambda r: r["garp_q"])[:5]]})
        total += len(records)

    idx = {"generated_at": generated, "portfolios": index}
    (DATA_DIR / "portfolios.json").write_text(json.dumps(idx, indent=1, ensure_ascii=False), encoding="utf-8")
    (DATA_DIR / "portfolios.js").write_text("window.GARP_INDEX = " + json.dumps(idx, indent=1, ensure_ascii=False) + ";\n", encoding="utf-8")
    write_markdown(portfolios, generated)
    hist = {"_about": "Revenue history kept between runs by scripts/update_data.py (Yahoo quarters and fiscal "
                      "years, in the reporting currency). Used when Yahoo sends fewer periods or none."}
    hist.update(sorted(rev_history.items()))
    REV_HISTORY_FILE.write_text(json.dumps(hist, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"Done: {len(portfolios)} portfolios, {total} entries, {len(fetched)} downloads, {len(failures)} failed {failures or ''}")
    return 1 if failures and len(failures) >= len(fetched) else 0


if __name__ == "__main__":
    sys.exit(main())
