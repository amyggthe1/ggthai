# Gold metrics — monthly refresh guide

This folder holds one chart page tracking the S&P 500, gold and oil, plus the derived
metric **"dividend in gold"** — how many grams of gold the S&P 500's annual dividend per
share will buy. The goal is to refresh it once a month, after the month closes.

## Files

| Path | What it is |
|---|---|
| `index.html` | The chart page: Bourse header and password screen, then the title, stamp, the seven card headings and the closing note. Edited by hand on a refresh. |
| `metrics.js` | All the data arrays and the chart code (this was the page's inline `<script>` block). Edited by hand on a refresh. No build step. |
| `page.js` | Theme button and light/dark chart colours. Nothing to edit on a refresh. |
| `../assets/lib/chart.umd.min.js` | Chart.js v4.4.1, bundled so the page works offline. Shared with the Régime Gave page. Do not edit. |
| `CLAUDE.md` | This file. |

Since 2 Dec 2026 the page is part of the Bourse site (tab "Gave metrics" on `Bourse/index.html`,
published at `…/ggthai/Bourse/gave-metrics/`). It was `SP500_dividend_gold_7_15_25_50yr.html`,
one self-contained file; that file was split into `index.html` + `metrics.js` so that nothing is
loaded before the site password. The data, the chart code and the wording are unchanged. Wherever
this guide says "the `<script>` block", read `metrics.js`; headings, stamp and note are in `index.html`.

It opens on the site's password screen, so double-clicking the file is no longer enough to see the
charts: serve the repository root (`python -m http.server`) and open `/Bourse/gave-metrics/`, or
look at the published page. No internet is needed.

Three small things were added to `metrics.js` for the site, none of which is touched on a refresh:
`C.grid` / `C.grid100` (grid colours), the `gaveMetricsTheme(C)` hook, and `buildAll()` wrapping
the build calls at the bottom (in January, the `ANN.filter` start years to bump are inside it).
In dark mode the "black" oil line is drawn in the page's text colour so it stays visible.

## Panels

Seven, in this order: **30 years** (annual, 7-year moving average), **custom window** (annual,
N years chosen on the page), **18 months** (monthly), then **7 / 15 / 25 / 50 years** (annual). Each rebases its lines
to 100 at the start of its own window. Gold bars on the right axis are grams of gold per
dividend. The 50-year panel uses a log scale.

### Oil ÷ gold ratio (all panels) — no monthly maintenance

Added 2 Oct 2026. Every panel carries a purple dashed line **oil ÷ gold** = WTI $/bbl ÷
gold $/oz, i.e. ounces of gold one barrel costs (~0.021 at Jul 2026). It is a **raw ratio,
not indexed**, on its own outer right axis `yO`, plus a fifth stat tile per panel.

- Computed at load time from the existing oil and gold arrays (`OG()` helper, null-safe for
  the daily panel). Nothing to edit on a refresh — updating oil and gold updates it.
- 30-year panel: shown in **deep orange `#EA580C`** instead of purple (Antoine's request,
  2 Oct 2026) — faint dashed raw annual line + solid trailing 7-year mean (mean of
  the ratio, same rule as S&P ÷ gold).
- Inherits the oil/gold caveats: 18-month interior months are reconstructions; 2025 gold is
  approximate.

### The 30-year moving-average panel (top) — no monthly maintenance

Added 14 Sep 2026. It is the one panel with **nothing to edit on a refresh**. It is
computed from `ANN` at load time, so updating the last `ANN` row — or appending a year in
January — rolls it forward on its own, heading and caption included. Leave it alone.

- Left axis: trailing 7-year mean of the S&P 500 and of gold, each indexed to 100 at the
  first year of the window.
- Right axis: S&P 500 / gold ($/oz) — the raw annual ratio as the faint dashed teal line,
  its own trailing 7-year mean as the solid teal line.
- The smoothed ratio is the mean **of the ratio**, not `maSP / maGold`. Those are different
  numbers. Do not "simplify" it to the latter.
- Window and smoothing are `MA_WIN = 7` and `MA_YEARS = 30` at the top of the block. The
  start index is clamped so the window never cuts into the mean's run-up, so raising
  `MA_YEARS` past the history in `ANN` shortens the panel rather than breaking it.
- It inherits `ANN`'s caveats: 2025 gold (~$4,800) is approximate and 2026 is a part-year
  figure. The 7-year window damps their pull on the last two points but does not remove it.
  The dividend placeholder does not matter here — this panel carries no dividend bars.

### The custom-window panel (second) — no monthly maintenance

Added 4 Dec 2026 at Antoine's request, **in place of the 1-month daily card**. The card has a
number box and a slider (`nC`, `rC`) for the number of years, 1 to `ANN.length - 1` (50 today).
`custom()` in `metrics.js` draws the last N+1 rows of `ANN` with the same `annual()` function as
the fixed panels, and writes the heading (`hC`) and caption (`csC`) itself.

- Default 10 years (`CUSTOM_DEFAULT`); the choice is kept in the browser's `localStorage`
  under `gaveMetricsYears`.
- Log scale from 40 years up (`CUSTOM_LOG_AT`), linear below.
- Nothing to edit on a refresh, January included: it follows `ANN`.

### The 1-month daily panel — retired 4 Dec 2026

No longer on the page. `daily()` and the `D_*` arrays are still in `metrics.js`, unused, with the
12 Oct – 10 Nov 2026 data. **Skip step a0 of the refresh procedure** and every mention of the
daily panel in the stamp and note, unless the card is brought back (restore its markup in
`index.html` and the commented `daily(...)` call in `buildAll()`). The notes below are kept for
that case.

The 1-month panel runs on **trading sessions**, not calendar days: weekends are skipped
outright rather than plotted, so the lines stay unbroken. It holds ~22 points — a calendar
month of US sessions, so expect 20–23 depending on where the month falls and how many
holidays it contains. Do not force it to a fixed count.

Its helpers (`idxN` / `lastN` / `firstN`) are nonetheless null-safe: they index off the
first non-null point instead of dividing by `a[0]`. That is deliberate — a market holiday
falling inside the window can just be left as `null` without breaking the panel. Do not
replace them with the plain `idx` / `last` used by the other panels.

## Current state

Last refreshed on **11 Nov 2026** with **October 2026** figures:

| Series | Oct 2026 | Source used |
|---|---|---|
| S&P 500 month-end close | 7,580.07 | Investing.com (same in Tapeboard Oct recap) |
| S&P 500 monthly average (18-mo panel) | 7,726.69 | Multpl |
| Dividend per share (TTM) | 82.43 | Multpl Jun 2026 carried forward — Jul–Oct not published |
| Gold month-end spot | $3,875/oz | Investing.com 3,875.44 / pricegold.net 3,875.52 |
| WTI month-end | $104.12/bbl | Investing.com (Dec Z6 contract) |

Multpl re-checked on 11 Nov: May–Sep 2026 averages and the TTM dividend table unchanged since
19 Oct. Hand checks: grams at Oct 30 = 82.43 ÷ (3,875 ÷ 31.1035) = 0.66 g; daily last point
82.43 ÷ (4,031.33 ÷ 31.1035) = 0.64 g; oil ÷ gold 104.12 / 3,875 = 0.0269 and daily last
86.04 / 4,031.33 = 0.0213.

Daily panel rebuilt 11 Nov 2026: 22 sessions, 12 Oct to 10 Nov 2026 (last complete session
Tue 10 Nov; the 11 Nov gold/WTI rows were live and excluded). Overlap 12–16 Oct: S&P and gold
matched to the cent. **WTI did not**: 15 and 16 Oct now read 96.50 / 99.02 (were 97.97 /
101.41) because Investing.com's continuous WTI series rolled from the Nov (X6) to the Dec (Z6)
contract and re-stated those rows. So the "Investing.com never revises" rule below does not
hold for WTI across a contract roll — expect a mismatch on the last few overlap rows around
the ~20th of each month, and take the new table as-is.

Previous state (19 Oct 2026 refresh, September figures — August and September were rolled
together because the file had stayed at July):

| Series | Aug 2026 | Sep 2026 | Source used |
|---|---|---|---|
| S&P 500 month-end close | 7,686.14 | 7,651.54 | Aug: AP/Newser + monthly recap; Sep: Investing.com |
| S&P 500 monthly average (18-mo panel) | 7,711.32 | 7,669.41 | Multpl |
| Dividend per share (TTM) | 82.43 | 82.43 | Multpl Jun 2026 carried forward — Jul–Sep not published |
| Gold month-end spot | $4,457/oz | $4,157/oz | Aug: goldprice.org close; Sep: Investing.com / Twelve Data |
| WTI month-end | $85.76/bbl | $90.42/bbl | Aug: monthly recap (85.78 elsewhere); Sep: Investing.com |

**Multpl revised its tables between the Aug and Oct refreshes.** The TTM dividend series moved
up by ~1% across the board (Jun 2026: 81.03 → 82.43) and the Jun/Jul 2026 monthly averages
changed (Jun 7,361.13 → 7,450.03; Jul 7,513.50 → 7,481.34). On 19 Oct the 18-month `M18_sp`
and `M18_div` arrays were re-synced to the current Multpl tables rather than spliced, to
avoid a fake jump. Expect Multpl to revise again — re-check the last few months each refresh.

Previous state (July 2026 refresh): S&P 7,489.72 · Multpl avg 7,513.50 · dividend 81.03 ·
gold $4,068 · WTI $84.67.

The daily panel was added on **10 Aug 2026**. The 19 Oct 2026 rebuild covered
the 20 sessions from 21 Sep to 16 Oct 2026 (last complete session: Friday 16 Oct).
20, not 22, because the S&P table's single page stopped at 21 Sep. No overlap with the
previous revision existed, so each row was checked against the table's own Change % column
instead (all three series consistent). Hand checks: grams at Sep 30 = 82.43 ÷ (4,157 ÷
31.1035) = 0.62 g; daily last point 82.43 ÷ (4,165.50 ÷ 31.1035) = 0.62 g; oil ÷ gold
90.42 / 4,157 = 0.0218 and daily last 101.41 / 4,165.50 = 0.0243.

History of the previous rebuild (21 Aug 2026): 22 sessions, 22 Jul to 20 Aug 2026.
Note that ~22 rows is as far back as Investing.com's table reaches in one page. If you ever
need a longer daily history you will have to page the table, not just re-read it. Its S&P,
XAU/USD and WTI closes all come from Investing.com's historical tables. Jul 31 cross-checks
against the monthly figures above: S&P 7,489.72 and WTI $84.67 match exactly; gold reads
$4,042.67 against the $4,068 carried in the monthly rows, because the two use different spot
sources. That gap is expected — leave both alone.

Three things worth knowing from the 21 Aug rebuild:

- The 18 sessions that overlapped the previous revision (21 Jul – 7 Aug) matched to the cent
  on all three series. Investing.com does not revise these tables, so the overlap is a free
  sanity check — use it every month before replacing the arrays.
- **Exclude the top row when the market is open.** On a mid-session refresh the gold and WTI
  tables carry a live, unfinished row for the current day (21 Aug appeared on both). Only the
  S&P table stopped at the last close. Cut back to the last complete session on all five arrays.
- The WTI page's *headline* real-time quote disagreed with its own Aug 20 table row by about
  $0.60 (contract roll). Trust the table, not the headline.

## Where the daily data actually comes from

Worth recording, because most of the obvious sources do not work from a sandbox:

| Source | Result |
|---|---|
| `investing.com/indices/us-spx-500-historical-data` | **Works.** Same for `/currencies/xau-usd-historical-data` and `/commodities/crude-oil-historical-data`. Use these three. **But (11 Nov 2026):** a plain web fetch returned *stale cached* tables (US site ended 26–27 Oct, UK site 15 Sep). Check the top row's date. If stale, open the page in a rendered browser (the app's built-in browser worked) and read the table there. |
| Stooq CSV, Yahoo Finance chart API | Blocked by robots.txt |
| FRED `fredgraph.csv` | Returns binary, unreadable |
| FRED `/data/SERIES.txt`, LBMA JSON | Too long, truncates from the wrong end |
| usagold, TradingEconomics | Headline quotes only, no daily table |

