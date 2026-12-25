#!/usr/bin/env python3
"""Exercicios de torres com todos os peoes de um lado (3x2 e 4x3): 9 e 11 pecas, fora do alcance das tabelas publicas.

O resultado aqui e AVALIACAO DE MOTOR, nao tabela. So entra posicao em que nenhum lance fica em zona de duvida:
cada lance legal precisa ser claramente ganho, claramente empatado ou claramente perdido em duas profundidades.
Uso: gen_motor.py PASTA_DAS_TABELAS tema|exemplos      (requer: pip install chess, Stockfish no PATH ou em SF)
"""
import json, os, random, sys, time
from multiprocessing import Pool
import chess, chess.engine
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data')
SF = os.environ.get('SF', '/usr/games/stockfish')
TB = ':'.join(x for x in (sys.argv[1] if len(sys.argv) > 1 else '', os.environ.get('TB6', '')) if x)
W, BL = chess.WHITE, chess.BLACK
P, R, K, Q = chess.PAWN, chess.ROOK, chess.KING, chess.QUEEN
f, r, dist = chess.square_file, chess.square_rank, chess.square_distance
THEMES = {'torres-tres-dois': (3, 2), 'torres-quatro-tres': (4, 3)}
WIN, DRAW = 250, 70            # em centesimos de peao, do lado de quem joga
FAST, DEEP = 14, 24
E = None
def engine():
    global E
    if not E:
        E = chess.engine.SimpleEngine.popen_uci(SF)
        E.configure({'Threads': 1, 'Hash': 128, **({'SyzygyPath': TB} if TB else {})})
    return E
def cls(s):
    """1 ganho, 0 empate, -1 perdido, None duvida."""
    c = s.score(mate_score=100000)
    return 1 if c >= WIN else -1 if c <= -WIN else 0 if abs(c) <= DRAW else None
def judge(b, depth):
    """Todos os lances com nota; None se algum ficar em duvida."""
    out = []
    for x in engine().analyse(b, chess.engine.Limit(depth=depth, time=25), multipv=b.legal_moves.count()):
        v = cls(x['score'].relative)
        if v is None: return None
        out.append((x['pv'][0], v, [m.uci() for m in x['pv']]))
    return out if len(out) == b.legal_moves.count() else None
def near(rnd, s, d): return chess.square(min(7, max(0, f(s) + rnd.randint(-d, d))), min(7, max(0, r(s) + rnd.randint(-d, d))))
def draw(rnd, n, m):
    cols = [4, 5, 6, 7]
    wf = cols if n == 4 else rnd.choice(([4, 5, 6], [5, 6, 7]))
    bf = sorted(rnd.sample([5, 6, 7], m))
    l = [(P, W, chess.square(c, rnd.choice((1, 2, 2, 3, 3, 4, 4, 5)))) for c in wf] + [(P, BL, chess.square(c, rnd.choice((6, 6, 5, 5, 4, 3)))) for c in bf]
    l += [(K, W, near(rnd, l[rnd.randrange(n)][2], 2)), (K, BL, near(rnd, l[n + rnd.randrange(m)][2], 2)), (R, W, rnd.randrange(64)), (R, BL, rnd.randrange(64))]
    if len({q for _, _, q in l}) < len(l): return None
    b = chess.Board(None)
    for t, c, q in l: b.set_piece_at(q, chess.Piece(t, c))
    ws, bs = [q for t, c, q in l if t == P and c], [q for t, c, q in l if t == P and not c]
    # o rei defensor fica atras dos seus peoes; ninguem comeca com peao caindo
    if r(b.king(BL)) < 5 or r(b.king(W)) > 5 or any(f(x) == f(y) and r(x) > r(y) for x in ws for y in bs) or max(map(r, ws)) - min(map(r, ws)) > 3: return None
    b.turn = rnd.choice((W, BL, BL))
    if not b.is_valid() or b.is_check() or any(b.is_capture(x) for x in b.legal_moves): return None
    return b
def fen(b): return b.board_fen() + (' w' if b.turn else ' b') + ' - - 0 1'
def item(b):
    # peneira barata: posicao em duvida ou em que todo lance serve cai antes da analise cara
    v = cls(engine().analyse(b, chess.engine.Limit(depth=11))['score'].relative)
    if v is None or v == 1 and b.turn == BL or v == -1 and random.random() < .6: return None
    if v != -1:
        s = [cls(x['score'].relative) for x in engine().analyse(b, chess.engine.Limit(depth=8), multipv=b.legal_moves.count())]
        if s.count(None) > 3 or sum(x == v for x in s) > .6 * len(s): return None
    q = judge(b, FAST)
    if not q: return None
    v = max(x[1] for x in q); good = [x for x in q if x[1] == v]
    if v != -1 and (len(good) == len(q) or len(good) / len(q) > .55): return None
    if v == 1 and b.turn == BL: return None
    d = judge(b, DEEP)
    if not d or {x[0]: x[1] for x in d} != {x[0]: x[1] for x in q}: return None
    good = [x for x in d if x[1] == v]
    return {'f': fen(b), 'r': 'ved'[1 - v], 'ok': [x[0].uci() for x in good] if v != -1 else [], 'l': good[0][2][:1 if not v else 6], 'd': round(len(good) / len(d), 2), **({'b': {x[0].uci(): x[2][1:4 if x[1] == -1 else 2] for x in d if x[1] < v}} if v != -1 else {})}
