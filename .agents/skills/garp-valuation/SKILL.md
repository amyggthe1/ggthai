---
name: garp-valuation
description: >-
  Use this skill whenever the user names a stock, ticker, or company for valuation
  or analysis, asks for a GARP Quotient calculation, asks about the regression
  channel graph, or requests updates to the DX or DI watchlists. Always responds
  in English using the standardized GARP Quotient method and output format.
---

# GARP Valuation & Watchlist Procedure

Whenever the user names a stock, ticker, or company, produce the GARP Quotient valuation below. Use this method every time, in the exact same format, so results remain comparable across stocks and over time.

## The Formula

**GARP Quotient = (Price / Sales) ÷ TTM Revenue Growth Rate**

- Growth is the **trailing twelve months (TTM)** figure, expressed as a **whole number** (`20%` → `20`).
- Example: P/S `2.8` ÷ growth `20` = `0.14`.
- **Always compute with a script** (Python or Node). Never do the arithmetic in your head.

## Tiers

| Tier | Range | Verdict |
| :--- | :--- | :--- |
| 1 | Above 1.0 | Caution warranted: growth may not justify the valuation |
| 2 | 0.5 – 1.0 | Good: yellow light; candidate if growth holds or accelerates |
| 3 | 0.3 – 0.5 | Great: green light; attractively priced relative to growth |
| 4 | Under 0.3 | Extremely promising: but **conditional on sustainable growth** |

The Quotient is a screen that shows where to do the work. It is **not** a verdict.

## Steps for Every Stock

1. **Research first, then compute.** Gather current price, market cap, TTM revenue, TTM revenue growth, and full annual revenue history from primary or reliable sources. Cross-check at least two sources.
2. **Show a revenue table by year** with YoY growth so the user can see whether TTM growth is representative or an outlier.
3. **Run the sustainability test.** Check explicitly for:
   - Growth off a collapsed prior-year base (a rebound, not organic growth)
   - Acquisition-driven rather than organic growth
   - Revenue pulled forward from future quarters
   - Forward guidance implying deceleration (compare forward guidance to the TTM rate)
   - A large gap between trailing and forward P/S (implies heroic consensus assumptions)
4. **Cross-check growth** against 3-year and 5-year CAGR. The Quotient uses one year and rewards single-year spikes.
5. **Report sensitivity.** State the exact growth rate that would push the stock out of its current tier.
6. **Check P/E for distortion** before characterizing it (one-time tax benefits, fair-value adjustments, warrant charges). Compare net income to operating income and call out any sharp divergence.
7. **Flag undefined cases.** Zero revenue makes P/S and the Quotient undefined. State this plainly and suggest EV/resource, price/book, or cash runway instead.
8. **Verify the premise** when the user asserts a price move (e.g. "why did X drop 30%?"). Confirm the move actually happened before explaining it.
9. **Note data staleness.** Always state the as-of date for prices and financial figures.

## Required Output Format

Lead with the answer: **Quotient, tier, and a one-line sustainability read**. Then use this exact structure:

```text
Traditional analysis:
- P/E: X times. [characterization]
- Price/Sales: X times.

GARP Quotient analysis:
- Revenue Growth Rate: X percent. [Fast / Very fast / Slow]
- GARP Quotient: 0.XX. [tier verdict]
```

Follow immediately with:
1. Annual revenue table (with YoY growth and 3Y/5Y CAGR cross-check)
2. What the Quotient catches that traditional analysis misses
3. Sustainability test
4. Sensitivity (growth threshold to change tier)
5. Brief, non-advisory read, source links, as-of date, and a short "Not financial advice" note.

## Known Limits (State When Relevant)

- **PEG intuition does not transfer**: PEG's "under 1.0 is cheap" does **not** apply here. P/S multiples are smaller than P/E multiples, so GARP Quotients cluster low by construction. Compare against peers computed the same way.
- **Blind spots**: The Quotient is blind to margins, cash burn, balance sheet strength, customer concentration, and revenue quality.
- **Extreme outlier warning (BZAI lesson)**: An outlier score several times better than the rest of the watchlist usually indicates a broken input, not a mispriced asset. (BZAI scored `0.014`, then collapsed on a revenue miss, guidance cuts, and DOJ/SEC subpoenas.)
- **Bad aggregator data (RBRK lesson)**: Single data providers can be wrong (RBRK TTM growth once showed `127%` on one site). Always cross-check at least two sources.

