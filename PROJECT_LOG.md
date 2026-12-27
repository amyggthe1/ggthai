# Project log — Thai Language site

Running record of what changed and why, so the work can be picked up on another
machine. For *how the stroke animations work*, read
`glyph_project/HANDOVER.md`. For *how the site is laid out and published*, read
`README.md`. This file is the history and the to-do list.

**Live:** http://gerardlam.free.fr/kie/ · entry point `home.html`
**Last session:** 23 August 2026 (log caught up from git history on 12 November 2026)

---

## Resuming on another computer

1. Copy the whole `Website TH GG` folder. It is self-contained — no database, no
   accounts, no API keys.
2. Only needed if you intend to regenerate stroke artwork:

   ```bash
   pip install pillow numpy scipy scikit-image
   ```

   Editing pages or content needs nothing installed. `ffmpeg` is only required by
   `extract_numeral_strokes.py`, which you are unlikely to run again.
3. Sanity check after copying:

   ```bash
   python check_links.py          # expect: 30 pages, 705 refs, all resolve (12 Nov 2026)
   # was: 22 pages, 286 refs (9 Aug 2026)
   ```
4. Open `index.html` (root) — it redirects to `kie/home.html`.

### Publishing

FTP the contents of `kie/` to the `kie` directory on free.fr. **Never upload the
root `index.html` to the site root** — `gerardlam.free.fr/` is a different
personal site and would be overwritten. That file is a local shortcut only.

`glyph_project/` and `graphie/` are build source and an unrelated project. They
are excluded by `.gitignore` and must not be uploaded.

---

## Current state

| Area | State |
|---|---|
| 17 lesson pages | Done. Each links back to `lessons.html` and deep-links into the quiz filtered to itself. Lesson 17 *Telling the Time* added 23 Aug. |
| Language twins (EN / FR) | Paired by the flag pill (`th-lang-*`): glyph/graphie, months/mois, body/corps, feelings/emotions, market/marche, places/lieux, hours/heures, plus the alphabet game. |
| Home button | Thai-house icon fixed top-left on every page, links to `home.html`. |
| Vocabulary quiz (`kie/index.html`) | ~598 items, 7 modes. Uses speech synthesis. |
| Consonants | 44 letters: stroke animation, tracing canvas, **recorded** pronunciation. |
| Numerals ๐–๙ | 10 numerals: stroke animation from hand-traced paths. Synthesised audio. |
| Vowels / tone marks | Reference tables only. No stroke data exists — see HANDOVER §5. |
| Alphabet quiz | `kie/glyph/alphabet.html` (renamed from `game.html`). Covers the 44 consonants **and** the 10 numerals. |
| Landing page | `kie/home.html` + `manifest.webmanifest` for Add to Home Screen. |

Published payload is roughly 22 MB, dominated by the stroke GIFs.

---

## Routine tasks

**Regenerate the stroke-practice page** (`kie/glyph.html` is a build artifact —
never hand-edit it):

```bash
cd glyph_project
python scripts/build_index.py      # writes output/index.html
python scripts/deploy_to_site.py   # writes ../kie/glyph.html
```

**Regenerate numeral artwork** (only if the traces or metrics change):

```bash
python scripts/generate_gifs.py numeral_strokes.txt output/thai_numeral_stroke_order
cp output/thai_numeral_stroke_order/* ../kie/glyph/thai_numeral_stroke_order/
```

**Retrace a numeral:** open `glyph_project/tools/trace_numerals.html` in a
browser, drag along the stroke, download. Save as
`data/numeral_strokes_raw.txt`, apply the centring step, write the result to
`data/numeral_strokes.txt`. HANDOVER §4b explains why, and why centring twice
breaks it.

**Check links after any edit:** `python check_links.py` from the root.

---

## History

Sessions 4–7 were written up afterwards from the git log and commit messages;
the commit bodies hold the full detail.

### Session 10 — 26 December 2026

