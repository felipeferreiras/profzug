#!/usr/bin/env python3
"""Gravuras dos cursos (cavalo, torre e livro): linhas paralelas que engrossam onde ha luz, como numa xilogravura.
Desenho proprio, sem imagem de terceiros. Uso: gen_gravuras.py   (requer numpy; grava em public/arte/)"""
import os
import numpy as np
W, H = 240, 300
INK = '#e9dfc8'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'arte')
X, Y = np.meshgrid(np.arange(W) + .5, np.arange(H) + .5)
LIGHT = np.array([-.55, -.45, .70]); LIGHT /= np.linalg.norm(LIGHT)

def catmull(pts, n=12, closed=True):
    p = np.array(pts, float); m = len(p); out = []
    for i in range(m if closed else m - 1):
        g = (lambda k: p[k % m]) if closed else (lambda k: p[min(max(k, 0), m - 1)])
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(p[-1])
    return np.array(out)
def inside(poly):
    m = np.zeros((H, W), bool); q = np.roll(poly, -1, 0)
    for (x1, y1), (x2, y2) in zip(poly, q):
        if y1 == y2: continue
        c = ((y1 > Y) != (y2 > Y)) & (X < (x2 - x1) * (Y - y1) / (y2 - y1) + x1); m ^= c
    return m
def dist(line):
    d = np.full((H, W), 1e9)
    for (x1, y1), (x2, y2) in zip(line[:-1], line[1:]):
        dx, dy = x2 - x1, y2 - y1; t = np.clip(((X - x1) * dx + (Y - y1) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
        d = np.minimum(d, np.hypot(X - x1 - t * dx, Y - y1 - t * dy))
    return d
def blur(a, n):
    k = np.exp(-np.linspace(-2, 2, 2 * n + 1) ** 2); k /= k.sum()
    for ax in (0, 1): a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, n, 'edge'), k, 'valid'), ax, a)
    return a
