"""Cut seamless repeats (and metal/roughness maps for the gold thread) out of the Met's CC0 Ottoman textiles."""
import sys
import numpy as np
from PIL import Image
SRC, OUT = sys.argv[1:3]

def tile(im, box, size, edge=0.04):
    """Crop one repeat and cross-fade the margins with what lies one period away, so it tiles."""
    x0, y0, x1, y1 = box
    a = np.asarray(im.convert('RGB'), float) / 255
    w, h = x1 - x0, y1 - y0
    t = a[y0:y1, x0:x1].copy()
    # even out stains and fading: divide by a very blurred copy
    small = Image.fromarray((t * 255).astype('uint8')).resize((6, 6), Image.BOX).resize((w, h), Image.BICUBIC)
    low = np.asarray(small, float) / 255
    t = np.clip(t * (low.mean((0, 1)) / np.maximum(low, .05)) ** 0.6, 0, 1)
    for ax in (1, 0):
        n = int(t.shape[ax] * edge)
        t = np.moveaxis(t, ax, 0)
        k = (np.arange(n) / n)[:, None, None]
        head, tail = t[:n].copy(), t[-n:].copy()
        mid = (head[::-1] + tail) / 2
        t[-n:] = tail * (1 - k) + (tail + head[::-1]) / 2 * k
        t[:n] = head * k + (head + tail[::-1]) / 2 * (1 - k)
        t = np.moveaxis(t, 0, ax)
    return Image.fromarray((t * 255).astype('uint8')).resize(size, Image.LANCZOS)

