#!/usr/bin/env python3
"""Gera src/data/finais.json: exercicios de finais com ate 6 pecas, com resultado exato (tabelas Syzygy do Lichess).

Cada posicao e sorteada dentro das regras do tema e classificada pela tabela; nenhuma vem de livro.
Uso: gen_finais.py PASTA_DAS_TABELAS [tema ... | exemplos | ligacoes | pares [tema ...] | iguais [tema ...]]   (requer: pip install chess)
Temas com 6 pecas: baixe os .rtbw de SEIS para outra pasta e passe em TB6=PASTA. A linha principal deles vem da
tabela publica do Lichess, uma consulta por vez: rode com JOBS=1.
"""
import json, os, random, sys, time, urllib.error, urllib.parse, urllib.request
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
    if os.environ.get('TB6'): TB.add_directory(os.environ['TB6'])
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
OF = {'win': 1, 'syzygy-win': 1, 'loss': -1, 'syzygy-loss': -1, 'draw': 0, 'cursed-win': 0, 'blessed-loss': 0}
WEB = {}
def web(b):
    """Posicao de 7 pecas: a tabela publica do Lichess, uma consulta por vez. A resposta ja traz todos os lances."""
    k = b.fen()
    if k not in WEB:
        for i in range(6):
            time.sleep(.1 if not i else 20 * i)
            try:
                with urllib.request.urlopen('https://tablebase.lichess.ovh/standard?fen=' + urllib.parse.quote(k.replace(' ', '_')), timeout=30) as x: WEB[k] = json.load(x)
                break
            except (urllib.error.URLError, TimeoutError):
                if i == 5: raise
    return WEB[k]
def wdl(b):
    """1 vitoria, 0 empate, -1 derrota de quem joga; a regra dos 50 lances vale."""
    if b.is_checkmate(): return -1
    if b.is_stalemate() or b.is_insufficient_material(): return 0
    if chess.popcount(b.occupied) > 6: return OF[web(b)['category']]
    try: v = probe(TB.probe_wdl, b)
    except chess.syzygy.MissingTableError:
        if chess.popcount(b.occupied) < 6: raise
        return OF[web(b)['category']]
    return 1 if v == 2 else -1 if v == -2 else 0
def dtz(b):
    return 0 if b.is_checkmate() else abs(probe(TB.probe_dtz, b))
def after(b, m):
    c = b.copy(stack=False); c.push(m); return c
def rate(b):
    if chess.popcount(b.occupied) > 6 and not b.is_game_over(): return [(chess.Move.from_uci(m['uci']), -OF[m['category']]) for m in web(b)['moves']]
    return [(m, -wdl(after(b, m))) for m in b.legal_moves]
API = {}
def online(b):
    """Melhor lance na tabela publica (so para 6 pecas, cuja distancia nao esta no disco)."""
    k = b.fen()
    if k not in API:
        for i in range(6):
            time.sleep(.25 if not i else 20 * i)
            try:
                with urllib.request.urlopen('https://tablebase.lichess.ovh/standard?fen=' + urllib.parse.quote(k.replace(' ', '_')), timeout=30) as x:
                    API[k] = json.load(x)['moves'][0]['uci']
                break
            except (urllib.error.URLError, TimeoutError):
                if i == 5: raise
    return chess.Move.from_uci(API[k])
def reply(b):
    """Um lance que mantem o resultado, sem consultar distancia: captura primeiro, depois peao."""
    l = rate(b); top = max(v for _, v in l)
    return min((m for m, v in l if v == top), key=lambda m: (not b.is_capture(m), b.piece_type_at(m.from_square) != P, m.uci()))