def side(d): return 'e' if d['r'] == 'e' else 'b' if (d['r'] == 'v') == (' w ' in d['f']) else 'p'
def verdict(b):
    x = [engine().analyse(b, chess.engine.Limit(depth=n, time=12)) for n in (FAST + 2, DEEP + 2)]
    v = [cls(i['score'].relative) for i in x]
    return (v[0], [m.uci() for m in x[1]['pv']]) if v[0] is not None and v[0] == v[1] else None
def tidy(b, v): s = 'e' if not v[0] else 'b' if (v[0] == 1) == b.turn else 'p'; return {'f': fen(b), 'r': s, 'l': v[1][:1 if s == 'e' else 4]}
def pair(d, rnd, same):
    """Um detalhe muda de casa: o resultado muda (par) ou nao (igual)."""
    b = chess.Board(d['f']); v = verdict(b)
    if not v: return None
    c = [('vez', None, None)] + [(x.symbol() + chess.square_name(q) + chess.square_name(z), q, z) for q, x in b.piece_map().items() for z in chess.SquareSet(chess.BB_KING_ATTACKS[q]) if not b.piece_at(z) and not (x.piece_type == P and r(z) in (0, 7))]
    rnd.shuffle(c)
    for w, q, z in c[:14]:
        o = b.copy(stack=False)
        if w == 'vez': o.turn = not o.turn
        else: o.set_piece_at(z, o.remove_piece_at(q))
        if not o.is_valid() or o.is_check(): continue
        # triagem rasa: so vai fundo quem parece servir
        z0 = cls(engine().analyse(o, chess.engine.Limit(depth=12))['score'].relative)
        if z0 is None or (('e' if not z0 else 'b' if (z0 == 1) == o.turn else 'p') == tidy(b, v)['r']) != same: continue
        u = verdict(o)
        if u and (tidy(o, u)['r'] == tidy(b, v)['r']) == same: return {'a': tidy(b, v), 'b': tidy(o, u), 'w': w}
    return None
def work(a):
    tid, seed, end = a; rnd = random.Random(f'{tid}-{seed}'); out = []; n = 0
    while time.time() < end:
        b = draw(rnd, *THEMES[tid])
        if not b: continue
        n += 1; d = item(b)
        if d: out.append(d)
    E.quit(); return out, n
def paired(a):
    d, seed, same = a; return pair(d, random.Random(seed), same)
def load(name): p = os.path.join(ROOT, name); return json.load(open(p)) if os.path.exists(p) else {}
def save(name, d): json.dump(d, open(os.path.join(ROOT, name), 'w'), separators=(',', ':'))
if __name__ == '__main__':
    what = sys.argv[2]
    if what == 'exemplos':
        import re
        fens = [x for x in sorted(set(re.findall(r"'([1-8a-zA-Z/]+ [wb] - - 0 1)'", open(os.path.join(ROOT, 'finais-temas.ts')).read()))) if chess.popcount(chess.Board(x).occupied) > 7]
        out = {}
        for x in fens:
            v = verdict(chess.Board(x)); assert v, 'motor em duvida: ' + x
            out[x] = 'ved'[1 - v[0]]; print(x, out[x])
        json.dump(out, open(os.path.join(ROOT, 'finais-motor.json'), 'w'), indent=1); E.quit(); sys.exit()
    acc = os.path.join(os.environ['ACUMULA'], what + '.json')   # sorteios anteriores somam ate completar
    pool = json.load(open(acc)) if os.path.exists(acc) else []
    secs, N = int(os.environ.get('SEGUNDOS', 100)), 28; J = int(os.environ.get('JOBS', 4))
    if sys.argv[3:] == ['fechar']:
        want = {'v': 7, 'e': 14, 'd': 7}; l = []
        for k, n in want.items(): l += [d for d in pool if d['r'] == k][:n]
        assert len(l) == N, {k: sum(d['r'] == k for d in pool) for k in 'ved'}
        l.sort(key=lambda d: -d['d'])
        data = load('finais.json'); data[what] = l; save('finais.json', data)
        train = [d for i, d in enumerate(l) if i % 3 != 2]; random.Random(1).shuffle(train); prova = {d['f'] for i, d in enumerate(l) if i % 3 == 2}
        for name, same, n in (('finais-pares.json', False, 8), ('finais-iguais.json', True, 4)):
            got = []
            with Pool(J) as p:
                for x in p.imap(paired, [(d, i, same) for i, d in enumerate(train)]):
                    if x and x['b']['f'] not in prova: got.append(x)
                    if len(got) == n: break
            data = load(name); data[what] = got; save(name, data); print(name, len(got))
    else:
        s0 = len(pool) + int(time.time())
        with Pool(J) as p: res = p.map(work, [(what, s0 + i, time.time() + secs) for i in range(J)])
        seen = {d['f'] for d in pool}
        for o, _ in res: pool += [d for d in o if d['f'] not in seen]
        json.dump(pool, open(acc, 'w')); print(what, 'sorteadas', sum(n for _, n in res), 'aceitas', len(pool), {k: sum(d['r'] == k for d in pool) for k in 'ved'})
