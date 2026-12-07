#!/usr/bin/env python3
"""Confere finais (avaliação compatível com o objetivo) e lições (lances aceitos x motor)."""
import json, chess, chess.engine
eng = chess.engine.SimpleEngine.popen_uci("/usr/games/stockfish"); eng.configure({"Threads": 4, "Hash": 256})
L = chess.engine.Limit(depth=22, time=1.5)
for e in json.load(open("src/data/endgames.json")):
    b = chess.Board(e["fen"])
    if not b.is_valid(): print("INVALIDO", e["id"], b.status()); continue
    i = eng.analyse(b, L); s = i["score"].pov(chess.WHITE if e["side"] == "w" else chess.BLACK)
    print(e["id"], e["goal"], s, b.san(i["pv"][0]))
for l in json.load(open("src/data/lessons.json")):
    for k, st in enumerate(l["steps"]):
        b = chess.Board(st["fen"])
        if not b.is_valid(): print("INVALIDO", l["id"], k); continue
        infos = eng.analyse(b, L, multipv=5)
        top = [(b.san(x["pv"][0]), x["score"].pov(b.turn).score(mate_score=10000)) for x in infos]
        bad = []
        for a in st["accept"]:
            m = b.parse_san(a)
            sc = eng.analyse(b, L, root_moves=[m])["score"].pov(b.turn).score(mate_score=10000)
            if sc < top[0][1] - 60: bad.append((a, sc))
        print(l["id"], k, "top:", top, "ruins:", bad)
eng.quit()