def best(b):
    if chess.popcount(b.occupied) > 5:
        return online(b), None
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
def T(mat, ok, movers='wb', mate=0, mix=(1, 1, 0), hard=.6, n=30, extra=None, all_free=False):
    return dict(all_free=all_free, mat=mat, ok=ok, movers=movers, mate=mate, mix=mix, hard=hard, n=n, extra=extra)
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
def triangulo(b):
    ps, q = sq(b, P, W), pawn(b, BL)
    a = [p for p in ps if f(p) == f(q) and r(p) == r(q) - 1]
    if len(a) != 1: return False
    o = [p for p in ps if p != a[0]][0]
    return abs(f(o) - f(a[0])) in (1, 2) and r(o) >= r(a[0]) and r(o) <= 5 and dist(wk(b), a[0]) <= 3 and dist(bk(b), o) <= 2
def perde_tempo(b, good):
    """Se fosse a vez do outro, ele perderia; e so lances de rei que nao avancam vencem."""
    c = b.copy(stack=False); c.turn = not c.turn
    return c.is_valid() and wdl(c) == -1 and all(b.piece_type_at(m.from_square) == K and r(m.to_square) <= r(m.from_square) for m in good)
def golpe(b):
    a, c = sq(b, P, W), sq(b, P, BL)
    return min(map(r, a)) >= 2 and max(map(r, a)) <= 5 and min(map(r, c)) >= 2 and max(map(r, c)) <= 6 and all(min(abs(f(x) - f(y)) for y in c) <= 1 for x in a) and all(r(y) > min(map(r, a)) for y in c) and dist(wk(b), bk(b)) >= 2
def sacrifica(b, good):
    """Todo lance que vence e de peao, e ao menos um entrega o peao."""
    return all(b.piece_type_at(m.from_square) == P for m in good) and any(not b.is_capture(m) and b.is_attacked_by(BL, m.to_square) for m in good)
def torre2(b):
    a, c = sq(b, P, W)
    return abs(f(a) - f(c)) == 1 and abs(r(a) - r(c)) <= 1 and 2 <= min(r(a), r(c)) and max(r(a), r(c)) <= 5 and dist(wk(b), a) <= 2 and dist(bk(b), a) <= 3 and r(bk(b)) >= max(r(a), r(c))
def opostos2(b):
    a, c = sq(b, P, W)
    return light(one(b, B, W)) != light(one(b, B, BL)) and f(a) != f(c) and 3 <= min(r(a), r(c)) and max(r(a), r(c)) <= 5 and dist(wk(b), a) <= 3 and dist(bk(b), a) <= 3 and r(bk(b)) >= max(r(a), r(c))
def torrecada(b):
    p, q = pawn(b), pawn(b, BL)
    return 3 <= r(p) <= 5 and 1 < r(q) <= 5 and abs(f(p) - f(q)) >= 1 and dist(wk(b), p) <= 2 and dist(bk(b), p) <= 4
def minimo(b):
    return dist(wk(b), bk(b)) >= 2 and not b.is_check()
def damapeca(b):
    """A dama esta atacada, ou os reis estao perto: e onde a vitoria escapa."""
    return b.turn == BL and not b.is_attacked_by(BL, one(b, Q, W)) and dist(one(b, Q, W), wk(b)) <= 3 or b.turn == W and b.is_attacked_by(BL, one(b, Q, W)) or b.is_check() or r(bk(b)) in (0, 7) and dist(wk(b), bk(b)) <= 3
def distoposicao(b):
    p = pawn(b); return 0 < f(p) < 7 and r(p) in (1, 2, 3) and dist(bk(b), p) >= 4 and dist(wk(b), bk(b)) >= 4 and dist(wk(b), p) <= 3 and r(bk(b)) > r(p)
def contorno(b):
    p, q = pawn(b), pawn(b, BL); return f(p) == f(q) and r(q) == r(p) + 1 and 1 <= r(p) <= 4 and abs(f(wk(b)) - f(bk(b))) <= 1 and 2 <= r(bk(b)) - r(wk(b)) <= 4 and max(dist(wk(b), p), dist(bk(b), q)) >= 3
