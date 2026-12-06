# MTT metrics

The graphs and tables shown in a "Le Podcast de la Bourse" video (time ranges 10:27-10:58 and 34:45-41:50),
reverse-engineered: each one is recomputed from its underlying data and refreshed by the site's daily workflow.

## How it updates

`.github/workflows/update.yml` (weekdays 22:30 UTC, or "Run workflow") runs two steps:

| Step | Script | Reads | Writes |
|---|---|---|---|
| Fetch | `scripts/fetch_mtt.py` | Yahoo Finance (yfinance), Wikipedia S&P 500 member list | `mtt/cache/*.csv` (not committed), `mtt/breadth.csv`, `mtt/forward_pe.csv` |
| Build | `scripts/build_mtt.py` | the files above + `mtt/fms_tech.csv` | `data/mtt.js` (`window.MTT`) |

Neither step can fail the workflow. A part that cannot be computed keeps its previous values and is listed in `MTT.stale`.

Locally, from `Bourse/`:

```
python scripts/fetch_mtt.py            # add --no-stocks to skip the ~500-stock downloads
python scripts/build_mtt.py            # add --check to compare with the figures traced from the video
```

## The one manual step: once a month

Add a line to `fms_tech.csv` when the BofA Global Fund Manager Survey comes out: `month,change_ppt,note`
(for example `2026-12,4.0,`). `change_ppt` is the month-on-month change of the net % overweight tech.
Pushing that file triggers the workflow. Months up to 2026-11 were traced from the video (approximate).

## Graphs, sources and formulas

| Graph | Data | Computation | Original |
|---|---|---|---|
| Seasonality (Nasdaq Composite, Dax, CAC 40, S&P 500, Dow Jones, Nasdaq 100) | `^IXIC ^GDAXI ^FCHI ^GSPC ^DJI ^NDX` | Each complete year rebased to 100 on the last close of the previous year; plain average by calendar day over the years picked on the page (preset buttons or the two-handle slider; one point every 5 days is stored per year); current year on top | Seasonax |
| Tech forward P/E | S&P 500 Information Technology members | Sum of market caps / sum of (market cap / forward P/E), one point per session; traced Bloomberg curve as backdrop | Bloomberg |
| Stocks above their 5-day average | ~500 current S&P 500 members | Share of members closing above their own 5-day average | Barchart `$S5FD` |
| Fund managers' tech allocation | `fms_tech.csv` | As typed | BofA FMS |
| First close below the 200-day | `^GSPC` since 1950 | First close under the 200-day average after 150+ closes above; returns at 5/21/63/126/252 sessions; worst drawdown over 63/126/252 | Carson |
| December after a down Sep, Oct, Nov | `^GSPC` monthly | Years where the three months all fell | Carson |
| Santa Claus rally | `^NDX ^GSPC ^RUT`, `LQD AGG IEF` (adjusted) | Last 5 sessions of the year + first 2 of the next, average since 2000 | Arbor Data Science |
| Median half-month returns | `^GSPC` since 1950 | First half = to the last session on or before the 15th; median by half-month | Goldman Sachs |
| Around midterm elections | `^GSPC`, midterm years since 1974 | % against the Election Day close, 88 sessions before to 80 after; median, average, 10th-90th percentile; current cycle on top | Goldman Sachs |
| Since the Trump inaugurations | `^GSPC` | % change since the close of 20 Jan 2017 and the last close before 20 Jan 2025 | Bespoke |
| Volatility through the election cycle | `^GSPC` since 1929 | 21-session realized volatility, annualized; average by position in the 4-year cycle; current cycle on top | Nautilus |

## Settings on the page

- Seasonality: preset buttons and a two-handle slider choose the years averaged. The slider starts at the
  second-oldest history (1972); "All years" uses each index's full history.
- The two tables are recomputed in the browser from the daily S&P 500 closes in `MTT.spx` (since 1948).
  Table 1: side of the cross, average length, minimum run, starting year. Table 2: month, number of
  preceding months, all down or all up, with season buttons. "Video settings" restores Carson's.
  The prebuilt `MTT.t200` and `MTT.dec` stay in the data as the reference and as a fallback.

## Checked against the video

| Item | Result |
|---|---|
| 200-day table | 36 of 36 signal dates, every printed figure identical |
| December table | identical, all-years statistics included |
| Trump terms | +21.5% / +22.5% on 30 Nov 2026, as printed |
| Midterm paths, Santa Claus bars | close; bond bars differ (ETFs since 2002-04 instead of total-return indices) |
| Seasonality | same shape, not the same decimals (Seasonax's look-back and method are not published) |
| Half-months | same ranking logic, values shifted by the years added since Goldman's chart |
| Volatility composite | 95 years of S&P 500 instead of Nautilus's 125-year series |

Known limits: breadth history uses today's members (past months ignore index changes); the forward P/E is Yahoo's
estimate set, not Bloomberg's, so its level differs from the traced curve.

## Files

| Path | What it is |
|---|---|
| `index.html`, `mtt.js`, `mtt.css` | The page (Chart.js v4 from `../assets/lib/`). |
| `breadth.csv`, `forward_pe.csv` | Daily series built up by the fetch step. Committed: they cannot be re-downloaded in full. |
| `fms_tech.csv` | Manual monthly series. |
| `mtt-data.js` | Traced Bloomberg forward P/E curve (`window.MTT_TRACED`), backdrop only. |
| `tools/` | Day-one tracing tools (`digitize.py`, `build.py`) and `traced.json`, the reference used by `build_mtt.py --check`. |
| `cache/`, `captures/` | Git-ignored: price history cache, video frame crops. |

The "MTT metrics" tab is in the `pf-tabs` nav of `../index.html`, `../gave-metrics/index.html`, `../gave-regime/index.html` and this page.
