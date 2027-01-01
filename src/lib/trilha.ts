/** A trilha: cinco etapas em ordem, o que treinar em cada uma e a prova que leva à seguinte. */
import type { IconName } from '../components/Icon'
import type { BankPuzzle } from './bank'
import { levelGuess, masters } from './finais'
import { setState, today, type State } from './store'

export interface Trilha { /** etapa que o aluno já alcançou por prova ou escolha; 0 deixa o nível decidir */ etapa: number; /** etapa → dia em que venceu a prova */ provas: Record<string, string>; /** primeiro treino em andamento: o fim dele leva à trilha */ primeiro: boolean }
export interface Item { href: string; t: string; d: string; ic: IconName; /** quanto já fez e quanto basta */ n: (s: State) => [number, number] }
export interface Etapa { n: number; nome: string; quem: string; alvo: string; itens: Item[]; prova?: { temas: string[]; de: number; ate: number } }

const tema = (...l: string[]) => (s: State): [number, number] => [l.reduce((a, t) => a + (s.puzzle.byTheme[t]?.ok ?? 0), 0), 10]
const lab = (...l: string[]) => (s: State): [number, number] => [l.reduce((a, k) => a + (s.labs[k]?.ok ?? 0), 0), 10]
const finais = (...l: string[]) => (s: State): [number, number] => [l.filter((id) => s.finals[id]?.passed || masters(s.finals[id])).length, l.length]
const linhas = (k: number) => (s: State): [number, number] => [Object.keys(s.repertoire).length, k]

export const ETAPAS: Etapa[] = [
  { n: 1, nome: 'Base', quem: 'Conhece as regras', alvo: 'Dar mate quando a partida já está ganha.', prova: { temas: ['mateEm1'], de: 0, ate: 900 }, itens: [
    { href: '#/taticas/tema/mateEm1', t: 'Mate em 1', d: 'Achar o lance que termina a partida.', ic: 'taticas', n: tema('mateEm1') },
    { href: '#/finais/tema/duas-torres', t: 'Mate com duas torres', d: 'A escada que encurrala o rei.', ic: 'finais', n: finais('duas-torres') },
    { href: '#/laboratorio/visao/coordenadas', t: 'Coordenadas', d: 'Achar as casas sem pensar.', ic: 'alvo', n: lab('coordenadas') },
  ] },
  { n: 2, nome: 'Não entregar nada', quem: 'Até 1000', alvo: 'Ver a peça sem defesa antes do adversário.', prova: { temas: ['pecaSolta', 'mateEm1', 'mateEm2', 'garfo'], de: 0, ate: 1100 }, itens: [
    { href: '#/taticas/penduradas', t: 'Penduradas', d: 'Achar todas as peças sem defesa.', ic: 'alvo', n: (s) => [s.hang.ok, 10] },
    { href: '#/taticas/tema/pecaSolta', t: 'Ganhar a peça solta', d: 'Agora com o lance que captura.', ic: 'taticas', n: tema('pecaSolta') },
    { href: '#/laboratorio/profilaxia', t: 'O que ele quer?', d: 'Descobrir a ameaça antes de jogar.', ic: 'alerta', n: lab('profilaxia') },
    { href: '#/finais/tema/dama', t: 'Mates com dama e com torre', d: 'Terminar sem afogar.', ic: 'finais', n: finais('dama', 'torre') },
  ] },
  { n: 3, nome: 'Ver a tática', quem: '1000 a 1400', alvo: 'Reconhecer a ideia sem ninguém avisar.', prova: { temas: ['garfo', 'cravada', 'espeto', 'ataqueDescoberto', 'desvio', 'mateEm2'], de: 900, ate: 1400 }, itens: [
    { href: '#/taticas/tema/garfo', t: 'Garfo, cravada e espeto', d: 'Os três golpes que mais aparecem.', ic: 'taticas', n: (s) => [Math.min(20, tema('garfo', 'cravada', 'espeto')(s)[0]), 20] },
    { href: '#/taticas/ciclos', t: 'Ciclos', d: 'O mesmo conjunto repetido até sair na hora.', ic: 'revisao', n: (s) => [s.ciclos.past.length || s.ciclos.cur ? 1 : 0, 1] },
    { href: '#/finais/tema/oposicao', t: 'Finais de peões', d: 'Quadrado e oposição.', ic: 'finais', n: finais('quadrado', 'oposicao') },
    { href: '#/aberturas', t: 'Uma abertura de cada cor', d: 'Lance a lance, com o motivo de cada um.', ic: 'repertorio', n: linhas(2) },
    { href: '#/laboratorio/real', t: 'Partida real', d: 'Posições misturadas, sem dizer o tema.', ic: 'taticas', n: lab('real') },
  ] },
  { n: 4, nome: 'Jogar com plano', quem: '1400 a 1800', alvo: 'Parar de repetir os mesmos erros.', prova: { temas: ['desvio', 'atracao', 'eliminacaoDefensor', 'intermediario', 'defesa', 'sacrificio', 'ataqueDescoberto'], de: 1400, ate: 1900 }, itens: [
    { href: '#/perfil', t: 'Raio-X das suas partidas', d: 'A lista dos erros que se repetem.', ic: 'raiox', n: (s) => [s.profile.report ? 1 : 0, 1] },
    { href: '#/estrategia', t: 'Estratégia dos clássicos', d: 'Encontrar o plano em posições de mestres.', ic: 'estrategia', n: (s) => [Object.values(s.lessons).filter((l) => l.done).length, 5] },
    { href: '#/laboratorio/estruturas', t: 'Estruturas de peões', d: 'Cada estrutura pede um plano.', ic: 'fortaleza', n: lab('estruturas') },
    { href: '#/finais/tema/lucena', t: 'Finais de torre', d: 'Lucena e Philidor.', ic: 'finais', n: finais('lucena', 'philidor') },
  ] },
  { n: 5, nome: 'Competir', quem: 'Acima de 1800', alvo: 'Chegar preparado à partida que importa.', itens: [
    { href: '#/treinador/calculo', t: 'Teste de cálculo', d: 'Ver, prever, seguir a linha e avaliar.', ic: 'analise', n: (s) => [s.calc.length, 5] },
    { href: '#/treinador/adversario', t: 'Estudar um adversário', d: 'O que ele joga e onde ele falha.', ic: 'alvo', n: () => [0, 0] },
    { href: '#/treinador/repertorio', t: 'Repertório das suas partidas', d: 'Onde a sua abertura perde terreno.', ic: 'repertorio', n: () => [0, 0] },
    { href: '#/finais', t: 'Finais avançados', d: 'O curso de finais, no seu nível.', ic: 'finais', n: () => [0, 0] },
  ] },
]
export const etapaDoNivel = (r: number) => (r >= 1800 ? 5 : r >= 1400 ? 4 : r >= 1000 ? 3 : 2)
/** O nível sugere a entrada; prova vencida nunca volta atrás. */
export const etapaAtual = (s: State) => s.trilha.etapa || etapaDoNivel(levelGuess(s))
export const feitoItem = (s: State, i: Item) => { const [n, k] = i.n(s); return k > 0 && n >= k }
export const proximo = (s: State, e: Etapa) => e.itens.find((i) => !feitoItem(s, i))

