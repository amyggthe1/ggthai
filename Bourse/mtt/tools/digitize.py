import sys, json, math, datetime
from PIL import Image

D = sys.argv[1]
OUT = sys.argv[2]
res = {}

def load(n):
    im = Image.open(D + '\\' + n + '.png').convert('RGB')
    return im, im.load()

def cols(px, x0, x1, y0, y1, pred, masks=()):
    out = {}
    for x in range(x0, x1 + 1):
        ys = []
        for y in range(y0, y1 + 1):
            if any(mx0 <= x <= mx1 and my0 <= y <= my1 for (mx0, my0, mx1, my1) in masks):
                continue
            if pred(*px[x, y]):
                ys.append(y)
        if ys:
            out[x] = ys
    return out

def envelope(c, thick):
    """c: {x: [ys]} -> list of (x, y) following the line through per-column extremes."""
    xs = sorted(c)
    cen = {x: (min(c[x]) + max(c[x])) / 2 for x in xs}
    pts = []
    h = thick / 2
    for i, x in enumerate(xs):
        top, bot = min(c[x]), max(c[x])
        if bot - top <= thick + 2:
            pts.append((x, cen[x]))
            continue
        p = cen[xs[i - 1]] if i > 0 else cen[x]
        n = cen[xs[i + 1]] if i + 1 < len(xs) else cen[x]
        a, b = top + h, bot - h
        if n >= p:   # heading down the screen
            pts += [(x - 0.25, a), (x + 0.25, b)]
        else:
            pts += [(x - 0.25, b), (x + 0.25, a)]
    return pts

def meanline(c):
    return [(x, sum(c[x]) / len(c[x])) for x in sorted(c)]

def interp(pts, x):
    if x <= pts[0][0]: return pts[0][1]
    if x >= pts[-1][0]: return pts[-1][1]
    lo, hi = 0, len(pts) - 1
    while hi - lo > 1:
        m = (lo + hi) // 2
        if pts[m][0] <= x: lo = m
        else: hi = m
    (xa, ya), (xb, yb) = pts[lo], pts[hi]
    return ya if xb == xa else ya + (yb - ya) * (x - xa) / (xb - xa)

EPOCH = datetime.date(1970, 1, 1)
def eday(y, m, d): return (datetime.date(y, m, d) - EPOCH).days

# ---------- 1-3 Seasonax seasonality (index 100 at 1 Jan) ----------
def seasonax(name, x0, x1, ytop, vtop, ybot, vbot):
    im, px = load(name)
    pred = lambda r, g, b: g > 150 and b > 150 and r < 150 and abs(g - b) < 60
    c = cols(px, x0, x1, ytop - 6, ybot + 40, pred)
    # keep only the topmost run in each column (line sits on top of the fill)
    c2 = {}
    for x, ys in c.items():
        run = [ys[0]]
        for y in ys[1:]:
            if y - run[-1] <= 2: run.append(y)
            else: break
        c2[x] = run
    pts = meanline(c2)
    vals = []
    for d in range(365):
        x = x0 + (x1 - x0) * d / 364
        y = interp(pts, x)
        vals.append(round(vbot + (ybot - y) * (vtop - vbot) / (ybot - ytop), 2))
    print(name, 'cols', len(c2), 'of', x1 - x0 + 1, 'first', vals[0], 'last', vals[-1], 'max', max(vals), 'min', min(vals))
    return vals

res['nasdaq'] = seasonax('nasdaq', 132, 1668, 318, 114, 836, 100)
res['dax'] = seasonax('dax', 194, 1684, 327, 110, 828, 98)
res['cac'] = seasonax('cac', 148, 1699, 326, 106, 849, 99)

# ---------- 4 Tech forward P/E ----------
im, px = load('techpe')
black = lambda r, g, b: r < 90 and g < 90 and b < 90
masks = [(0, 739, 3000, 748), (1340, 749, 1600, 800)]
c = cols(px, 462, 1514, 300, 776, black, masks)
for x, ys in cols(px, 678, 696, 777, 793, black).items():
    c.setdefault(x, []).extend(ys)
pts = envelope(c, 4)
X0, PXY = 479, (1418 - 479) / 9.0     # x of 2017.0, px per year
pe = lambda y: 15 + (777 - y) * 5 / 117.25
res['techpe'] = [[round(2017 + (x - X0) / PXY, 4), round(pe(y), 2)] for x, y in pts]
print('techpe', len(pts), 'x', res['techpe'][0][0], res['techpe'][-1][0], 'last', res['techpe'][-1][1],
      'min', min(v for _, v in res['techpe']), 'max', max(v for _, v in res['techpe']))

