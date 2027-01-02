---
name: gave-metrics-refresh
description: >-
  Use this skill when performing the monthly (or January annual rollover) refresh
  of the Gave Metrics ("Dividend in Gold") charts in site-v2/src/bourse/data/gaveMetricsData.ts
  and GaveMetricsPage.tsx (and optionally the legacy Bourse/gave-metrics/ page while
  still live). Covers data sources, caveats, color comparability rules, and build
  verification.
---

# Gave Metrics — Monthly Refresh Procedure

This runbook refreshes the **"Dividend in Gold"** chart page tracking the S&P 500, gold, oil, grams of gold bought by the S&P 500 annual dividend, and the oil ÷ gold ratio. Refresh once a month after month-end close.

## Target Files

| File | Role | Edit on monthly refresh? |
| :--- | :--- | :--- |
| `site-v2/src/bourse/data/gaveMetricsData.ts` | Primary `site-v2` data module (`M18_*`, `ANN`, `GAVE_STAMP`, `GAVE_NOTE`, archived `D_*`) | **Yes** |
| `site-v2/src/bourse/pages/GaveMetricsPage.tsx` | Panel renderer (`panel18M` `title`/`caption`; plus `ANN.filter` start years & 7/15/25/50-yr headings in January) | **Yes** (18-mo heading/caption monthly; annual headings/filters in January) |
| `Bourse/gave-metrics/metrics.js` & `index.html` | Legacy static page (only touch if user explicitly asks to keep live legacy page in sync before cutover) | **Only if requested** |

## Panel Architecture (7 Active Panels)

In order: **30 years** (annual, trailing 7-year moving average), **custom window** (annual, N years chosen on the card), **18 months** (monthly), then **7 / 15 / 25 / 50 years** (annual; 50-year uses log scale).

- **30-year moving-average panel (no monthly maintenance)**:
  - Computed from `ANN` at load time (`MA_WIN = 7`, `MA_YEARS = 30`). Updating the last `ANN` row — or appending a year in January — rolls it forward automatically.
  - Left axis: trailing 7-year mean of S&P 500 and gold, indexed to 100 at window start.
  - Right axis: S&P 500 ÷ gold ($/oz) — faint dashed raw annual ratio + solid trailing 7-year mean.
  - **Critical math rule**: the smoothed ratio is the **mean of the ratio**, NOT `maSP / maGold`. Never "simplify" it.
  - Carries no dividend bars.
- **Custom-window panel (no monthly maintenance)**:
  - Draws the last `N + 1` rows of `ANN` (`1` to `ANN.length - 1`), default `CUSTOM_DEFAULT = 10`, persisted in `localStorage` under `gaveMetricsYears`. Switches to log scale at `CUSTOM_LOG_AT = 40` years and up.
- **Oil ÷ gold ratio on all panels (no monthly maintenance)**:
  - Computed at load time (`WTI $/bbl ÷ gold $/oz` = ounces of gold per barrel). Raw ratio (not indexed) on outer right axis `yO`, plus fifth stat tile.
  - On the 30-year panel, shown in deep orange `#EA580C` (raw faint dashed + solid trailing 7-year mean of the ratio).
- **1-month daily panel — RETIRED 4 Dec 2026**:
  - Removed from the active page; `D_*` arrays remain archived for parity. **Skip step a0** and omit daily clauses from `GAVE_STAMP` and `GAVE_NOTE` unless explicitly restored.
  - If ever restored: runs on US trading sessions (~20–23 points, weekends omitted, market holidays `null` rather than carried forward) and must keep null-safe `idxN` / `lastN` / `firstN` helpers.

## Step 1: Gather Monthly Figures

Search the web for each series — never rely on model memory.

| Series | Convention | Primary source & notes |
| :--- | :--- | :--- |
| **S&P 500 month-end close** | Last trading day close (for `ANN`, `GAVE_STAMP`, `GAVE_NOTE`) | `investing.com/indices/us-spx-500-historical-data` |
| **S&P 500 monthly average** | Monthly average (for `M18_sp`) | Multpl S&P 500 monthly table |
| **S&P 500 dividend/share (TTM)** | TTM figure (for `M18_div`) | `https://www.multpl.com/s-p-500-dividend/table/by-month` (lags 1–4+ months; carry forward latest published figure and note it in `GAVE_NOTE`) |
| **Gold month-end spot ($/oz)** | Month-end close | `investing.com/currencies/xau-usd-historical-data`; cross-check a second source (`usagold.com/daily-gold-price-history` or `goldprice.org/gold-price-today/YYYY-MM-DD`) since intraday quotes vary $20–30 |
| **WTI crude ($/bbl)** | Month-end close | `investing.com/commodities/crude-oil-historical-data` |

### Source Quirks & Sandbox Warnings

- **Stale cached fetches on Investing.com**: Plain web fetches can return stale cached tables. Always check the top row's date; if stale, open the page in a rendered browser to read the current table.
- **Exclude live unfinished rows**: During market hours, gold and WTI tables show a live top row for today while S&P stops at the last close. Cut back to the last complete trading session.
- **Missed months (> ~22 sessions ago)**: Investing.com shows ~22 rows per page. For older missed months, use AP market recaps (e.g. Newser) for S&P close and `goldprice.org/gold-price-today/YYYY-MM-DD` for gold close.
- **Sources known to fail from sandboxes**: Stooq CSV & Yahoo Finance chart API (robots.txt), FRED `fredgraph.csv` (binary), FRED `/data/SERIES.txt` & LBMA JSON (truncates from wrong end), TradingEconomics / usagold headlines (no daily table).
- **Multpl revisions**: Multpl periodically revises both its TTM dividend table (~1% upward shift seen previously) and recent S&P monthly averages. **Re-check the last several months every refresh and re-sync `M18_sp` and `M18_div`** rather than splicing, to avoid fake jumps.
- **WTI contract rolls**: Around the ~20th of each month, Investing.com's continuous WTI series rolls contracts and restates recent rows, and the headline quote can diverge from the table row. **Trust the table row** and take the rolled series as-is.

