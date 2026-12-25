/** Gravuras dos cursos, desenhadas por tools/gen_gravuras.py. Enfeitam: o nome do curso vem sempre escrito ao lado. */
export type Art = 'cavalo' | 'torre' | 'livro'
export default function Gravura({ n, h = 96 }: { n: Art; h?: number }) {
  return <img className="gravura" src={`arte/${n}.svg`} width={Math.round(h * 0.8)} height={h} alt="" draggable={false} />
}