**Vowel river game.** New `kie/glyph/vowel-river.html`, adapted from Antoine's
`thai-vowel-river.html`: seven stops, 37 vowel forms, questions to read, spell,
build and listen. Bilingual like the card game (`?lang=fr` = French). A Card game
/ River game switch links it with `vowel-game.html` both ways.
- Vowel sounds follow `REF.vowels` of `glyph.html` (EN, IPA) and `graphie.html`
  (FR); example words follow the letter names of those two pages (EN kh, c, ŋ /
  FR kH, djò…). Keep the `V` array in step with them.
- The original relied on the device's Thai voice only. It now plays the 18
  recordings in `audio/vowels/` for the simple vowels, with a new "which vowel do
  you hear" question; example words still need a Thai voice.
- Progress is kept in `localStorage` (`thaiVowels`), shared by both languages. The
  original's claude.ai cloud save was removed: it does nothing on this site.
- 27 Dec: on `home.html`, new section *Learn while having fun · Apprendre en s'amusant*
  below Script & Handwriting, with one card per language for the river game.

**Food stall game (27 Dec).** New `kie/food-stall.html`, adapted from Antoine's
`Thai food stall.html`: six districts, 77 words, typed tickets, full-sentence
orders, a falling-letter arcade and stall decorations. `?lang=fr` = French, named
*Au marché*. Two cards added to *Learn while having fun* on `home.html`, whose grid now
has two columns there (English left, French right).
- English keeps the original's own spellings (j, ae, ʉ), which differ from
  `glyph.html` (c, ɛɛ, ɯ). French follows `graphie.html`; the French data sits in
  `FRD`, `FRL`, `FRW` and `FRI`, keyed by the Thai text. A new word needs both.
- Progress is kept in `localStorage` (`thai-stall`), shared by both languages; the
  claude.ai cloud save was removed. The game has no sound.

### Session 9 — 19 December 2026

**Vowel game.** New `kie/glyph/vowel-game.html`, hand-written like
`alphabet.html` and bilingual the same way (`?lang=fr` = French). Three sets
(18 simple vowels, 10 diphthongs and special forms, all 32) and four modes:
Thai → Sound, Sound → Thai, 🔊 → Thai, Short / long. It plays the 18 recordings
in `audio/vowels/`; the other 14 forms use speech synthesis, so the listening
mode only asks about vowels the device can actually play. Its `VOWELS` array
mirrors `REF.vowels` in `glyph.html` / `graphie.html` — keep them in step.
Linked from the top bar of `glyph.html` ("Vowel game") and `graphie.html`
("Jeu des voyelles"); the glyph link was added in `deploy_to_site.py`
(`NAV_LINKS`) and mirrored by hand into `kie/glyph.html`. Not yet on
`home.html` or `lessons.html`.

**Vowel chart page.** New `kie/vowels.html`, from the printed chart on page 1 of
the 19 Dec lesson sheet (handwritten notes left out on purpose): 32 cards,
short/long colours, romanisation, example with ก. Not linked from any other
page yet.

### Session 8 — 2 December 2026

**Stock dashboard merged in as `Bourse/`.** The "RH Valuation" folder (GARP
Quotient watchlists, never published before) was renamed `Bourse/` and made part
of this repository.
- Its workflow moved to the repo root, `.github/workflows/update.yml`, with every
  path prefixed `Bourse/`. The Python scripts needed no change: they find their
  files relative to their own location.
- `Bourse/assets/manage.js`: the two repository paths (portfolio file, encrypted
  token file) gained a `REPO_DIR = "Bourse/"` prefix, so "Add stock" commits to
  the right place.
- `kie/home.html`: a **GG** link in the footer, relative (`../Bourse/index.html`);
  a two-line script sends it to the GitHub Pages address when on free.fr.
- `.gitignore`: `Bourse/config/sec_user_agent.txt`, `Bourse/method/`
  (copyrighted book photos), Python caches.

Still to do on github.com after the first push — see "One-time GitHub setup" in
`Bourse/README.md`: `SEC_USER_AGENT` secret, read/write workflow permissions,
first workflow run, "Set up saving" token.

From now on the bot commits to this repo every weekday: **Pull before pushing.**
`Bourse/data/` is ~11 MB rewritten daily, so watch the repository size.

Published the same day; "Set up saving" done (fine-grained token on `ggthai`,
Contents: read and write).

