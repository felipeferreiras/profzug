#!/usr/bin/env python3
"""Confere no Stockfish se cada puzzle do banco tem um so primeiro lance bom.

Escreve src/data/banco-extra.json: {"alt": {id: [lances que tambem servem]}, "fora": [ids em que a solucao nao e o melhor caminho]}
Uso: conferir_unicos.py STOCKFISH [nos por posicao]   (requer: pip install chess)
"""
import json, os, sys
from multiprocessing import Pool
import chess, chess.engine
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data')
NODES = int(sys.argv[2]) if len(sys.argv) > 2 else 250000
E = None
def win(s):
    """chance de vitoria de 0 a 100, na mesma curva do app"""
    if s.is_mate(): return 100 if s.mate() > 0 else 0
    return 50 + 50 * (2 / (1 + 2.718281828 ** (-0.00368208 * s.score())) - 1)
def run(b, n, **k):
    return [(x['pv'][0].uci(), win(x['score'].pov(b.turn)), x['score'].pov(b.turn)) for x in E.analyse(b, chess.engine.Limit(nodes=n), multipv=3, **k) if x.get('pv')]
def one(p):
    global E
    if E is None:
        E = chess.engine.SimpleEngine.popen_uci(sys.argv[1]); E.configure({'Hash': 32})
    b = chess.Board(p[1]); want = p[2].split()[0]
    def view(n):
        l = run(b, n); mine = next((w for m, w, _ in l if m == want), None)
        if mine is None:
            x = E.analyse(b, chess.engine.Limit(nodes=n), root_moves=[chess.Move.from_uci(want)]); mine = win(x['score'].pov(b.turn))
        return l, mine
    l, mine = view(NODES)
    odd = lambda: l[0][1] - mine > 8 or any(m != want and mine - w < 8 for m, w, _ in l)
    # so o que parece duvidoso ganha uma busca longa
    if odd(): l, mine = view(NODES * 12)
    alt = [m for m, w, _ in l if m != want and mine - w < 5]
    return p[0], alt, l[0][1] - mine > 10
if __name__ == '__main__':
    data = json.load(open(os.path.join(ROOT, 'banco.json')))['p']
    alt, out = {}, []
    with Pool(3) as q:
        for i, (k, a, bad) in enumerate(q.imap_unordered(one, data, 8)):
            if a: alt[k] = a
            if bad: out.append(k)
            if i % 200 == 199: print(i + 1, len(alt), len(out), flush=True)
    json.dump({'alt': dict(sorted(alt.items())), 'fora': sorted(out)}, open(os.path.join(ROOT, 'banco-extra.json'), 'w'), separators=(',', ':'))
    print('fim', len(data), 'puzzles', len(alt), 'com outro lance bom', len(out), 'fora')
