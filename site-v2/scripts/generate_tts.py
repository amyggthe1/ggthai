import asyncio
import hashlib
import json
import os
import re
import truststore

truststore.inject_into_ssl()
import edge_tts

QUIZ_JSON = r"d:\Gemini\Website TH GG\site-v2\src\thai\data\quiz.json"
VOWELS_JSON = r"d:\Gemini\Website TH GG\site-v2\src\thai\data\vowels-chart.json"
BODY_HTML = r"d:\Gemini\Website TH GG\kie\body.html"
OUT_DIR = r"d:\Gemini\Website TH GG\site-v2\public\thai\audio\vocab"
MANIFEST_PATH = r"d:\Gemini\Website TH GG\site-v2\src\thai\data\audio-manifest.json"
PUBLIC_MANIFEST_PATH = os.path.join(OUT_DIR, "manifest.json")

VOICE = "th-TH-NiwatNeural"
FALLBACK_VOICE = "th-TH-PremwadeeNeural"
CONCURRENCY = 8

# Obsolete Thai vocalic letters that Edge TTS refuses to synthesize directly;
# map them to their standard Thai phonetic pronunciation for TTS speech only
# while preserving the original character as the manifest key & filename hash.
TTS_SPEECH_OVERRIDES = {
    "ฦ": "ลึ",
    "ฦๅ": "ลือ",
}


def clean_thai(text: str) -> str:
    # Remove parenthetical notes or extra whitespace for clean TTS speech
    t = re.sub(r"\([^)]*\)", "", text or "")
    t = re.sub(r"\[[^\]]*\]", "", t)
    t = t.replace("◌", "").strip()
    t = re.sub(r"\s+", " ", t)
    return t


def slug_for(text: str) -> str:
    h = hashlib.sha1(text.encode("utf-8")).hexdigest()[:12]
    return f"th_{h}.mp3"


async def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    quiz = json.load(open(QUIZ_JSON, encoding="utf-8"))
    vowels = json.load(open(VOWELS_JSON, encoding="utf-8"))

    # Collect unique Thai phrases from vocab, sentences, vowel chart examples, and body/places plates
    raw_texts = set()
    for item in quiz["vocab"]:
        if item.get("thai"):
            raw_texts.add(item["thai"].strip())
    for item in quiz["sentences"]:
        if item.get("thai"):
            raw_texts.add(item["thai"].strip())
    for row in vowels:
        if len(row) >= 4 and row[3]:
            raw_texts.add(row[3].strip())

    # Grab any Thai text inside body.html buttons/labels (Lesson 11 plates!)
    body_html = open(BODY_HTML, encoding="utf-8").read()
    for m in re.findall(r"speak\(['\"]([^'\"]+)['\"]\)", body_html):
        raw_texts.add(m.strip())
    for m in re.findall(r"data-say=['\"]([^'\"]+)['\"]", body_html):
        raw_texts.add(m.strip())

    # Build manifest mapping raw Thai string -> relative audio path
    manifest = {}
    tasks_to_gen = {}
    for raw in sorted(raw_texts):
        cleaned = clean_thai(raw)
        if not cleaned or not re.search(r"[\u0E00-\u0E7F]", cleaned):
            continue
        fname = slug_for(cleaned)
        manifest[raw] = f"./thai/audio/vocab/{fname}"
        manifest[cleaned] = f"./thai/audio/vocab/{fname}"
        out_path = os.path.join(OUT_DIR, fname)
        if not os.path.exists(out_path) or os.path.getsize(out_path) < 200:
            tasks_to_gen[cleaned] = out_path

    print(f"Total Thai audio keys: {len(manifest)}, unique MP3s to generate: {len(tasks_to_gen)}", flush=True)

    sem = asyncio.Semaphore(CONCURRENCY)
    done = 0
    failed = []

    async def gen_one(text: str, out_path: str):
        nonlocal done
        spoken_text = TTS_SPEECH_OVERRIDES.get(text, text)
        tmp_path = out_path + ".tmp"
        async with sem:
            for attempt in range(5):
                voice = VOICE if attempt < 4 else FALLBACK_VOICE
                try:
                    comm = edge_tts.Communicate(spoken_text, voice, rate="-10%")
                    await asyncio.wait_for(comm.save(tmp_path), timeout=20)
                    if os.path.exists(tmp_path) and os.path.getsize(tmp_path) > 200:
                        os.replace(tmp_path, out_path)
                        done += 1
                        if done % 50 == 0:
                            print(f"  Generated {done}/{len(tasks_to_gen)}...", flush=True)
                        return
                except Exception as e:
                    if os.path.exists(tmp_path):
                        try:
                            os.remove(tmp_path)
                        except OSError:
                            pass
                    if attempt == 4:
                        failed.append((text, str(e)))
                    await asyncio.sleep(0.6 * (attempt + 1))

    await asyncio.gather(*(gen_one(t, p) for t, p in tasks_to_gen.items()))

    # Keep only entries whose MP3 actually exists on disk
    valid_manifest = {}
    for k, rel in manifest.items():
        fname = os.path.basename(rel)
        fp = os.path.join(OUT_DIR, fname)
        if os.path.exists(fp) and os.path.getsize(fp) > 200:
            valid_manifest[k] = rel

    manifest_json = json.dumps(valid_manifest, ensure_ascii=False, indent=2)
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        f.write(manifest_json)
    with open(PUBLIC_MANIFEST_PATH, "w", encoding="utf-8") as f:
        f.write(manifest_json)

    total_files = len([x for x in os.listdir(OUT_DIR) if x.endswith(".mp3")])
    total_mb = sum(os.path.getsize(os.path.join(OUT_DIR, x)) for x in os.listdir(OUT_DIR) if x.endswith(".mp3")) / (1024 * 1024)
    print(f"Done! Generated {done} new MP3s (failed: {len(failed)}). Total: {total_files} files ({total_mb:.2f} MB).", flush=True)
    if failed:
        print("Sample failures:", failed[:5], flush=True)


if __name__ == "__main__":
    asyncio.run(main())
