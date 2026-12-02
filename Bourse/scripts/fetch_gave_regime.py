"""Fill gave-regime/saisie.csv with the monthly figures that have a free public source.

    python scripts/fetch_gave_regime.py            # fill what is missing
    python scripts/fetch_gave_regime.py --dry-run  # show what would be filled, write nothing

What it fills, for each completed month:
  taux_2ans, taux_10ans   FRED series GS2 and GS10 (monthly averages, %)
  inflation_sj            FRED series CPILFESL (core CPI index): change on 12 months, %, 1 decimal
  or, tlt                 Yahoo Finance GC=F and TLT: close of the last trading day of the month

What it does not fill: the three manufacturing PMIs (pmi_ism_us, pmi_zone_euro, pmi_chine).
They have no free data feed and are entered by hand.

Rules it follows:
  - It adds a row for every completed month that is not in the file yet.
  - It only writes into EMPTY cells, and only in the last few months. A figure that is already
    there, typed by hand or fetched earlier, is never changed. To correct a figure, edit the
    file; to have one fetched again, empty the cell.
  - A source that fails or has not published yet leaves the cell empty; the next run tries again.
    The script never fails because of a source, so it cannot break the workflow it runs in.

Run after it: scripts/build_gave_regime.py, which turns the file into the page's data.
"""
import csv
import datetime as dt
import io
import os
import ssl
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAISIE = ROOT / "gave-regime" / "saisie.csv"
LOOKBACK_MONTHS = 6          # empty cells older than this are left alone
FRED_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id="


# Windows: antivirus HTTPS scanning re-signs traffic with a root that is in the Windows store but
# not in curl_cffi's bundle. Same workaround as scripts/update_data.py. No-op elsewhere.
def _windows_ca_bundle():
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
    except Exception as exc:
        print(f"[warn] could not build Windows CA bundle: {exc}")


def add_months(ym, n):
    y, m = int(ym[:4]), int(ym[5:7])
    k = y * 12 + (m - 1) + n
    return f"{k // 12:04d}-{k % 12 + 1:02d}"


def fmt(x, decimals):
    s = f"{x:.{decimals}f}"
    return s.rstrip("0").rstrip(".") if "." in s else s


def fred(series):
    """{'YYYY-MM': value} for a monthly FRED series."""
    from curl_cffi import requests          # installed with yfinance
    r = requests.get(FRED_URL + series, impersonate="chrome", timeout=40)
    r.raise_for_status()
    rows = list(csv.reader(io.StringIO(r.text)))
    out = {}
    for row in rows[1:]:
        if len(row) >= 2 and row[1] not in ("", "."):
            out[row[0][:7]] = float(row[1])
    if not out:
        raise ValueError("no data in the FRED reply")
    return out


def month_end_closes(symbol, first_month, end_month):
    """{'YYYY-MM': last close of the month} from Yahoo Finance, for first_month .. the month before end_month."""
    import yfinance as yf
    h = yf.Ticker(symbol).history(start=first_month + "-01", end=end_month + "-01", interval="1d", auto_adjust=False)
    closes = h["Close"].dropna()
    if closes.empty:
        raise ValueError("no prices returned")
    return {k: float(v) for k, v in closes.groupby(closes.index.strftime("%Y-%m")).last().items()}


def main():
    dry = "--dry-run" in sys.argv
    if not SAISIE.exists():
        sys.exit(f"Input file not found: {SAISIE}")
    _windows_ca_bundle()

    with open(SAISIE, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        fields = reader.fieldnames
        rows = [r for r in reader if (r.get("mois") or "").strip()]
    if not rows:
        sys.exit("saisie.csv has no month yet: add the first row by hand.")

    today = dt.datetime.now(dt.timezone.utc).date()
    current = f"{today.year:04d}-{today.month:02d}"
    last_complete = add_months(current, -1)

    added = []
    while rows[-1]["mois"].strip()[:7] < last_complete:
        nxt = add_months(rows[-1]["mois"].strip()[:7], 1)
        rows.append({k: "" for k in fields} | {"mois": nxt})
        added.append(nxt)

    window_start = add_months(last_complete, -(LOOKBACK_MONTHS - 1))
    todo = [r for r in rows if window_start <= r["mois"].strip()[:7] <= last_complete]
    empty = lambda r, col: not (r.get(col) or "").strip()
    filled, problems = [], []

    def source(name, cols, loader):
        """Load a source only if one of its cells is empty somewhere; report instead of failing."""
        if not any(empty(r, c) for r in todo for c in cols):
            return None
        try:
            return loader()
        except Exception as exc:
            problems.append(f"{name}: {type(exc).__name__}: {str(exc)[:160]}")
            return None

    def put(r, col, value, decimals):
        if value is not None and empty(r, col):
            r[col] = fmt(value, decimals)
            filled.append(f"{r['mois']} {col}={r[col]}")

    gs2 = source("FRED GS2", ["taux_2ans"], lambda: fred("GS2"))
    gs10 = source("FRED GS10", ["taux_10ans"], lambda: fred("GS10"))
    cpi = source("FRED CPILFESL", ["inflation_sj"], lambda: fred("CPILFESL"))
    gold = source("Yahoo GC=F", ["or"], lambda: month_end_closes("GC=F", window_start, current))
    tlt = source("Yahoo TLT", ["tlt"], lambda: month_end_closes("TLT", window_start, current))

    for r in todo:
        m = r["mois"].strip()[:7]
        if gs2:
            put(r, "taux_2ans", gs2.get(m), 2)
        if gs10:
            put(r, "taux_10ans", gs10.get(m), 2)
        if cpi and m in cpi and add_months(m, -12) in cpi:
            put(r, "inflation_sj", (cpi[m] / cpi[add_months(m, -12)] - 1) * 100, 1)
        if gold:
            put(r, "or", gold.get(m), 1)
        if tlt:
            put(r, "tlt", tlt.get(m), 2)

    for msg in problems:
        print("[warn] " + msg)
    if added:
        print("New month(s): " + ", ".join(added))
    print(("Would fill: " if dry else "Filled: ") + (", ".join(filled) if filled else "nothing"))
    waiting = [f"{r['mois']} ({', '.join(c for c in fields if c not in ('mois', 'note') and empty(r, c))})"
               for r in todo if any(empty(r, c) for c in fields if c not in ("mois", "note"))]
    if waiting:
        print("Still empty: " + "; ".join(waiting))

    if (added or filled) and not dry:
        with open(SAISIE, "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
            w.writeheader()
            w.writerows(rows)


if __name__ == "__main__":
    main()