**Two tabs added to the Bourse home page** (same day): *Gave metrics* and
*Régime Gave*, next to *Portfolios*.
- `Bourse/gave-metrics/` — the existing S&P 500 / gold / oil chart page, split
  into `index.html` (Bourse header, password screen, headings and note) and
  `metrics.js` (data and chart code, moved verbatim) so nothing loads before the
  password. Colours follow the light/dark theme. Monthly refresh unchanged; its
  guide is `Bourse/gave-metrics/CLAUDE.md`.
- `Bourse/gave-regime/` — new French page for Charles Gave's four regime-change
  signals. `Bourse/scripts/build_gave_regime.py` reads the typed-in figures of
  the French workbook and recomputes the rest; checked against the 900 values
  Excel had saved, no difference. The workflow rebuilds it (non-blocking step).
- Later the same day the Excel workbook was retired: its typed-in figures were
  exported to `Bourse/gave-regime/saisie.csv` (+ `historique_or_tlt.csv`,
  `parametres.json`, `mode_emploi.json`) and the build script reads those; output
  identical to the workbook-based build. New `Bourse/scripts/fetch_gave_regime.py`
  fills the CSV each weekday from FRED (GS2, GS10, CPILFESL) and Yahoo (GC=F,
  TLT), empty cells only. Back-test: 118 of the 119 figures already entered
  match the sources exactly; the exception is Oct 2026 inflation, entered by
  hand because the source has none. **The three PMIs stay manual.**
- A "Frise des signaux" (one row per signal, one cell per month) was added to
  the page. A left-hand menu was tried and reverted.
- Chart.js moved to `Bourse/assets/lib/`, shared by both pages.
- The Word file with the article text is git-ignored (copyright).

### Session 7 — 23 August 2026

