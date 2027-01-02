---
description: >-
  Root Antigravity workspace instructions for the Thai Language & Bourse
  Dashboard repository (site-v2 architecture, safety guardrails, Windows
  PowerShell conventions, and on-demand skills).
---

# GEMINI.md — Thai Language & Bourse Dashboard Workspace

This repository hosts the modernized dual-entry **`site-v2/`** app (Thai Language `T1 · Siam Editorial` at `site-v2/index.html` + Bourse Dashboard `B3 · Nordic Ledger` at `site-v2/bourse.html`) alongside the frozen legacy static sites (`kie/` and `Bourse/`).

## Always-On Guardrails

- **Legacy freeze**: Do not modify or delete `.claude/`, `CLAUDE.md`, `kie/`, or `Bourse/` until final cutover, unless the user explicitly asks to update a still-live legacy file (e.g. `Bourse/watchlist.md` or `Bourse/gave-metrics/`).
- **Secrets & git-ignored files**: Never commit `Bourse/method/`, `Bourse/config/sec_user_agent.txt`, or the Word document in `Bourse/gave-regime/`.
- **GitHub Actions sync**: `.github/workflows/update.yml` commits to `Bourse/data/` and `Bourse/watchlist.md` every weekday — pull before pushing, and run `node site-v2/scripts/copy-bourse-data.mjs` to sync fresh data into `site-v2/public/bourse-data/`.
- **Hosting boundaries**: Never upload root `index.html` or `Bourse/` to `gerardlam.free.fr`. Keep `.nojekyll` at the repo root and preserve NFC Unicode filenames.
- **Language rule**: All Bourse analysis, watchlist notes, and dashboard work must be in **English**, even if a source document or question is in another language.

## Windows PowerShell 5.1 Conventions

- Separate commands with `;` and check `$LASTEXITCODE` (do not use `&&` / `||`).
- Run Node scripts via `npm.cmd` (e.g., `npm.cmd run typecheck`, `npm.cmd run build`).
- Set `$env:NODE_OPTIONS="--use-system-ca"` for Node HTTPS calls behind Windows system CAs; use `truststore.inject_into_ssl()` for Python HTTPS calls.

## Detailed Architecture & On-Demand Skills

- Full `site-v2/` architecture and data-flow reference: `.agents/rules/workspace-guide.md`
- **Stock / GARP valuation & DX/DI watchlists**: `.agents/skills/garp-valuation/SKILL.md` (migrated from `Bourse/CLAUDE.md`)
- **Monthly Gave Metrics refresh**: `.agents/skills/gave-metrics-refresh/SKILL.md` (migrated from `Bourse/gave-metrics/CLAUDE.md`)
- **Thai lessons, vocab & neural TTS audio updates**: `.agents/skills/thai-content-update/SKILL.md`
