#!/usr/bin/env python3
"""Gera src/data/finais.json: exercicios de finais com ate 5 pecas, com resultado exato (tabelas Syzygy do Lichess).

Cada posicao e sorteada dentro das regras do tema e classificada pela tabela; nenhuma vem de livro.
Uso: gen_finais.py PASTA_DAS_TABELAS [tema ... | exemplos]   (requer: pip install chess)
"""
import json, os, random, sys, urllib.error, urllib.request
from multiprocessing import Pool
import chess, chess.syzygy

DIR = sys.argv[1]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data')
URL = 'https://tablebase.lichess.ovh/tables/standard/3-4-5-%s/%s'
P, N, B, R, Q, K = range(1, 7)
W, BL = chess.WHITE, chess.BLACK
f, r = chess.square_file, chess.square_rank
dist = chess.square_distance

TB = None
def fetch(name):
    done = False
    for ext, d in (('rtbw', 'wdl'), ('rtbz', 'dtz')):
        path = os.path.join(DIR, f'{name}.{ext}')
        if not os.path.exists(path):
            tmp = path + f'.{os.getpid()}'
            urllib.request.urlretrieve(URL % (d, f'{name}.{ext}'), tmp)
            os.replace(tmp, path)
        done = True
    return done
def table():
    global TB
    TB = chess.syzygy.Tablebase()
    TB.add_directory(DIR)
def probe(fn, b):
    while True:
        try:
            return fn(b)
        except chess.syzygy.MissingTableError as e:
            name = str(e).split()[-1].strip("'\"")
            ok = False
            for n in dict.fromkeys((name, 'v'.join(reversed(name.split('v'))))):
                try:
                    ok = fetch(n) or ok
                except urllib.error.HTTPError:
                    continue
            if not ok:
                raise
            TB.add_directory(DIR)
def wdl(b):
    """1 vitoria, 0 empate, -1 derrota de quem joga; a regra dos 50 lances vale."""
    if b.is_checkmate(): return -1
    if b.is_stalemate() or b.is_insufficient_material(): return 0
    v = probe(TB.probe_wdl, b)
    return 1 if v == 2 else -1 if v == -2 else 0
def dtz(b):
    return 0 if b.is_checkmate() else abs(probe(TB.probe_dtz, b))
def after(b, m):
    c = b.copy(stack=False); c.push(m); return c
def rate(b):
    return [(m, -wdl(after(b, m))) for m in b.legal_moves]
def best(b):
    l = rate(b)
    top = max(v for _, v in l)
    c = [m for m, v in l if v == top]
    q = lambda m: 0 if m.promotion in (None, Q) else 1
    if top == 1:
        return min(c, key=lambda m: (q(m), dtz(after(b, m)) if not b.is_zeroing(m) else 0, m.uci())), top
    if top == -1:
        return max(c, key=lambda m: (-q(m), dtz(after(b, m)), m.uci())), top
    # empate: captura ou lance que resolve logo, se houver
    return min(c, key=lambda m: (q(m), not b.is_capture(m), m.uci())), top
def line(b, n):
    b = b.copy(stack=False); out = []
    while len(out) < n and not b.is_game_over():
        m, _ = best(b); out.append(m.uci()); b.push(m)
    return out

# ---------- temas ----------
def sq(b, t, c): return list(b.pieces(t, c))
def one(b, t, c): return next(iter(b.pieces(t, c)))
wk = lambda b: b.king(W)
bk = lambda b: b.king(BL)
prom = lambda s, c=W: chess.square(f(s), 7 if c else 0)
light = lambda s: (f(s) + r(s)) % 2
def T(mat, ok, movers='wb', mate=0, mix=(1, 1, 0), hard=.6, n=30, extra=None):
    return dict(mat=mat, ok=ok, movers=movers, mate=mate, mix=mix, hard=hard, n=n, extra=extra)
def pawn(b, c=W): return one(b, P, c)
def quadrado(b):
    p = pawn(b); return dist(wk(b), p) >= 4 and dist(wk(b), prom(p)) >= 4 and 2 <= r(p) <= 5 and dist(bk(b), prom(p)) >= 2
def oposicao(b):
    p = pawn(b); return 0 < f(p) < 7 and r(p) in (4, 5) and dist(wk(b), p) <= 2 and dist(bk(b), p) <= 3 and r(bk(b)) >= r(p)
def chave(b):
    p = pawn(b); return 0 < f(p) < 7 and r(p) in (1, 2, 3) and dist(wk(b), p) <= 3 and dist(bk(b), p) <= 4 and r(bk(b)) > r(p) and r(wk(b)) >= r(p) - 1
