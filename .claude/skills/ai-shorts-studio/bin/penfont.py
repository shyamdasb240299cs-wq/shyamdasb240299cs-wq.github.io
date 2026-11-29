#!/usr/bin/env python3
"""Convert a single-line SVG font (EMS / Hershey, from the hersheytext package) into the compact
pen-path JSON the engine uses, so a character's marker can trace real letter strokes.

  python3 -I bin/penfont.py <font.svg> <out.json> [--name EMSReadability]

Output: {name, em, ascent, descent, glyphs: {char: [advance, [[x, y, x, y, ...], ...]]}}
Coordinates are in font units with y pointing DOWN from the baseline (screen convention).
"""
import json
import re
import sys


def main(src, out, name=None):
    svg = open(src, encoding='utf-8').read()
    face = re.search(r'<font-face([^>]*)>', svg).group(1)
    attr = lambda s, k, d=None: (re.search(k + r'="([^"]*)"', s) or [None, d])[1]
    em = float(attr(face, 'units-per-em', 1000)); asc = float(attr(face, 'ascent', 800)); desc = float(attr(face, 'descent', -200))
    default_adv = float(attr(re.search(r'<font([^>]*)>', svg).group(1), 'horiz-adv-x', em / 2))
    glyphs = {}
    for g in re.finditer(r'<glyph([^>]*)/?>', svg):
        a = g.group(1); u = attr(a, 'unicode')
        if u is None:
            continue
        u = u.replace('&quot;', '"').replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&apos;', "'")
        if len(u) != 1:
            continue
        adv = float(attr(a, 'horiz-adv-x', default_adv)); d = attr(a, 'd', '') or ''
        strokes, cur = [], None
        for cmd, nums in re.findall(r'([MLml])\s*([-0-9.eE\s,]+)', d):
            v = [float(x) for x in re.split(r'[\s,]+', nums.strip()) if x]
            pts = list(zip(v[0::2], v[1::2]))
            if cmd in 'Mm':
                cur = [pts[0]]; strokes.append(cur); pts = pts[1:]
            cur.extend(pts)
        glyphs[u] = [round(adv, 1), [[round(c, 1) for p in s for c in (p[0], -p[1])] for s in strokes if len(s) > 1]]
    js = {'name': name or src.rsplit('/', 1)[-1][:-4], 'em': em, 'ascent': asc, 'descent': desc, 'glyphs': glyphs}
    open(out, 'w').write(json.dumps(js, separators=(',', ':')))
    print(f"{out}: {len(glyphs)} glyphs")


if __name__ == '__main__':
    a = sys.argv[1:]
    nm = a[a.index('--name') + 1] if '--name' in a else None
    main(a[0], a[1], nm)