**Time lesson.** `heures.html` (Antoine's French draft) restyled to the site
skin, with home button, flag pill and standard footer. `hours.html` added as its
English twin. `lessons.html` gained card 17 *Telling the Time*; footer count
16 → 17. The text is kept **exactly as in Antoine's paper notes**, including
entries that look wrong (24 h as สี่สิบนาฬิกา, 13 h as มื้อบ่าย, สีทุ่ม without its
tone mark, the tcháo column). Do not correct them unless asked; both twins must
change together. Tables are static HTML; speaker injection is guarded so
`onvoiceschanged` cannot add a second button per row.

### Session 6 — 22 August 2026

**Bilingual pages split into EN / FR twins**, paired by the flag pill:
- Months → `months.html` + new `mois.html`
- Lesson 11 → `body.html` (EN) + `corps.html` (FR)
- Emotions → `feelings.html` (EN) + `emotions.html` (FR)
- Lesson 2 → `market.html` (EN) + `marche.html` (FR)
- Lesson 5 → `places.html` (EN) + `lieux.html` (FR)

Glosses were split by hand, not by regex on "/": several entries have a slash
inside one language. Gloss classes renamed `col-fr` → `col-trans` (likewise
`row-`, `ex-`).

**Double-render bug fixed** on every page touched: `init()` ran once directly
and again from `synth.onvoiceschanged`, so every row appeared twice. The tbody
is now cleared first and static speaker injection is flag-guarded. The
`onvoiceschanged` hook stays — removing it breaks speakers on browsers that load
voices late. Other JS-rendered lesson pages may still carry this bug.

**Lesson 11 worksheet plate.** The scanned body-parts worksheet is on both
`corps.html` and `body.html`, cleaned and blended into the page. Answer boxes
became speaker buttons (`.th-hot`, positioned in % of the plate); the Thai
words are live text, not pixels. On the English plate the Thai sits in a
widened margin. Untouched scans kept in `kie/pics/original/`.

### Session 5 — 19–20 August 2026

**Home button** — Thai house (Antoine's drawing) in a Thai-flag-blue circle,
fixed top-left on every page, linking to `home.html`. Self-contained
`th-home-*` snippet; four pages needed a small nudge for overlap.

**Favicon / app icons** regenerated from `elephant1.png` (circular mask, cream
`#fdf6ec` background). File names unchanged.

**Alphabet game, Draw mode polish** — Reveal appears when the stroke ends;
the answer, spoken-name chip and feedback all go inside the tile; ink is wiped
after grading, then the stroke animation plays in the writing area; ghost
letterform centred on the glyph's ink and the same size for every letter. Next
button spans the full width. Desktop: keyboard shortcuts moved under the glyph
card (desktop block gated on `pointer:fine`). French mode names reworded
(Thai → Phonème, Thai → Signification).

### Session 4 — 15–18 August 2026

**French twin of the practice page** — `graphie.html` mirrors `glyph.html`,
linked by a flag in the top bar. Replay control moved above the glyph.

**Alphabet game**
- New **Draw it** mode (French: *Écriture*); Peek button dropped; Next moved
  above the canvas.
- Plays the full recited consonant name from the real MP3s, not synthesis.
- Split into an English and a French version; French labels reworded.

### Session 3 — 15 August 2026

**Vowel audio wired up.** Antoine supplied 18 recordings (9 short + 9 long
simple vowels). Every card on the Vowels tab is now a `<button>`: tap or
keyboard-activate it to hear the sound, speaker icon top-right, gold highlight
while playing. The 3 diphthongs and 4 special forms have no clip, carry a small
`TTS` badge and fall back to `speechSynthesis` — the same recording-beats-
synthesis order the consonant detail view already used, and the same "no Thai
voice installed" hint, shown in a `#vstatus` line under the tab bar.

The clips are pinned to a vowel **by IPA value**, never by index. Their
filenames use a French-style romanisation whose numbering does not follow the
classic Thai teaching order: `u`=/ɯ/, `ou`=/u/, `aw`=/ɔ/, `oe`=/ə/, `o`=/o/
(doubled = long), so files 13–18 are ɔ/ɔː, ə/əː, o/oː. A naive sequential
mapping mislabels the last six. The pairing lives in `reference_data.py`, where
`VOWELS` rows gained a 6th field holding the clip path (`''` = use TTS).

**Consonant clips moved** from `kie/glyph/audio/` into
`kie/glyph/audio/consonants/`, so the folder now holds only `consonants/` and
`vowels/`. `DIR_AUDIO` in `build_index.py` carries the change (old value kept
commented out); `deploy_to_site.py`'s bare `"audio/` prefix rewrite still covers
both sub-folders, and its audio-ref assertion went from `(0, 44)` to
`(0, 44, 62)` — 44 consonants + 18 vowels.

All of the above was made in `glyph_project/scripts/`, then rebuilt and
redeployed (`build_index.py` → `deploy_to_site.py`). `kie/glyph.html` had been
hand-edited earlier in the session, which the next rebuild would have silently
reverted — it is a build artifact, as HANDOVER §4a says.

Verified in a headless Chromium against the deployed page: 25 vowel cards, 18
clips returning 200, playback starting on click, consonant clips resolving to
`glyph/audio/consonants/…`, 225 asset references with none missing, no JS
errors.

Still open: the GitHub Pages copy needs `kie/glyph/audio/consonants/` and
`kie/glyph/audio/vowels/` uploaded, and the old loose MP3s in `kie/glyph/audio/`
deleted there.


### Session 2 — 10 August 2026

**"Alphabet quiz" tab removed** from the section tab bar in `glyph.html`, so the
bar is now Consonants / Vowels / Tone marks / Numbers only. It was the one tab
that left the app, and the same game is already one click away from the top bar
("🎮 Alphabet game") and from a card on `home.html`, so the tab was duplication.
The edit was made in `glyph_project/scripts/build_index.py` — the source of truth,
otherwise the next rebuild brings the tab back — with the old line kept commented
out in place, and mirrored into `glyph_project/output/index.html` and
`kie/glyph.html` so the artifacts match without a full rebuild. The `tab-ext` CSS
and the `↗` handling in `tabBar()` were left alone: nothing uses them now, but
they cost nothing and are needed again the moment an external tab returns.

**Published to GitHub.** The site now also lives at
https://github.com/amyggthe1/ggthai, public, with GitHub Pages serving
https://amyggthe1.github.io/ggthai/. free.fr is unchanged and still live; this is
an addition, not a migration. The repository root is the project folder, so the
root `index.html` redirect is what makes the Pages address land on
`kie/home.html`. `.nojekyll` must stay committed or the IPA-named stroke images
404. Day-to-day updates are now GitHub Desktop: commit, then push.

**Numerals added to the alphabet quiz** (`kie/glyph/alphabet.html` — hand-written,
not generated, unlike `glyph.html`):
- New `NUMS` array of ๐–๙ in the same shape as `CHARS`, so all three question
  modes work without special-casing: `rom` holds the Arabic digit, `phon` the
  spoken name, `mean` the value in English, `word` the number spelled out in Thai.
  Values mirror `REF.numerals` in `glyph.html` — keep the two in step.
- Two new sets on the start screen: **Numerals ๐–๙** (10) and **Everything** (54).
  The existing "All consonants" still means the 44 consonants only.
- In the mixed set, distractors are drawn from the same family as the question.
  Offering consonants against a numeral gave the answer away.
- Numerals speak their spelled-out word (สาม), not the glyph — speech engines read
  a bare numeral inconsistently.
- Class pip reads "numeral" instead of "<class> class", in a neutral gold.

**Red pen dot restored on the numerals.** The numerals shipped without the pen
marker; the switch is the `nodot` line in `data/numeral_strokes_metrics.txt`, which
`generate_gifs.py` reads into `PEN_DOT`. That line is now commented out (kept in
place, with a note, so the intent stays visible) and the ten GIFs were rebuilt:

```bash
cd glyph_project
python scripts/generate_gifs.py numeral_strokes.txt output/thai_numeral_stroke_order
cp output/thai_numeral_stroke_order/*.gif ../kie/glyph/thai_numeral_stroke_order/
```

Worth knowing for any future rebuild: running the generator with the metrics file
untouched reproduced the shipped GIFs **byte for byte**, which is a cheap way to
prove the toolchain still matches before changing anything. Only the 10 `.gif`
files differ after the change — the posters and outlines are unchanged, because
the pen marker is never drawn on the final composed frame. The numerals now match
the consonants exactly: dot on all 68 animating frames, absent on the closing
frame.

**App icons.** `manifest.webmanifest` had no `icons` entry, so Chrome refused to
offer installation at all and iOS fell back to a screenshot. Added `kie/icon-192.png`,
`kie/icon-512.png`, `kie/icon-maskable-512.png` (padded into the central 80% safe
zone) and `kie/apple-touch-icon.png`, plus `apple-touch-icon` / `icon` links in
`home.html`. Artwork is generated, not hand-drawn: gold ก on the theme's dark
ground, set in the repo's own `kie/glyph/Sarabun.ttf`, with the gold rule from the
home-page hero along the bottom. Regenerate by re-running the Pillow snippet in the
session notes if the palette ever changes.

### Session 1 — 9 August 2026

**Repairs**
- `kie/emotions.html` was corrupted: valid HTML followed by 23,306 NUL bytes,
  47% of the file. Truncated to the real content.
- Quiz footer listed 15 of 16 lessons; Adverbs of Frequency was missing.

**Structure**
- `kie/glyph/index.html` → `kie/glyph.html`, so the stroke practice sits beside
  the rest of the site rather than being an orphan nobody linked to. Its assets
  stayed in `glyph/`, so the page now references them through a `glyph/` prefix —
  this is what `deploy_to_site.py` rewrites.
- Added `kie/home.html` landing page and `manifest.webmanifest`. Root
  `index.html` became a redirect, because the live site root is occupied.
- `kie/glyph/game.html` → `kie/glyph/alphabet.html`, updated in all four pages
  that link it, and added as a fifth tab in `glyph.html`.

**Tooling** — none of this existed before and all of it is worth keeping.
- `deploy_to_site.py`: turns the generated app into the site copy. Refuses to
  write if rewrite counts are wrong or a referenced asset is missing.
- `check_links.py`: walks every page, resolves every local reference.
- `README.md`, `.gitignore`, `.nojekyll`.

**Glyph page**
- Play button now hidden in Shadow practice — it sat dead centre over the
  outline you are meant to trace.
- Consonant-class colours: high class moved terracotta → navy `#1e3a6e`, tile
  tints to pale blue and lighter green. Letterform colour split into its own
  `--glyph-*` variables so tints and letters can change independently.
- Added tabs: Consonants / Vowels / Tone marks / Numbers / Alphabet quiz.
  Vowel, tone and numeral reference data lives in `scripts/reference_data.py`.
- 44 hand-drawn mnemonic icons were built, then switched off at the user's
  request. They survive in `scripts/mnemonic_icons.py`; set
  `SHOW_MNEMONIC_ICONS = True` to restore them.

**Numerals ๐–๙** — the long one. Four methods were tried; only the last worked.
Full detail in HANDOVER §4b, summarised here because the failures are
instructive:

1. Track the pen in the source video, map onto the font by bounding box —
   drifted off the letterform, because the video's typeface has different
   proportions from Sarabun.
2. Order the font's skeleton by when the video inked each pixel — still jumped
   between limbs; 23% of ๓ was unreachable, so whole regions appeared at once.
3. Walk the skeleton as a graph — scored perfectly on every metric and still
   looked wrong, because dead-end retracing makes the fill stall.
4. **Hand-traced by the user** in `tools/trace_numerals.html`, then centred on
   the stroke. This is what ships.

The lesson worth carrying forward: metrics said 2 and 3 were improving while the
result got visibly worse. When that happens, stop optimising and get a human to
specify the intent directly.

Numerals are also sized per character so each spans the guide band, animate 1.8×
slower than the consonants, and have no red pen dot. All three are set in
`data/numeral_strokes_metrics.txt`.

**Audio**
- 44 consonant recordings supplied by the user, linked by `NN_` filename prefix.
  Pronunciation plays the recording and falls back to speech synthesis when
  there is none.
- Fixed two Web Speech bugs that affected the quiz on every device: voice lookup
  ran before Chrome had loaded the voice list, and `speak()` fired in the same
  tick as `cancel()`, which silently drops the utterance.

---

## Open items

**Lesson 11 plate buttons are silent on Antoine's PC.** They use speech
synthesis and the PC has no Thai voice. Fix: generate 19 word MP3s and point the
buttons at them, as the consonants and vowels already do.

**Knock-on edits left from the EN / FR splits** (deliberately not done, one page
at a time):
- `lessons.html` still describes Market as having French notes and links only
  to the English file; same question for the other new FR twins.
- `kie/index.html` quiz: Market items still tagged `lang:'fr'`; French Months
  entries not yet added.

**Time lesson corrections** — on hold by Antoine's choice (see Session 7). If he
asks, the doubtful entries are the worklist; change `heures.html` and
`hours.html` together.

**GitHub Pages audio folders** (from Session 3) — resolved. Checked 12 Nov
2026: the repo tracks 44 clips in `consonants/` and 18 in `vowels/`, no loose
MP3s are left in `kie/glyph/audio/`, and every commit has been pushed.

**Quiz audio is still synthesised.** Now that the consonants have recordings, the
same could be done for the ~640 vocabulary items — a far bigger recording
session. Alternative: generate with a neural TTS. Roughly 15,000 characters,
inside the free tier of Google Cloud TTS or Azure Speech, about 7 MB of mp3. The
playback code already prefers a file when one exists, so recordings can be added
in batches rather than all at once.

**Numeral stroke order is unverified.** It came from a children's handwriting
video plus the user's tracing. Reasonable, but no Thai teacher has checked it.
The consonants, by contrast, use RianThai's authored centrelines.

**Vowels, tone marks and numerals ๐–๙ have no verified stroke data** for the
vowels and tone marks specifically — they remain reference tables. HANDOVER §5
covers why and what the options are.

**Duplicated content.** `kie/index.html` holds its own copy of the vocabulary and
`kie/glyph.html` its own copy of the letter data. Adding a word in a lesson page
updates neither. Fine while content is stable; the most likely source of future
confusion.

**Mobile audio not yet tested.** Recordings were confirmed working on the
author's PC. iOS in particular blocks audio that is not triggered by a user
gesture — the Pronunciation button is fine, but the quiz's automatic playback in
listening mode may be silent on iPhone.
