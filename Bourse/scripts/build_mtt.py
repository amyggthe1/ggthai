"""Compute the MTT metrics page's data from the files fetched by scripts/fetch_mtt.py.

    python scripts/build_mtt.py            # writes data/mtt.js
    python scripts/build_mtt.py --check    # also compares the two tables with the Carson tables
                                           # copied from the video (mtt/tools/traced.json)

No network access. Inputs: mtt/cache/*.csv (price history), mtt/breadth.csv, mtt/forward_pe.csv,
mtt/fms_tech.csv. Output: data/mtt.js, which sets window.MTT. A graph whose input is missing keeps
the values of the previous build (listed under "stale"), so the page never loses a graph.

Every formula is described next to its function and in mtt/README.md.
"""
import csv
import datetime as dt
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
MTT = ROOT / "mtt"
CACHE = MTT / "cache"
OUT = ROOT / "data" / "mtt.js"
EPOCH = pd.Timestamp("1970-01-01")


def load(name, column="close"):
    df = pd.read_csv(CACHE / f"{name}.csv", parse_dates=["date"]).set_index("date")
    return df[column].astype(float).dropna()


def r(x, n=2):
    return None if x is None or not np.isfinite(x) else round(float(x), n)


def eday(ts):
    return int((pd.Timestamp(ts) - EPOCH).days)


# --------------------------------------------------------------------------- #
# A1. Seasonality: each calendar year rebased to 100 at the previous year's last close, the
# value of every calendar day being the latest close; average over the last N complete years.
# --------------------------------------------------------------------------- #
SEAS_STEP = 5
SEAS_X = list(range(0, 365, SEAS_STEP)) + [364]


def year_path(close, year, complete=True):
    prev = close[close.index.year == year - 1]
    cur = close[close.index.year == year]
    if prev.empty or cur.empty:
        return None
    days = pd.date_range(f"{year}-01-01", f"{year}-12-31")
    path = (cur / prev.iloc[-1] * 100).reindex(days).ffill().fillna(100.0)
    if not complete:
        path[days > cur.index[-1]] = np.nan          # current year: nothing after the last session
    vals = path.to_numpy()
    if len(vals) == 366:                             # leap year: drop 29 Feb
        vals = np.delete(vals, 59)
    return vals


def seasonality(close, last_year):
    # One path per complete year, kept every SEAS_STEP calendar days plus 31 Dec, so the page can
    # average any range of years the reader picks. paths[i] is the year first_year + i.
    first = int(close.index.year.min()) + 1
    paths = []
    for y in range(first, last_year):
        p = year_path(close, y)
        paths.append(None if p is None else [r(p[i], 1) for i in SEAS_X])
    while paths and paths[0] is None:
        paths.pop(0)
        first += 1
    out = {"first_year": first, "x": SEAS_X, "paths": paths}
    cur = year_path(close, last_year, complete=False)
    if cur is not None:
        out["current"] = {"year": last_year, "path": [r(v) for v in cur if np.isfinite(v)]}
    return out


# --------------------------------------------------------------------------- #
# A2. First close below the 200-day average after 150+ consecutive closes above it.
# Forward returns over 5 / 21 / 63 / 126 / 252 sessions; max drawdown = lowest close in the next
# 63 / 126 / 252 sessions against the signal close, capped at 0. A window that is not complete
# yet is left empty.
# --------------------------------------------------------------------------- #
FWD = [5, 21, 63, 126, 252]
DD = [63, 126, 252]


