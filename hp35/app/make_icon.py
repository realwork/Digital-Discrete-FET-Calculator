#!/usr/bin/env python3
"""Draws the app icon: an HP-35 front (black case, red LED window showing 3.14, silver trim, brown key deck with
black, blue and cream keys) in the colours of the page's own calculator panel.
    python3 make_icon.py out.png [size]"""
import sys
from PIL import Image, ImageDraw, ImageFilter

out = sys.argv[1] if len(sys.argv) > 1 else 'hp35-patent-rebuild.png'
SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 256
K = 4                      # drawn at 1024 px, then scaled down for smooth edges
W = 256 * K


def P(*v):
    return [round(x * K) for x in v]


def vgrad(box, top, bottom):
    """A vertical gradient as an image the size of box."""
    x0, y0, x1, y1 = box
    g = Image.new('RGB', (x1 - x0, y1 - y0))
    d = ImageDraw.Draw(g)
    for y in range(y1 - y0):
        t = y / max(1, y1 - y0 - 1)
        d.line([(0, y), (x1 - x0, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
    return g


def paste_round(img, src, box, r):
    m = Image.new('L', src.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, src.size[0] - 1, src.size[1] - 1], r, fill=255)
    img.paste(src, box[:2], m)


img = Image.new('RGBA', (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# case, with lighter rims down the sides like the moulded edge
case = P(52, 6, 204, 250)
shadow = Image.new('RGBA', (W, W), (0, 0, 0, 0))
ImageDraw.Draw(shadow).rounded_rectangle(P(54, 12, 206, 254), 22 * K, fill=(0, 0, 0, 150))
img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(4 * K)))
d = ImageDraw.Draw(img)
d.rounded_rectangle(case, 20 * K, fill=(13, 13, 13, 255), outline=(4, 4, 4, 255), width=K)
for x, c in ((55.5, (58, 58, 58)), (200.5, (54, 54, 54))):
    d.line(P(x, 22, x, 236), fill=c + (255,), width=2 * K)
d.line(P(70, 7.5, 186, 7.5), fill=(74, 74, 74, 255), width=K)

# display bezel and red window
d.rounded_rectangle(P(63, 16, 193, 66), 4 * K, fill=(9, 9, 9, 255))
win = P(68, 21, 188, 61)
paste_round(img, vgrad(win, (91, 25, 20), (29, 4, 5)), win, 2 * K)
d = ImageDraw.Draw(img)

# LED digits "3.14": seven segments as rounded strokes, the decimal point in its own position as on the HP-35
glow = Image.new('RGBA', (W, W), (0, 0, 0, 0))
g = ImageDraw.Draw(glow)
SEG = {'a': ((0, 0), (1, 0)), 'b': ((1, 0), (1, 1)), 'c': ((1, 1), (1, 2)), 'd': ((0, 2), (1, 2)),
       'e': ((0, 1), (0, 2)), 'f': ((0, 0), (0, 1)), 'g': ((0, 1), (1, 1))}
DIG = {'3': 'abcdg', '1': 'bc', '4': 'bcfg'}
cw, ch, slant = 12, 11, 2.2          # digit width, half height, italic lean
x, y0 = 86, 30
for chr_ in '3.14':
    if chr_ == '.':
        g.ellipse(P(x - 1, y0 + 2 * ch - 2.2, x + 3.4, y0 + 2 * ch + 2.2), fill=(255, 61, 36, 255))
        x += 10
        continue
    for s in DIG[chr_]:
        (ax, ay), (bx, by) = SEG[s]
        pts = [(x + ax * cw + (2 - ay) * slant / 2, y0 + ay * ch), (x + bx * cw + (2 - by) * slant / 2, y0 + by * ch)]
        g.line(P(*pts[0], *pts[1]), fill=(255, 61, 36, 255), width=round(2.6 * K))
        for px, py in pts:
            g.ellipse(P(px - 1.3, py - 1.3, px + 1.3, py + 1.3), fill=(255, 61, 36, 255))
    x += cw + 9
img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(3 * K)))
img = Image.alpha_composite(img, glow)
d = ImageDraw.Draw(img)

# silver trim strip and the brown key deck under it
trim = P(60, 71, 196, 78)
paste_round(img, vgrad(trim, (246, 244, 238), (119, 115, 108)), trim, 1 * K)
deck = P(62, 78, 194, 238)
paste_round(img, vgrad(deck, (83, 75, 67), (70, 63, 56)), deck, 4 * K)
d = ImageDraw.Draw(img)
d.rounded_rectangle(deck, 4 * K, outline=(180, 176, 167, 255), width=2 * K)

KEY = {'blk': ((44, 44, 44), (17, 17, 17), (7, 7, 7)), 'blu': ((116, 191, 235), (76, 157, 210), (44, 115, 166)),
       'crm': ((246, 243, 234), (221, 215, 201), (171, 164, 147))}


def key(x0, y0, w, col, h=11):
    top, bot, skirt = KEY[col]
    d.rounded_rectangle(P(x0, y0 + 2, x0 + w, y0 + h + 2), 2 * K, fill=skirt + (255,))
    paste_round(img, vgrad(P(x0, y0, x0 + w, y0 + h), top, bot), P(x0, y0, x0 + w, y0 + h), 2 * K)


inner0, inner1 = 70, 186
y = 86
for row in range(3):                                  # three rows of five black keys (CLR is blue)
    for i in range(5):
        key(inner0 + i * 23.6, y, 21, 'blu' if (row, i) == (0, 4) else 'blk')
    y += 18
key(inner0, y, 44.6, 'blu')                           # ENTER, then CHS EEX CLx
for i in range(3):
    key(inner0 + 47.6 + i * 23.6, y, 21, 'blu')
y += 19
for row in range(4):                                  # - + x / and the cream digit keys
    key(inner0, y, 18, 'blu')
    for i in range(3):
        key(inner0 + 23 + i * 31.3, y, 27.6, 'crm')
    y += 19

img = img.resize((SIZE, SIZE), Image.LANCZOS)
img.save(out)
print('wrote', out)