## Monthly refresh procedure

### 1. Gather the figures

Search the web for each; do not rely on model knowledge, these change constantly.

- **S&P 500** — the last trading day's close of the month.
- **S&P 500 dividend/share** — `https://www.multpl.com/s-p-500-dividend/table/by-month`.
  This is a TTM figure and lags by about a month. If the new month isn't listed yet,
  carry the previous month's value forward and say so in the caption. As of 21 Aug 2026 the
  table still ended at **Jun 2026 = 81.03**; as of 19 Oct 2026 it *still* ends at Jun 2026,
  now revised to **82.43** — the lag is running over three months. Expect to carry it forward.
  As of 11 Nov 2026 it *still* ends at Jun 2026 = 82.43 (four months of lag).
- **Month-end figures older than ~22 sessions** fall off the Investing.com tables. For a
  missed month, AP market wrap-ups (e.g. Newser) give the S&P close; goldprice.org
  `/gold-price-today/YYYY-MM-DD` gives a gold close.
- **Gold** — month-end spot, $/oz. Cross-check two sources; intraday quotes vary by
  $20–30. `usagold.com/daily-gold-price-history` is a reasonable close series.
- **WTI crude** — month-end, $/bbl.

### 2. Edit `metrics.js` (data) and `index.html` (headings, stamp, note)