def da_volta(b, good):
    """So vence o rei que sai da coluna: ir reto encontra a oposicao."""
    return all(b.piece_type_at(m.from_square) == K and f(m.to_square) != f(m.from_square) for m in good)
def so_rei(b, good):
    return all(b.piece_type_at(m.from_square) == K for m in good)
def lucenatorre(b):
    p = pawn(b); return f(p) in (0, 7) and r(p) == 6 and wk(b) == prom(p) and 2 <= abs(f(bk(b)) - f(p)) <= 6 and r(bk(b)) >= 4 and f(one(b, R, BL)) == (1 if f(p) == 0 else 6)
def vancura(b):
    p, t = pawn(b), one(b, R, W); return f(p) in (0, 7) and r(p) == 5 and f(t) == f(p) and r(t) == 7 and abs(f(bk(b)) - f(p)) >= 5 and r(bk(b)) >= 5 and dist(wk(b), p) >= 2
def cortefileira(b):
    p, t = pawn(b), one(b, R, W); return 0 < f(p) < 7 and r(p) in (2, 3, 4) and dist(wk(b), p) <= 1 and r(bk(b)) < r(t) <= r(p) and r(t) - r(bk(b)) <= 2 and abs(f(bk(b)) - f(p)) <= 4
def philidorruim(b):
    p = pawn(b); return 0 < f(p) < 7 and r(p) in (4, 5) and 2 <= dist(bk(b), prom(p)) <= 3 and r(bk(b)) >= 5 and dist(wk(b), p) <= 1 and r(wk(b)) >= r(p)
def damatorre(b):
    p, t = pawn(b, BL), one(b, R, BL)
    return 2 <= r(p) <= 6 and dist(bk(b), p) <= 1 and dist(t, p) <= 2 and dist(wk(b), bk(b)) >= 2
def fortaleza(b):
    """Quem defende esta junto, perto da borda, e quem ataca ja se aproximou."""
    k = bk(b); own = [q for t in (B, N) for q in sq(b, t, BL)]
    if b.pieces(P, W):
        p = pawn(b); return f(p) in (0, 5, 2, 7) and 3 <= r(p) <= 5 and r(k) >= 6 and abs(f(k) - f(p)) <= 1 and dist(wk(b), p) <= 2
    return all(dist(k, q) <= 2 for q in own) and (min(f(k), 7 - f(k)) <= 1 or min(r(k), 7 - r(k)) <= 1) and dist(wk(b), k) <= 4
def doisum(b):
    a, c = sorted(sq(b, P, W), key=f); q = pawn(b, BL)
    return f(a) != f(c) and abs(f(a) - f(c)) <= 2 and r(q) > min(r(a), r(c)) and dist(wk(b), a) <= 2 and dist(bk(b), q) <= 2 and r(bk(b)) >= 5 and not b.is_check()
def cavalos(b):
    p = pawn(b); return r(p) >= 4 and dist(wk(b), p) <= 2 and dist(bk(b), p) <= 3 and dist(one(b, N, BL), p) <= 4
