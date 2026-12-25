/** Explorador de aberturas do Lichess (exige login com Lichess). */
import { glide } from '../lib/gestos'
import { useEffect, useState } from 'react'
import { explorer, loginLichess, type ExplorerResult } from '../lib/lichessAuth'
import { useStore } from '../lib/store'
import { sanPt } from '../lib/chessutil'

export default function Explorer({ fen, onPlay }: { fen: string; onPlay: (uci: string) => void }) {
  const token = useStore((s) => s.settings.lichessToken)
  const [db, setDb] = useState<'lichess' | 'masters'>('lichess')
  const [res, setRes] = useState<ExplorerResult | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!token) return
    let alive = true
    setErr('')
    const t = setTimeout(() => {
      explorer(fen, db)
        .then((r) => alive && setRes(r))
        .catch((e: Error) => alive && setErr(e.message === 'auth' ? 'Sessão do Lichess expirou.' : 'Explorador indisponível: ' + e.message))
    }, 250)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [fen, db, token])
  if (!token)
    return (
      <div className="card flat">
        <p className="small">O Explorador de Aberturas do Lichess exige login (regra do Lichess desde 2025). É grátis e não precisa de senha aqui: autorização OAuth.</p>
        <button className="btn pri sm" onClick={loginLichess}>Conectar com Lichess</button>
      </div>
    )
  const total = (m: { white: number; draws: number; black: number }) => m.white + m.draws + m.black
  return (
    <div className="card flat" style={{ padding: 12 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b className="small">{res?.opening ? `${res.opening.eco} · ${res.opening.name}` : 'Explorador'}</b>
        <div className="tabs" ref={glide}>
          <button className={db === 'lichess' ? 'on' : ''} onClick={() => setDb('lichess')}>Lichess</button>
          <button className={db === 'masters' ? 'on' : ''} onClick={() => setDb('masters')}>Mestres</button>
        </div>
      </div>
      {err && <div className="notice err mt">{err}</div>}
      <table className="tbl explorer mt">
        <tbody>
          {res?.moves.map((m) => {
            const n = total(m) || 1
            return (
              <tr key={m.uci} onClick={() => onPlay(m.uci)}>
                <td><b>{sanPt(m.san)}</b></td>
                <td className="small muted">{total(m).toLocaleString('pt-BR')}</td>
                <td>
                  <div className="wdl">
                    <i className="w" style={{ width: `${(m.white / n) * 100}%` }}>{Math.round((m.white / n) * 100)}</i>
                    <i className="d" style={{ width: `${(m.draws / n) * 100}%` }}>{m.draws / n > 0.12 ? Math.round((m.draws / n) * 100) : ''}</i>
                    <i className="l" style={{ width: `${(m.black / n) * 100}%` }}>{Math.round((m.black / n) * 100)}</i>
                  </div>
                </td>
              </tr>
            )
          })}
          {res && !res.moves.length && <tr><td className="muted small">Sem partidas nesta posição.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