**a0) The 1-month daily panel — RETIRED 4 Dec 2026, skip this step** (see "Panels").
Kept for reference: five arrays at the very top of `metrics.js`:
`D_labels`, `D_sp`, `D_div`, `D_gold`, `D_oil`. This panel is **rebuilt, not rolled** —
pull the last month of trading sessions ending on the last complete close and replace all
five arrays outright. Rules:

- All five arrays must be the same length (~22 for a normal month). Weekends are omitted
  entirely, not plotted. If a market holiday falls inside the window, either drop that day
  too or leave it `null` — but never carry the previous close forward into it.
- `D_labels` — day of month, bare (`"21"`), except the first label and the first session of
  a new month, which carry the month (`"9 Jul"`, `"3 Aug"`).
- `D_div` — flat at the current Multpl TTM dividend across the whole window (it is a
  trailing-twelve-month series, it does not move daily), `null` on non-sessions. If the
  window straddles a month where Multpl published a new TTM figure, step the value on the
  1st rather than interpolating.
- Update the card heading `<h2>1 month — {start} to {end}</h2>`, its `cs` caption (which
  names the indexing day), and the daily clause in the `stamp` and the bottom `note`.

**a) The 18-month panel.** Five arrays near the top of `metrics.js`:
`M18_labels`, `M18_sp`, `M18_div`, `M18_gold`, `M18_oil`. Each has exactly 18 entries.
For each: **drop the first element and append the new month.** Then:

- `M18_labels` — a January entry carries a year suffix (`"Jan '27"`); other months are
  bare (`"Feb"`). The *first* label always carries its year suffix, so after rolling,
  add one to the new first label if it doesn't have one.
- Update the card heading and caption to the new window:
  `<h2>18 months — {start} to {end}</h2>` and `<p class="cs">Monthly · indexed to 100 at {start}</p>`

**b) The annual panels.** One array, `ANN`, of `[year, sp, dividend, gold, oil]`.
Update the **last row** (currently `[2026,7580.07,76.00,3875,104.12]`) with the new
S&P, gold and oil. Leave the dividend column alone — see caveats.

In January, don't overwrite: **append a new row** for the new year, and bump the
`const yrs` / panel headings (`7 years — 2019 to 2026` etc.) and the `ANN.filter`
start years in the build calls at the bottom by one.

**c) The stamp** under the title:
`<div class="stamp">Updated through {Month} {Year} &middot; S&amp;P … &middot; gold … &middot; WTI …</div>`

**d) The caption** at the bottom — the closing sentence names the current month's figures.

### 3. Verify before finishing

Run this from this folder (Node is available). It executes `metrics.js` with a stubbed
Chart constructor and prints each panel's shape, so a broken array shows up immediately:

```js
const fs=require('fs');
const js=fs.readFileSync('metrics.js','utf8');
const charts={},stat={};
const doc={getElementById:id=>({__id:id,set innerHTML(v){stat[id]=v.replace(/<[^>]+>/g,'|');}})};
// NB: must be a regular function, not an arrow function — the page calls `new Chart(...)`
// and arrow functions are not constructors (TypeError: Chart is not a constructor).
function ChartStub(el,cfg){charts[el.__id]=cfg;}
new Function('Chart','document',js)(ChartStub,doc);
for(const k in charts){const d=charts[k],n=d.data.labels.length;
  console.log(k,'n='+n,'last='+d.data.labels[n-1],
    d.data.datasets.filter(s=>s.data.length!==n).map(s=>'MISMATCH:'+s.label).join(),
    // NB: the null test skips nulls on purpose — the daily panel uses them for weekends.
    d.data.datasets.some(s=>s.data.some(v=>v!=null&&!isFinite(v)))?'NaN!':'');}
for(const k in stat) console.log(k,stat[k]);
```