def save(im, gold, name, cloth_rough, gold_metal=0.75):
    im.save(f'{OUT}/{name}.jpg', quality=90)
    g = np.asarray(Image.fromarray((gold * 255).astype('uint8')).resize((im.width // 2, im.height // 2), Image.LANCZOS), float) / 255
    orm = np.stack([np.ones_like(g), cloth_rough + (0.4 - cloth_rough) * g, gold_metal * g], -1)
    Image.fromarray((orm * 255).astype('uint8')).save(f'{OUT}/{name}_orm.png')

im = Image.open(f'{SRC}/454043_hi.jpg'); s = im.width / 441
t = tile(im, [int(v * s) for v in (16, 33, 437, 513)], (1024, 1168))
a = np.asarray(t, float) / 255
a = np.concatenate([a[:, :512], a[:, :512][:, ::-1]], 1)  # the woven motif is symmetrical; the right half has a stain
sat = (a.max(-1) - a.min(-1)) / a.max(-1)
gold = np.clip((sat - 0.34) / 0.16, 0, 1)
g = gold[..., None]
a = a * (1 - g) * np.array([1.06, 1.06, 1.08]) + a * g * np.array([.98, .82, .5])
save(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')), gold, 'ivory_wreath', 0.62)

im = Image.open(f'{SRC}/446873_hi.jpg'); s = im.width / 707
t = tile(im, [int(v * s) for v in (18, 40, 354, 776)], (640, 1400))
a = np.asarray(t, float) / 255
red = np.clip((a[..., 0] - a[..., 1] * 1.25 - 0.06) / 0.14, 0, 1)
lum = a.mean(-1)[..., None]
green = lum * np.array([0.10, 0.62, 0.40]) * 1.05
goldc = lum * np.array([1.30, 1.02, 0.52])
r = red[..., None]
a = np.clip(green * r + goldc * (1 - r), 0, 1)
save(Image.fromarray((a * 255).astype('uint8')), 1 - red, 'green_pinecone', 0.85)
def cut(oid, view_w, box, size, edge=0.04):
    im = Image.open(f'{SRC}/{oid}_hi.jpg'); s = im.width / view_w
    return np.asarray(tile(im, [int(v * s) for v in box], size, edge), float) / 255

def two_tone(a, motif, ground, thread, name, rough=.75, metal=.6, contrast=1.0):
    """Redye: `motif` (0..1) says where the thread is; keep the weave's own light and shade."""
    lum = a.mean(-1)[..., None]; m = motif[..., None]
    lg = lum / max(1e-3, np.average(lum[..., 0], weights=1 - motif + 1e-3)); lt = lum / max(1e-3, np.average(lum[..., 0], weights=motif + 1e-3))
    c = np.array(ground) * (1 + (lg - 1) * contrast) * (1 - m) + np.array(thread) * lt * m
    save(Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')), motif, name, rough, metal)

# the vizier's pinecone velvet again, redyed cream
two_tone(np.asarray(t, float) / 255, 1 - red, (.80, .73, .58), (.70, .50, .22), 'cream_pinecone', .6, .5, .4)
a = cut(451102, 510, (133, 25, 380, 399), (900, 1360)); blue = np.clip((a[..., 2] - a[..., 0] + .04) / .10, 0, 1)
two_tone(a, blue, (.085, .20, .42), (.78, .60, .28), 'blue_tulip')
a = cut(450971, 270, (68, 170, 195, 412), (720, 1370)); save(Image.fromarray((np.clip(a * 1.08, 0, 1) * 255).astype('uint8')), np.clip((a[..., 1] - a[..., 2] - .10) / .12, 0, 1), 'plum_ogee', .65, .5)
a = cut(446871, 400, (97, 91, 194, 274), (560, 1056), .05); r2 = np.clip((a[..., 0] - a[..., 1] - .16) / .16, 0, 1)
two_tone(a, 1 - r2, (.27, .155, .085), (.52, .37, .20), 'umber_palmette', .8, .25)
a = cut(445255, 368, (50, 93, 275, 378), (900, 1140), .06); w = np.clip((a[..., 0] - a[..., 2] + .02) / .14, 0, 1)
two_tone(a, w, (.055, .085, .24), (.36, .36, .47), 'night_flower', .7, .35)
a = cut(452092, 308, (12, 26, 298, 456), (700, 1052), .05); k = np.clip((a.mean(-1) - .28) / .3, 0, 1)
two_tone(a, k, (.030, .026, .028), (.115, .085, .080), 'black_damask', .8, 0, .5)

def plain(name, colour, stripe=None, n=512, seed=1):
    """Homespun: crossed threads with slubs, and an optional stripe."""
    r = np.random.default_rng(seed); y, x = np.mgrid[0:n, 0:n] / n * 2 * np.pi
    warp = np.repeat(r.normal(0, 1, (1, n // 2)), 2, 1); weft = np.repeat(r.normal(0, 1, (n // 2, 1)), 2, 0)
    z = 1 + .05 * warp + .06 * weft + .06 * np.sin(x * 128) * np.sin(y * 128) + .05 * np.sin(x + 2 * y) * np.sin(2 * x - y)
    c = np.array(colour) * z[..., None]
    if stripe is not None: c = np.where((((x / (2 * np.pi) * 6) % 1) < .12)[..., None], np.array(stripe) * z[..., None], c)
    save(Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')), np.zeros((n, n)), name, .88, 0)
plain('sand_plain', (.66, .56, .40), (.42, .28, .16)); plain('blood_plain', (.30, .035, .035), seed=3)
plain('scarlet_plain', (.52, .055, .04), seed=5); plain('navy_plain', (.07, .13, .30), seed=6)

import glob, os
fs = sorted(f for f in glob.glob(f'{OUT}/*.jpg')); S = Image.new('RGB', (300 * len(fs), 420))
for i, f in enumerate(fs):
    im = Image.open(f); im.thumbnail((150, 210)); [S.paste(im, (i * 300 + dx * im.width, dy * im.height)) for dx in (0, 1) for dy in (0, 1)]
S.save(f'{OUT}/sheet.png')

# The throne's own cloth, in its real crimson and gold (python fabrics.py <src> <out> also writes these; copy them to public/art).
a = cut(446873, 707, (18, 40, 354, 776), (640, 1400)); red = np.clip((a[..., 0] - a[..., 1] * 1.25 - .06) / .14, 0, 1)
two_tone(a, 1 - red, (.36, .020, .035), (.80, .58, .25), 'throne_crimson', .8, .7)
a = cut(451102, 510, (133, 25, 380, 399), (900, 1360)); blue = np.clip((a[..., 2] - a[..., 0] + .04) / .10, 0, 1)
two_tone(a, 1 - blue, (.030, .075, .23), (.82, .62, .28), 'throne_blue', .75, .7)