export const PROVA = 8
export const PASSA = 6
/** Posições da faixa da etapa, as ainda não vistas primeiro. */
export function sortear(bank: BankPuzzle[], e: Etapa, seen: Record<string, number>, rnd = Math.random): BankPuzzle[] {
  const { temas, de, ate } = e.prova!
  return bank.filter((p) => p.rating >= de && p.rating <= ate && p.themes.some((t) => temas.includes(t)))
    .map((p) => [(seen[p.id] ? 1 : 0) + rnd(), p] as const).sort((a, b) => a[0] - b[0]).slice(0, PROVA).map((x) => x[1]).sort((a, b) => a.rating - b.rating)
}
export const vencer = (n: number) => setState((s) => { s.trilha = { ...s.trilha, etapa: Math.max(etapaAtual(s), Math.min(5, n + 1)), provas: { ...s.trilha.provas, [n]: today() } } })

/** Com que nível cada resposta da primeira visita começa. `level` é o do curso de finais, `puzzle` o dos primeiros puzzles. */
export const NIVEIS = [
  { t: 'Conheço só as regras', etapa: 1, level: undefined, puzzle: 600 },
  { t: 'Até 1000', etapa: 2, level: 900, puzzle: 800 },
  { t: '1000 a 1400', etapa: 3, level: 1100, puzzle: 1150 },
  { t: '1400 a 1800', etapa: 4, level: 1500, puzzle: 1550 },
  { t: 'Acima de 1800', etapa: 5, level: 1900, puzzle: 1900 },
] as const
export const INTERESSES: { id: string; t: string; d: string; ic: IconName; href: string }[] = [
  { id: 'pecas', t: 'Parar de perder peças', d: 'Achar a peça sem defesa', ic: 'alvo', href: '#/taticas/penduradas' },
  { id: 'tatica', t: 'Enxergar táticas', d: 'Posições com o tema garfo', ic: 'taticas', href: '#/taticas/tema/garfo' },
  { id: 'perco', t: 'Entender por que eu perco', d: 'Ler as suas partidas do Chess.com ou do Lichess', ic: 'raiox', href: '#/perfil' },
  { id: 'ganho', t: 'Ganhar partidas ganhas', d: 'Dar mate com duas torres', ic: 'finais', href: '#/finais/tema/duas-torres' },
  { id: 'abrir', t: 'Começar bem a partida', d: 'Uma abertura, lance a lance', ic: 'repertorio', href: '#/aberturas' },
]
export function comecar(nivel: number) {
  const n = NIVEIS[nivel]
  setState((s) => {
    s.finalsCourse.level = n.level
    if (!s.puzzle.attempts) s.puzzle.rating = n.puzzle
    s.trilha = { ...s.trilha, etapa: n.etapa, primeiro: true }
  })
}
