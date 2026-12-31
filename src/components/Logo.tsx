/** Marca da plataforma: torre cheia, a mesma do ícone da aba. */
export function Logo({ size = 40 }: { size?: number }) {
  return <img className="logo" src="favicon.svg" alt="" width={size} height={size} />
}
