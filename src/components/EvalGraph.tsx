/** Gráfico de vantagem (win% das brancas por lance), clicável. */
import { KLASS_INFO, type MoveReview } from '../lib/review'

export default function EvalGraph({ wp, current, onSelect, moves }: { wp: number[]; current: number; onSelect: (ply: number) => void; moves?: MoveReview[] }) {
  if (wp.length < 2) return null
  const W = 600, H = 110
  const x = (i: number) => (i / (wp.length - 1)) * W
  const y = (v: number) => H - (v / 100) * H
  const pts = wp.map((v, i) => `${x(i)},${y(v)}`).join(' ')
  return (
    <svg
      className="evalgraph"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      onClick={(e) => {
        const r = (e.currentTarget as SVGElement).getBoundingClientRect()
        const i = Math.round(((e.clientX - r.left) / r.width) * (wp.length - 1))
        onSelect(Math.max(0, Math.min(wp.length - 1, i)))
      }}
    >
      <rect x={0} y={0} width={W} height={H} fill="#2b2b2b" />
      <polygon points={`0,${H} ${pts} ${W},${H}`} fill="#e8e3d6" />
      <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="#888" strokeDasharray="4 4" strokeWidth={1} />
      {moves?.map((m) =>
        ['capivarada', 'erro', 'brilhante', 'perdido'].includes(m.klass) ? (
          <circle key={m.ply} cx={x(m.ply)} cy={y(wp[m.ply])} r={4} fill={KLASS_INFO[m.klass].color} stroke="#fff" strokeWidth={1} />
        ) : null,
      )}
      <line x1={x(current)} x2={x(current)} y1={0} y2={H} stroke="#BD995B" strokeWidth={2} />
    </svg>
  )
}
