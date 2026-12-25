/** Número que troca algarismo por algarismo, como num placar. O texto lido é sempre o valor inteiro. */
export default function Num({ v }: { v: number | string }) {
  const t = String(v)
  return <span className="num">{[...t].map((c, i) => <span key={t.length - i + c} style={{ animationDelay: `${i * 40}ms` }}>{c}</span>)}</span>
}
