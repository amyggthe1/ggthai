"""Build data/gave-regime.js from the regime-change input files.

    python scripts/build_gave_regime.py

Inputs, all in gave-regime/ (plain text, editable by hand or on github.com):
  saisie.csv             one row per month: the eight monthly figures and a note
  historique_or_tlt.csv  gold and TLT month-end closes before the first month of saisie.csv
  parametres.json        the thresholds of the rules
  mode_emploi.json       the explanatory texts shown at the bottom of the page

Until 2 Dec 2026 these lived in an Excel workbook ("Tableau de bord changement de regime.xlsx");
the files above are an export of what was typed into it, and the rules below are the workbook's
formulas, checked value for value against it. scripts/fetch_gave_regime.py fills saisie.csv
automatically for everything except the PMIs. The page (gave-regime/index.html) only displays
what this script writes.

The rules:
  signal 1  10-year minus 2-year US yield
  signal 2  mean of the three manufacturing PMIs (US ISM, euro zone, China)
  signal 3  US core inflation, year on year
  signal 4  gold / TLT, and its mean over the last 84 months (7 years)
  each signal: change on the previous month, mean of the 12 previous months,
               trend Hausse / Baisse / Mixte
  synthesis: common direction when enough signals agree, consecutive months, verdict
"""
import csv
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "gave-regime"
SAISIE = SRC_DIR / "saisie.csv"
HISTORIQUE = SRC_DIR / "historique_or_tlt.csv"
PARAMETRES = SRC_DIR / "parametres.json"
MODE_EMPLOI = SRC_DIR / "mode_emploi.json"
OUT = ROOT / "data" / "gave-regime.js"

# saisie.csv columns -> names used below
COLUMNS = {"taux_2ans": "t2", "taux_10ans": "t10", "pmi_ism_us": "ism", "pmi_zone_euro": "ez",
           "pmi_chine": "cn", "inflation_sj": "core", "or": "gold", "tlt": "tlt"}

MA_MONTHS = 84          # 7 years
AVG_MONTHS = 12

HAUSSE, BAISSE, MIXTE, AUCUNE = "Hausse", "Baisse", "Mixte", "Aucune"
PENDING_TREND = "en attente"
PENDING_READ = "Donnée du mois pas encore publiée : à saisir au prochain relevé"


def num(v):
    """A figure from a CSV cell, or None when the cell is empty. A decimal comma is accepted."""
    v = (v or "").strip().replace(" ", "").replace(" ", "").replace(",", ".")
    if not v:
        return None
    return float(v)          # anything else that is not a number is a typing error: fail loudly


def month_date(s):
    y, m = s.strip()[:7].split("-")
    return dt.date(int(y), int(m), 1)


def month_key(d):
    return f"{d.year:04d}-{d.month:02d}"


def first_saturday_after(d):
    """First Saturday of the month after d (the day the month is read)."""
    nxt = dt.date(d.year + (d.month == 12), d.month % 12 + 1, 1)
    return nxt + dt.timedelta(days=(5 - nxt.weekday()) % 7)