# ---------- 5 Barchart $S5FD (log axis) ----------
im, px = load('breadth')
lab = [(110, 234), (95, 269), (80, 308), (65, 356), (55, 395), (45, 441), (35, 498), (30, 533), (25, 576), (20, 627), (15, 692), (10.33, 775), (8.40, 822), (7.20, 857)]
n = len(lab); sx = sum(math.log(v) for v, _ in lab); sy = sum(y for _, y in lab)
sxx = sum(math.log(v) ** 2 for v, _ in lab); sxy = sum(math.log(v) * y for v, y in lab)
B = (n * sxy - sx * sy) / (n * sxx - sx * sx); A = (sy - B * sx) / n
print('breadth fit A,B', round(A, 1), round(B, 1), 'resid', [round(A + B * math.log(v) - y, 1) for v, y in lab])
red = lambda r, g, b: r > 150 and g < 175 and r - g > 52
c = cols(px, 295, 1560, 228, 905, red)
print('breadth red sample', px[304, 400], px[700, 500], 'cols', len(c))
pts = envelope(c, 2)
d0 = eday(2025, 6, 1); pxd = (1443 - 318) / (eday(2026, 10, 1) - d0)
res['breadth'] = [[round(d0 + (x - 318) / pxd, 2), round(math.exp((y - A) / B), 2)] for x, y in pts]
res['breadth'].append([round(d0 + (1556 - 318) / pxd, 2), 10.33])
print('breadth', len(pts), 'last', res['breadth'][-1], 'max', max(v for _, v in res['breadth']), 'min', min(v for _, v in res['breadth']))

# ---------- 6 BofA FMS net % OW tech, MoM change ----------
im, px = load('bofa')
navy = lambda r, g, b: b > 80 and r < 80 and g < 95 and b > r + 35
print('bofa samples', px[445, 450], px[1690, 620], px[1000, 566])
vals = []
for i in range(300):
    cx = 401 + i * (1646 - 401) / 288.0
    ext = []
    for x in (int(round(cx)) - 1, int(round(cx)), int(round(cx)) + 1):
        up = 0; y = 562; miss = 0
        while y > 368:
            if navy(*px[x, y]): up = 566 - y; miss = 0
            else:
                miss += 1
                if miss > 3: break
            y -= 1
        dn = 0; y = 570; miss = 0
        while y < 800:
            if navy(*px[x, y]): dn = y - 566; miss = 0
            else:
                miss += 1
                if miss > 3: break
            y += 1
        ext.append(up if up >= dn else -dn)
    ext.sort()
    vals.append(round(ext[1] / 5.525, 1))
