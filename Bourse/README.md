# Portfolio watchlists (DX, DI…)

A static dashboard, one page per portfolio, for the **GARP Quotient** method (Chris Wood's update of Peter Lynch's GARP):

> **GARP Quotient = (Price / Sales) ÷ TTM revenue growth rate** (growth as a whole number: 20% → 20)

| Tier | Quotient | Verdict |
|---|---|---|
| 4 | under 0.3 | Extremely promising, **conditional on sustainable growth** |
| 3 | 0.3 – 0.5 | Great: green light |
| 2 | 0.5 – 1.0 | Good: yellow light |
| 1 | above 1.0 | Caution warranted |

The full method (sustainability tests, sensitivity, known limits) is in [`CLAUDE.md`](CLAUDE.md).

## How it works

```
config/portfolios/dx.json, di.json  ← one file per portfolio (tickers, notes, overrides)
        │
scripts/update_data.py ← GitHub Action runs it every weekday (or on demand); each stock is downloaded once
        │   Yahoo Finance: price, market cap, P/E, consensus estimates
        │   SEC EDGAR:     full quarterly + annual revenue history (US filers)
        ▼
data/dx.js, data/di.js, data/portfolios.js, watchlist.md   (generated, committed by the Action)
        │
index.html                ← home page: one card per portfolio
dx.html, di.html          ← one page per portfolio: watchlist table, charts, add/remove stocks
stock.html?p=di&t=AVGO    ← one page per stock: valuation block, regression channel graph, YoY growth for the
                            last 5 fiscal years, revenue history, sustainability test, sensitivity
channel.html              ← regression channel graph for any ticker
```

### Add a portfolio

1. Copy `config/portfolios/dx.json` to `config/portfolios/<id>.json`, for example `ab.json`. Set `"name"` and `"order"`, which is its position on the home page, and list its tickers.
2. Copy `dx.html` to `<id>.html` and change `data-portfolio="dx"` to `data-portfolio="<id>"`.
3. Run the update (or let the Action run). The home page and the portfolio tabs pick it up automatically.

Non-stocks: `"kind": "crypto"` with a Yahoo symbol in `"yahoo"` (ETH uses `ETH-USD`) gets a regression channel graph but no Quotient. `"kind": "option"` isn't downloaded. Both appear under *Not scorable*.

### Regression channel graph

On each stock page: weekly closes on a log scale (split-adjusted, dividends not reinvested), the 200-day moving average, and a least-squares line through log(price) with bands at ±1σ and ±2σ of the residuals. It is computed in the script for the full history and the last 10, 5 and 3 years. The page shows the trend's growth per year, the size of 1σ, and today's distance from the line in σ. Tested against Hiboo's "droite" for Kraken over the same period: levels agree within a few percent.