def mean(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def trend(v, d, avg):
    if v is None or d is None or avg is None:
        return None
    if v > avg and d >= 0:
        return HAUSSE
    if v < avg and d <= 0:
        return BAISSE
    return MIXTE


def series_stats(vals, min_avg):
    """For each month: change on the previous month, mean of the 12 previous months, trend."""
    out = []
    for i, v in enumerate(vals):
        # Rounded like Excel does, so that 4.42-3.92 minus 4.28-3.78 is 0 and not -1e-16:
        # an unchanged value counts as "not falling" in the trend rule.
        d = round(v - vals[i - 1], 10) if i and v is not None and vals[i - 1] is not None else None
        prev = [x for x in vals[max(0, i - AVG_MONTHS):i] if x is not None]
        avg = sum(prev) / len(prev) if v is not None and len(prev) >= min_avg else None
        out.append({"v": v, "d": d, "avg": avg, "trend": trend(v, d, avg)})
    return out


def read_csv(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        sample = f.readline(); f.seek(0)
        return list(csv.DictReader(f, delimiter=";" if sample.count(";") > sample.count(",") else ","))


def read_inputs():
    params_rows = json.loads(PARAMETRES.read_text(encoding="utf-8"))
    by_key = {r["cle"]: r["valeur"] for r in params_rows}
    p = {"pmi": float(by_key["pmi"]), "infl_hi": float(by_key["infl_hi"]), "infl_lo": float(by_key["infl_lo"]),
         "need": int(by_key["need"]), "min_avg": int(by_key["min_avg"]), "confirm": int(by_key["confirm"])}
    params_table = [[r["libelle"], r["valeur"], r.get("origine")] for r in params_rows]

    rows = []
    for r in read_csv(SAISIE):
        if not (r.get("mois") or "").strip():
            continue
        row = {"date": month_date(r["mois"]), "note": (r.get("note") or "").strip() or None}
        row.update({name: num(r.get(col)) for col, name in COLUMNS.items()})
        rows.append(row)
    rows.sort(key=lambda r: r["date"])
    for prev, cur in zip(rows, rows[1:]):      # the rules compare each month with the one before
        nxt = dt.date(prev["date"].year + (prev["date"].month == 12), prev["date"].month % 12 + 1, 1)
        if cur["date"] != nxt:
            sys.exit(f"saisie.csv: {month_key(cur['date'])} does not follow {month_key(prev['date'])} (a month is missing or repeated)")
    # keep up to the last month where a figure was entered
    filled = [i for i, r in enumerate(rows) if any(r[k] is not None for k in COLUMNS.values())]
    rows = rows[:filled[-1] + 1] if filled else []

    first = rows[0]["date"] if rows else dt.date.max
    hist = [{"date": month_date(r["mois"]), "gold": num(r.get("or")), "tlt": num(r.get("tlt"))}
            for r in read_csv(HISTORIQUE) if (r.get("mois") or "").strip()]
    hist = sorted((h for h in hist if h["date"] < first), key=lambda h: h["date"])   # later months come from saisie.csv

    guide = json.loads(MODE_EMPLOI.read_text(encoding="utf-8"))
    return p, params_table, rows, hist, guide


def build():
    p, params_table, rows, hist, guide = read_inputs()
    n = len(rows)

    # ---- signal 4: gold / TLT over the whole history, and its 84-month mean
    prices = hist + [{"date": r["date"], "gold": r["gold"], "tlt": r["tlt"]} for r in rows]
    ratio = [x["gold"] / x["tlt"] if x["gold"] is not None and x["tlt"] is not None else None for x in prices]
    ma7 = [mean(ratio[k - MA_MONTHS + 1:k + 1]) if k >= MA_MONTHS - 1 and ratio[k] is not None else None
           for k in range(len(ratio))]
    off = len(hist)

    s1 = series_stats([r["t10"] - r["t2"] if r["t2"] is not None and r["t10"] is not None else None for r in rows], p["min_avg"])
    s2 = series_stats([mean([r["ism"], r["ez"], r["cn"]]) if None not in (r["ism"], r["ez"], r["cn"]) else None for r in rows], p["min_avg"])
    s3 = series_stats([r["core"] for r in rows], p["min_avg"])
    s4 = series_stats(ratio[off:], p["min_avg"])

    months, prev_orient, prev_consec = [], None, None
    for i, r in enumerate(rows):
        a, b, c, d = s1[i], s2[i], s3[i], s4[i]

        a["lect"] = None if a["v"] is None else (
            "Inversée : alerte récession à 12–18 mois" if a["v"] < 0 else "Normale (non inversée)")

        ism3 = [rows[j]["ism"] for j in range(i - 2, i + 1)] if i >= 2 else []
        if b["v"] is None:
            b["lect"] = None
        elif ism3 and all(x is not None and x < p["pmi"] for x in ism3):
            b["lect"] = "ISM US < 50 depuis 3 mois : ralentissement confirmé"
        else:
            b["lect"] = "Expansion (≥ 50)" if b["v"] >= p["pmi"] else "Contraction (< 50)"

        c["lect"] = None if c["v"] is None else (
            "> 3 % : durcissement, défavorable aux obligations" if c["v"] > p["infl_hi"]
            else "2,5–3 % : pause des banques centrales, favorable aux obligations longues" if c["v"] >= p["infl_lo"]
            else "< 2,5 % : désinflation")

        d["ma7"] = ma7[off + i]
        d["lect"] = None if d["v"] is None or d["ma7"] is None else (
            "Au-dessus de la MM 7 ans : l'or prime sur les obligations" if d["v"] > d["ma7"]
            else "Sous la MM 7 ans : les obligations priment sur l'or")

        trends = [x["trend"] for x in (a, b, c, d)]
        dispo = sum(t is not None for t in trends) or None
        up = trends.count(HAUSSE) if dispo else None
        down = trends.count(BAISSE) if dispo else None
        if dispo is None or dispo < p["need"]:
            orient = None
        else:
            orient = HAUSSE if up >= p["need"] else BAISSE if down >= p["need"] else AUCUNE
        if orient is None:
            consec = None
        elif orient == AUCUNE:
            consec = 0
        else:
            consec = prev_consec + 1 if orient == prev_orient and prev_consec is not None else 1
        if consec is None:
            verdict = None
        elif consec == 0:
            verdict = "Pas de bascule commune : ne rien changer"
        elif consec < p["confirm"]:
            verdict = f"Bascule naissante ({orient.lower()}) : surveiller"
        elif consec <= p["confirm"] + 1:
            verdict = f"Changement de régime confirmé ({orient.lower()}, {consec} mois) : ajuster légèrement l'allocation"
        else:
            verdict = f"Régime installé ({orient.lower()}, {consec} mois) : maintenir, ne pas tout refaire"
        prev_orient, prev_consec = orient, consec

        months.append({"m": month_key(r["date"]), "releve": first_saturday_after(r["date"]).isoformat(),
                       "t2": r["t2"], "t10": r["t10"], "ism": r["ism"], "ez": r["ez"], "cn": r["cn"],
                       "gold": r["gold"], "tlt": r["tlt"], "note": r["note"],
                       "s1": a, "s2": b, "s3": c, "s4": d,
                       "dispo": dispo, "up": up, "down": down, "orient": orient, "consec": consec, "verdict": verdict})

    analysed = [i for i, m in enumerate(months) if m["consec"] is not None]
    last = analysed[-1] if analysed else None
    summary = None
    if last is not None:
        m = months[last]
        summary = {"m": m["m"], "orient": m["orient"], "consec": m["consec"], "verdict": m["verdict"],
                   "signals": [{"trend": m[k]["trend"] or PENDING_TREND, "lect": m[k]["lect"] or PENDING_READ}
                               for k in ("s1", "s2", "s3", "s4")]}

    return {"source": "gave-regime/" + SAISIE.name, "params": p, "params_table": params_table, "summary": summary, "last": last,
            "months": months,
            "ratio_hist": [{"m": month_key(x["date"]), "ratio": ratio[k], "ma7": ma7[k]} for k, x in enumerate(prices)],
            "guide": guide}


def rounded(o):
    if isinstance(o, float):
        return round(o, 6)
    if isinstance(o, dict):
        return {k: rounded(v) for k, v in o.items()}
    if isinstance(o, list):
        return [rounded(v) for v in o]
    return o


def main():
    for f in (SAISIE, HISTORIQUE, PARAMETRES, MODE_EMPLOI):
        if not f.exists():
            sys.exit(f"Input file not found: {f}")
    data = rounded(build())
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text("/* Generated by scripts/build_gave_regime.py from the files in gave-regime/. Do not edit. */\n"
                   "window.GAVE_REGIME = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n",
                   encoding="utf-8", newline="\n")
    s = data["summary"]
    print(f"{OUT.relative_to(ROOT)}: {len(data['months'])} months"
          + (f", last analysed {s['m']}: {s['verdict']}" if s else ", nothing to analyse yet"))


if __name__ == "__main__":
    main()