def damas(b):
    p = pawn(b); return r(p) >= 4 and dist(wk(b), p) <= 4 and dist(bk(b), p) >= 2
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
    'triangulacao': T(['PPvp'], triangulo, 'w', mix=(1, .8, 0), hard=.35, extra=perde_tempo), 'golpe-peao': T(['PPvpp'], golpe, 'w', mix=(1, .8, .3), hard=.4, extra=sacrifica),
    'torre-dois-peoes': T(['RPPvr'], torre2, mix=(1, .8, 0), hard=.4), 'bispos-dois-peoes': T(['BPPvb'], opostos2, mix=(1, 1, 0), hard=.4),
    'torres-peao-cada': T(['RPvrp'], torrecada, 'w', mix=(1, 1, .3), hard=.35), 'dama-torre': T(['Qvrp'], damatorre, 'w', mix=(1, 1, 0), hard=.4),
    'dama-torre-escada': T(['QR', 'QQ'], true, 'w', mate=3),
    'material-minimo': T(['NN', 'N', 'B', 'BB', 'BN', 'R', 'Rvb', 'Rvn', 'Qvr'], minimo, 'w', mix=(1, 1, 0), hard=.97, all_free=True), 'dama-peca': T(['Qvb', 'Qvn'], damapeca, mix=(1, .35, .35), hard=.5),
    'oposicao-distante': T(['P'], distoposicao, mix=(1, 1, .3), hard=.4, extra=so_rei), 'contorno': T(['Pvp'], contorno, 'w', mix=(1, .8, .2), hard=.5, extra=da_volta),
    'lucena-torre': T(['RPvr'], lucenatorre, 'w', mix=(1, 1, 0), hard=.97, all_free=True), 'vancura': T(['RPvr'], vancura, 'b', mix=(0, 1, .6), hard=.6),
    'corte-fileira': T(['RPvr'], cortefileira, mix=(1, .7, .4), hard=.5), 'philidor-imperfeita': T(['RPvr'], philidorruim, 'b', mix=(0, 1, .7), hard=.4),
    'fortalezas': T(['Qvbb', 'Qvnn', 'Qvbn', 'RPvb'], fortaleza, 'bbw', mix=(.5, 1, .5), hard=.45),
    'torres-dois-um': T(['RPPvrp'], doisum, mix=(1, 1, .4), hard=.5),
    'cavalos': T(['NPvn'], cavalos, mix=(1, 1, .3), hard=.4), 'dama-passado': T(['QPvq'], damas, mix=(1, 1, .3), hard=.3),
}
# 7 pecas: sem tabela no disco, tudo vem da consulta publica. Rode com JOBS=1.
SEIS = ['KPPvKPP', 'KRPPvKR', 'KBPPvKB', 'KRPvKRP']
SYM = {'P': P, 'N': N, 'B': B, 'R': R, 'Q': Q}
def draw(rnd, mat):
    s, _, w = mat.partition('v')
    pcs = [(K, W), (K, BL)] + [(SYM[c], W) for c in s] + [(SYM[c.upper()], BL) for c in w]
    b = chess.Board(None)
    for (t, c), q in zip(pcs, rnd.sample(range(64), len(pcs))):
        if t == P and r(q) in (0, 7): return None
        b.set_piece_at(q, chess.Piece(t, c))
    return b
def near(rnd, s, d):
    return chess.square(min(7, max(0, f(s) + rnd.randint(-d, d))), min(7, max(0, r(s) + rnd.randint(-d, d))))
def put(l):
    if len({q for _, _, q in l}) < len(l) or any(t == P and r(q) in (0, 7) for t, _, q in l): return None
    b = chess.Board(None)
    for t, c, q in l: b.set_piece_at(q, chess.Piece(t, c))
    return b
def place_tri(rnd):
    """Sorteio dirigido: ao acaso, a estrutura quase nunca aparece."""
    a = chess.square(rnd.randrange(8), rnd.randint(1, 4)); q = a + 8
    o = chess.square(min(7, max(0, f(a) + rnd.choice((-2, -1, 1, 2)))), rnd.randint(r(a), 5))
    return put([(P, W, a), (P, BL, q), (P, W, o), (K, W, near(rnd, a, 3)), (K, BL, near(rnd, o, 2))])
def place_contorno(rnd):
    a = chess.square(rnd.randrange(8), rnd.randint(1, 4)); k = near(rnd, a, 4)
    return put([(P, W, a), (P, BL, a + 8), (K, W, k), (K, BL, chess.square(min(7, max(0, f(k) + rnd.randint(-1, 1))), min(7, r(k) + rnd.randint(2, 4))))])
