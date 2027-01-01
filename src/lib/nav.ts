/** Menu pela intenção do aluno. Cada endereço do site pertence a uma seção, e só a uma. */
import type { IconName } from '../components/Icon'

export type SectionId = 'hoje' | 'trilha' | 'partidas' | 'explorar' | 'conta'
export interface Sub { href: string; t: string; /** começos de endereço que pertencem à seção */ on: string[] }
export interface Section { id: SectionId; t: string; /** nome curto, para a barra do celular */ c?: string; ic: IconName; href: string; subs: Sub[] }

/** Quatro portas. O que há dentro de cada uma aparece na página dela e na busca, não no menu. */
export const SECTIONS: Section[] = [
  { id: 'hoje', t: 'Hoje', ic: 'plano', href: '#/hoje', subs: [] },
  { id: 'trilha', t: 'Trilha', ic: 'treinos', href: '#/trilha', subs: [
    { href: '#/taticas', t: 'Táticas', on: ['taticas'] },
    { href: '#/finais', t: 'Finais', on: ['finais'] },
    { href: '#/aberturas', t: 'Repertório', on: ['aberturas'] },
  ] },
  { id: 'partidas', t: 'Minhas partidas', c: 'Partidas', ic: 'analise', href: '#/partidas', subs: [
    { href: '#/analise', t: 'Tabuleiro', on: ['analise'] },
    { href: '#/perfil', t: 'Raio-X do perfil', on: ['perfil'] },
    { href: '#/treinador/erros', t: 'Diagnóstico', on: ['treinador', 'taticas/erros'] },
    { href: '#/treinador/repertorio', t: 'Preparação', on: ['treinador/repertorio'] },
    { href: '#/treinador/passaporte', t: 'Passaporte', on: ['treinador/passaporte'] },
    { href: '#/treinador/relatorio', t: 'Semana', on: ['treinador/relatorio'] },
    { href: '#/treinador/comparar', t: 'Comparação', on: ['treinador/comparar'] },
  ] },
  { id: 'explorar', t: 'Explorar', ic: 'buscar', href: '#/explorar', subs: [
    { href: '#/estrategia', t: 'Estratégia', on: ['estrategia'] },
    { href: '#/laboratorio', t: 'Laboratório', on: ['laboratorio'] },
    { href: '#/estudos', t: 'Estudos', on: ['estudos', 'estudo'] },
  ] },
]
/** Endereços sem item próprio no menu. */
const ALIAS: Record<string, SectionId> = { inicio: 'hoje', hoje: 'hoje', trilha: 'trilha', partidas: 'partidas', explorar: 'explorar', treinos: 'explorar', progresso: 'conta', conta: 'conta', planos: 'conta', config: 'conta' }

export function whereAmI(route: string[]): { section?: SectionId; sub?: Sub } {
  const path = route.join('/')
  // o plano do Treinador é o mesmo de Hoje
  if (path === 'treinador' || path === 'treinador/') return { section: 'hoje' }
  let best: { section: SectionId; sub: Sub; n: number } | undefined
  for (const s of SECTIONS) for (const sub of s.subs) for (const p of sub.on) if ((path === p || path.startsWith(p + '/')) && p.length > (best?.n ?? 0)) best = { section: s.id, sub, n: p.length }
  return best ? { section: best.section, sub: best.sub } : { section: ALIAS[route[0]] }
}

export const openingHref = (color: 'w' | 'b', family: string) => `#/perfil/abertura/${color}/${encodeURIComponent(family)}`