def ptorre(b):
    p = pawn(b); return f(p) in (0, 7) and r(p) >= 3 and dist(wk(b), p) <= 3 and dist(bk(b), prom(p)) <= 4
def torrepeao(b):
    p = pawn(b, BL); return r(p) in (1, 2, 3) and dist(bk(b), p) <= 1 and dist(wk(b), p) >= 2
def pecapeao(b):
    p = pawn(b, BL); return r(p) in (1, 2, 3) and dist(bk(b), p) <= 2 and dist(wk(b), p) >= 3
def lucena(b):
    p = pawn(b); return r(p) == 6 and wk(b) == prom(p) and abs(f(bk(b)) - f(p)) >= 2 and r(one(b, R, BL)) <= 3
def philidor(b):
    p = pawn(b); return 0 < f(p) < 7 and r(p) in (3, 4, 5) and dist(bk(b), prom(p)) <= 1 and dist(wk(b), p) <= 1 and r(wk(b)) >= r(p) and r(one(b, R, BL)) <= 5
def damapeao(b):
    p = pawn(b, BL); return r(p) == 1 and dist(bk(b), p) <= 1 and dist(wk(b), p) >= 3 and dist(one(b, Q, W), p) >= 2
def bispoerrado(b):
    p = pawn(b); return f(p) in (0, 7) and r(p) >= 2 and dist(bk(b), prom(p)) <= 4 and light(one(b, B, W)) != light(prom(p)) and dist(wk(b), p) <= 4
def opostos(b):
    p = pawn(b); return light(one(b, B, W)) != light(one(b, B, BL)) and r(p) >= 3 and dist(wk(b), p) <= 2 and 0 < f(p) < 7
def mesmacor(b):
    p = pawn(b); return light(one(b, B, W)) == light(one(b, B, BL)) and r(p) >= 4 and dist(wk(b), p) <= 2 and 0 < f(p) < 7
def distante(b):
    ps, q = sq(b, P, W), pawn(b, BL)
    a = [p for p in ps if f(p) == f(q) and r(p) < r(q)]
    if len(a) != 1: return False
    o = [p for p in ps if p != a[0]][0]
    return abs(f(o) - f(q)) >= 3 and r(q) - r(a[0]) <= 2 and 1 <= r(o) <= 4 and dist(wk(b), a[0]) <= 4 and dist(bk(b), q) <= 4
def bloqueados(b):
    p, q = pawn(b), pawn(b, BL); return f(p) == f(q) and r(q) == r(p) + 1 and 2 <= r(p) <= 4 and dist(wk(b), p) <= 3 and dist(bk(b), q) <= 3
def doispeoes(b):
    a, c = sq(b, P, W); return abs(f(a) - f(c)) in (0, 2, 3) and max(r(a), r(c)) <= 5 and dist(bk(b), a) <= 3 and dist(wk(b), a) <= 4
def cortado(b):
    p, t = pawn(b), one(b, R, W); k = bk(b)
    return 0 < f(p) < 7 and 2 <= r(p) <= 4 and dist(wk(b), p) <= 1 and f(k) != f(p) and min(f(p), f(k)) < f(t) < max(f(p), f(k)) and r(k) >= r(p) and r(one(b, R, BL)) in (0, 7)
def corrida(b):
    p, q = pawn(b), pawn(b, BL); return abs(f(p) - f(q)) >= 2 and r(p) >= 2 and r(q) <= 5 and dist(wk(b), bk(b)) >= 3
def torrefrente(b):
    p, t = pawn(b), one(b, R, W); return f(p) in (0, 7) and r(p) in (5, 6) and f(t) == f(p) and r(t) == 7 and dist(wk(b), p) >= 2 and r(bk(b)) >= 4
def torrepeca(b):
    return dist(wk(b), bk(b)) <= 3 and (f(bk(b)) in (0, 7) or r(bk(b)) in (0, 7))
def ligados(b):
    a, c = sq(b, P, BL); return abs(f(a) - f(c)) == 1 and abs(r(a) - r(c)) <= 1 and max(r(a), r(c)) <= 4 and dist(bk(b), a) <= 3 and dist(wk(b), a) >= 2
def ligadosw(b):
    a, c = sq(b, P, W); return abs(f(a) - f(c)) == 1 and abs(r(a) - r(c)) <= 1 and min(r(a), r(c)) >= 3 and dist(wk(b), a) <= 3 and dist(bk(b), a) >= 2
def cores(b):
    a, c = sq(b, B, W); return light(a) != light(c)
