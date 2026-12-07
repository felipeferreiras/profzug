import { Icon } from '../components/Icon'
import { useState } from 'react'
import ZugCoach from '../components/Zug'
import { Radar, LineChart, WdlBar, Bars } from '../components/Charts'
import { fetchChessCom, fetchLichess, buildReport, diagnose, TERM_PT, TC_PT, type NGame, type Report } from '../lib/profile'
import { demoGames } from '../data/demo'
import { useStore, setState, gainXp, type OwnPuzzle } from '../lib/store'
import { reviewGame } from '../lib/review'
import { sansToTree, toPgn } from '../lib/pgn'
import { safeChess, sanPt, uciLineToSan } from '../lib/chessutil'
import { go, toast } from '../lib/router'

const scoreColor = (v: number) => (v >= 55 ? '#5fbf7f' : v >= 45 ? '#e0b04a' : '#e5484d')

export default function Profile() {
  const prof = useStore((s) => s.profile)
  const [cc, setCc] = useState(prof.chesscom)
  const [li, setLi] = useState(prof.lichess)
  const [log, setLog] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [deepProg, setDeepProg] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'chesscom' | 'lichess'>('all')
  const report = prof.report as Report | undefined
  const isDemo = report?.users.chesscom === 'demo'

  const run = async (demo = false) => {
    setErr('')
    setLog([])
    setBusy(true)
    const push = (m: string) => setLog((l) => [...l, m])
    try {
      let games: NGame[] = []
      const ratings: Report['ratings'] = []
      if (demo) {
        games = demoGames()
        ratings.push({ site: 'chesscom', tc: 'blitz', rating: games[games.length - 1].myRating, best: 1290 }, { site: 'lichess', tc: 'rapid', rating: 1420 })
      } else {
        if (!cc && !li) throw new Error('Informe ao menos um usuário.')
        if (cc) {
          try {
            const r = await fetchChessCom(cc, 150, push)
            games.push(...r.games)
            for (const k of ['chess_bullet', 'chess_blitz', 'chess_rapid', 'chess_daily']) {
              const st = (r.stats as Record<string, { last?: { rating: number }; best?: { rating: number } }>)[k]
              if (st?.last) ratings.push({ site: 'chesscom', tc: k.replace('chess_', ''), rating: st.last.rating, best: st.best?.rating })
            }
            push(`Chess.com: ${r.games.length} partidas`)
          } catch (e) {
            push(`Chess.com: falhou (${(e as Error).message}). Dica: se o navegador bloqueou (CORS), configure um proxy em Configurações.`)
          }
        }
        if (li) {
          try {
            const r = await fetchLichess(li, 150, push)
            games.push(...r.games)
            const perfs = (r.profile.perfs ?? {}) as Record<string, { rating: number; games: number; prov?: boolean }>
            for (const k of ['bullet', 'blitz', 'rapid', 'classical', 'puzzle']) if (perfs[k]?.games) ratings.push({ site: 'lichess', tc: k, rating: perfs[k].rating })
            push(`Lichess: ${r.games.length} partidas`)
          } catch (e) {
            push(`Lichess: falhou (${(e as Error).message}).`)
          }
        }
        if (!games.length) throw new Error('Não consegui baixar nenhuma partida.')
      }
      push('Calculando métricas…')
      const rep = buildReport(games, demo ? { chesscom: 'demo' } : { chesscom: cc || undefined, lichess: li || undefined }, ratings)
      setState((s) => {
        s.profile = { chesscom: demo ? s.profile.chesscom : cc, lichess: demo ? s.profile.lichess : li, report: rep, scannedAt: Date.now() }
      })
      gainXp(40)
      toast('Raio-X pronto · +40 XP')
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const deepScan = async (n: number) => {
    if (!report) return
    const pool = report.games.filter((g) => g.moves.length >= 7).slice().reverse()
    const chosen = [...pool.filter((g) => g.result !== 'win').slice(0, Math.ceil(n * 0.7)), ...pool.filter((g) => g.result === 'win').slice(0, Math.floor(n * 0.3))].slice(0, n)
    const phase: Record<string, number[]> = {}
    const errorsByPhase: Record<string, number> = { abertura: 0, 'meio-jogo': 0, final: 0 }
    let blunders = 0, moves = 0, winningPositions = 0, converted = 0
    const own: OwnPuzzle[] = []
    for (let gi = 0; gi < chosen.length; gi++) {
      const g = chosen[gi]
      const ch = safeChess()
      const seq: { san: string; uci: string; fenBefore: string; fenAfter: string }[] = []
      for (const san of g.moves.slice(0, 90)) {
        const before = ch.fen()
        let m
        try {
          m = ch.move(san)
        } catch {
          break
        }
        seq.push({ san: m.san, uci: m.from + m.to + (m.promotion ?? ''), fenBefore: before, fenAfter: ch.fen() })
      }
      const rv = await reviewGame(seq, seq[0]?.fenBefore ?? ch.fen(), { depth: 10, onProgress: (d, t) => setDeepProg(`Partida ${gi + 1}/${chosen.length} · ${Math.round((d / t) * 100)}%`) })
      let hadWinning = false
      for (const m of rv.moves) {
        if (m.color !== g.color) continue
        moves++
        ;(phase[m.phase] ??= []).push(m.accuracy)
        if (m.wpBefore >= 85) hadWinning = true
        if (m.klass === 'capivarada') blunders++
        if (m.klass === 'capivarada' || m.klass === 'erro' || m.klass === 'perdido') {
          errorsByPhase[m.phase]++
          if (m.bestUci && m.loss >= 12 && own.length < 40) {
            own.push({
              id: `${g.id}-${m.ply}`,
              fen: m.fenBefore,
              best: m.bestUci,
              bestSan: sanPt(uciLineToSan(m.fenBefore, [m.bestUci])[0] ?? ''),
              played: sanPt(m.san),
              loss: Math.round(m.loss),
              gameUrl: g.url,
              opening: g.family,
              phase: m.phase,
              date: g.date,
            })
          }
        }
      }
      if (hadWinning) {
        winningPositions++
        if (g.result === 'win') converted++
      }
    }
    const mean = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) / Math.max(1, a.length))
    const rep = structuredClone(report)
    rep.deep = {
      games: chosen.length,
      moves,
      phaseAcc: Object.fromEntries(Object.entries(phase).map(([k, v]) => [k, mean(v)])),
      blundersPerGame: Math.round((blunders / Math.max(1, chosen.length)) * 10) / 10,
      errorsByPhase,
      missedTactics: own.length,
      conversion: { winningPositions, converted },
    }
    diagnose(rep)
    setState((s) => {
      s.profile.report = rep
      const ids = new Set(s.own.map((o) => o.id))
      s.own = [...own.filter((o) => !ids.has(o.id)), ...s.own].slice(0, 120)
    })
    setDeepProg(null)
    gainXp(60, 'review')
    toast(`Raio-X profundo pronto: ${own.length} erros viraram puzzles`)
  }

  const openGame = (g: NGame) => {
    const t = sansToTree(g.moves)
    t.headers = { White: g.color === 'w' ? g.me : g.opp, Black: g.color === 'b' ? g.me : g.opp, Site: g.url, Opening: g.family, Result: g.result === 'draw' ? '1/2-1/2' : (g.result === 'win') === (g.color === 'w') ? '1-0' : '0-1', Orientation: g.color === 'w' ? 'white' : 'black' }
    sessionStorage.setItem('zug-analise', toPgn(t))
    go('/analise/sessao/' + g.color)
  }

  const games = report ? report.games.filter((g) => filter === 'all' || g.site === filter) : []

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Raio-X do perfil</h1>
          <p>Suas partidas públicas do Chess.com e do Lichess viram diagnóstico e plano de treino.</p>
        </div>
      </div>
      <div className="grid g2">
        <div className="card">
          <div className="grid g2" style={{ gap: 12 }}>
            <div>
              <label className="lbl">Usuário Chess.com</label>
              <input className="input" value={cc} onChange={(e) => setCc(e.target.value)} placeholder="ex.: hikaru" />
            </div>
            <div>
              <label className="lbl">Usuário Lichess</label>
              <input className="input" value={li} onChange={(e) => setLi(e.target.value)} placeholder="ex.: DrNykterstein" />
            </div>
          </div>
          <div className="row mt">
            <button className="btn gold" disabled={busy} onClick={() => run(false)}>{busy ? 'Analisando…' : 'Gerar Raio-X'}</button>
            <button className="btn ghost" disabled={busy} onClick={() => run(true)}>Ver perfil de demonstração</button>
          </div>
          {err && <div className="notice err mt">{err}</div>}
          {log.length > 0 && <div className="small muted mt" style={{ whiteSpace: 'pre-line' }}>{log.join('\n')}</div>}
          <p className="tiny muted mt">Usamos só dados públicos (API pública do Chess.com e API do Lichess). Nada é publicado. Até 150 partidas por site.</p>
        </div>
        <ZugCoach
          expr={report ? 'pensativo' : 'confiante'}
          arms={report ? 'chin' : 'point'}
          text={report ? (isDemo ? 'Este é um perfil de DEMONSTRAÇÃO com dados fictícios. Coloque seu usuário para ver o seu.' : `Analisei ${report.total} partidas. Abaixo está o que eu vi — sem rodeios, como sempre.`) : 'Me dê seu usuário e eu digo onde você perde pontos: aberturas, relógio, tilt, finais… Depois rode o Raio-X profundo e eu transformo seus erros em puzzles.'}
        />
      </div>

      {report && (
        <div className="col mt" style={{ gap: 18 }}>
          {isDemo && <div className="notice">Perfil de demonstração — dados fictícios gerados para mostrar o produto.</div>}
          <div className="grid g4">
            {report.ratings.map((r) => (
              <div className="card flat kpi" key={r.site + r.tc}>
                <b>{r.rating}</b>
                <span>{r.site === 'chesscom' ? 'Chess.com' : 'Lichess'} · {TC_PT[r.tc] ?? r.tc}{r.best ? ` · recorde ${r.best}` : ''}</span>
              </div>
            ))}
            <div className="card flat kpi"><b>{report.score}%</b><span>aproveitamento em {report.total} partidas</span></div>
            {report.accuracy && <div className="card flat kpi"><b>{report.accuracy}%</b><span>precisão média (partidas revisadas)</span></div>}
          </div>

          <div className="grid g2">
            <div className="card">
              <h3>Radar de habilidades</h3>
              <div className="center"><Radar data={report.skills} /></div>
              <p className="tiny muted">{report.deep ? `Com Raio-X profundo (${report.deep.games} partidas, ${report.deep.moves} lances analisados pelo Stockfish).` : 'Estimativa por estatísticas. Rode o Raio-X profundo para notas medidas pelo motor.'}</p>
            </div>
            <div className="card">
              <h3>Diagnóstico do Zug</h3>
              {report.strengths.map((s) => <p key={s} className="small li-ic"><Icon n="forte" className="ok" />{s}</p>)}
              {report.weaknesses.map((s) => <p key={s} className="small li-ic"><Icon n="alerta" className="warn" />{s}</p>)}
              <h3 className="mt">Plano de treino</h3>
              <div className="col" style={{ gap: 8 }}>
                {report.plan.map((p) => (
                  <a key={p.title} className="card flat click" style={{ padding: 12 }} href={p.route}>
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <b>{p.title}</b>
                      {p.minutes > 0 && <span className="tag">{p.minutes} min/dia</span>}
                    </div>
                    <div className="small muted">{p.why}</div>
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="card hl">
            <div className="row">
              <div className="grow">
                <h3>Raio-X profundo com Stockfish</h3>
                <p className="small muted" style={{ margin: 0 }}>Analiso suas partidas recentes lance a lance: precisão por fase, capivaradas por partida, conversão de vantagens — e cada erro grave vira um puzzle em “Táticas → Seus erros”. Roda no seu computador.</p>
              </div>
              {deepProg ? (
                <span className="tag roxo">{deepProg}</span>
              ) : (
                <div className="row">
                  <button className="btn pri" onClick={() => deepScan(6)}>Rápido (6 partidas)</button>
                  <button className="btn" onClick={() => deepScan(15)}>Completo (15)</button>
                </div>
              )}
            </div>
            {report.deep && (
              <div className="grid g4 mt">
                <div className="kpi"><b>{report.deep.blundersPerGame}</b><span>capivaradas por partida</span></div>
                <div className="kpi"><b>{report.deep.phaseAcc.abertura ?? '—'}% · {report.deep.phaseAcc['meio-jogo'] ?? '—'}% · {report.deep.phaseAcc.final ?? '—'}%</b><span>precisão abertura · meio · final</span></div>
                <div className="kpi"><b>{report.deep.conversion.converted}/{report.deep.conversion.winningPositions}</b><span>posições ganhas convertidas</span></div>
                <div className="kpi"><b>{report.deep.missedTactics}</b><span>erros viraram puzzles · <a href="#/taticas/erros">treinar</a></span></div>
              </div>
            )}
          </div>

          <div className="grid g2">
            <div className="card">
              <h3>Evolução do rating</h3>
              <LineChart series={report.ratingSeries.slice(0, 3).map((s, i) => ({ name: s.tc, pts: s.pts, color: ['#BD995B', '#9b7ad6', '#81b64c'][i] }))} />
              <div className="row small muted">
                {report.ratingSeries.slice(0, 3).map((s, i) => <span key={s.tc}><span style={{ color: ['#BD995B', '#9b7ad6', '#81b64c'][i] }}>●</span> {s.tc.replace(/(bullet|blitz|rapid|classical|daily)$/, (m) => TC_PT[m])}</span>)}
              </div>
            </div>
            <div className="card">
              <h3>Resultados</h3>
              <div className="col" style={{ gap: 10 }}>
                <div className="row"><b style={{ width: 90 }}>Geral</b><div className="grow"><WdlBar {...report.wdl} /></div><span className="small">{report.wdl.w}V {report.wdl.d}E {report.wdl.l}D</span></div>
                <div className="row"><b style={{ width: 90 }}>Brancas</b><div className="grow"><WdlBar {...report.byColor.w} /></div><span className="small">{report.byColor.w.score}%</span></div>
                <div className="row"><b style={{ width: 90 }}>Pretas</b><div className="grow"><WdlBar {...report.byColor.b} /></div><span className="small">{report.byColor.b.score}%</span></div>
              </div>
              <h3 className="mt">Por ritmo</h3>
              <Bars rows={report.byTc.map((t) => ({ label: TC_PT[t.tc] ?? t.tc, value: t.score, sub: `(${t.n})` }))} color={scoreColor} />
            </div>
          </div>

          <div className="card">
            <h3>Aberturas</h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="tbl">
                <thead><tr><th>Abertura</th><th>Cor</th><th>Jogos</th><th>Resultado</th><th>Aproveit.</th><th>Rating médio adv.</th><th /></tr></thead>
                <tbody>
                  {report.openings.slice(0, 14).map((o) => (
                    <tr key={o.color + o.family}>
                      <td><b>{o.family}</b></td>
                      <td><span className={'side-dot ' + o.color} title={o.color === 'w' ? 'Brancas' : 'Pretas'} /></td>
                      <td>{o.games}</td>
                      <td style={{ minWidth: 120 }}><WdlBar w={o.w} d={o.d} l={o.l} /></td>
                      <td style={{ color: scoreColor(o.score), fontWeight: 500 }}>{o.score}%</td>
                      <td>{o.avgOpp}</td>
                      <td><a className="small" href="#/estudos">estudar</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid g3 mt">
              {([['Seu 1º lance de brancas', report.firstMoves.white], ['Sua resposta a 1.e4', report.firstMoves.vsE4], ['Sua resposta a 1.d4', report.firstMoves.vsD4]] as const).map(([t, rows]) => (
                <div key={t}>
                  <b className="small">{t}</b>
                  <Bars rows={rows.map((r) => ({ label: sanPt(r.move), value: r.score, sub: `(${r.n})` }))} color={scoreColor} />
                </div>
              ))}
            </div>
          </div>

          <div className="grid g3">
            <div className="card">
              <h3>Como você perde</h3>
              <Bars rows={Object.entries(report.lossTerms).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: TERM_PT[k] ?? k, value: Math.round((v / Math.max(1, report.wdl.l)) * 100), sub: `(${v})` }))} color={() => '#ca3431'} />
              <h3 className="mt">Como você vence</h3>
              <Bars rows={Object.entries(report.winTerms).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: TERM_PT[k] ?? k, value: Math.round((v / Math.max(1, report.wdl.w)) * 100), sub: `(${v})` }))} color={() => '#81b64c'} />
            </div>
            <div className="card">
              <h3>Relógio</h3>
              <div className="grid g2" style={{ gap: 10 }}>
                <div className="kpi"><b>{report.timeTrouble.pctLossesOnTime}%</b><span>das derrotas por tempo</span></div>
                <div className="kpi"><b>{report.timeTrouble.lowClockLosses}</b><span>derrotas com &lt;10% do tempo</span></div>
                <div className="kpi"><b>{report.timeTrouble.avgFirst10}s</b><span>por lance (10 primeiros)</span></div>
                <div className="kpi"><b>{report.timeTrouble.avgLater}s</b><span>por lance (depois)</span></div>
              </div>
              <p className="small muted mt">{report.timeTrouble.avgFirst10 > report.timeTrouble.avgLater ? 'Você gasta muito tempo na abertura — teoria que você já devia saber de cor. Treine o repertório.' : 'Bom: você joga a abertura rápido e guarda tempo para o meio-jogo.'}</p>
            </div>
            <div className="card">
              <h3>Cabeça (tilt)</h3>
              <div className="grid g2" style={{ gap: 10 }}>
                <div className="kpi"><b style={{ color: scoreColor(report.afterLoss.score) }}>{report.afterLoss.score}%</b><span>depois de uma derrota ({report.afterLoss.n})</span></div>
                <div className="kpi"><b style={{ color: scoreColor(report.afterWin.score) }}>{report.afterWin.score}%</b><span>depois de uma vitória ({report.afterWin.n})</span></div>
              </div>
              <h3 className="mt">Contra quem</h3>
              <Bars rows={report.vsStrength.filter((s) => s.n).map((s) => ({ label: s.label, value: s.score, sub: `(${s.n})` }))} color={scoreColor} />
            </div>
          </div>

          <div className="card">
            <h3>Melhores horários</h3>
            <div className="row" style={{ alignItems: 'flex-end', gap: 4, height: 120 }}>
              {Array.from({ length: 24 }, (_, h) => {
                const v = report.byHour.find((x) => x.h === h)
                return (
                  <div key={h} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }} title={v ? `${h}h: ${v.score}% em ${v.n}` : `${h}h: sem jogos`}>
                    <div style={{ width: '100%', height: v ? 10 + v.score : 4, background: v ? scoreColor(v.score) : '#20403a', borderRadius: 4, opacity: v ? Math.min(1, 0.4 + v.n / 10) : 1 }} />
                    <span className="tiny muted">{h}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3>Partidas recentes</h3>
              <div className="tabs">
                {(['all', 'chesscom', 'lichess'] as const).map((f) => <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f === 'all' ? 'Todas' : f === 'chesscom' ? 'Chess.com' : 'Lichess'}</button>)}
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="tbl">
                <thead><tr><th>Data</th><th>Ritmo</th><th>Adversário</th><th>Resultado</th><th>Abertura</th><th>Lances</th><th /></tr></thead>
                <tbody>
                  {games.slice(-30).reverse().map((g) => (
                    <tr key={g.site + g.id}>
                      <td className="small">{new Date(g.date).toLocaleDateString('pt-BR')}</td>
                      <td className="small">{TC_PT[g.timeClass]}</td>
                      <td><span className={'side-dot ' + g.color} title={g.color === 'w' ? 'Brancas' : 'Pretas'} /> {g.opp} <span className="muted small">({g.oppRating})</span></td>
                      <td><span className={'tag ' + (g.result === 'win' ? 'ok' : g.result === 'loss' ? 'bad' : '')}>{g.result === 'win' ? 'Vitória' : g.result === 'loss' ? 'Derrota' : 'Empate'}</span> <span className="tiny muted">{TERM_PT[g.term]}</span></td>
                      <td className="small">{g.family}</td>
                      <td className="small">{Math.ceil(g.moves.length / 2)}</td>
                      <td><button className="btn sm" onClick={() => openGame(g)}>Analisar</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
