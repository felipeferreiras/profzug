"""Abertura de cada puzzle do banco, pela partida de origem (API oficial do Lichess, um pedido por vez).

Uso: python3 tools/aberturas_puzzles.py CACHE.json   (retoma de onde parou; no fim grava src/data/puzzles-aberturas.json)
"""
import json, sys, time, urllib.request, urllib.error

CACHE = sys.argv[1]
try:
    seen = json.load(open(CACHE))
except FileNotFoundError:
    seen = {}

def call(url, data=None):
    while True:
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': 'chess-training-app', 'Accept': 'application/json' if data is None else 'application/x-ndjson'})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read().decode()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            time.sleep(65 if e.code == 429 else 10)
        except (urllib.error.URLError, TimeoutError):
            time.sleep(10)

bank = json.load(open('src/data/banco.json'))['p']
for i, p in enumerate(bank):
    if p[0] in seen: continue
    r = call('https://lichess.org/api/puzzle/' + p[0])
    seen[p[0]] = json.loads(r)['game']['id'] if r else None
    if i % 50 == 0: json.dump(seen, open(CACHE, 'w')); print(i, len(bank), flush=True)
    time.sleep(0.25)
json.dump(seen, open(CACHE, 'w'))

ids = sorted({g for g in seen.values() if g})
names = {}
for i in range(0, len(ids), 300):
    r = call('https://lichess.org/api/games/export/_ids?moves=false&opening=true', ','.join(ids[i:i + 300]).encode())
    for l in (r or '').splitlines():
        if l.strip():
            g = json.loads(l)
            if g.get('opening'): names[g['id']] = g['opening']['name']
    time.sleep(2)
# só a família: "Sicilian Defense: Najdorf Variation" vira "Sicilian Defense"
fam = {k: names[g].split(':')[0].split(',')[0].strip() for k, g in seen.items() if g in names}
lista = sorted(set(fam.values()))
json.dump({'familias': lista, 'p': {k: lista.index(v) for k, v in sorted(fam.items())}}, open('src/data/puzzles-aberturas.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('fim', len(fam), 'de', len(bank), len(lista), 'famílias')