def table_200d(close, since=1950, min_run=150):
    sma = close.rolling(200, min_periods=200).mean()
    above = (close > sma).to_numpy()
    c = close.to_numpy()
    n = len(c)
    rows, run = [], 0
    for i in range(n):
        if above[i]:
            run += 1
            continue
        if run >= min_run and close.index[i].year >= since and np.isfinite(sma.iloc[i]):
            fwd = [(c[i + k] / c[i] - 1) * 100 if i + k < n else None for k in FWD]
            dd = [min(0.0, (c[i + 1:i + k + 1].min() / c[i] - 1) * 100) if i + k < n else None for k in DD]
            d = close.index[i]
            rows.append([f"{d.month}/{d.day}/{d.year}", run] + [r(v, 1) for v in fwd + dd])
        run = 0

    def stats(cols):
        cols = [[v for v in col if v is not None] for col in cols]
        return [["Average"] + [r(np.mean(col), 1) if col else None for col in cols],
                ["Median"] + [r(np.median(col), 1) if col else None for col in cols]]

    sig_cols = [[row[2 + j] for row in rows] for j in range(8)]
    signal = stats(sig_cols)
    signal.append(["% Higher"] + [r(100 * np.mean([v > 0 for v in col if v is not None]), 1) for col in sig_cols[:5]] + [None] * 3)
    base = close[close.index.year >= since]
    bcols = [((base.shift(-k) / base - 1) * 100).dropna().to_numpy() for k in FWD]
    baseline = [["Average"] + [r(col.mean(), 1) for col in bcols] + [None] * 3,
                ["Median"] + [r(np.median(col), 1) for col in bcols] + [None] * 3,
                ["% Higher"] + [r(100 * (col > 0).mean(), 1) for col in bcols] + [None] * 3]
    n12 = sum(1 for row in rows if row[6] is not None)
    return {"rows": rows, "signal": signal, "baseline": baseline, "n": len(rows), "n12": n12,
            "days_above_now": int(run), "above_now": bool(above[-1])}


# --------------------------------------------------------------------------- #
# A3. Monthly price returns of the years in which September, October and November were all down.
# --------------------------------------------------------------------------- #
def table_december(close, since=1950):
    month_end = close.groupby([close.index.year, close.index.month]).last()
    ret = (month_end / month_end.shift(1) - 1) * 100
    last = close.index[-1]
    complete = lambda y, m: (y, m) in ret.index and (y, m) < (last.year, last.month)
    val = lambda y, m: float(ret[(y, m)]) if complete(y, m) else None
    years = range(since, last.year + 1)
    rows = []
    for y in years:
        s, o, n = val(y, 9), val(y, 10), val(y, 11)
        if None not in (s, o, n) and s < 0 and o < 0 and n < 0:
            rows.append([y, r(s, 1), r(o, 1), r(n, 1), r(val(y, 12), 1)])
    def stats(get, label):
        cols = [[v for v in (get(m) or []) if v is not None] for m in (9, 10, 11, 12)]
        return [[label + "Average"] + [r(np.mean(c), 1) for c in cols],
                [label + "Median"] + [r(np.median(c), 1) for c in cols],
                [label + "% Higher"] + [r(100 * np.mean([v > 0 for v in c]), 1) for c in cols]]
    idx = {9: 1, 10: 2, 11: 3, 12: 4}
    return {"rows": rows,
            "stats": stats(lambda m: [row[idx[m]] for row in rows], ""),
            "all": stats(lambda m: [val(y, m) for y in years], "All Years ")}


# --------------------------------------------------------------------------- #
# Daily S&P 500 closes for the page, which recomputes the two tables above with the reader's own
# settings (average length, run length, direction, months). d0 = first day (days since 1970),
# dd = gaps in days between sessions, c = closes. Starts in 1948 so a 200-day average and a long
# run both exist by 1950.
# --------------------------------------------------------------------------- #
def spx_series(close, since="1948-01-01"):
    s = close[close.index >= since]
    days = [eday(d) for d in s.index]
    return {"d0": days[0], "dd": [b - a for a, b in zip(days, days[1:])], "c": [r(v) for v in s]}


# --------------------------------------------------------------------------- #
# A5. Median return of each half-month since 1950. First half = previous month-end close to the
# last close on or before the 15th; second half = from there to the month-end close.
# --------------------------------------------------------------------------- #
def half_months(close, since=1950):
    last = close.index[-1]
    buckets = {(h, m): [] for m in range(1, 13) for h in (1, 2)}
    c = close[close.index.year >= since - 1]
    by_month = c.groupby([c.index.year, c.index.month])
    prev_end = None
    for (y, m), grp in by_month:
        if prev_end is not None and y >= since and (y, m) < (last.year, last.month):
            first = grp[grp.index.day <= 15]
            if not first.empty:
                mid = first.iloc[-1]
                buckets[(1, m)].append((mid / prev_end - 1) * 100)
                buckets[(2, m)].append((grp.iloc[-1] / mid - 1) * 100)
        prev_end = grp.iloc[-1]
    mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    items = sorted(((f"{h}H {mon[m - 1]}", float(np.median(v))) for (h, m), v in buckets.items()), key=lambda t: -t[1])
    return {"labels": [k for k, _ in items], "values": [r(v) for _, v in items],
            "current": f"{1 if last.day <= 15 else 2}H {mon[last.month - 1]}", "since": since}