## Regression Channel Graph Specification

- Call it the **regression channel graph** (Hiboo calls it "Droite Hiboo"; elsewhere: standard deviation channel or log regression bands).
- **Definition**: Price on a log scale (split-adjusted, excluding dividends by default; an "Include dividends" toggle switches to total return), a least-squares line fitted to `log(price)` against time, residual bands at `±1σ` and `±2σ`, and the 200-day moving average.
- **Index overlay**: Option "Index price from the start of the graph" (under "Fit the line on the selected period") plots the benchmark index's real history over the selected period in green, rescaled to the stock's price on the first date, showing both percentage changes over the same weeks.
  - Default index by Yahoo exchange code:
    - Nasdaq → Nasdaq Composite
    - NYSE and other US venues → S&P 500
    - Paris → CAC 40
    - Germany → Dax
    - Tokyo → Nikkei
    - Hong Kong → Hang Seng
    - Otherwise → MSCI World
  - Any index present in `data/mtt.js` can also be picked.
- **Summary line under the graph**: Trend growth per year, size of `1σ`, and today's distance from the regression line in `σ`.
- **Right-hand financial panel** (by fiscal year, up to 10 years plus TTM):
  - Diluted EPS
  - `1/PER` (earnings yield: `EPS ÷ fiscal-year-end price`)
  - Equity per share
  - Return on equity (ROE)
  - Dividends per share
  - Operating cash flow (OCF)
  - Free cash flow (FCF) and FCF per share
  - Three price multiples (`Price ÷ OCF`, `Price ÷ FCF`, `Price ÷ Book`, using fiscal-year-end price ÷ per-share figure)
- **Below the chart**: "About the company" shows the business description (Yahoo Finance business summary; Twelve Data profile for tickers outside the portfolios).
- **Generation & channel tool**:
  - Watchlist stock charts are computed by `Bourse/scripts/update_data.py` (copied into `site-v2/public/bourse-data/` via `site-v2/scripts/copy-bourse-data.mjs`).
  - The ad-hoc regression channel tool (`site-v2/bourse.html` Channel page; legacy `Bourse/channel.html`) charts any ticker using sources in order:
    1. Watchlist data
    2. Yahoo Finance via `data/lookup/<SYMBOL>.json` (written by `Bourse/scripts/lookup.py` in the Lookup workflow, requested through `Bourse/config/lookups.json`)
    3. Twelve Data using the viewer's own API key when Yahoo is unavailable

## DX & DI Watchlist Rules

- Portfolios live in `Bourse/config/portfolios/`:
  - `dx.json` = **DX Watchlist**
  - `di.json` = **DI Watchlist**
  - If the user names a stock and it is unclear which portfolio they mean, **ask before updating**.
- Watchlist summary file: `Bourse/watchlist.md` (one section per portfolio). Remember the workspace freeze rule — only edit `Bourse/watchlist.md` when the user explicitly requests a watchlist update.
- Required columns: `Ticker | Company | P/S | TTM growth | GARP Q | Tier | Sustainability notes`
- Sort rows by **GARP Quotient, lowest first**.
- When updating or adding a stock, include the **as-of date**.
- **Never delete rows.** Move removed tickers to a **Removed** section with the reason.
- Place zero-revenue tickers under **Not scorable**.
- **Do not add `AMZN` or `RBRK`** to the watchlist — `AMZN` is the book example and `RBRK` is the data-source warning example illustrating the methodology only.

## Style Rules

- **Always work in English**: replies, analysis, notes, file contents, dashboard text, and generated files — even when a source document or the user's question is in another language.
- Lead with the answer: Quotient, tier, one-line sustainability read.
- Keep prose concise; use Markdown tables for numbers.