def canto(b):
    k = bk(b); return dist(wk(b), k) <= 3 and (f(k) in (0, 7) or r(k) in (0, 7)) and min(f(k), 7 - f(k)) + min(r(k), 7 - r(k)) <= 2
def afoga(b):
    return any(after(b, m).is_stalemate() for m in b.legal_moves)
true = lambda b: True

THEMES = {
    'dama': T(['Q'], true, 'w', mate=3), 'torre': T(['R'], true, 'w', mate=3), 'duas-torres': T(['RR'], true, 'w', mate=3),
    'afogamento': T(['Q', 'QP'], afoga, 'w', mix=(1, 0, 0), hard=.97),
    'quadrado': T(['P'], quadrado, mix=(1, 1, 1), hard=.7), 'oposicao': T(['P'], oposicao, mix=(1, 1, 0)), 'peao-torre': T(['P'], ptorre, mix=(1, 1, .4)),
    'casas-chave': T(['P'], chave, mix=(1, 1, .3), hard=.6), 'torre-peao': T(['Rvp'], torrepeao, mix=(1, 1, .4)), 'peca-peao': T(['Nvp', 'Bvp'], pecapeao, 'w', mix=(0, 1, .4), hard=.5),
    'lucena': T(['RPvr'], lucena, 'w', mix=(1, .4, 0), hard=.5), 'philidor': T(['RPvr'], philidor, 'b', mix=(0, 1, .5), hard=.4), 'dama-peao': T(['Qvp'], damapeao, 'w', mix=(1, .5, 0), hard=.5),
    'bispo-errado': T(['BP'], bispoerrado, mix=(1, 1, .3)), 'bispos-opostos': T(['BPvb'], opostos, 'b', mix=(0, 1, .4), hard=.4), 'passado-distante': T(['PPvp'], distante, 'w', mix=(1, .5, 0), hard=.5),
    'bloqueados': T(['Pvp'], bloqueados, mix=(1, 1, .4), hard=.5), 'dois-peoes': T(['PP'], doispeoes, 'w', mix=(1, .5, 0), hard=.5), 'rei-cortado': T(['RPvr'], cortado, mix=(1, 1, .3), hard=.45), 'dois-bispos': T(['BB'], cores, 'w', mate=3),
    'corrida': T(['Pvp'], corrida, 'w', mix=(1, 1, .3), hard=.4), 'torre-frente': T(['RPvr'], torrefrente, mix=(.6, 1, .3), hard=.5), 'bispos-iguais': T(['BPvb'], mesmacor, mix=(1, 1, .3), hard=.4),
    'torre-peca': T(['Rvb', 'Rvn'], torrepeca, 'b', mix=(0, 1, .4), hard=.5), 'bispo-cavalo': T(['BN'], canto, 'w', mate=3), 'peoes-torre': T(['PPvr'], ligadosw, mix=(1, 1, .4), hard=.45),
}
SYM = {'P': P, 'N': N, 'B': B, 'R': R, 'Q': Q}
def draw(rnd, mat):
    s, _, w = mat.partition('v')
    pcs = [(K, W), (K, BL)] + [(SYM[c], W) for c in s] + [(SYM[c.upper()], BL) for c in w]
    b = chess.Board(None)
    for (t, c), q in zip(pcs, rnd.sample(range(64), len(pcs))):
        if t == P and r(q) in (0, 7): return None
        b.set_piece_at(q, chess.Piece(t, c))
    return b
def lost_in(b, n):
    """Quem joga leva mate em ate n lances, faca o que fizer."""
    if b.is_checkmate(): return True
    if n < 1 or b.is_stalemate(): return False
    # a distancia da tabela nunca passa da distancia ate o mate (mais um de arredondamento): poda segura
    if wdl(b) != -1 or dtz(b) > 2 * n + 1: return False
    return all(mate_in(after(b, m), n) for m in b.legal_moves)
def mate_in(b, n):
    return n > 0 and any(lost_in(after(b, m), n - 1) for m in b.legal_moves)
def mate_line(b, n):
    out = []
    while n:
        m = next(m for m in b.legal_moves if lost_in(after(b, m), n - 1))
        out.append(m.uci()); b = after(b, m); n -= 1
        if n:
            m = max(b.legal_moves, key=lambda m: next(k for k in range(1, n + 1) if mate_in(after(b, m), k)))
            out.append(m.uci()); b = after(b, m)
            n = next(k for k in range(1, n + 1) if mate_in(b, k))
    return out
