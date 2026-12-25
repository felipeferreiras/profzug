/** Menu pela intenção do aluno. Cada endereço do site pertence a uma seção, e só a uma. */
import type { IconName } from '../components/Icon'

export type SectionId = 'hoje' | 'treinos' | 'analise' | 'estudos' | 'progresso' | 'conta'
export interface Sub { href: string; t: string; /** começos de endereço que acendem o item */ on: string[] }
export interface Section { id: SectionId; t: string; ic: IconName; href: string; subs: Sub[] }

export const SECTIONS: Section[] = [
  { id: 'hoje', t: 'Hoje', ic: 'plano', href: '#/hoje', subs: [] },
  { id: 'treinos', t: 'Treinos', ic: 'treinos', href: '#/treinos', subs: [
    { href: '#/taticas', t: 'Táticas', on: ['taticas'] },
    { href: '#/finais', t: 'Finais', on: ['finais'] },
    { href: '#/aberturas', t: 'Repertório', on: ['aberturas'] },
    { href: '#/estrategia', t: 'Estratégia', on: ['estrategia'] },
    { href: '#/laboratorio', t: 'Laboratório', on: ['laboratorio'] },
    { href: '#/treinador/repertorio', t: 'Preparação', on: ['treinador/repertorio', 'treinador/adversario', 'treinador/calculo', 'treinador/diario', 'treinador/espelho', 'treinador/treinar'] },
  ] },
  { id: 'analise', t: 'Análise', ic: 'analise', href: '#/analise', subs: [
    { href: '#/analise', t: 'Tabuleiro', on: ['analise'] },
    { href: '#/perfil', t: 'Raio-X do perfil', on: ['perfil'] },
    { href: '#/treinador/erros', t: 'Diagnóstico', on: ['treinador'] },
  ] },
  { id: 'estudos', t: 'Estudos', ic: 'livro', href: '#/estudos', subs: [] },
  { id: 'progresso', t: 'Progresso', ic: 'temas', href: '#/progresso', subs: [
    { href: '#/progresso', t: 'O que aprendi', on: ['progresso'] },
    { href: '#/treinador/passaporte', t: 'Passaporte', on: ['treinador/passaporte'] },
    { href: '#/treinador/relatorio', t: 'Semana', on: ['treinador/relatorio'] },
    { href: '#/treinador/comparar', t: 'Comparação', on: ['treinador/comparar', 'treinador/conferir'] },
  ] },
]
/** Endereços sem item próprio no menu. */
const ALIAS: Record<string, SectionId> = { inicio: 'hoje', hoje: 'hoje', treinos: 'treinos', estudos: 'estudos', estudo: 'estudos', conta: 'conta', planos: 'conta', config: 'conta' }

export function whereAmI(route: string[]): { section?: SectionId; sub?: Sub } {
  const path = route.join('/')
  // o plano do Treinador é o mesmo de Hoje
  if (path === 'treinador' || path === 'treinador/') return { section: 'hoje' }
  let best: { section: SectionId; sub: Sub; n: number } | undefined
  for (const s of SECTIONS) for (const sub of s.subs) for (const p of sub.on) if ((path === p || path.startsWith(p + '/')) && p.length > (best?.n ?? 0)) best = { section: s.id, sub, n: p.length }
  return best ? { section: best.section, sub: best.sub } : { section: ALIAS[route[0]] }
}

export const openingHref = (color: 'w' | 'b', family: string) => `#/perfil/abertura/${color}/${encodeURIComponent(family)}`