# --------------------------------------------------------------------------- #
# A6. S&P 500 around midterm elections since 1974: % change against the Election Day close, by
# session offset. Election Day = the Tuesday after the first Monday of November.
# --------------------------------------------------------------------------- #
def election_day(year):
    d = dt.date(year, 11, 1)
    first_monday = d + dt.timedelta(days=(7 - d.weekday()) % 7)
    return first_monday + dt.timedelta(days=1)


def midterm(close, before=88, after=80):
    last_year = close.index[-1].year
    paths, cur = [], None
    for y in range(1974, last_year + 1, 4):
        e = pd.Timestamp(election_day(y))
        i = close.index.searchsorted(e, side="right") - 1      # last session on or before Election Day
        if close.index[-1] < e:                                # election still ahead: anchor on Jul 1 instead
            continue
        seg = close.iloc[max(0, i - before):i + after + 1]
        path = np.full(before + after + 1, np.nan)
        path[:len(seg)] = (seg.to_numpy() / close.iloc[i] - 1) * 100
        if i + after < len(close):
            paths.append(path)
        else:
            cur = {"year": y, "path": [r(v) for v in path if np.isfinite(v)]}
    a = np.array(paths)
    out = {"before": before, "after": after, "years": [1974 + 4 * k for k in range(len(paths))],
           "median": [r(v) for v in np.median(a, axis=0)], "average": [r(v) for v in a.mean(axis=0)],
           "upper": [r(v) for v in np.percentile(a, 90, axis=0)], "lower": [r(v) for v in np.percentile(a, 10, axis=0)]}
    if cur:
        out["current"] = cur
    return out


# --------------------------------------------------------------------------- #
# A7. % change since each Trump inauguration (close of 20 Jan, or of the last session before it).
# --------------------------------------------------------------------------- #
def terms(close):
    out = {}
    for key, start, end in (("first", "2017-01-20", "2021-01-20"), ("second", "2025-01-20", "2029-01-20")):
        i = close.index.searchsorted(pd.Timestamp(start), side="right") - 1
        seg = close.iloc[i:][:pd.Timestamp(end)]
        t0 = pd.Timestamp(start)
        out[key] = {"points": [[r((d - t0).days / 30.4375, 3), r((v / seg.iloc[0] - 1) * 100)] for d, v in seg.items()],
                    "last_date": seg.index[-1].strftime("%Y-%m-%d"), "last": r((seg.iloc[-1] / seg.iloc[0] - 1) * 100, 1)}
    # the first term at the same number of days into the term as the second is today
    days = (pd.Timestamp(out["second"]["last_date"]) - pd.Timestamp("2025-01-20")).days
    j = close.index.searchsorted(pd.Timestamp("2017-01-20") + pd.Timedelta(days=days), side="right") - 1
    i0 = close.index.searchsorted(pd.Timestamp("2017-01-20"), side="right") - 1
    out["first"]["same_point"] = r((close.iloc[j] / close.iloc[i0] - 1) * 100, 1)
    out["first"]["same_point_date"] = close.index[j].strftime("%Y-%m-%d")
    return out


# --------------------------------------------------------------------------- #
# A8. Realized volatility (21 sessions, annualized, %) averaged by position in the 4-year
# election cycle, all years available; the current cycle on top.
# --------------------------------------------------------------------------- #
def vol_cycle(close):
    vol = (np.log(close).diff().rolling(21, min_periods=21).std() * np.sqrt(252) * 100).dropna()
    last_year = vol.index[-1].year
    start = last_year - last_year % 4                    # the election year that opens the current cycle
    slots = 250
    grid = np.linspace(0, 1, slots, endpoint=False)

    def year_curve(y):
        v = vol[vol.index.year == y]
        if len(v) < 200:
            return None
        pos = (v.index.dayofyear.to_numpy() - 1) / 365.25
        return np.interp(grid, pos, v.to_numpy())

    composite = []
    first_year = int(vol.index.year.min()) + 1
    for phase in range(4):
        curves = [c for c in (year_curve(y) for y in range(first_year, start) if y % 4 == phase) if c is not None]
        composite += list(np.mean(curves, axis=0))
    cur = vol[vol.index.year >= start]
    actual = [[r(start + (d.year - start) + (d.dayofyear - 1) / 365.25, 4), r(v, 1)] for d, v in cur.items()]
    return {"start": int(start), "first_year": first_year, "years": int(start - first_year),
            "composite": [[r(start + k / slots, 4), r(v, 2)] for k, v in enumerate(composite)], "actual": actual}