**Include dividends:** a checkbox above the graph switches to the total-return price (dividends reinvested, Yahoo's adjusted close). The line, bands, moving average and readings are all recomputed on that price, and the selected period is kept.
- **Portfolio stocks:** the update script computes this version only for stocks that paid dividends; for the others the box is greyed out.
- **Other tickers:** Twelve Data's dividend-adjusted prices (`adjust=all`) are fetched when you tick the box.
- **Spin-offs:** for companies with spin-offs (e.g. ROK) the difference can be large, because the adjusted price counts spun-off value as returned to shareholders.

**Right-hand panel:** diluted EPS, dividends per share (by ex-date), operating cash flow, free cash flow and **FCF per share**, by fiscal year plus TTM. FCF per share is free cash flow ÷ diluted average shares of the same year (TTM: TTM FCF ÷ the latest quarter's diluted shares), per listed unit (per ADR for ADRs, like Yahoo's EPS). If the statements' share count differs by more than 25% from market cap ÷ price, as with several share classes (e.g. SYM), the share counts are rescaled to the market-cap basis and the panel says so. The graph's own readings (trend growth, 1σ, distance from the line) sit on one line under the graph.
- Watchlist names: Yahoo covers the last ~4 years. SEC filings add older years for US filers, up to 10, but only when SEC agrees with Yahoo on the years both cover; it doesn't after a SPAC merger, or for EPS based on a pre-IPO share count. Old SEC EPS is restated for later stock splits.
- Other tickers: from the Yahoo look-up when there is one (same as watchlist names). Otherwise Twelve Data, cached for a week in the browser. The free plan may not include the income statement and cash flow; the panel then says so.

**About the company:** under the graph, a description of the company's business, with headquarters, employee count and website. Portfolio stocks use Yahoo Finance's business summary, saved by the update script. Other tickers use Twelve Data's company profile, cached for a month in the browser. Long descriptions start folded, with *Show more*.

**Any ticker:** the "📈 Regression channel" button (top right of every page) opens `channel.html`. Type a ticker and press *Show graph*.
- Watchlist names use the precomputed data, which is based on daily closes.
- **Any other ticker: Yahoo Finance when it's available, otherwise Twelve Data.**
  1. **Already looked up:** `data/lookup/<SYMBOL>.json` exists, so the graph opens at once, from Yahoo, identical to a watchlist page (same code, plus SEC years for US filers). After 7 days the page suggests *Refresh from Yahoo*.
  2. **Not looked up yet:** the page asks for the site password, once per visit, and adds the symbol to `config/lookups.json` on GitHub, using the saved GitHub token (set up once under **＋ Add stock** on a portfolio page). That commit starts the **Lookup** workflow (`.github/workflows/lookup.yml` → `scripts/lookup.py`), which writes `data/lookup/<SYMBOL>.json` in about 1–2 minutes. The page waits for it and draws the graph. From then on, the ticker opens instantly for everyone. With a Twelve Data key saved, the Twelve Data graph shows meanwhile and is replaced when the Yahoo data arrives.
  3. **Yahoo not available:** Yahoo has no data for the symbol, the listing has no Yahoo equivalent, saving isn't set up, the password is cancelled, or there's no result after 4 minutes. The page then uses [Twelve Data](https://twelvedata.com/pricing) live (weekly closes, split-adjusted, computed in the browser, within about 1% of the Python figures) and says why Yahoo wasn't used.
- A Twelve Data key is free. Paste it once under "Twelve Data API key" on that page. It is stored only in that browser and never in the repository. The free plan mainly covers US-listed stocks.
- Looked-up tickers are stored in the public repository, like the watchlist. To look one up by hand: `python scripts/lookup.py MSFT MC.PA`, or **Actions → Lookup → Run workflow**.

For a stock quoted on a secondary listing with a short history, set `"chart_symbol"` in `config/portfolios/<portfolio>.json` to the home listing (KRKNF uses `PNG.V`).

All arithmetic happens in the Python script. The page only displays it.

## Gave metrics and Régime Gave (tabs on the home page)

The home page has three tabs: **Portfolios**, **Gave metrics** and **Régime Gave**. The last two are separate pages behind the same password screen, each in its own folder. Both draw their charts with Chart.js (`assets/lib/chart.umd.min.js`, bundled).

**Gave metrics** (`gave-metrics/`, in English): S&P 500, gold, oil and "dividend in gold" over seven time windows.
- Refreshed by hand once a month. The procedure is in [`gave-metrics/CLAUDE.md`](gave-metrics/CLAUDE.md).
- Data and chart code are in `gave-metrics/metrics.js`; headings, stamp and note are in `gave-metrics/index.html`.

**Régime Gave** (`gave-regime/`, in French): Charles Gave's four regime-change signals (US yield curve, manufacturing PMIs, core inflation, gold ÷ long bonds).
- The monthly figures are in `gave-regime/saisie.csv`, one row per month. The *Update data* workflow fills it every weekday:
  - `scripts/fetch_gave_regime.py` adds a row for each completed month and fetches the 2-year and 10-year US yields and core inflation from FRED (series GS2, GS10, CPILFESL), and the gold and TLT month-end closes from Yahoo Finance.
  - `scripts/build_gave_regime.py` then computes the trends, readings and verdict and writes `data/gave-regime.js`.
- **The three PMIs are yours to enter**: they have no free data feed. Each month, open `gave-regime/saisie.csv` on GitHub (pencil icon), type the three values in the new row (`pmi_ism_us`, `pmi_zone_euro`, `pmi_chine`) and commit. The page shows a banner naming the figures it is still waiting for.
- The fetch only writes into empty cells of the last six months. A figure already in the file is never changed, so you can correct any value by hand; empty a cell to have it fetched again. Core inflation appears around the 10th–15th of the following month.
- Other files in the folder: `historique_or_tlt.csv` (gold and TLT before November 2024, for the 7-year average), `parametres.json` (thresholds of the rules), `mode_emploi.json` (the explanatory texts at the bottom of the page). Editing any of them rebuilds the page.
- To run both steps locally:

```powershell
python scripts/fetch_gave_regime.py
```

```powershell
python scripts/build_gave_regime.py
```

- History: until 2 December 2026 the figures were typed into an Excel workbook. The CSV files are an export of it, and the rules in the build script are its formulas, checked value for value. The two workbooks and the Word file with the article text stay in the folder locally but are git-ignored (the article is copyrighted; the workbooks would only go stale).

## Password

Both pages open on a bare password screen: just a password field, and the tab is titled "Password", so nothing says what the site is. Search engines are asked not to index it. Set or change the password with:

```powershell
python scripts/set_password.py
```

It writes `assets/password.js`, which holds a salted PBKDF2 hash, never the password itself. Upload that file with the site. After the right password, the browser stays unlocked until someone presses 🔒 (top right).

**This is a privacy screen, not security.** The stock data is only loaded after the right password, so the page and its source show nothing. But in a public repo, `config/portfolios/<portfolio>.json`, `watchlist.md` and `data/<portfolio>.js` remain readable by anyone who looks for them. For real protection the data would have to be encrypted and the repo made private.

## Add, remove or annotate a stock

### From the page

On a portfolio page, **＋ Add stock** opens a search box: type a ticker or company name and pick a suggestion, or type a Yahoo symbol. Foreign listings carry a suffix: BESI.AS, PNG.V, MC.PA; the suggestions convert them for you. Then press **Add to watchlist** and enter the **site password** (the same one as for the website). Each row has a **✕** to remove it. It asks for a reason and the password, and sets `"status": "removed"`; nothing is deleted.

Each change is committed to `config/portfolios/<portfolio>.json` on GitHub. That commit starts the *Update data* workflow, and on GitHub Pages the page reloads by itself when the new data is published, usually within 2–4 minutes.

**One-time setup.** GitHub only accepts changes made with a GitHub token, so you create one once. The page then locks it with your site password.
1. On github.com: avatar → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Name it (e.g. "DX Watchlist"). Choose an expiry. Under **Repository access**, pick *Only select repositories* and choose this repository. Under **Permissions → Repository permissions → Contents**, choose **Read and write**. Generate it and copy the token.
3. On a portfolio page: **＋ Add stock → Set up saving (one time)**. Owner and repository are filled in automatically on GitHub Pages. Paste the token, enter the site password and press **Lock and save to GitHub**.

The page encrypts the token with the site password and commits only the encrypted version, as `assets/github-token.js`. It uses AES-256-GCM, with the key derived from the password by PBKDF2-SHA256 over 600,000 rounds. On each save, the password decrypts the token in memory for that one request. After that it works on every device, with nothing stored in the browser.
- **Security:** the encrypted token is in the public repository, so anyone who guesses the site password could edit the repository, not only view the site. Use a long password (12+ characters), and give the token an expiry.
- **After changing the site password** (`scripts/set_password.py`): set up saving again with the current password. The page will tell you if you forget.
- **A new token** (e.g. after it expires): use **Set up saving → change token**.

**Important:** once you edit the watchlist from the page, the repository holds the current list, not your local folder. Don't re-upload `config/portfolios/<portfolio>.json`, `data/` or `watchlist.md` from your computer afterwards, or you will overwrite the page's changes and the latest data. To edit locally, first download the current `config/portfolios/<portfolio>.json` from GitHub.

### By hand

Edit `config/portfolios/<portfolio>.json` (on GitHub: open the file → pencil icon → Commit). Saving it triggers a refresh automatically.

```json
{ "ticker": "NVDA", "status": "active", "notes": "Your sustainability notes", "growth_override": null }
```

- **Remove**: set `"status": "removed"` and add `"removed_reason": "..."`. Rows are never deleted.
- **Wrong growth from the data source**: set `"growth_override": 25` (25%). The page shows it as "Manual override".
- Names with zero revenue or shrinking revenue go to **Not scorable** automatically.

### Free official sources outside the US

- **European companies: ESEF annual reports.** EU/EEA-listed companies file tagged (XBRL) annual reports, collected for free on [filings.xbrl.org](https://filings.xbrl.org). The script finds the company's LEI through GLEIF's free search, matching the name and requiring filings to exist, and reads revenue from every report since about 2020. The official figure replaces Yahoo's for each year; a gap of more than 2% is flagged.
  - Coverage depends on which national filing systems feed the site. Dutch and French companies are covered; Germany currently isn't.
  - If the search misses a company, set `"lei"` in the portfolio file.
  - ESEF holds annual reports only, so TTM growth still needs quarterly data.
- **Taiwanese companies: monthly revenue.** Set `"tw_monthly": "<stock code>"` in the portfolio file (TSMC = `2330`, already set for TSM). The script downloads the monthly history from [FinMind](https://finmindtrade.com) (free) and checks it against the official Taiwan Stock Exchange open data: the latest month, the previous month, the same month last year, and both year-to-date totals. Only when all match does it compute **true TTM growth** (last 12 months against the 12 before). Otherwise it falls back and flags why.

### Foreign filers: `config/manual_quarters.json`

SEC has no quarterly data for most foreign companies (Israel's NVMI and CAMT, Netherlands' BESI, Canada's Kraken), and Yahoo only keeps 5 quarters, which sometimes lag. For these names the last 8 quarters of revenue were researched from the company releases plus a second source and stored in `config/manual_quarters.json`. The updater uses them for TTM revenue, TTM growth and P/S whenever they are at least as recent as SEC or Yahoo.

`config/manual_annual.json` does the same for full fiscal years. SEC and Yahoo often stop short of 5 years (Yahoo keeps 4, recent IPOs have less), so the missing years were researched from annual reports. A researched year fills a gap or replaces the same year from SEC/Yahoo, and the stock page notes any replacement that differs by more than 5%.

After each earnings release, add the new quarter to that file. The dashboard flags the name ("A newer quarter exists…") when a source shows a quarter the file doesn't have. `python scripts/ttm_from_quarters.py` prints a quick check.

## One-time GitHub setup

This dashboard is the `Bourse/` folder of the `amyggthe1/ggthai` repository (the Thai Language site), served at `https://amyggthe1.github.io/ggthai/Bourse/`. Paths in this README are relative to `Bourse/`. The workflow is at the repository root, in `.github/workflows/update.yml`, and `Bourse/assets/manage.js` has the folder name in `REPO_DIR`: change both if the folder is ever renamed.

1. Commit and push with GitHub Desktop. `config/sec_user_agent.txt` and `method/` (photos of book pages, copyrighted) are git-ignored and stay local.
2. On github.com, in the `ggthai` repository: **Settings → Secrets and variables → Actions → New repository secret**: name `SEC_USER_AGENT`, value `Your Name your@email.com`. SEC EDGAR requires a contact in every request. It's only sent to sec.gov and never appears in the repo.
3. **Settings → Actions → General → Workflow permissions** → **Read and write permissions** → Save.
4. **Actions** tab → **Update data** → **Run workflow**. After about a minute the data is refreshed.
5. Set up saving from the page (see "Add, remove or annotate a stock" above).

After that the Action runs every weekday at 22:30 UTC and whenever `config/portfolios/<portfolio>.json` changes. Because it commits to the repository, **Pull in GitHub Desktop before pushing** your own changes.

## Icons

The favicon and the Home button (top left of every page) are made from the images in `artwork/`. After changing the artwork, rebuild them with this command, which needs Pillow (`pip install pillow`):

```powershell
python scripts/make_icons.py
```

It writes `favicon.ico`, `assets/img/favicon-32.png`, `assets/img/apple-touch-icon.png` (home-screen icon on phones) and `assets/img/home.png`. Upload those files. The `artwork/` folder itself (about 2.7 MB) doesn't need to go online.

## Run locally

```powershell
pip install -r scripts/requirements.txt
python scripts/update_data.py
```

The first run asks for your SEC contact and saves it to `config/sec_user_agent.txt`. That file is git-ignored; don't upload it. Then open `index.html` by double-clicking it; no server is needed.

Antivirus HTTPS scanning (Avast, Kaspersky…) can break the Yahoo download on Windows. The script works around this by trusting the Windows certificate store.

## Data caveats

- Yahoo Finance via `yfinance` is unofficial and can break or be wrong. SEC data covers US filers only. Foreign filers fall back to Yahoo, where "TTM growth" may really be the last fiscal year, and the page labels it that way.
- The page flags when SEC and Yahoo disagree on TTM revenue by more than 5%, or computed and Yahoo P/S by more than 15%.
- Not detected automatically: acquisition-driven growth and revenue pulled forward. Put these in your notes.

*Not financial advice. The Quotient is a screen that says where to do the work, not a verdict.*
