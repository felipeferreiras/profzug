/** Ir direto a qualquer treino, estudo ou tela: Ctrl K (⌘ K no Mac) ou o botão de busca. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { STEPS } from '../data/finais-temas'
import endgames from '../data/endgames.json'
import { OPENINGS_PT, THEMES } from '../data/openings'
import { STUDIES } from '../data/studies'
import { SECTIONS, openingHref } from '../lib/nav'
import type { Report } from '../lib/profile'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import { Icon } from './Icon'

interface Item { t: string; k: string; href: string; plus?: string }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const FIXED: Item[] = [
  ...SECTIONS.flatMap((s) => [{ t: s.t, k: 'Tela', href: s.href }, ...s.subs.filter((x) => x.href !== s.href).map((x) => ({ t: x.t, k: s.t, href: x.href }))]),
  { t: 'Revisão de táticas', k: 'Treino', href: '#/taticas/revisao' },
  { t: 'Ciclos de táticas', k: 'Treino', href: '#/taticas/ciclos', plus: 'woodpecker woldpecker wodpecker pica-pau pica pau método axel smith tikkanen repetição conjunto' },
  { t: 'Corrida de três minutos', k: 'Treino', href: '#/taticas/corrida' },
  { t: 'Peças penduradas', k: 'Treino', href: '#/taticas/penduradas' },
  { t: 'Curso de finais', k: 'Treino', href: '#/finais', plus: 'silman método endgame etapas' },
  { t: 'Finais misturados', k: 'Treino', href: '#/finais/misturado' },
  { t: 'Planos', k: 'Conta', href: '#/planos' },
  { t: 'Configurações', k: 'Conta', href: '#/config', plus: 'backup som tabuleiro lichess movimento' },
  ...STEPS.flatMap((s) => s.themes.map((t) => ({ t: t.name, k: 'Final', href: `#/finais/tema/${t.id}`, plus: s.name }))),
  ...(endgames as { id: string; title: string; cat: string }[]).map((e) => ({ t: e.title, k: 'Final clássico', href: '#/finais/' + e.id, plus: e.cat })),
  ...Object.entries(THEMES).map(([id, t]) => ({ t, k: 'Tema de tática', href: '#/taticas/tema/' + id })),
  ...STUDIES.map((s) => ({ t: s.title, k: 'Estudo', href: '#/estudos/' + s.id, plus: s.tags.join(' ') })),
]
/** Aberturas: as que a pessoa joga levam às partidas dela; as outras dizem o que falta para abrir. */
export function openings(r?: Report): Item[] {
  const mine = (r?.openings ?? []).map((o) => ({ t: o.family, k: `Sua abertura, de ${o.color === 'w' ? 'brancas' : 'pretas'}`, href: openingHref(o.color, o.family) }))
  const have = new Set(mine.map((x) => x.t))
  return [...mine, ...[...new Set(Object.values(OPENINGS_PT))].filter((t) => !have.has(t)).map((t) => ({ t, k: r ? 'Abertura: sem partidas suas no Raio-X' : 'Abertura: faça o Raio-X para treinar', href: '#/perfil' }))]
}

export const openSearch = () => window.dispatchEvent(new Event('fortaleza:buscar'))
export default function Buscar() {
  const box = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const own = useStore((s) => s.studies)
  const report = useStore((s) => s.profile.report) as Report | undefined
  useEffect(() => {
    const open = () => { if (!box.current?.open) { setQ(''); setAt(0); box.current?.showModal() } }
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); if (box.current?.open) box.current.close(); else open() }
    }
    const shut = () => box.current?.close()
    window.addEventListener('keydown', key)
    window.addEventListener('fortaleza:buscar', open)
    window.addEventListener('hashchange', shut)
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('fortaleza:buscar', open); window.removeEventListener('hashchange', shut) }
  }, [])
  const hits = useMemo(() => {
    const words = plain(q).split(/\s+/).filter(Boolean)
    const all = [...own.map((s) => ({ t: s.title, k: 'Meu estudo', href: '#/estudos/' + s.id, plus: '' })), ...openings(report), ...FIXED]
    if (!words.length) return FIXED.slice(0, 9)
    return all.map((x) => {
      const t = plain(x.t), rest = plain(`${x.t} ${x.k} ${x.plus ?? ''}`)
      if (!words.every((w) => rest.includes(w))) return null
      return { x, n: t.startsWith(words[0]) ? 0 : t.split(/\s+/).some((p) => p.startsWith(words[0])) ? 1 : t.includes(words[0]) ? 2 : 3 }
    }).filter((x) => x !== null).sort((a, b) => a.n - b.n).slice(0, 9).map((h) => h.x)
  }, [q, own, report])
  const pick = (x?: Item) => { if (!x) return; box.current?.close(); go(x.href) }
  const move = (d: number) => {
    const n = (at + d + hits.length) % Math.max(1, hits.length)
    setAt(n)
    list.current?.children[n]?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <dialog ref={box} className="buscar" aria-label="Buscar" onClick={(e) => { if (e.target === box.current) box.current.close() }}>
      <div className="buscar-in">
        <label className="buscar-q"><Icon n="buscar" size={18} /><span className="sr-only">Buscar treino, estudo ou tela</span>
          <input autoFocus value={q} placeholder="Buscar treino, estudo ou tela" role="combobox" aria-expanded aria-controls="busca-lista" aria-activedescendant={hits[at] ? 'busca-' + at : undefined} autoComplete="off" spellCheck={false}
            onChange={(e) => { setQ(e.target.value); setAt(0) }}
            onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); move(1) } else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1) } else if (e.key === 'Enter') { e.preventDefault(); pick(hits[at]) } }} /></label>
        <ul ref={list} id="busca-lista" role="listbox" aria-label="Resultados">
          {hits.map((x, i) => <li key={x.href + x.t} id={'busca-' + i} role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onPointerMove={() => setAt(i)} onClick={() => pick(x)}><b>{x.t}</b><span>{x.k}</span></li>)}
        </ul>
        {!hits.length && <p className="small muted">Nada com esse nome. Tente “torre”, “garfo” ou “italiana”.</p>}
      </div>
    </dialog>
  )
}