# --------------------------------------------------------------------------- #
# A4. Santa Claus rally: last 5 sessions of the year + first 2 of the next, average since 2000
# (or since the series exists). Bond ETFs use the dividend-adjusted close (total return).
# --------------------------------------------------------------------------- #
SANTA = [("Nasdaq 100", "NDX", "close"), ("S&P 500", "GSPC", "close"), ("Russell 2000", "RUT", "close"),
         ("U.S. Corporate Bonds (LQD)", "LQD", "adj"), ("U.S. Agg Bond (AGG)", "AGG", "adj"), ("U.S. Treasuries 7-10y (IEF)", "IEF", "adj")]


def santa(since=2000):
    labels, values, spans = [], [], []
    for label, name, col in SANTA:
        try:
            c = load(name, col)
        except Exception:
            continue
        rets, years = [], []
        for y in range(since, c.index[-1].year):
            a, b = c[c.index.year == y], c[c.index.year == y + 1]
            if len(a) > 200 and len(b) >= 2:
                rets.append((b.iloc[1] / a.iloc[-6] - 1) * 100)
                years.append(y)
        if rets:
            labels.append(label); values.append(r(np.mean(rets))); spans.append([years[0], years[-1] + 1, len(rets)])
    return {"labels": labels, "values": values, "spans": spans}


# --------------------------------------------------------------------------- #
# Group B: files kept in mtt/
# --------------------------------------------------------------------------- #
def read_csv_points(path, col, keep_days=None):
    rows = list(csv.DictReader(open(path, encoding="utf-8-sig", newline="")))
    pts = [[eday(x["date"]), float(x[col])] for x in rows if (x.get(col) or "").strip()]
    if keep_days and pts:
        pts = [p for p in pts if p[0] >= pts[-1][0] - keep_days]
    return pts


def fms():
    rows = [x for x in csv.DictReader(open(MTT / "fms_tech.csv", encoding="utf-8-sig", newline="")) if (x.get("change_ppt") or "").strip()]
    return {"start": [int(rows[0]["month"][:4]), int(rows[0]["month"][5:7])], "months": [x["month"] for x in rows],
            "values": [float(x["change_ppt"]) for x in rows]}


# --------------------------------------------------------------------------- #
def check(out):
    """Compare the two computed tables with the Carson tables copied from the video."""
    ref = json.loads((MTT / "tools" / "traced.json").read_text(encoding="utf-8"))
    mine = {row[0]: row for row in out["t200"]["rows"]}
    theirs = {row[0]: row for row in ref["t200"]["rows"]}
    print(f"200-day table: {len(mine)} computed signals, {len(theirs)} in the video")
    print("  only in the video:", sorted(set(theirs) - set(mine), key=lambda s: s.split('/')[-1]) or "none")
    print("  only computed:   ", sorted(set(mine) - set(theirs), key=lambda s: s.split('/')[-1]) or "none")
    diffs, cells = [], 0
    for k in set(mine) & set(theirs):
        for j in range(1, 10):
            a, b = mine[k][j], theirs[k][j]
            if a is None or b is None:
                continue
            cells += 1
            if abs(a - b) > (0 if j == 1 else 0.11):
                diffs.append(f"{k} col{j}: computed {a} vs video {b}")
    print(f"  common signals: {len(set(mine) & set(theirs))}, cells compared {cells}, differing {len(diffs)}")
    for d in diffs[:25]:
        print("   ", d)
    print("  summary computed:", out["t200"]["signal"])
    print("  summary video:   ", ref["t200"]["signal"])
    print("  baseline computed:", out["t200"]["baseline"])
    print("  baseline video:   ", ref["t200"]["baseline"])
    print("December table computed:", out["dec"]["rows"])
    print("December table video:   ", ref["dec"]["rows"])
    print("  all-years computed:", out["dec"]["all"])
    print("  all-years video:   ", ref["dec"]["all"])
    print("Half-months computed:", list(zip(out["gs2w"]["labels"], out["gs2w"]["values"])))
    print("Half-months video:   ", list(zip(ref["gs2w"]["labels"], ref["gs2w"]["values"])))
    print("Terms: 1st on 2018-11-30 should be +21.5; 2nd on 2026-11-30 should be +22.5")
    for key, date, start in (("first", "2018-11-30", "2017-01-20"), ("second", "2026-11-30", "2025-01-20")):
        m = (pd.Timestamp(date) - pd.Timestamp(start)).days / 30.4375
        print("  ", key, [p for p in out["terms"][key]["points"] if abs(p[0] - m) < 0.02])
    print("Santa:", list(zip(out["santa"]["labels"], out["santa"]["values"])), "video", ref["santa"]["values"])
    for k in ("NDX", "GDAXI", "FCHI"):
        s = out["seasonality"].get(k)
        if s:
            print("Seasonality", k, {n: round(float(np.mean([p[-1] for p in s["paths"][-n:] if p])), 2) for n in (10, 20, 30, len(s["paths"]))},
                  "video year-end:", {"NDX": ref["nasdaq"][-1], "GDAXI": ref["dax"][-1], "FCHI": ref["cac"][-1]}[k])
    mt = out["midterm"]
    print("Midterm end of window: median", mt["median"][-1], "average", mt["average"][-1], "p90", mt["upper"][-1], "p10", mt["lower"][-1],
          "| video:", ref["midterm"]["median"][-1], ref["midterm"]["average"][-1], ref["midterm"]["upper"][-1], ref["midterm"]["lower"][-1])


