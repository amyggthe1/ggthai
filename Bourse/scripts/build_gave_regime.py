"""Build data/gave-regime.js from the French regime-change workbook.

    python scripts/build_gave_regime.py

Source: gave-regime/Tableau de bord changement de regime.xlsx. Only what is typed by hand is
read (sheets "Saisie", "Paramètres", the fixed part of "Historique or-TLT", and the texts of
"Mode d'emploi"); every derived figure is recomputed here with the same rules as the
workbook's formulas, so the result does not depend on Excel having recalculated the file.
The page (gave-regime/index.html) only displays what this script writes.

The rules, as in the sheet "Tableau de bord":
  signal 1  10-year minus 2-year US yield
  signal 2  mean of the three manufacturing PMIs (US ISM, euro zone, China)
  signal 3  US core inflation, year on year
  signal 4  gold / TLT, and its mean over the last 84 months (7 years)
  each signal: change on the previous month, mean of the 12 previous months,
               trend Hausse / Baisse / Mixte
  synthesis: common direction when enough signals agree, consecutive months, verdict
"""
import datetime as dt
import json
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "gave-regime" / "Tableau de bord changement de regime.xlsx"
OUT = ROOT / "data" / "gave-regime.js"

MA_MONTHS = 84          # 7 years
AVG_MONTHS = 12

HAUSSE, BAISSE, MIXTE, AUCUNE = "Hausse", "Baisse", "Mixte", "Aucune"
PENDING_TREND = "en attente"
PENDING_READ = "Donnée du mois pas encore publiée : à saisir au prochain relevé"


def num(v):
    """A typed-in number, or None (empty cells, text and formulas all count as empty)."""
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None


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


def read_workbook(path):
    wb = openpyxl.load_workbook(path)      # formulas as text, typed-in values as values

    ws = wb["Paramètres"]
    p = {"pmi": num(ws["B5"].value), "infl_hi": num(ws["B6"].value), "infl_lo": num(ws["B7"].value),
         "need": int(num(ws["B8"].value)), "min_avg": int(num(ws["B9"].value)), "confirm": int(num(ws["B10"].value))}
    params_table = [[ws.cell(r, 1).value, ws.cell(r, 2).value, ws.cell(r, 3).value]
                    for r in range(5, ws.max_row + 1) if ws.cell(r, 1).value]

    ws = wb["Saisie"]
    rows = []
    for r in range(5, ws.max_row + 1):
        a = ws.cell(r, 1).value
        if not isinstance(a, (dt.datetime, dt.date)):
            continue
        vals = [num(ws.cell(r, c).value) for c in range(3, 11)]
        note = ws.cell(r, 11).value
        rows.append({"date": dt.date(a.year, a.month, 1), "t2": vals[0], "t10": vals[1], "ism": vals[2], "ez": vals[3],
                     "cn": vals[4], "core": vals[5], "gold": vals[6], "tlt": vals[7],
                     "note": note.strip() if isinstance(note, str) and note.strip() else None})
    # keep up to the last month where something was typed
    filled = [i for i, r in enumerate(rows) if any(r[k] is not None for k in ("t2", "t10", "ism", "ez", "cn", "core", "gold", "tlt"))]
    rows = rows[:filled[-1] + 1] if filled else []

    ws = wb["Historique or-TLT"]
    first = rows[0]["date"] if rows else dt.date.max
    hist = []
    for r in range(5, ws.max_row + 1):
        a = ws.cell(r, 1).value
        if not isinstance(a, (dt.datetime, dt.date)) or dt.date(a.year, a.month, 1) >= first:
            continue                       # from the first "Saisie" month on, prices come from "Saisie"
        hist.append({"date": dt.date(a.year, a.month, 1), "gold": num(ws.cell(r, 2).value), "tlt": num(ws.cell(r, 3).value)})

    ws = wb["Mode d'emploi"]
    guide = {"title": ws["A1"].value, "subtitle": ws["A2"].value, "sections": []}
    for r in range(4, ws.max_row + 1):
        a, b, c = (ws.cell(r, k).value for k in (1, 2, 3))
        if a and not b and not c:
            guide["sections"].append({"title": a, "rows": []})
        elif a and guide["sections"]:
            guide["sections"][-1]["rows"].append([a, b, c])
    return p, params_table, rows, hist, guide


def build(path=SRC):
    p, params_table, rows, hist, guide = read_workbook(path)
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

    return {"source": SRC.name, "params": p, "params_table": params_table, "summary": summary, "last": last,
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
    if not SRC.exists():
        sys.exit(f"Workbook not found: {SRC}")
    data = rounded(build())
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text("/* Generated by scripts/build_gave_regime.py from gave-regime/" + SRC.name + ". Do not edit. */\n"
                   "window.GAVE_REGIME = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n",
                   encoding="utf-8", newline="\n")
    s = data["summary"]
    print(f"{OUT.relative_to(ROOT)}: {len(data['months'])} months"
          + (f", last analysed {s['m']}: {s['verdict']}" if s else ", nothing to analyse yet"))


if __name__ == "__main__":
    main()