Expect 7 panels: `cMA` (30), `cC` (11 = the default 10 years; the stub has no saved choice), `c18` (18), `c7` (8),
`c15` (16), `c25` (26), `c50` (51) — the annual counts each grow by one in January, but
`cMA` stays at 30 because it is a rolling 30-year window. No `MISMATCH`, no `NaN!`.
The stub also prints `hMA` and `csMA`, the moving-average panel's generated heading and
caption; check the years in them moved with the data.

Each panel should also list `yO` among its axes and its oil ÷ gold dataset should have the
same length as the labels (covered by the MISMATCH check). Hand check: oil ÷ gold at
$104.12 / $3,875 = 0.0269; daily last point $86.04 / $4,031.33 = 0.0213
(Sep 2026 refresh: 0.0218 and 0.0243; Jul 2026 refresh: 0.0208 and 0.0190).

Then sanity-check one number by hand: grams = dividend ÷ (gold ÷ 31.1035).
At $3,875/oz and 82.43 that's 0.66 g. On the daily panel's last point
($4,031.33 and 82.43) it is 0.64 g. (Sep 2026 refresh: 0.62 g and 0.62 g;
Jul 2026 refresh: 0.62 g and 0.56 g.)

Also eyeball the `sD` stat line: if it reads `null` or `Infinity`, a `null` reached the
start of a series and something is using `idx`/`last` instead of `idxN`/`lastN`.

## Caveats — read before changing the data

- **The annual dividend column is a placeholder from 2025 on.** `ANN` uses S&P's own
  dividend-per-share series (2013 = 34.99), *not* Multpl's TTM series (2013 = 50.32).
  S&P hasn't published an updated figure, so 2025 and 2026 both sit at `76.00`. This
  understates the annual panels' gold bars by roughly 6%. Do not splice a Multpl number
  in — it's a different basis and would create a fake jump. Fix it properly or leave it.
- **The 18-month panel's gold and oil are reconstructions.** Only the newest point and
  the S&P levels are hard figures; the interior months were anchored to known highs and
  lows rather than sourced daily. If accuracy there matters, rebuild the series from a
  real source rather than extending the existing one.
- **Two S&P conventions are in play.** The annual rows use month-end/year-end closes;
  Multpl's monthly figure is a *month average* and runs slightly different. Keep using
  closes for `ANN`.

## Style

Blue `#2563eb` S&P, orange `#F59E0B` gold, black oil, `#FFC72C` bars, teal `#0d9488` for
the S&P/gold ratio (same teal at 48% alpha for its raw line), purple `#7c3aed` for oil ÷ gold
on every panel except the 30-year one, where it is deep orange `#EA580C` (45% alpha for its
raw line) — kept distinct from the gold line's amber. Keep it — the point of the page is
month-to-month comparability. The page background, cards and stat tiles now come from the
Bourse stylesheet (`../assets/style.css`, classes under `.gm`) and follow its light/dark theme.