def main():
    out, problems = {}, []

    def part(key, fn):
        try:
            out[key] = fn()
        except Exception as exc:
            problems.append(f"{key}: {type(exc).__name__}: {str(exc)[:200]}")

    try:
        sp = load("GSPC")
    except Exception as exc:
        sp = None
        problems.append(f"S&P 500 history: {type(exc).__name__}: {exc}")
    if sp is not None:
        out["asof"] = sp.index[-1].strftime("%Y-%m-%d")
        out["sp500"] = r(sp.iloc[-1])
        part("t200", lambda: table_200d(sp))
        part("dec", lambda: table_december(sp))
        part("spx", lambda: spx_series(sp))
        part("gs2w", lambda: half_months(sp))
        part("midterm", lambda: midterm(sp))
        part("terms", lambda: terms(sp))
        part("vol", lambda: vol_cycle(sp))
    part("santa", santa)
    seas = {}
    for name, label in (("NDX", "Nasdaq 100"), ("IXIC", "Nasdaq Composite"), ("GDAXI", "Dax"), ("FCHI", "CAC 40"), ("GSPC", "S&P 500"), ("DJI", "Dow Jones")):
        try:
            c = load(name)
            seas[name] = dict(seasonality(c, int(c.index[-1].year)), label=label)
        except Exception as exc:
            problems.append(f"seasonality {name}: {type(exc).__name__}: {str(exc)[:160]}")
    if seas:
        out["seasonality"] = seas
    part("breadth", lambda: read_csv_points(MTT / "breadth.csv", "pct_above_5d", keep_days=560))
    part("forward_pe", lambda: read_csv_points(MTT / "forward_pe.csv", "forward_pe"))
    part("fms", fms)

    # A part that could not be computed keeps its previous value, so the page never loses a graph.
    try:
        txt = OUT.read_text(encoding="utf-8")
        previous = json.loads(txt[txt.index("{"):txt.rindex("}") + 1])
    except Exception:
        previous = {}
    stale = [k for k in previous if k not in out and k not in ("generated_at", "stale")]
    for k in stale:
        out[k] = previous[k]
    if stale:
        out["stale"] = stale
        problems.append("kept from the previous build: " + ", ".join(stale))
    for p in problems:
        print("[warn] " + p)
    if "asof" not in out:
        sys.exit("Nothing to build: run scripts/fetch_mtt.py first.")
    if "--check" in sys.argv:
        check(out)

    out["generated_at"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    body = json.dumps(out, separators=(",", ":"), ensure_ascii=False)
    body = re.sub(r"NaN", "null", body)
    OUT.write_text("/* Generated by scripts/build_mtt.py from mtt/cache, mtt/breadth.csv, mtt/forward_pe.csv and\n"
                   "   mtt/fms_tech.csv. Do not edit: it is overwritten on every run. */\n"
                   "window.MTT = " + body + ";\n", encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB), data to {out.get('asof')}: " + ", ".join(k for k in out if k not in ("asof", "sp500", "generated_at")))


if __name__ == "__main__":
    main()
