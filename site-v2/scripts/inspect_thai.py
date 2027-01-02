import glob
import os
import re
from bs4 import BeautifulSoup

ROOT = r"d:\Gemini\Website TH GG\kie"

print("=== KIE HTML FILES ===")
for path in sorted(glob.glob(os.path.join(ROOT, "*.html"))):
    name = os.path.basename(path)
    html = open(path, encoding="utf-8", errors="replace").read()
    soup = BeautifulSoup(html, "html.parser")
    lang = soup.html.get("lang", "?") if soup.html else "?"
    title = soup.title.get_text(strip=True) if soup.title else ""
    tables = soup.find_all("table")
    trs = sum(len(t.find_all("tr")) for t in tables)
    secs = [h.get_text(" ", strip=True) for h in soup.select(".section-title, h2")][:5]
    print(f"{name:22} lang={lang:4} tables={len(tables):2} rows={trs:4} | {title[:42]}")

print("\n=== EMBEDDED JS ARRAYS ===")
js_files = [
    os.path.join(ROOT, "index.html"),
    os.path.join(ROOT, "glyph.html"),
    os.path.join(ROOT, "graphie.html"),
    os.path.join(ROOT, "food-stall.html"),
    os.path.join(ROOT, "vowels.html"),
    os.path.join(ROOT, "glyph", "alphabet.html"),
    os.path.join(ROOT, "glyph", "vowel-game.html"),
    os.path.join(ROOT, "glyph", "vowel-river.html"),
]
for p in js_files:
    txt = open(p, encoding="utf-8", errors="replace").read()
    consts = re.findall(r"(?:const|let|var)\s+([A-Z_][A-Z0-9_]*)\s*=\s*[\[\{]", txt)
    print(f"{os.path.relpath(p, ROOT):24} -> {consts[:20]}")