## Step 2: Update `site-v2` Data & Page Headings

1. **Skip retired daily panel (`D_*`)** unless explicitly restoring it.
2. **Roll the 18-month panel** in `site-v2/src/bourse/data/gaveMetricsData.ts`:
   - Five arrays (`M18_labels`, `M18_sp`, `M18_div`, `M18_gold`, `M18_oil`), each strictly length **18**.
   - Drop index `0` and append the new month to each array (and re-sync any revised recent `M18_sp` / `M18_div` values from Multpl).
   - **`M18_labels` rule**: January carries a 2-digit year suffix (`"Jan '27"`); other months are bare (`"Feb"`), **except the first element**, which always carries its year suffix (`"Jun '25"`). After dropping index `0`, add the year suffix to the new first element if missing.
   - Update `panel18M`'s `title` and `caption` in `site-v2/src/bourse/pages/GaveMetricsPage.tsx` (`18 months — {start} to {end}` and `Monthly · indexed to 100 at {start}`).
3. **Update `ANN`** in `site-v2/src/bourse/data/gaveMetricsData.ts`:
   - Each row is `[year, sp, dividend, gold, oil]`.
   - **Feb–Dec**: Update the **last row** with the new month-end S&P close, gold spot, and WTI close. **Leave the dividend column untouched** (see Caveats).
   - **January rollover**: Do **not** overwrite the prior year; **append a new row** for the new year. Then in `site-v2/src/bourse/pages/GaveMetricsPage.tsx`, bump the `ANN.filter` start years for `panel7Y`, `panel15Y`, `panel25Y`, and `panel50Y` by `+1` and update their four card `title` and `caption` strings by `+1` year.
4. **Update `GAVE_STAMP` and `GAVE_NOTE`** in `site-v2/src/bourse/data/gaveMetricsData.ts`:
   - `GAVE_STAMP`: `Updated through {Month} {Year} · S&P {close} · gold ${gold}/oz · WTI ${oil}/bbl`
   - `GAVE_NOTE`: Update the carried-forward Multpl dividend clause (if changed) and the closing sentence naming the final month's S&P close, gold, and WTI figures.
5. *(Only if user explicitly requests updating the live legacy page)*: Apply the same `M18_*` and `ANN` edits to `Bourse/gave-metrics/metrics.js` and headings/stamp/note to `Bourse/gave-metrics/index.html`.

## Caveats — Read Before Editing

- **Annual dividend column is a placeholder from 2025 onward**: `ANN` uses S&P's own dividend-per-share series (2013 = `34.99`), **not** Multpl's TTM series (2013 = `50.32`). Until S&P publishes updated annual figures, 2025–2026 stay at `76.00` (understating annual gold bars by ~6%). **Never splice a Multpl number into `ANN`** — different basis, fake jump.
- **18-month interior gold & oil are reconstructions**: Only recent refreshed points and S&P averages are hard figures; earlier interior months were anchored to highs/lows. 2025 annual gold (`~4800`) is approximate and current year is part-year.
- **Two S&P conventions**: `ANN` uses month-end/year-end closes; `M18_sp` uses Multpl monthly averages. Keep both conventions distinct.

## Comparability Color Rules (Do Not Change)

Month-to-month visual comparability is the goal of the page. Preserve these exact hex/RGBA colors in `GaveMetricsPage.tsx` (and legacy `metrics.js`):

- **S&P 500**: `#2563eb` (blue)
- **Gold**: `#F59E0B` (amber/orange)
- **Oil**: `#111827` in light mode, `#E5E7EB` in dark mode
- **Dividend-in-gold bars**: `#FFC72C` (border `#E0A100`)
- **S&P ÷ gold ratio (30-yr panel)**: `#0d9488` solid 7-yr mean, `rgba(13,148,136,0.48)` dashed raw
- **Oil ÷ gold ratio**: `#7c3aed` (purple dashed) on standard panels; `#EA580C` solid 7-yr mean + `rgba(234,88,12,0.45)` dashed raw on the 30-year panel (kept distinct from gold amber)

## Step 3: Verify Before Finishing

1. **Hand-check two derived numbers with a script** (baseline reference from 11 Nov 2026 / Oct 2026 refresh: S&P `7,580.07`, Multpl avg `7,726.69`, div `82.43`, gold `$3,875`, WTI `$104.12` → `0.66 g` and `0.0269 oz/bbl`):
   - `grams = dividend / (gold / 31.1035)`
   - `oil_div_gold = WTI / gold`
2. **Verify array integrity** in `gaveMetricsData.ts`:
   - `M18_labels`, `M18_sp`, `M18_div`, `M18_gold`, `M18_oil` all have length `18` and contain no `NaN`/`Infinity`.
   - Every `ANN` row has 5 finite numbers and years are strictly sequential.
3. **Run `site-v2` typecheck and build** (PowerShell inside `site-v2/`):
   ```powershell
   npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npm.cmd run build }
   ```
4. *(If legacy `Bourse/gave-metrics/metrics.js` was also updated)*: Run the Node `ChartStub` verification script from `Bourse/gave-metrics/` and confirm all 7 panels (`cMA` 30, `cC` 11, `c18` 18, `c7`, `c15`, `c25`, `c50`) report zero `MISMATCH` and zero `NaN!`.