def drills(tid):
    table()
    t = THEMES[tid]; rnd = random.Random('finais-' + tid)
    tot = sum(t['mix'])
    want = {1: 0, 0: 0, -1: 0}
    if t['mate']:
        want = {k: t['n'] // t['mate'] for k in range(1, t['mate'] + 1)}
    else:
        for v, m in zip((1, 0, -1), t['mix']): want[v] = round(t['n'] * m / tot)
    out, seen, tries = [], set(), 0
    free = 0
    while any(want.values()) and tries < 4_000_000:
        tries += 1
        b = draw(rnd, rnd.choice(t['mat']))
        if not b: continue
        b.turn = W if rnd.choice(t['movers']) == 'w' else BL
        if not t['ok'](b) or not b.is_valid() or b.is_check() and rnd.random() < .7: continue
        if t['mate']:
            # a tabela conta ate a captura e arredonda: serve de peneira; o mate sai por busca completa
            d = dtz(b) if tid != 'duas-torres' else 0
            near = [k for k in range(1, t['mate'] + 1) if (not d or abs(2 * k - 1 - d) <= 1) and want.get(k)]
            if not near or wdl(b) != 1: continue
            n = next((k for k in near if mate_in(b, k)), 0)
            if n > 1 and mate_in(b, n - 1): continue
            if not want.get(n): continue
            l = [(m, wdl(after(b, m)), after(b, m)) for m in b.legal_moves]
            good = [m for m, v, c in l if v == -1 and lost_in(c, n - 1)]
            if not good or len(good) > 3: continue
            key = n; res = 1; bad = {m.uci(): line(c, 1) for m, v, c in l if v != -1}
        else:
            v = wdl(b)
            if not want[v]: continue
            l = rate(b)
            good = [m for m, x in l if x == v]
            # empate em que nenhum lance perde: so vale a pergunta "ganha ou empata?"
            only = v == 0 and len(good) == len(l)
            if only and (len(t['movers']) == 1 and t['movers'] == 'b' or free >= t['n'] * t['mix'][1] / tot / 2): continue
            if v != -1 and not only and (len(l) < 2 or len(good) / len(l) > t['hard']): continue
            # peca pendurada resolve sozinha: nao ensina o tema
            if v == 1 and any(b.is_capture(m) for m in good) and tid not in ('corrida', 'bloqueados', 'passado-distante', 'torre-peao', 'dama-peao'): continue
            if v == 0 and any(b.is_capture(m) and b.piece_type_at(m.to_square) != P for m in good): continue
            if v == 0 and any(b.is_capture(m) for m in good) and rnd.random() < .8: continue
            key = v; res = v; n = 0
            bad = {} if v == -1 else {m.uci(): line(after(b, m), 3 if x == -1 else 1) for m, x in l if x < v}
        fen = b.fen()
        mir = min(b.board_fen(), b.transform(chess.flip_horizontal).board_fen()) + str(b.turn)
        if mir in seen: continue
        seen.add(mir); want[key] -= 1
        if not n and only: free += 1; good = []
        o = {'f': b.board_fen() + (' w' if b.turn else ' b') + ' - - 0 1', 'r': 'ved'[1 - res], 'ok': [m.uci() for m in good] if res != -1 else [], 'l': mate_line(b, n) if n else line(b, 1 if res == 0 else 6), 'd': round(len(good) / max(1, b.legal_moves.count()), 2)}
        if n: o['n'] = n
        if bad: o['b'] = bad
        out.append(o)
    out.sort(key=lambda o: (o.get('n', 0), -o['d']))
    return tid, out, tries, {k: v for k, v in want.items() if v}

def examples():
    """Resultado de cada posicao escrita a mao em finais-temas.ts, para o teste comparar com o texto."""
    import re
    table()
    ts = open(os.path.join(ROOT, 'finais-temas.ts')).read()
    fens = sorted(set(re.findall(r"'([1-8a-zA-Z/]+ [wb] - - 0 1)'", ts)))
    out = {x: 'ved'[1 - wdl(chess.Board(x))] for x in fens if chess.Board(x).is_valid()}
    assert len(out) == len(fens)
    json.dump(out, open(os.path.join(ROOT, 'finais-tabela.json'), 'w'), indent=1)
    print(len(out), 'posicoes conferidas')

if __name__ == '__main__':
    if sys.argv[2:] == ['exemplos']:
        examples(); sys.exit()
    path = os.path.join(ROOT, 'finais.json')
    ids = sys.argv[2:] or list(THEMES)
    data = json.load(open(path)) if os.path.exists(path) else {}
    with Pool(4) as p:
        for tid, out, tries, left in p.imap_unordered(drills, ids):
            data[tid] = out
            print(tid, len(out), 'tentativas', tries, 'faltou', left, flush=True)
            json.dump({k: data[k] for k in THEMES if k in data}, open(path, 'w'), separators=(',', ':'))
