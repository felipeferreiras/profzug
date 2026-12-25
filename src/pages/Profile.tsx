import { Icon } from '../components/Icon'
import { useState } from 'react'
import Coach from '../components/Coach'
import { Radar, LineChart, WdlBar, Bars } from '../components/Charts'
import AnalyseMore from '../components/AnalyseMore'
import { TERM_PT, TC_PT, type NGame, type Report, type TimeClass } from '../lib/profile'
import { useLimits } from '../lib/usage'
import { scanProfile } from '../lib/scan'
import { useStore, gainXp } from '../lib/store'
import { sansToTree, toPgn } from '../lib/pgn'
import { sanPt } from '../lib/chessutil'
import { go, toast } from '../lib/router'

const scoreColor = (v: number) => (v >= 55 ? '#5fbf7f' : v >= 45 ? '#e0b04a' : '#e5484d')

export default function Profile() {
  const prof = useStore((s) => s.profile)
  const [cc, setCc] = useState(prof.chesscom)
  const [li, setLi] = useState(prof.lichess)
  const [log, setLog] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const lim = useLimits()
  const [tc, setTc] = useState<TimeClass | ''>('')
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState<'all' | 'chesscom' | 'lichess'>('all')
  const report = prof.report as Report | undefined
  const isDemo = report?.users.chesscom === 'demo'

  const run = async (demo = false) => {
    setErr('')
    setLog([])
    setBusy(true)
    try {
      await scanProfile(demo ? 'demo' : { chesscom: cc, lichess: li }, (m) => setLog((l) => [...l, m]), tc || undefined)
      gainXp(40)
      toast('Raio-X pronto · +40 XP')
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const openGame = (g: NGame) => {
    const t = sansToTree(g.moves)
    t.headers = { White: g.color === 'w' ? g.me : g.opp, Black: g.color === 'b' ? g.me : g.opp, Site: g.url, Opening: g.family, Result: g.result === 'draw' ? '1/2-1/2' : (g.result === 'win') === (g.color === 'w') ? '1-0' : '0-1', Orientation: g.color === 'w' ? 'white' : 'black' }
    sessionStorage.setItem('fx-analise', toPgn(t))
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
          <label className="small mt" style={{ display: 'block' }}>Ritmo de jogo <select className="input" value={lim.tempo ? tc : ''} disabled={!lim.tempo} onChange={(e) => setTc(e.target.value as TimeClass | '')}>
            <option value="">Todos</option>
            {(['bullet', 'blitz', 'rapid', 'classical', 'daily'] as const).map((k) => <option key={k} value={k}>{TC_PT[k]}</option>)}
          </select></label>
          {!lim.tempo && <p className="tiny muted" style={{ margin: '6px 0 0' }}>Escolher o ritmo faz parte do <a href="#/planos">plano Pro</a>.</p>}
          <div className="row mt">
            <button className="btn gold" disabled={busy} onClick={() => run(false)}>{busy ? 'Analisando…' : 'Gerar Raio-X'}</button>
            <button className="btn ghost" disabled={busy} onClick={() => run(true)}>Ver perfil de demonstração</button>
          </div>
          {err && <div className="notice err mt">{err}</div>}
          {log.length > 0 && <div className="small muted mt" style={{ whiteSpace: 'pre-line' }}>{log.join('\n')}</div>}
          <p className="tiny muted mt">Usamos só dados públicos (API pública do Chess.com e API do Lichess). Nada é publicado. Entram as suas {lim.xray} partidas mais recentes{li.trim() && cc.trim() ? ', somando os dois sites' : ''}.{tc === 'classical' && ' No Chess.com, partidas clássicas contam como rápidas.'}</p>
        </div>
        <Coach
          tone={report ? 'pensar' : 'neutro'}
          text={report ? (isDemo ? 'Este é um perfil de DEMONSTRAÇÃO com dados fictícios. Coloque seu usuário para ver o seu.' : `${report.total} partidas analisadas. Abaixo, o que elas mostram.`) : 'Informe seu usuário para ver onde você perde pontos: aberturas, relógio, tilt, finais. Depois rode o Raio-X profundo e seus erros viram puzzles.'}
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
              <h3>Diagnóstico</h3>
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
                <p className="small muted" style={{ margin: 0 }}>Suas partidas mais recentes, lance a lance: precisão por fase, capivaradas e conversão de vantagens. Cada erro grave vira puzzle, e o <a href="#/treinador">Treinador</a> guarda tudo para acompanhar sua evolução. Roda no seu aparelho.</p>
              </div>
              <AnalyseMore />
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
