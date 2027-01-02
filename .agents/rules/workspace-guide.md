---
trigger: always_on
description: >-
  Workspace architecture, data flow, Windows PowerShell conventions, and legacy
  freeze rules for the Thai Language + Bourse Dashboard repository (site-v2).
---

# Workspace Guide — Thai Language & Bourse Dashboard (`site-v2`)

## Architecture

`site-v2/` is a dual-entry React 19 + TypeScript + Vite 6 + Tailwind CSS v4 application (`base: './'`):

| Entry point | App | Design system | Source root |
| :--- | :--- | :--- | :--- |
| `site-v2/index.html` | Thai Language learning app (lessons, vocabulary quiz, stroke drills, games) | **T1 · Siam Editorial** | `site-v2/src/thai/` |
| `site-v2/bourse.html` | Bourse investment dashboard (password-gated DX/DI watchlists, regression channel tool, Gave Metrics, Régime Gave, MTT Metrics) | **B3 · Nordic Ledger** | `site-v2/src/bourse/` |

Key commands (run inside `site-v2/`):

- `npm.cmd run dev` — Vite dev server on `http://127.0.0.1:5173`
- `npm.cmd run typecheck` — `tsc -b --noEmit`
- `npm.cmd run build` — `tsc -b && vite build` (outputs to `site-v2/dist/`)
- `npm.cmd run preview` — preview built bundle on `http://127.0.0.1:4173`

## Data Flow

1. **Bourse runtime data**:
   - The weekday GitHub Action (`.github/workflows/update.yml`) updates `Bourse/data/` and `Bourse/watchlist.md`. Always pull before pushing.
   - Run `node site-v2/scripts/copy-bourse-data.mjs` to copy `Bourse/data/` (`dx.json`, `di.json`, `portfolios.json`, `gave-regime.js`, `mtt.js`, `revenue_history.json`, `lookup/*.json`), `Bourse/assets/{password.js,github-token.js,img/*}`, `Bourse/favicon.ico`, and `Bourse/config/lookups.json` into `site-v2/public/bourse-data/`.
   - Monthly Gave Metrics figures live in `site-v2/src/bourse/data/gaveMetricsData.ts` (rendered by `site-v2/src/bourse/pages/GaveMetricsPage.tsx`).
2. **Thai content & neural audio**:
   - Structured Thai data lives in `site-v2/src/thai/data/` (`lessons.json`, `quiz.json`, `glyphs.json`, `vowels-chart.json`, `food-stall.json`, `vowel-game.json`, `vowel-river.json`, `audio-manifest.json`).
   - Run `python site-v2/scripts/generate_tts.py` to synthesize missing neural Thai TTS MP3s (`th-TH-NiwatNeural`) into `site-v2/public/thai/audio/vocab/` and sync both `site-v2/src/thai/data/audio-manifest.json` and `site-v2/public/thai/audio/vocab/manifest.json`.
   - `site-v2/src/thai/lib/audio.ts` resolves audio in order: direct consonant/vowel recording → `public/thai/audio/vocab/manifest.json` MP3 → Web Speech API (`th-TH`) fallback.

## Legacy Freeze & Hosting Safety Rules

- **Do not modify or delete legacy files** in `.claude/`, `CLAUDE.md`, `kie/`, or `Bourse/` until final cutover, unless the user explicitly asks to update a still-live legacy file (such as `Bourse/watchlist.md` or `Bourse/gave-metrics/`).
- **Never commit git-ignored local secrets/files**: `Bourse/method/`, `Bourse/config/sec_user_agent.txt`, and the Word file in `Bourse/gave-regime/`.
- **Hosting boundaries**:
  - Never upload the repository root `index.html` or `Bourse/` to `gerardlam.free.fr` (`Bourse/` requires HTTPS and GitHub Actions and is hosted on GitHub Pages only; root `index.html` is a local redirect that would overwrite an unrelated personal site).
  - Keep `.nojekyll` at the repository root and preserve NFC Unicode normalization on Thai stroke/audio filenames.

## Windows PowerShell Environment Notes

- Shell is **Windows PowerShell 5.1**: do not use `&&` or `||` chaining; separate commands with `;` and check `$LASTEXITCODE`.
- Invoke Node package scripts with **`npm.cmd`** (e.g. `npm.cmd run build`) because PowerShell execution policy can block `npm.ps1`.
- For Node.js scripts making HTTPS requests behind Windows corporate/system CAs, set:
  `$env:NODE_OPTIONS="--use-system-ca"`
- For Python scripts making HTTPS requests (e.g. `edge-tts` in `generate_tts.py`), use `truststore`:
  `import truststore; truststore.inject_into_ssl()`

## Workspace Skills

Use the specialized skills under `.agents/skills/` for domain workflows:

- `garp-valuation` — GARP Quotient stock valuation, sustainability checks, regression channel reference, and DX/DI watchlist updates.
- `gave-metrics-refresh` — Monthly refresh of the Gave Metrics charts in `site-v2/src/bourse/data/gaveMetricsData.ts`.
- `thai-content-update` — Editing Thai lessons/vocabulary in `site-v2/src/thai/data/`, regenerating neural Thai TTS MP3s, syncing manifests, and verifying the build.
