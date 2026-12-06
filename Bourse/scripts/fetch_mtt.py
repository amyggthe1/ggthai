"""Fetch what the MTT metrics page is computed from.

    python scripts/fetch_mtt.py              # everything
    python scripts/fetch_mtt.py --no-stocks  # skip the two steps that query ~500 / ~70 single stocks

What it fetches (Yahoo Finance through yfinance, plus Wikipedia for the S&P 500 member list):
  mtt/cache/<NAME>.csv   full daily history of the indices and bond ETFs (date, close, adj).
                         Not committed (mtt/cache/ is git-ignored): rebuilt on every run.
  mtt/breadth.csv        share of S&P 500 members closing above their 5-day average, in %.
                         Our own computation of Barchart's $S5FD. First run: 2 years; then the last month
                         is refreshed and new days are appended.
  mtt/forward_pe.csv     forward P/E of the S&P 500 Information Technology members: sum of market caps
                         / sum of forward earnings (market cap / forward P/E of each stock). One row a day.

Not fetched: mtt/fms_tech.csv (BofA Fund Manager Survey), typed by hand once a month.

A source that fails leaves the previous file in place and is only reported: the script never fails,
so it cannot break the workflow it runs in. Run after it: scripts/build_mtt.py.
"""
import csv
import datetime as dt
import re
import sys
import time
from pathlib import Path

from fetch_gave_regime import _windows_ca_bundle

ROOT = Path(__file__).resolve().parent.parent
MTT = ROOT / "mtt"
CACHE = MTT / "cache"
BREADTH = MTT / "breadth.csv"
FORWARD_PE = MTT / "forward_pe.csv"
WIKI = "https://en.wikipedia.org/wiki/List_of_S%26P_500_companies"

# cache name -> Yahoo symbol
SERIES = {
    "GSPC": "^GSPC", "NDX": "^NDX", "IXIC": "^IXIC", "DJI": "^DJI", "RUT": "^RUT", "GDAXI": "^GDAXI", "FCHI": "^FCHI",
    "LQD": "LQD", "AGG": "AGG", "IEF": "IEF",
}
problems = []


def attempt(name, fn):
    try:
        return fn()
    except Exception as exc:
        problems.append(f"{name}: {type(exc).__name__}: {str(exc)[:160]}")
        return None


def fetch_series(name, symbol):
    import yfinance as yf
    h = yf.Ticker(symbol).history(period="max", auto_adjust=False)
    h = h[h["Close"].notna()]
    if len(h) < 250:
        raise ValueError(f"only {len(h)} rows")
    adj = h["Adj Close"] if "Adj Close" in h else h["Close"]
    CACHE.mkdir(parents=True, exist_ok=True)
    with open(CACHE / f"{name}.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["date", "close", "adj"])
        for d, c, a in zip(h.index, h["Close"], adj):
            w.writerow([d.strftime("%Y-%m-%d"), f"{c:.4f}", f"{a:.4f}"])
    return len(h), h.index[-1].strftime("%Y-%m-%d")


def sp500_members():
    """[(yahoo symbol, GICS sector)] from the Wikipedia constituents table."""
    from curl_cffi import requests          # installed with yfinance
    r = requests.get(WIKI, impersonate="chrome", timeout=40)
    r.raise_for_status()
    tbl = r.text[r.text.index('id="constituents"'):]
    tbl = tbl[:tbl.index("</table>")]
    strip = lambda s: re.sub(r"<[^>]+>", "", s).strip()
    out = []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", tbl, flags=re.S):
        cells = re.findall(r"<td[^>]*>(.*?)</td>", row, flags=re.S)
        if len(cells) >= 3 and re.fullmatch(r"[A-Z.]{1,6}", strip(cells[0])):
            out.append((strip(cells[0]).replace(".", "-"), strip(cells[2])))
    if len(out) < 450:
        raise ValueError(f"only {len(out)} members parsed")
    return out


def read_rows(path):
    if not path.exists():
        return []
    with open(path, encoding="utf-8-sig", newline="") as f:
        return [r for r in csv.DictReader(f) if (r.get("date") or "").strip()]


def write_rows(path, fields, rows):
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def update_breadth(symbols):
    import yfinance as yf
    old = {r["date"]: r for r in read_rows(BREADTH)}
    period = "1mo" if len(old) > 200 else "2y"
    px = yf.download(symbols, period=period, auto_adjust=False, progress=False, threads=True)["Close"]
    px = px.dropna(how="all")
    ma = px.rolling(5, min_periods=5).mean()
    valid = ma.notna() & px.notna()
    n = valid.sum(axis=1)
    pct = ((px > ma) & valid).sum(axis=1) / n * 100
    added = 0
    for d in pct.index[4:]:
        if n[d] < 400:                       # a day where most downloads failed: do not record it
            continue
        key = d.strftime("%Y-%m-%d")
        added += key not in old
        old[key] = {"date": key, "pct_above_5d": f"{pct[d]:.2f}", "members": str(int(n[d]))}
    if not old:
        raise ValueError("no usable day")
    write_rows(BREADTH, ["date", "pct_above_5d", "members"], [old[k] for k in sorted(old)])
    last = max(old)
    return f"{period} window, {added} new day(s), last {last} = {old[last]['pct_above_5d']}%"


def update_forward_pe(symbols, today):
    import yfinance as yf
    rows = read_rows(FORWARD_PE)
    if rows and rows[-1]["date"] >= today:
        return "already recorded today"
    cap = earn = 0.0
    used = 0
    total_cap = 0.0
    for s in symbols:
        try:
            info = yf.Ticker(s).info
        except Exception:
            continue
        mc, fpe = info.get("marketCap"), info.get("forwardPE")
        if mc:
            total_cap += mc
        if mc and fpe and fpe > 0:
            cap += mc
            earn += mc / fpe
            used += 1
        time.sleep(0.15)
    if not earn or cap < 0.8 * total_cap or used < 0.7 * len(symbols):
        raise ValueError(f"forward P/E available for only {used} of {len(symbols)} members")
    rows.append({"date": today, "forward_pe": f"{cap / earn:.2f}", "members": str(used)})
    write_rows(FORWARD_PE, ["date", "forward_pe", "members"], rows)
    return f"{today} = {cap / earn:.2f} ({used} of {len(symbols)} members)"


def main():
    stocks = "--no-stocks" not in sys.argv
    _windows_ca_bundle()
    last = None
    for name, symbol in SERIES.items():
        got = attempt(f"Yahoo {symbol}", lambda: fetch_series(name, symbol))
        if got:
            print(f"{symbol}: {got[0]} days to {got[1]}")
            if name == "GSPC":
                last = got[1]
    if stocks:
        members = attempt("Wikipedia S&P 500 members", sp500_members)
        if members:
            print(f"S&P 500 members: {len(members)}")
            msg = attempt("breadth", lambda: update_breadth([s for s, _ in members]))
            if msg:
                print("Breadth: " + msg)
            tech = [s for s, sector in members if sector == "Information Technology"]
            today = last or dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
            msg = attempt("tech forward P/E", lambda: update_forward_pe(tech, today))
            if msg:
                print("Tech forward P/E: " + msg)
    for p in problems:
        print("[warn] " + p)


if __name__ == "__main__":
    main()
