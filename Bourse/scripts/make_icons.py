"""Build the web icons from the artwork in artwork/.

  artwork/favicon.jpg      -> favicon.ico (16/32/48), assets/img/favicon-32.png, assets/img/apple-touch-icon.png (180)
  artwork/Home button.jpg  -> assets/img/home.png (96 px, rounded tile with transparent corners)

Run once after changing the artwork:  python scripts/make_icons.py   (needs Pillow)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "artwork"
OUT = ROOT / "assets" / "img"


def bbox_where(img, pred, step=2):
    """Bounding box of pixels matching pred(r, g, b)."""
    px = img.load()
    w, h = img.size
    xs, ys = [], []
    for y in range(0, h, step):
        for x in range(0, w, step):
            if pred(*px[x, y][:3]):
                xs.append(x); ys.append(y)
    return min(xs), min(ys), max(xs), max(ys)


def favicon():
    img = Image.open(ART / "favicon.jpg").convert("RGB")
    bg = img.getpixel((10, 10))                       # the teal background
    far = lambda r, g, b: abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) > 90
    x0, y0, x1, y1 = bbox_where(img, far)             # the temple
    side = int(max(x1 - x0, y1 - y0) * 1.08)          # a little teal margin around it
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    box = (cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2)
    # The square may run past the image edge: lay it on a teal canvas instead of Pillow's black fill.
    sq = Image.new("RGB", (side, side), bg)
    inner = (max(box[0], 0), max(box[1], 0), min(box[2], img.width), min(box[3], img.height))
    sq.paste(img.crop(inner), (inner[0] - box[0], inner[1] - box[1]))
    OUT.mkdir(parents=True, exist_ok=True)
    sq.resize((32, 32), Image.LANCZOS).save(OUT / "favicon-32.png", optimize=True)
    sq.resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png", optimize=True)
    sq.resize((256, 256), Image.LANCZOS).save(ROOT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print("favicon: temple box", (x0, y0, x1, y1), "crop", box)


def home_button():
    img = Image.open(ART / "Home button.jpg").convert("RGB")
    # The tile is teal on a neutral grey: find it by colour saturation.
    sat = lambda r, g, b: max(r, g, b) - min(r, g, b) > 45
    x0, y0, x1, y1 = bbox_where(img, sat)
    inset = 6                                          # trim the soft anti-aliased edge
    box = (x0 + inset, y0 + inset, x1 - inset, y1 - inset)
    tile = img.crop(box)
    w, h = tile.size
    # Rounded-corner alpha mask, drawn 4x larger and scaled down for smooth corners.
    s = 4
    mask = Image.new("L", (w * s, h * s), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w * s - 1, h * s - 1), radius=int(0.19 * w * s), fill=255)
    mask = mask.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.6))
    tile = tile.convert("RGBA")
    tile.putalpha(mask)
    tile.resize((96, 96), Image.LANCZOS).save(OUT / "home.png", optimize=True)
    print("home: tile box", box)


if __name__ == "__main__":
    favicon()
    home_button()
