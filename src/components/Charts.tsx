/** Gráficos SVG leves (sem dependências). */
/** Habilidade sem valor aparece no eixo como "sem dados", nunca como zero nem como valor neutro. */
export function Radar({ data, size = 300 }: { data: Record<string, number | undefined>; size?: number }) {
  const keys = Object.keys(data)
  const c = size / 2
  const R = size / 2 - 46
  const pt = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / keys.length - Math.PI / 2
    return [c + Math.cos(a) * R * (v / 100), c + Math.sin(a) * R * (v / 100)]
  }
  const has = keys.map((k, i) => [i, data[k]] as const).filter((x): x is readonly [number, number] => x[1] !== undefined)
  const poly = has.map(([i, v]) => pt(i, v).join(',')).join(' ')
  const label = keys.map((k) => `${k}: ${data[k] ?? 'sem dados'}`).join('. ')
  return (
    <svg className="radar" viewBox={`-36 0 ${size + 72} ${size}`} width="100%" style={{ maxWidth: size + 72 }} role="img" aria-label={label}>
      {[25, 50, 75, 100].map((r) => (
        <polygon key={r} points={keys.map((_, i) => pt(i, r).join(',')).join(' ')} fill="none" stroke="rgba(236,232,223,.1)" />
      ))}
      {keys.map((_, i) => {
        const [x, y] = pt(i, 100)
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="rgba(236,232,223,.1)" />
      })}
      {/* a área só fecha com todas as medidas; faltando alguma, cada nota fica no próprio eixo */}
      {has.length === keys.length ? <polygon points={poly} fill="rgba(233,223,200,.14)" stroke="#e9dfc8" strokeWidth={1.5} /> : has.map(([i, v]) => { const [x, y] = pt(i, v); return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#e9dfc8" strokeWidth={3} /> })}
      {keys.map((k, i) => {
        const [x, y] = pt(i, 100)
        const v = data[k]
        const [px, py] = pt(i, v ?? 0)
        return (
          <g key={k}>
            {v !== undefined && <circle cx={px} cy={py} r={4} fill="#e9dfc8" />}
            <text x={x} y={y} dy={y < c ? -8 : 16} textAnchor={Math.abs(x - c) < 5 ? 'middle' : x < c ? 'end' : 'start'}>
              {v === undefined ? <>{k}<tspan x={x} dy={14} fill="#868d88">sem dados</tspan></> : `${k} ${v}`}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export function LineChart({ series, height = 140 }: { series: { name: string; pts: { t: number; r: number }[]; color: string }[]; height?: number }) {
  const all = series.flatMap((s) => s.pts)
  if (all.length < 2) return <div className="muted small">Dados insuficientes.</div>
  const W = 600
  const t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t))
  const r0 = Math.min(...all.map((p) => p.r)) - 20, r1 = Math.max(...all.map((p) => p.r)) + 20
  const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * (W - 50) + 40
  const y = (r: number) => height - 20 - ((r - r0) / Math.max(1, r1 - r0)) * (height - 30)
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="spark" style={{ height }}>
      {[r0, (r0 + r1) / 2, r1].map((r) => (
        <g key={r}>
          <line x1={40} x2={W} y1={y(r)} y2={y(r)} stroke="rgba(236,232,223,.1)" strokeDasharray="3 4" />
          <text x={0} y={y(r) + 4} fill="#868d88" fontSize={11} fontFamily="IBM Plex Mono, monospace">{Math.round(r)}</text>
        </g>
      ))}
      {series.map((s) => (
        <polyline key={s.name} fill="none" stroke={s.color} strokeWidth={1.75} strokeLinejoin="round" points={s.pts.map((p) => `${x(p.t)},${y(p.r)}`).join(' ')} />
      ))}
    </svg>
  )
}

export function WdlBar({ w, d, l }: { w: number; d: number; l: number }) {
  const n = w + d + l || 1
  return (
    <div className="pill-bar" title={`${w}V ${d}E ${l}D`}>
      <i style={{ width: `${(w / n) * 100}%`, background: '#5fbf7f' }} />
      <i style={{ width: `${(d / n) * 100}%`, background: '#9a9a9a' }} />
      <i style={{ width: `${(l / n) * 100}%`, background: '#ca3431' }} />
    </div>
  )
}

export function Bars({ rows, max = 100, unit = '%', color }: { rows: { label: string; value: number; sub?: string }[]; max?: number; unit?: string; color?: (v: number) => string }) {
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="b" key={r.label}>
          <span title={r.label} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.label}</span>
          <div className="track"><i style={{ width: `${Math.min(100, (r.value / max) * 100)}%`, background: color ? color(r.value) : 'var(--sec)' }} /></div>
          <span className="small">{r.value}{unit}{r.sub ? <span className="muted"> {r.sub}</span> : null}</span>
        </div>
      ))}
    </div>
  )
}