def shade(h, scale=1.):
    gy, gx = np.gradient(h); n = np.stack([-gx * scale, -gy * scale, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return np.clip(n @ LIGHT, 0, 1)
def path(p, close=False): return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in p) + ('Z' if close else '')
def hatch(tone, mask, bend, gap=3.6, wmax=3.0, step=2):
    """Uma linha a cada `gap`; largura conforme a luz; `bend` desloca a linha para acompanhar o volume."""
    d = []
    for y0 in np.arange(1, H + 40, gap):
        run = []
        for x in range(0, W, step):
            y = y0 + bend(x, y0); yi = int(y)
            w = 0
            if 0 <= yi < H and mask[yi, x]: w = wmax * tone[yi, x]
            if w > .32: run.append((x + .5, y, w / 2))
            if (w <= .32 or x + step >= W) and run:
                if len(run) > 1: d.append(path([(a, b - c) for a, b, c in run] + [(a, b + c) for a, b, c in reversed(run)], True))
                run = []
    return ''.join(d)
def svg(name, hat, strokes):
    s = ''.join(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>' for d, w in strokes)
    open(os.path.join(OUT, name + '.svg'), 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><path d="{hat}" fill="{INK}"/>{s}</svg>')

C = W / 2
def turned(profile):
    """Solido torneado: perfil de raios por altura, visto um pouco de cima."""
    ys, rs = zip(*profile); r = np.interp(Y[:, 0], ys, rs, left=0, right=0)
    R = np.repeat(r[:, None], W, 1); u = np.clip((X - C) / np.maximum(R, .1), -1, 1)
    slope = np.gradient(r)[:, None]; nz = np.sqrt(1 - u * u)
    n = np.stack([u, -slope * .9 + 0 * u, nz], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return r, np.abs(X - C) < R, np.clip(n @ LIGHT, 0, 1) ** 1.15
def round_bend(r, k=.13):
    def b(x, y0):
        q = r[int(min(max(y0, 0), H - 1))]; u = (x - C) / q if q > 1 else 2
        return k * q * (np.sqrt(1 - u * u) - .5) if abs(u) < 1 else 0
    return b
BASE = [(236, 50), (243, 58), (250, 61), (254, 60), (255, 70), (262, 76), (272, 78), (284, 78), (285, 0)]
def rook():
    r, m, t = turned([(37, 0), (38, 58), (76, 58), (77, 50), (84, 47), (90, 40), (110, 35), (170, 37), (215, 45), (222, 52), (228, 52), (229, 46)] + BASE)
    gap = np.zeros_like(m)
    for a, b in ((-34, -16), (14, 33)): gap |= (X - C > a) & (X - C < b) & (Y < 58)
    t = np.where(gap, .16, t)
    side = lambda s: [(C + s * r[y], y) for y in range(38, 285, 2)]
    ell = lambda y, k=.13, up=0: [(C + r[y] * np.cos(a), y + (-1 if up else 1) * k * r[y] * np.sin(a) - k * r[y] * .5) for a in np.linspace(0, np.pi, 40)]
    b = round_bend(r); mer = []
    for a, c in ((-58, -34), (-16, 14), (33, 58)): mer.append((path([(C + x, 38 + b(C + x, 40)) for x in np.linspace(a + .5, c - .5, 12)]), 1.8))
    for x in (-34, -16, 14, 33): mer.append((path([(C + x, 38 + b(C + x, 40)), (C + x, 58 + b(C + x, 58))]), 1.4))
    # pedras do corpo
    st = [(path(ell(y)), .9) for y in (118, 142, 166, 190)]
    svg('torre', hatch(t, m, b), [(path(side(1)), 1.6), (path(side(-1)), 1.6), (path(ell(80)), 1.6), (path(ell(226)), 1.4), (path(ell(254)), 1.4), (path(ell(283)), 2)] + mer + st)
def knight():
    head = catmull([(126, 30), (136, 14), (145, 36), (166, 50), (184, 78), (193, 112), (194, 150), (187, 190), (180, 222), (174, 240), (66, 240), (68, 222), (80, 200), (98, 178), (110, 158), (112, 142), (102, 146), (88, 152), (76, 166), (66, 172), (56, 170), (47, 160), (45, 148), (52, 132), (66, 112), (78, 90), (88, 68), (104, 50), (118, 42)])
    m = inside(head); edge = dist(np.vstack([head, head[:1]])) * m
    h = 26 * np.sqrt(np.clip(1 - (1 - np.clip(edge / 34, 0, 1)) ** 2, 0, 1))
    # queixo, focinho, orelha e crina: sulcos e volumes
    jaw = catmull([(112, 142), (126, 134), (138, 118), (140, 98), (130, 82)], closed=False)
    h -= 9 * np.exp(-(dist(jaw) / 5) ** 2); h += 7 * np.exp(-((X - 116) ** 2 + (Y - 104) ** 2) / 420.)
    mane = [catmull(p, closed=False) for p in ([(146, 40), (152, 62), (146, 84)], [(160, 50), (166, 76), (156, 102)], [(174, 66), (178, 96), (165, 124)], [(184, 88), (187, 120), (171, 148)], [(191, 116), (190, 146), (174, 174)], [(192, 146), (188, 172), (172, 198)], [(187, 178), (182, 200), (166, 220)])]
    for q in mane: h -= 7 * np.exp(-(dist(q) / 3.2) ** 2)
    crest = catmull([(136, 44), (146, 84), (156, 124), (158, 164), (152, 206), (148, 238)], closed=False); h -= 5 * np.exp(-(dist(crest) / 4) ** 2)
    h -= 8 * np.exp(-(dist(catmull([(130, 40), (134, 28), (137, 18)], closed=False)) / 3) ** 2)
    t = shade(blur(h, 3), .85) ** 1.5 * m
    eye = catmull([(97, 85), (104, 78), (114, 80), (117, 86), (108, 90)]); em = inside(eye)
    nos = catmull([(56, 146), (62, 142), (66, 147), (60, 152)]); nm = inside(nos)
    t = np.where(em | nm, 0, t)
    r, bm, bt = turned(BASE); hb = blur(h, 4)
    bb = round_bend(r)
    def bend(x, y0):
        if y0 > 236: return bb(x, y0)
        yi, xi = int(min(max(y0, 0), H - 1)), int(min(max(x, 0), W - 1)); return .32 * (hb[yi, xi] - 12)
    tone = np.where(Y > 238, bt, t); mask = np.where(Y > 238, bm, m)
    ell = lambda y: [(C + r[y] * np.cos(a), y + .13 * r[y] * (np.sin(a) - .5)) for a in np.linspace(0, np.pi, 40)]
    side = lambda s: [(C + s * r[y], y) for y in range(240, 285, 2)]
    top = np.vstack([head, head[:1]]); top = top[(top[:, 1] < 239)]
    k = int(np.argmin(np.hypot(top[:, 0] - 174, top[:, 1] - 240))); top = np.roll(top, -k - 1, 0) if k < len(top) - 1 else top
    mouth = catmull([(52, 163), (64, 160), (76, 152)], closed=False)
    svg('cavalo', hatch(tone, mask, bend, wmax=3.3), [(path(top), 1.7), (path(eye, True), 1.3), (path(catmull([(92, 78), (102, 71), (116, 73)], closed=False)), 1.5), (path(nos, True), 1.1), (path(mouth), 1.4), (path(jaw), .9), (path(side(1)), 1.6), (path(side(-1)), 1.6), (path(ell(254)), 1.4), (path(ell(283)), 2)] + [(path(q), 1.1) for q in mane] + [('M105.5 83.5h3', 3)])
def book():
    top = lambda x: 92 - 24 * np.sin(np.pi * np.clip(abs(x - C) / 104, 0, 1) ** .62) + 10 * (abs(x - C) / 104)
    hgt = 132.; xs = np.linspace(16, 224, 105)
    T = np.vectorize(top)(X); v = (Y - T) / hgt; m = (abs(X - C) < 104) & (v > 0) & (v < 1)
    s = (X - C) / 104; t = np.where(s < 0, .42 + .5 * np.clip(-s * 1.6, 0, 1), .92 - .42 * np.clip((s - .25) * 1.3, 0, 1) - .55 * np.exp(-(s / .16) ** 2))
    t = np.where(s < 0, t - .3 * np.exp(-(s / .14) ** 2), t)
    # texto da pagina esquerda e tabuleiro na direita: areas sem luz
    for k in range(7): t = np.where((s > -.86) & (s < (-.2 if k % 3 != 2 else -.45)) & (abs(v - .18 - k * .105) < .018), 0, t)
    a, b = (s - .2) / .66, (v - .2) / .56; on = (a > 0) & (a < 1) & (b > 0) & (b < 1)
    t = np.where(on, np.where((np.floor(a * 6) + np.floor(b * 6)) % 2 == 0, 1, .12), t)
    at = lambda q: [(x, top(x) + q) for x in xs]
    st = [(path(at(0)), 1.7), (path(at(hgt)), 1.7)] + [(path(at(hgt + q)), .8) for q in (4, 8, 12)] + [(path(at(hgt + 17)), 2.2)]
    for x in (16, 224): st.append((path([(x, top(x)), (x, top(x) + hgt + 17)]), 1.7))
    st.append((path([(C, top(C)), (C, top(C) + hgt + 17)]), 1.6))
    st.append((path(catmull([(150, top(150) + hgt + 17), (152, 262), (148, 284)], closed=False)), 5))
    svg('livro', hatch(np.clip(t, 0, 1), m, lambda x, y0: top(x) - 80, gap=3.4, wmax=2.7), st)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); rook(); knight(); book()
    for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(os.path.join(OUT, f)))
