# MTT metrics

The graphs and tables shown in a "Le Podcast de la Bourse" video (time ranges 10:27-10:58 and 34:45-41:50),
reverse-engineered: each one is recomputed from its underlying data and refreshed by the site's daily workflow.

## How it updates

`.github/workflows/update.yml` (weekdays 22:30 UTC, or "Run workflow") runs two steps:

| Step | Script | Reads | Writes |
|---|---|---|---|
| Fetch | `scripts/fetch_mtt.py` | Yahoo Finance (yfinance), Wikipedia S&P 500 member list | `mtt/cache/*.csv` (not committed), `mtt/breadth.csv` |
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
| Seasonality (Nasdaq Composite, Dax, CAC 40, S&P 500, Dow Jones, Nasdaq 100, Nikkei 225, Hang Seng, MSCI World, S&P 500 Equal Weight) | `^IXIC ^GDAXI ^FCHI ^GSPC ^DJI ^NDX ^N225 ^HSI ^990100-USD-STRD ^SPXEW` (equal weight: Yahoo history starts Dec 2006) | Each complete year rebased to 100 on the last close of the previous year; plain average by calendar day over the years picked on the page (preset buttons or the two-handle slider; one point every 5 days and at each month-end is stored per year); current year on top | Seasonax |
| Share of up months, two periods | `^GSPC` monthly since 1928 (`MTT.monthly`) | For each calendar month, share of years with a positive month, over two periods picked with two-handle sliders (default: before 1950 and from 1950) | Book figure, source Valentin Aufrand |
| Stocks above their 5-day average | ~500 current S&P 500 members | Share of members closing above their own 5-day average | Barchart `$S5FD` |
| Fund managers' tech allocation | `fms_tech.csv` | As typed | BofA FMS |
| First close below the 200-day | `^GSPC` since 1950 | First close under the 200-day average after 150+ closes above; returns at 5/21/63/126/252 sessions; worst drawdown over 63/126/252 | Carson |
| December after a down Sep, Oct, Nov | `^GSPC` monthly | Years where the three months all fell | Carson |
| Around midterm elections | `^GSPC`, midterm years since 1974 | % against the Election Day close, 88 sessions before to 80 after; median, average, 10th-90th percentile; current cycle on top | Goldman Sachs |

## Settings on the page

- Seasonality: 12 month buttons choose where the graphs start at 100 (the 12 months that follow are shown, built
  in the page by chaining a year and the next one; the orange line is the window in progress and the caption says
  what the average adds from today to the end of the window). Preset buttons and a two-handle slider choose the years averaged. The slider starts at the
  second-oldest history (1972); "All years" uses each index's full history.
  Each graph also has its own start-month menu and two-handle year slider under the chart (over that index's own
  history), which change that graph only (saved in `mttSeasOwn`). The shared month buttons set every graph's month,
  the shared year buttons and slider every graph's years, and Reset both. The orange line is labelled "From <month>":
  it starts at 100 on the last close of the month before, like every window.
- The two tables are recomputed in the browser from the daily S&P 500 closes in `MTT.spx` (since 1948).
  Table 1: side of the cross, average length, minimum run, starting year. Table 2: month, number of
  preceding months, all down or all up, with season buttons. "Reset" restores Carson's.
  The prebuilt `MTT.t200` and `MTT.dec` stay in the data as the reference and as a fallback.
- "S&P 500 around a selected date" is also computed in the browser from `MTT.spx`: pick a date, the years
  to compare with (same year of the 4-year election cycle, or every other year), the starting year and the
  sessions before / after. A date that is the US Election Day of its year is compared with the other years'
  own Election Day; the default (latest midterm Election Day, since 1974, 88 before, 80 after) is the
  Goldman Sachs midterm chart, and `MTT.midterm` stays as the reference and fallback.

## Checked against the video

| Item | Result |
|---|---|
| 200-day table | 36 of 36 signal dates, every printed figure identical |
| December table | identical, all-years statistics included |
| Midterm paths | close (median +4.8% against +4.6% at the end of the window) |
| Seasonality | same shape, not the same decimals (Seasonax's look-back and method are not published) |

Known limit: breadth history uses today's members (past months ignore index changes).

Removed from the page on 6 Dec 2026, at the owner's request: tech forward P/E, Santa Claus rally by index, median
half-month returns, S&P 500 since the Trump inaugurations, 1-month volatility. Their code and data were taken out of the scripts; `tools/traced.json` still holds the traced originals.

## Files

| Path | What it is |
|---|---|
| `index.html`, `mtt.js`, `mtt.css` | The page (Chart.js v4 from `../assets/lib/`). |
| `breadth.csv` | Daily series built up by the fetch step. Committed: it cannot be re-downloaded in full. |
| `fms_tech.csv` | Manual monthly series. |
| `tools/` | Day-one tracing tools (`digitize.py`, `build.py`) and `traced.json`, the reference used by `build_mtt.py --check`. |
| `cache/`, `captures/` | Git-ignored: price history cache, video frame crops. |

The "MTT metrics" tab is in the `pf-tabs` nav of `../index.html`, `../gave-metrics/index.html`, `../gave-regime/index.html` and this page.