def place_doisum(rnd):
    """Todos os peoes do mesmo lado do tabuleiro, em estrutura que aparece em partida."""
    a = rnd.choice((4, 5, 6)); c = min(7, a + rnd.choice((1, 1, 2)))
    if a == c: return None
    p, o = chess.square(a, rnd.randint(2, 5)), chess.square(c, rnd.randint(2, 5)); q = chess.square(rnd.choice((a, c, min(7, c + 1))), rnd.randint(4, 6))
    return put([(P, W, p), (P, W, o), (P, BL, q), (K, W, near(rnd, p, 2)), (K, BL, near(rnd, q, 2)), (R, W, rnd.randrange(64)), (R, BL, rnd.randrange(64))])
def rpr(rnd, files, rank, wrook=None, king=None):
    p = chess.square(rnd.choice(files), rank)
    return put([(P, W, p), (R, W, chess.square(f(p), wrook) if wrook else rnd.randrange(64)), (K, W, prom(p) if king else near(rnd, p, 3) if wrook else near(rnd, p, 1)), (K, BL, rnd.randrange(64)), (R, BL, chess.square(1 if f(p) == 0 else 6, rnd.randrange(8)) if king else rnd.randrange(64))])
def place_golpe(rnd):
    x = rnd.randrange(7)
    return put([(P, W, chess.square(x, rnd.randint(2, 5))), (P, W, chess.square(x + 1, rnd.randint(2, 5))), (P, BL, chess.square(x + rnd.randint(0, 1), rnd.randint(3, 6))), (P, BL, chess.square(min(7, max(0, x + rnd.randint(-1, 2))), rnd.randint(3, 6))), (K, W, rnd.randrange(64)), (K, BL, rnd.randrange(64))])
PLACE = {'torres-dois-um': place_doisum, 'triangulacao': place_tri, 'golpe-peao': place_golpe, 'contorno': place_contorno, 'lucena-torre': lambda x: rpr(x, (0, 7), 6, king=True), 'vancura': lambda x: rpr(x, (0, 7), 5, wrook=7), 'corte-fileira': lambda x: rpr(x, range(1, 7), x.choice((2, 3, 4))), 'philidor-imperfeita': lambda x: rpr(x, range(1, 7), x.choice((4, 5)))}
def mirror(b):
    return min(b.board_fen(), b.transform(chess.flip_horizontal).board_fen()) + str(b.turn)
def taken(tid):
    """Posicoes ja usadas em outros temas: um exercicio nao pode reaparecer com outro nome, nem na prova alheia."""
    out = set()
    for file in ('finais.json', 'finais-pares.json', 'finais-iguais.json'):
        for k, l in json.load(open(os.path.join(ROOT, file))).items():
            if k != tid:
                for d in l: out |= {mirror(chess.Board(x)) for x in ([d['f']] if 'f' in d else [d['a']['f'], d['b']['f']])}
    return out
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
    out, seen, tries = [], taken(tid), 0
    free = 0
    while any(want.values()) and tries < 4_000_000:
        tries += 1
        b = PLACE[tid](rnd) if tid in PLACE else draw(rnd, rnd.choice(t['mat']))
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
            if only and (len(t['movers']) == 1 and t['movers'] == 'b' or not t['all_free'] and free >= t['n'] * t['mix'][1] / tot / 2): continue
            if v != -1 and not only and (len(l) < 2 or len(good) / len(l) > t['hard']): continue
            if v == 1 and t['extra'] and not t['extra'](b, good): continue
            # peca pendurada resolve sozinha: nao ensina o tema
            if v == 1 and any(b.is_capture(m) for m in good) and tid not in ('golpe-peao', 'corrida', 'bloqueados', 'passado-distante', 'torre-peao', 'dama-peao'): continue
            if v == 0 and any(b.is_capture(m) and b.piece_type_at(m.to_square) != P for m in good): continue
            if v == 0 and any(b.is_capture(m) for m in good) and rnd.random() < .8: continue
            key = v; res = v; n = 0
            big = chess.popcount(b.occupied) > 5
            bad = {} if v == -1 else {m.uci(): ([] if after(b, m).is_game_over() else [reply(after(b, m)).uci()]) if big else line(after(b, m), 3 if x == -1 else 1) for m, x in l if x < v}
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

