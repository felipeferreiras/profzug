/** Marca da plataforma: cavalo do próprio jogo de peças num selo creme. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }} aria-hidden>
      <img src="pieces/bN.svg" alt="" width={Math.round(size * 0.78)} height={Math.round(size * 0.78)} />
    </span>
  )
}