lv = max((y for x in range(1686, 1695) for y in range(570, 715) if navy(*px[x, y])), default=566); vals[298] = round(-(lv - 566) / 5.525, 1)
first = 0
last = max(i for i, v in enumerate(vals) if abs(v) > 0.6)
res['bofa'] = {'start': [2002 + first // 12, first % 12 + 1], 'values': vals[first:last + 1]}
print('bofa first', first, 'last', last, 'lastval', vals[last], 'min', min(vals), 'at', vals.index(min(vals)), 'max', max(vals), 'at', vals.index(max(vals)))

# ---------- 8 Goldman median 2-week returns ----------
im, px = load('gs2w')
navy2 = lambda r, g, b: b > 60 and r < 70 and g < 90 and b > r + 25
print('gs2w sample', px[400, 500], px[1500, 780])
gv = []
for i in range(24):
    cx = 400 + i * (1502 - 400) / 23.0
    found = []
    for x in range(int(cx) - 9, int(cx) + 10):
        up = 0; y = 726
        while y > 150 and navy2(*px[x, y]): up = 729 - y; y -= 1
        dn = 0; y = 732
        while y < 845 and navy2(*px[x, y]): dn = y - 729; y += 1
        v = up if up >= dn else -dn
        if v: found.append(v)
    found.sort()
    gv.append(round((found[len(found) // 2] if found else 0) / 235.2, 2))
res['gs2w'] = gv
print('gs2w', gv)

# ---------- 9 Goldman midterm ----------
im, px = load('midterm')
ref = px[600, 620]
print('midterm band ref', ref, 'navy?', px[820, 510], 'green?', px[730, 618])
band = lambda r, g, b: abs(r - ref[0]) + abs(g - ref[1]) + abs(b - ref[2]) < 60
bmask = [(1180, 355, 1310, 395), (1298, 648, 1428, 688)]
cb = cols(px, 512, 1508, 224, 864, band, bmask)
white = lambda r, g, b: r > 228 and g > 232 and b > 236
up = []
lo = []
mnavy = lambda r, g, b: r < 75 and g < 90 and 50 < b < 170 and b > r + 25
mgreen = lambda r, g, b: g > 95 and g > r + 35 and g >= b - 8
cm = cols(px, 512, 1510, 224, 864, mnavy, [(760, 488, 880, 526)])
cg = cols(px, 512, 1510, 224, 864, mgreen, [(664, 598, 796, 638)])
med = meanline(cm); avg = meanline(cg)
for x in range(512, 1509):
    if 1016 <= x <= 1030 or 1448 <= x <= 1472: continue
    c0 = int(round(interp(avg, x)))
    y = c0; miss = 0; top = c0
    while y > 224 and miss < 3:
        if white(*px[x, y]): miss += 1
        else: miss = 0; top = y
        y -= 1
    y = c0; miss = 0; bot = c0
    while y < 864 and miss < 3:
        if white(*px[x, y]): miss += 1
        else: miss = 0; bot = y
        y += 1
    up.append((x, top)); lo.append((x, bot))
print('colsample', [px[900, y] for y in range(585, 615, 3)], [px[330 + 0, y] for y in range(0, 1)])
print('midterm cols band', len(cb), 'median', len(cm), 'avg', len(cg))
pct = lambda y: (543 - y) / 16.17
PXD = (1395 - 508) / 215.0
mt = {'upper': [], 'lower': [], 'median': [], 'average': []}
for d in range(244):
    x = min(508 + d * PXD, 1508)
    x = max(x, 512)
    mt['upper'].append(round(pct(interp(up, x)), 2)); mt['lower'].append(round(pct(interp(lo, x)), 2))
    mt['median'].append(round(pct(interp(med, x)), 2)); mt['average'].append(round(pct(interp(avg, x)), 2))
res['midterm'] = mt
print('midterm end', {k: v[-1] for k, v in mt.items()}, 'start', {k: v[0] for k, v in mt.items()})

# ---------- 10 Bespoke Trump terms ----------
im, px = load('trump')
tg = lambda r, g, b: g > 130 and r < 120 and b < 150 and g > b + 35 and g > r + 50
tb = lambda r, g, b: b > 130 and r < 100 and b > g + 25 and b > r + 70
tmask = [(0, 0, 3000, 276), (440, 0, 1080, 385)]
cgr = cols(px, 362, 1602, 277, 790, tg, tmask)
cbl = cols(px, 362, 1000, 277, 790, tb, tmask)
MPX = (1562 - 368) / 46.0
tv = lambda y: (637 - y) / 4.874
res['trump'] = {'first': [[round((x - 368) / MPX, 3), round(tv(y), 2)] for x, y in envelope(cgr, 4)],
                'second': [[round((x - 368) / MPX, 3), round(tv(y), 2)] for x, y in envelope(cbl, 4)]}
res['trump']['second'] = [p for p in res['trump']['second'] if p[0] < 21.95] + [[22.33, 22.5]]
print('trump first', len(res['trump']['first']), res['trump']['first'][-1], 'second', len(res['trump']['second']), res['trump']['second'][-1],
      'first@22.3', [p for p in res['trump']['first'] if 22.2 < p[0] < 22.45][:3])

# ---------- 11 Nautilus volatility composite ----------
im, px = load('vol')
vblack = lambda r, g, b: r < 85 and g < 85 and b < 85
vred = lambda r, g, b: r > 130 and g < 80 and b < 100 and r > g + 80
print('vol samples', px[790, 590], px[896, 600])
cbk = cols(px, 474, 1441, 380, 832, vblack, [(694, 528, 892, 582)])
crd = cols(px, 474, 880, 500, 832, vred)
YPX = (1441 - 472) / 4.0
res['vol'] = {'composite': [[round(2024 + (x - 472) / YPX, 4), round((762 - y) / 36.67, 2)] for x, y in envelope(cbk, 3)],
              'actual': [[round(2024 + (x - 472) / YPX, 4), round((797 - y) / 5.4, 1)] for x, y in envelope(crd, 3)]}
print('vol composite', len(res['vol']['composite']), 'max', max(v for _, v in res['vol']['composite']), 'actual', len(res['vol']['actual']),
      'max', max(v for _, v in res['vol']['actual']), 'x end', res['vol']['actual'][-1][0])

json.dump(res, open(OUT, 'w'), separators=(',', ':'))