def side(b):
    """Resultado do ponto de vista das brancas: b ganham, e empate, p pretas ganham."""
    v = wdl(b); return 'e' if not v else 'b' if (v == 1) == b.turn else 'p'
def pairs(tid, n=8):
    """Duas posicoes que diferem em um detalhe e no resultado. Saem do treino, nunca da prova."""
    table()
    t = THEMES[tid]; rnd = random.Random('pares-' + tid)
    src = [d for i, d in enumerate(json.load(open(os.path.join(ROOT, 'finais.json')))[tid]) if i % 3 != 2]
    rnd.shuffle(src)
    prova = {d['f'] for i, d in enumerate(json.load(open(os.path.join(ROOT, 'finais.json')))[tid]) if i % 3 == 2}
    out, turns = [], 0
    for d in src * 2:
        if len(out) == n: break
        a = chess.Board(d['f'])
        if a.is_check() or any(o['a']['f'] == d['f'] for o in out): continue
        c = []
        o = a.copy(stack=False); o.turn = not o.turn
        if o.is_valid() and not o.is_check() and side(o) != side(a): c.append(('vez', o))
        for q, x in a.piece_map().items():
            for z in chess.SquareSet(chess.BB_KING_ATTACKS[q]):
                if a.piece_at(z) or x.piece_type == P and r(z) in (0, 7): continue
                o = a.copy(stack=False); o.remove_piece_at(q); o.set_piece_at(z, x)
                if o.is_valid() and not o.is_check() and t['ok'](o) and side(o) != side(a): c.append((x.symbol() + chess.square_name(q) + chess.square_name(z), o))
        c = [x for x in c if x[1].fen() not in prova and (x[0] != 'vez' or turns < n // 3)]
        if not c: continue
        w, o = rnd.choice(c); turns += w == 'vez'
        out.append({k: {'f': x.fen(), 'r': side(x), 'l': line(x, 4 if side(x) != 'e' else 1)} for k, x in (('a', a), ('b', o))} | {'w': w})
    return tid, out
def tidy(a, o, w):
    return {k: {'f': x.fen(), 'r': side(x), 'l': line(x, 4 if side(x) != 'e' else 1)} for k, x in (('a', a), ('b', o))} | {'w': w}
def moved(a, ok):
    for q, x in a.piece_map().items():
        for z in chess.SquareSet(chess.BB_KING_ATTACKS[q]):
            if a.piece_at(z) or x.piece_type == P and r(z) in (0, 7): continue
            o = a.copy(stack=False); o.remove_piece_at(q); o.set_piece_at(z, x)
            if o.is_valid() and ok(o): yield x.symbol() + chess.square_name(q) + chess.square_name(z), o
def pairs_mate(tid, n=8):
    """Mates: as pretas jogam numa posicao afogada e, com uma peca uma casa ao lado, levam mate ou perdem."""
    table()
    rnd = random.Random('pares-' + tid); out = []; tries = 0; free = [k for k in chess.SQUARES if f(k) in (0, 7) or r(k) in (0, 7)]
    while len(out) < n and tries < 4000000:
        tries += 1
        b = chess.Board(None); mat = rnd.choice(THEMES[tid]['mat'])
        l = [(K, BL)] + [(K, W)] + [(SYM[c], W) for c in mat]
        s = [rnd.choice(free)] + rnd.sample(chess.SQUARES, len(l) - 1)
        if len(set(s)) < len(s) or any(t == P and r(z) in (0, 7) for (t, _), z in zip(l, s)): continue
        for (t, c), z in zip(l, s): b.set_piece_at(z, chess.Piece(t, c))
        b.turn = BL
        if not b.is_valid() or not b.is_stalemate(): continue
        c = [x for x in moved(b, lambda o: True) if side(x[1]) == 'b']
        m = [x for x in c if x[1].is_checkmate()]
        if not c or (len(out) % 2 == 0 and not m): continue
        if any(o['a']['f'].split('/')[0] == b.fen().split('/')[0] for o in out): continue
        w, o = rnd.choice(m if len(out) % 2 == 0 else c)
        out.append(tidy(b, o, w))
    return tid, out
def same(tid, n=4):
    """Pares em que o detalhe muda e o resultado nao: tiram a pista de que as respostas sempre diferem."""
    table()
    t = THEMES[tid]; rnd = random.Random('iguais-' + tid)
    src = [d for i, d in enumerate(json.load(open(os.path.join(ROOT, 'finais.json')))[tid]) if i % 3 != 2]
    prova = {d['f'] for i, d in enumerate(json.load(open(os.path.join(ROOT, 'finais.json')))[tid]) if i % 3 == 2}
    rnd.shuffle(src); out = []; count = {}
    for d in src * 2:
        if len(out) == n: break
        a = chess.Board(d['f']); s0 = side(a)
        if a.is_check() or any(o['a']['f'] == d['f'] for o in out) or count.get(s0, 0) > n // 2: continue
        c = [x for x in moved(a, lambda o: not o.is_check() and (t['mate'] or tid == 'afogamento' or t['ok'](o)) and side(o) == s0) if x[1].fen() not in prova]
        if not c: continue
        w, o = rnd.choice(c); count[s0] = count.get(s0, 0) + 1
        out.append(tidy(a, o, w))
    return tid, out
def pairs_or_mate(tid):
    return pairs_mate(tid) if THEMES[tid]['mate'] or tid == 'afogamento' else pairs(tid)
LIGA = [('rei-cortado', 'lucena'), ('corte-fileira', 'lucena'), ('philidor-imperfeita', 'philidor'), ('oposicao-distante', 'oposicao'), ('contorno', 'casas-chave'), ('bloqueados', 'casas-chave'), ('triangulacao', 'casas-chave'), ('corrida', 'dama-peao'), ('casas-chave', 'oposicao'), ('dois-peoes', 'oposicao')]
def material(b):
    s = lambda c: ''.join(k * len(b.pieces(t, c)) for k, t in (('Q', Q), ('R', R), ('B', B), ('N', N), ('P', P)))
    return s(W) + ('v' + s(BL).lower() if s(BL) else '')
def flips(b):
    """A posicao e a mesma com as cores trocadas: o tema vale para os dois lados."""
    return (b, b.mirror())
def links():
    """Caminhos conferidos de um tema a outro: melhor jogo dos dois lados ate cair na posicao conhecida."""
    table()
    data = json.load(open(os.path.join(ROOT, 'finais.json'))); out = []
    prova = {mirror(chess.Board(d['f'])) for l in data.values() for i, d in enumerate(l) if i % 3 == 2}
    for a, z in LIGA:
        t = THEMES[z]; found = []
        for i, d in enumerate(data[a]):
            if i % 3 == 2 or (d['r'] == 'd'): continue
            b = chess.Board(d['f'])
            if chess.popcount(b.occupied) > 5: continue
            s0 = side(b); mv = []
            for _ in range(18):
                if b.is_game_over(): break
                m = best(b)[0]; mv.append(m.uci()); b.push(m)
                if any(material(x) in t['mat'] and t['ok'](x) for x in flips(b)) and not b.is_check():
                    if mirror(b) not in prova and side(b) == s0 and len(mv) >= 3: found.append((len(mv), d['f'], mv, b.board_fen() + (' w' if b.turn else ' b') + ' - - 0 1', s0))
                    break
        # a tabela procura o caminho curto, que nem sempre passa pela posicao conhecida: tenta outros que mantem o resultado
        rnd = random.Random(a + z); end = time.time() + 14
        while len(found) < 3 and time.time() < end:
            d = rnd.choice([d for i, d in enumerate(data[a]) if i % 3 != 2 and d['r'] != 'd'])
            b = chess.Board(d['f']); mv = []
            if chess.popcount(b.occupied) > 5: break
            s0 = side(b)
            for _ in range(13):
                l = rate(b)
                if not l: break
                top = max(v for _, v in l); c = [m for m, v in l if v == top]
                go = [m for m in c if b.piece_type_at(m.from_square) == P and m.promotion in (None, Q)]
                m = rnd.choice(go if go and rnd.random() < .6 else c); mv.append(m.uci()); b.push(m)
                if any(material(x) in t['mat'] and t['ok'](x) for x in flips(b)) and not b.is_check():
                    if mirror(b) not in prova and len(mv) >= 3: found.append((len(mv), d['f'], mv, b.board_fen() + (' w' if b.turn else ' b') + ' - - 0 1', s0))
                    break
        found.sort(key=lambda x: abs(x[0] - 5))
        print(a, z, len(found), found[:1])
        if found: out.append({'de': a, 'para': z, 'f': found[0][1], 'l': found[0][2], 'fim': found[0][3], 'r': found[0][4]})
    json.dump(out, open(os.path.join(ROOT, 'finais-ligacoes.json'), 'w'), separators=(',', ':'))
def examples():
    """Resultado de cada posicao escrita a mao em finais-temas.ts, para o teste comparar com o texto."""
    import re
    table()
    ts = open(os.path.join(ROOT, 'finais-temas.ts')).read()
    fens = sorted(set(re.findall(r"'([1-8a-zA-Z/]+ [wb] - - 0 1)'", ts)))
    out = {x: 'ved'[1 - wdl(chess.Board(x))] for x in fens if chess.popcount(chess.Board(x).occupied) <= 7}  # acima de 7, ver gen_motor.py
    assert all(chess.Board(x).is_valid() for x in fens)
    json.dump(out, open(os.path.join(ROOT, 'finais-tabela.json'), 'w'), indent=1)
    print(len(out), 'posicoes conferidas')

if __name__ == '__main__':
    if sys.argv[2:] == ['exemplos']:
        examples(); sys.exit()
    if sys.argv[2:] == ['ligacoes']:
        links(); sys.exit()
    if sys.argv[2:3] in (['pares'], ['iguais']):
        eq = sys.argv[2] == 'iguais'
        path = os.path.join(ROOT, 'finais-iguais.json' if eq else 'finais-pares.json')
        ids = sys.argv[3:] or list(THEMES)
        data = json.load(open(path)) if os.path.exists(path) else {}
        with Pool(int(os.environ.get('JOBS', 4))) as p:
            for tid, out in p.imap_unordered(same if eq else pairs_or_mate, ids):
                data = json.load(open(path)) if os.path.exists(path) else {}
                data[tid] = out; print(tid, len(out), [o['w'] for o in out], flush=True)
                json.dump({k: data[k] for k in THEMES if k in data}, open(path, 'w'), separators=(',', ':'))
        sys.exit()
    path = os.path.join(ROOT, 'finais.json')
    ids = sys.argv[2:] or list(THEMES)
    data = json.load(open(path)) if os.path.exists(path) else {}
    with Pool(int(os.environ.get('JOBS', 4))) as p:
        for tid, out, tries, left in p.imap_unordered(drills, ids):
            # outra execucao pode ter gravado temas enquanto esta rodava
            data = json.load(open(path)) if os.path.exists(path) else {}
            data[tid] = out
            print(tid, len(out), 'tentativas', tries, 'faltou', left, flush=True)
            json.dump({k: data[k] for k in THEMES if k in data}, open(path, 'w'), separators=(',', ':'))
