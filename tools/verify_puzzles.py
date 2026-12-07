#!/usr/bin/env python3
"""Verifica puzzles com Stockfish nativo: legalidade, solução única e linha forçada.
Uso: python3 tools/verify_puzzles.py tools/puzzles_src.json src/data/puzzles.json"""
import json, sys, chess, chess.engine

SF = "/usr/games/stockfish"
DEPTH = 18
LIM = chess.engine.Limit(depth=DEPTH, time=1.5)

def score(info, pov):
    s = info["score"].pov(pov)
    if s.is_mate():
        m = s.mate()
        return (100000 - abs(m)) * (1 if m > 0 else -1), m
    return s.score(), None

def main(src, dst):
    cands = json.load(open(src))
    eng = chess.engine.SimpleEngine.popen_uci(SF)
    eng.configure({"Threads": 4, "Hash": 256})
    out, rejected = [], []
    for c in cands:
        b = chess.Board(c["fen"])
        if not b.is_valid():
            rejected.append((c["id"], "posição inválida")); continue
        solver = b.turn
        line, ok, reason = [], True, ""
        start = eng.analyse(b, LIM)
        s0, _ = score(start, solver)
        for k in range(c.get("n", 2)):
            infos = [i for i in eng.analyse(b, LIM, multipv=3) if i.get("pv")]
            if not infos:
                ok, reason = False, "sem lances"; break
            best = infos[0]; bs, bm = score(best, solver)
            mv = best["pv"][0]
            if len(infos) > 1:
                ss, sm = score(infos[1], solver)
                if bm is not None and bm == 1:
                    pass  # qualquer mate em 1 é aceito no app
                elif bm is not None and bm > 0:
                    if sm is not None and sm > 0 and sm <= bm:
                        ok, reason = False, f"lance {k+1}: duas rotas de mate"; break
                elif bs - ss < 120:
                    ok, reason = False, f"lance {k+1}: não é único ({bs} vs {ss})"; break
            if "expect" in c and k == 0 and b.san(mv) != c["expect"]:
                ok, reason = False, f"esperado {c['expect']}, motor quer {b.san(mv)}"; break
            line.append(mv.uci()); b.push(mv)
            if b.is_checkmate(): break
            if k == c.get("n", 2) - 1: break
            rep = eng.analyse(b, LIM)["pv"][0]  # resposta do adversário
            line.append(rep.uci()); b.push(rep)
        if ok:
            fin = eng.analyse(b, LIM)
            sf, mf = score(fin, solver)
            if not b.is_checkmate() and sf - s0 < 250 and sf < 250:
                ok, reason = False, f"ganho insuficiente ({s0} -> {sf})"
        if not ok:
            rejected.append((c["id"], reason)); continue
        bb = chess.Board(c["fen"]); sans = []
        for u in line:
            m = chess.Move.from_uci(u); sans.append(bb.san(m)); bb.push(m)
        d = {k: v for k, v in c.items() if k not in ("n", "expect")}
        d["moves"] = line; d["san"] = sans
        out.append(d)
        print("OK ", c["id"], " ".join(sans))
    eng.quit()
    for r in rejected: print("REJ", *r)
    json.dump(out, open(dst, "w"), ensure_ascii=False, indent=1)
    print(len(out), "aprovados,", len(rejected), "rejeitados")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
