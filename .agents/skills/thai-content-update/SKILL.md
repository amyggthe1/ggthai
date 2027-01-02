---
name: thai-content-update
description: >-
  Use this skill when adding or editing Thai lessons, vocabulary items, example
  sentences, or vowel entries in site-v2/src/thai/data/, regenerating neural Thai
  TTS MP3s via site-v2/scripts/generate_tts.py, syncing audio manifests, and
  verifying the site-v2 build.
---

# Thai Content & Neural Audio Update Procedure

Follow this runbook whenever adding or editing Thai lessons, vocabulary, sentences, or pronunciation items in `site-v2/`.

## Data Files (`site-v2/src/thai/data/`)

| File | Contents | Key fields |
| :--- | :--- | :--- |
| `lessons.json` | 16 lesson pages (`LessonData[]`) | `id`, `num`, `icon`, `quizSource`, `titleEn`/`titleFr`, `thai`, `descEn`/`descFr`, `contentEn`/`contentFr` (`LessonBlock[]` with `rows[].say`, `cards[].say`, `items[].say`) |
| `quiz.json` | Vocabulary & sentence quiz pools | `vocab[]`: `{ thai, phon, trans, source, lang }` · `sentences[]`: `{ thai, phon, trans, target, source, lang }` |
| `vowels-chart.json` | Interactive vowel chart rows | `[symbol, ipa, length("s"|"l"), exampleThai]` |
| `glyphs.json` | Consonants, numerals, stroke artwork & direct recording paths | `gif`, `png`, `out`, `audio` (preserve NFC Unicode filenames) |
| `food-stall.json`, `vowel-game.json`, `vowel-river.json` | Interactive game data | Edit carefully to match TypeScript interfaces in `src/thai/pages/` |
| `audio-manifest.json` | Auto-generated Thai text → MP3 path map | Written by `generate_tts.py` (do not hand-edit) |

### Important Content Rules

- **Lessons and Quiz are decoupled**: Adding a word to `lessons.json` does **not** automatically add it to the vocabulary quiz. If the word should be quizzable, also add it to `quiz.json` with `source` matching the lesson's `quizSource` string (and `lang`: `"en"` or `"fr"`).
- **Do not edit legacy `kie/` files** unless explicitly asked (see `workspace-guide.md`).
- **Unicode normalization**: Keep any referenced audio/image filenames NFC-normalized so GitHub Pages / Linux hosts never 404.

## Step 1: Edit Data Files

1. Edit the target JSON file(s) in `site-v2/src/thai/data/`.
2. Validate JSON syntax immediately before generating audio:
   ```powershell
   python -c "import json, glob; [json.load(open(f, encoding='utf-8')) for f in glob.glob('site-v2/src/thai/data/*.json')]; print('All JSON valid')"
   ```

## Step 2: Regenerate Neural Thai TTS MP3s & Sync Manifests

`site-v2/scripts/generate_tts.py` uses `edge-tts` (`th-TH-NiwatNeural`, fallback `th-TH-PremwadeeNeural`, `rate="-10%"`) with `truststore.inject_into_ssl()` for Windows TLS certificates.

1. **Check coverage before running**: `generate_tts.py` currently collects Thai strings from:
   - `site-v2/src/thai/data/quiz.json` (`vocab[].thai` and `sentences[].thai`)
   - `site-v2/src/thai/data/vowels-chart.json` (`row[3]`)
   - `kie/body.html` (`speak(...)` / `data-say=...` lesson 11 plates)
   - If you added brand-new spoken Thai phrases exclusively inside `lessons.json` (not in `quiz.json`), either add them to `quiz.json` or extend `generate_tts.py` to also collect `say` strings from `lessons.json`.
   - Note `TTS_SPEECH_OVERRIDES` in `generate_tts.py` for obsolete characters Edge TTS cannot synthesize directly (e.g. `ฦ` → `ลึ`, `ฦๅ` → `ลือ`), and `clean_thai()` which strips `(...)`, `[...]`, and `◌` to match `cleanThaiKey()` in `site-v2/src/thai/lib/audio.ts`.
2. **Run the generator** from the repository root (incremental — skips existing valid MP3s > 200 bytes):
   ```powershell
   python site-v2/scripts/generate_tts.py
   ```
3. **Verify manifest sync**: The script writes identical JSON to both:
   - `site-v2/src/thai/data/audio-manifest.json`
   - `site-v2/public/thai/audio/vocab/manifest.json` (loaded at runtime by `src/thai/lib/audio.ts`)
   Confirm `failed: 0` in the script output and verify every manifest entry resolves to an MP3 > 200 bytes in `site-v2/public/thai/audio/vocab/`:
   ```powershell
   python -c "import json, os; a=json.load(open('site-v2/src/thai/data/audio-manifest.json', encoding='utf-8')); b=json.load(open('site-v2/public/thai/audio/vocab/manifest.json', encoding='utf-8')); assert a == b, 'Manifests differ'; missing=[v for v in set(b.values()) if not os.path.exists('site-v2/public/' + v.lstrip('./'))]; assert not missing, f'Missing MP3s: {missing[:5]}'; print(f'OK: {len(b)} keys, {len(set(b.values()))} unique MP3s verified')"
   ```

## Step 3: Verify Typecheck & Production Build

Run inside `site-v2/` (PowerShell 5.1 — use `npm.cmd`, not `npm`):

```powershell
Set-Location 'd:\Gemini\Website TH GG\site-v2'
npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npm.cmd run build }
```

Confirm exit code `0`, zero TypeScript errors, and that `site-v2/dist/thai/audio/vocab/manifest.json` was emitted into the production bundle.
