# Thai Language & Bourse Dashboard (`site-v2`)

Modern rebuild of both sites in one fast React + TypeScript + Vite project:

- **Thai Language (`index.html`)** — *Siam Editorial* theme: all 16 bilingual lessons, vocabulary & sentence quizzes, interactive consonant/numeral stroke practice, games, and pre-recorded neural Thai pronunciation.
- **Bourse Dashboard (`bourse.html`)** — *Nordic Ledger* theme: password-gated portfolios, stock detail & regression channel, any-ticker channel lookup, Gave metrics, Régime Gave, and MTT metrics.

> **Safe side-by-side setup:** The legacy `kie/` and `Bourse/` folders and the weekday data workflows (`.github/workflows/update.yml` and `lookup.yml`) are untouched. Nothing changes on the live website until you switch GitHub Pages to GitHub Actions (see the 2-step cutover below).

---

## Quick Start (Local Development)

Open a terminal in `site-v2/`:

```powershell
cd "d:\Gemini\Website TH GG\site-v2"
```

> **Windows PowerShell tip:** If `npm` is not on your default PATH, use `& "C:\Program Files\nodejs\npm.cmd"` instead of `npm`, and separate commands with `;` rather than `&&`.

### 1. Install dependencies (first time only)

```powershell
npm install
```

### 2. Pull the latest Bourse data into `site-v2`

Run this whenever you want your local preview to show the newest weekday stock updates from `../Bourse/data/`:

```powershell
node scripts/copy-bourse-data.mjs
```

This copies `dx.json`, `di.json`, `portfolios.json`, `gave-regime.js`, `mtt.js`, `revenue_history.json`, lookup tickers, icons, and the password/token scripts into `site-v2/public/bourse-data/` (which is git-ignored so weekday updates never create duplicate diffs).

### 3. Start the local preview server

```powershell
npm run dev
```

Then open in your browser:

- **Thai Language:** `http://127.0.0.1:5173/`
- **Bourse Dashboard:** `http://127.0.0.1:5173/bourse.html`

Press `Ctrl + C` in the terminal to stop the server.

---

## Regenerating Neural Thai Audio (TTS)

Whenever you add or edit Thai vocabulary, quiz sentences, vowel examples, or body/places labels, regenerate the MP3 recordings with:

```powershell
python scripts/generate_tts.py
```

What this script does:
- Uses Microsoft Edge neural Thai voices (`th-TH-NiwatNeural`, with `th-TH-PremwadeeNeural` as fallback) via `edge-tts` and `truststore` (for clean SSL on Windows).
- Only generates **missing** MP3 files (existing files in `public/thai/audio/vocab/` are reused automatically).
- Updates both `src/thai/data/audio-manifest.json` and `public/thai/audio/vocab/manifest.json` so every word maps straight to its MP3 file.

---

## Production Build & Type Check

Before committing code changes, run a quick type check and production build:

```powershell
npm run typecheck
npm run build
```

To inspect the compiled production bundle locally (exactly what GitHub Pages will serve):

```powershell
npm run preview
```

The built site is written to `site-v2/dist/` (git-ignored; GitHub Actions builds it fresh on every publish).

---

## Gemini Antigravity Skills

The repository includes native Gemini Antigravity skills (in `.agents/skills/`) so you can ask Antigravity to run routine updates in plain language without remembering manual formulas or file paths:

| Skill | What it does | Example prompt |
| :--- | :--- | :--- |
| **`garp-valuation`** | Runs the full 9-step GARP Quotient valuation, tier classification (Tiers 1–4), sensitivity analysis, P/E distortion checks, regression channel specs, and DX/DI watchlist rules. | *"Run a GARP valuation on MSFT"* |
| **`gave-metrics-refresh`** | Walks through the monthly Gave Metrics update (exact sources, caveats, comparability colors) and updates `site-v2/src/bourse/data/gaveMetricsData.ts`, then verifies the build. | *"Refresh the monthly Gave metrics"* |
| **`thai-content-update`** | Adds or edits Thai lessons and vocabulary in `site-v2/src/thai/data/`, regenerates missing neural Thai TTS MP3s via `generate_tts.py`, syncs the audio manifest, and verifies the build. | *"Add 5 new words to Lesson 6 and generate their Thai audio"* |

---

## Going Live on GitHub Pages (2-Step Cutover)

The automated workflow `.github/workflows/deploy-pages.yml` is already in place. Once enabled, it automatically rebuilds and publishes `site-v2/` whenever:
- you push changes to `site-v2/` or Bourse config/data on `main`,
- the weekday **`Update data`** or **`Lookup`** GitHub Actions workflows finish, or
- you click **Run workflow** manually in the Actions tab.

### Step 1: Commit and push your changes
Open **GitHub Desktop**, pull any latest weekday `Update data` commits first, then commit and push `site-v2/`, `.github/workflows/deploy-pages.yml`, and `.agents/` to `main`. (`node_modules/`, `dist/`, and `public/bourse-data/` are ignored automatically.)

### Step 2: Switch GitHub Pages Source to GitHub Actions
1. Open your repository on GitHub: `https://github.com/amyggthe1/ggthai`
2. Go to **Settings → Pages**.
3. Under **Build and deployment → Source**, change **Deploy from a branch** to **GitHub Actions**.
4. Open the **Actions** tab, select **Deploy site-v2 to GitHub Pages**, and click **Run workflow** (if a run hasn't already started).

Within ~1–2 minutes, the live site at `https://amyggthe1.github.io/ggthai/` will serve `site-v2/`:
- `https://amyggthe1.github.io/ggthai/` → Thai Language
- `https://amyggthe1.github.io/ggthai/bourse.html` → Bourse Dashboard
- Existing bookmarks at `/ggthai/Bourse/` and `/ggthai/kie/home.html` automatically redirect to the new pages with zero delay.

> **Instant rollback:** If you ever want to switch back to the original static site, simply change **Settings → Pages → Source** back to **Deploy from a branch (`main` / `/root`)**.
