"""Gera src/data/armadilhas.json: posições em que um golpe tentador falha, com todos os lances aceitáveis.

Fonte: os sacrifícios que não funcionam de src/data/posicoes.json (partidas públicas do Lichess, CC0).
Uso: python tools/gen_armadilhas.py [stockfish]
"""
import json, math, sys
from concurrent.futures import ThreadPoolExecutor
import chess, chess.engine

SF = sys.argv[1] if len(sys.argv) > 1 else 'stockfish'
NODES, KEEP, DROP = 2_500_000, 5, 15  # nós por posição; perda aceita e perda mínima da armadilha, em pontos de chance de vitória

def wp(score):
    if score.is_mate(): return 100 if score.mate() > 0 else 0
    return 50 + 50 * (2 / (1 + math.exp(-0.00368208 * score.score())) - 1)

def look(chunk):
    out = []
    with chess.engine.SimpleEngine.popen_uci(SF) as e:
        e.configure({'Threads': 1, 'Hash': 64})
        for x in chunk:
            b = chess.Board(x['fen'])
            r = e.analyse(b, chess.engine.Limit(nodes=NODES), multipv=min(8, b.legal_moves.count()))
            top = [(i['pv'][0].uci(), wp(i['score'].pov(b.turn))) for i in r]
            best = top[0][1]
            ok = [u for u, v in top if best - v <= KEEP]
            # muitos lances servem: a posição não cobra nada além de evitar o golpe, e isso basta; empate técnico entre todos os 8 fica de fora
            trap = x['uci']
            t = chess.Board(x['fen']); t.push_uci(trap)
            if t.is_game_over(): continue
            q = e.analyse(t, chess.engine.Limit(nodes=NODES // 2))
            loss = best - wp(q['score'].pov(b.turn))
            if trap in ok or loss < DROP or len(ok) == 8: continue
            out.append({'f': x['fen'], 't': trap, 'ok': ok, 'l': [m.uci() for m in q['pv'][:5]], 'b': [m.uci() for m in r[0]['pv'][:3]]})
    return out

src = [x for x in json.load(open('src/data/posicoes.json')) if x['k'] == 'falso']
with ThreadPoolExecutor(3) as ex: res = [y for c in ex.map(look, [src[i::12] for i in range(12)]) for y in c]
res.sort(key=lambda x: x['f'])
json.dump(res, open('src/data/armadilhas.json', 'w'), separators=(',', ':'))
print(len(src), 'candidatas,', len(res), 'boas')
