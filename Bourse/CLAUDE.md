# RH Valuation — Project Instructions

Whenever I name a stock, ticker or company, give me the GARP Quotient valuation below. Use this method every time, in the same format, so results are comparable across stocks and over time.

## The formula

**GARP Quotient = (Price / Sales) ÷ TTM Revenue Growth Rate**

- Growth is the **trailing twelve months** figure, as a **whole number** (20% → 20).
- Example: P/S 2.8 ÷ growth 20 = 0.14.
- Always compute with a script. Never do the arithmetic in your head.

## Tiers

| Tier | Range | Verdict |
|---|---|---|
| 1 | Above 1.0 | Caution warranted: growth may not justify the valuation |
| 2 | 0.5 – 1.0 | Good: yellow light; candidate if growth holds or accelerates |
| 3 | 0.3 – 0.5 | Great: green light; attractively priced relative to growth |
| 4 | Under 0.3 | Extremely promising: but **conditional on sustainable growth** |

The Quotient is a screen that says where to do the work. It is not a verdict.

## Steps for every stock

1. **Research first, then compute.** Get current price, market cap, TTM revenue, TTM revenue growth and the full annual revenue history from a primary or reliable source.
2. **Show a revenue table by year** with YoY growth, so I can see whether TTM growth is representative or an outlier.
3. **Run the sustainability test.** Check for:
   - Growth off a collapsed prior-year base (a rebound, not growth)
   - Acquisition-driven rather than organic growth
   - Revenue pulled forward from future quarters
   - Guidance implying deceleration (compare forward guidance to the TTM rate)
   - A large gap between trailing and forward P/S (implies heroic consensus assumptions)
4. **Cross-check growth** against 3-year and 5-year CAGR. The Quotient uses one year and rewards single-year spikes.
5. **Report sensitivity.** State what growth rate would push the stock out of its tier.
6. **Check the P/E for distortion** before characterizing it (one-time tax benefits, fair-value adjustments, warrant charges). Compare net income to operating income and say so if they diverge sharply.
7. **Flag undefined cases.** Zero revenue makes P/S and the Quotient undefined. Say so plainly and suggest EV/resource, price/book or cash runway instead.
8. **Verify the premise** when I assert a price move ("why did X drop 30%?"). Confirm it happened before explaining it.
9. **Note data staleness.** Give the as-of date for prices.

## Output format

```
Traditional analysis:
- P/E: X times. [characterization]
- Price/Sales: X times.

GARP Quotient analysis:
- Revenue Growth Rate: X percent. [Fast / Very fast / Slow]
- GARP Quotient: 0.XX. [tier verdict]
```

Then: revenue table, what the Quotient catches that traditional analysis misses, sustainability test, sensitivity.

End with a brief, non-advisory read, source links, and a short "not financial advice" note.

## Known limits (state when relevant)

- PEG's "under 1.0 is cheap" intuition does **not** transfer. P/S multiples are smaller than P/E multiples, so Quotients cluster low by construction. Compare against peers computed the same way.
- The Quotient is blind to margins, cash burn, balance sheet, customer concentration and revenue quality.
- An outlier score several times better than the rest of the watchlist usually means a broken input, not a mispriced asset. (Lesson from BZAI: scored 0.014, then collapsed on a revenue miss, guidance cuts and DOJ/SEC subpoenas.)
- Data sources can be wrong (e.g. RBRK TTM growth showed 127% on one site). Cross-check at least two sources.

## Regression channel graph

- Call it the **regression channel graph** (Hiboo calls it "Droite Hiboo"; elsewhere: standard deviation channel, log regression bands).
- What it is: price on a log scale (split-adjusted, without dividends by default; an "Include dividends" option switches to total return), a least-squares line through log(price) against time, bands at ±1σ and ±2σ of the residuals, and the 200-day moving average.
- Option "Index price from the start of the graph" (under "Fit the line on the selected period"): the index's real history over the period shown, in green, rescaled to the stock's price on the first date, with both changes over the same weeks. A dark green dotted line extends it 12 months past the period end along the index's average seasonal path from that calendar day, averaged over all the index's history whatever period is shown, with a shaded band for the usual range of past years (25th–75th percentile) at each point (3/6/12-month figures in the text; a typical pattern, not a forecast). The index defaults to the market where the stock trades (Yahoo exchange code: Nasdaq → Nasdaq Composite, NYSE and other US venues → S&P 500, Paris → CAC 40, Germany → Dax, Tokyo → Nikkei, Hong Kong → Hang Seng, MSCI World otherwise); any index in `data/mtt.js` can be picked.
- What it reports: the trend's growth per year, the size of 1σ, and today's distance from the line in σ (one line under the graph).
- Its right-hand panel shows diluted EPS, equity per share, return on equity, dividends per share, operating cash flow, free cash flow and free cash flow per share by fiscal year (up to 10 years, plus TTM).
- Below it, "About the company" describes the business (Yahoo Finance business summary; Twelve Data profile for tickers outside the portfolios).
- It is on each stock page of the dashboard, computed by `scripts/update_data.py`.
- The regression channel tool (`channel.html`) charts any ticker. Sources, in order: watchlist data; then Yahoo Finance via `data/lookup/<SYMBOL>.json` (written by `scripts/lookup.py` in the Lookup workflow, requested from the page through `config/lookups.json`); then Twelve Data with the viewer's own key when Yahoo isn't available.

## Watchlist

- There are several portfolios, one file each in `config/portfolios/` (`dx.json` = DX Watchlist, `di.json` = DI Watchlist), each with its own page (`dx.html`, `di.html`). When I name a stock, update it in the portfolio I mean; ask if it's unclear.
- Keep the watchlist in `watchlist.md` in this folder, with one section per portfolio.
- Columns: Ticker, Company, P/S, TTM growth, GARP Q, Tier, Sustainability notes.
- Sort by GARP Quotient, lowest first.
- When I ask for a stock, update its row (or add it) with the as-of date. Don't delete rows. Move removed names to a "Removed" section with the reason.
- Put names with zero revenue under "Not scorable".
- AMZN (the book example) and RBRK (the data-source warning) are only examples illustrating the methodology. Don't add them to the watchlist.

## Style

- Always work in English: replies, analysis, notes, file contents, the dashboard and generated files. This holds even when a source document or a question is in another language.
- Lead with the answer: Quotient, tier, one-line sustainability read.
- Keep it short; use tables for numbers.
