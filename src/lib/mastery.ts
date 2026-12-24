/**
 * Os quatro estágios de cada dificuldade: corrigir, reter, generalizar e transferir para as partidas.
 * Acertar a mesma posição não basta: cada estágio exige uma prova diferente.
 */
import { learning, NEED, type Learning, type Pattern } from './coach'
import { ownId } from './scan'
import type { GameRecord } from './record'
import type { SrsItem, TrainLog } from './store'

/** Temas do banco que exercitam cada padrão. */
export const PATTERN_THEMES: Record<string, string[]> = {
  solta: ['pecaSolta', 'defesa'], troca: ['pecaSolta', 'pecaPresa', 'defesa'], garfo: ['garfo'], cravada: ['cravada', 'espeto'],
  'mate-sofrido': ['mateEm1', 'mateEm2', 'primeiraFileira', 'defesa'], 'mate-perdido': ['mateEm1', 'mateEm2', 'mateEm3'],
  chance: ['pecaSolta', 'pecaPresa', 'garfo', 'ataqueDescoberto'], material: ['desvio', 'eliminacaoDefensor', 'intermediario', 'atracao'],
  'posicional-abertura': ['abertura'], 'posicional-meio-jogo': ['lanceQuieto', 'defesa'], 'posicional-final': ['finalPeoes', 'finalTorres', 'finalBispos', 'finalCavalos'],
}
export type Stage = 'nao-treinado' | 'correcao' | 'retencao' | 'generalizacao' | 'observacao' | 'consolidado' | 'reincidente'
export const STAGES: Record<Stage, string> = {
  'nao-treinado': 'Não treinado', correcao: 'Em correção', retencao: 'Em retenção', generalizacao: 'Em generalização', observacao: 'Em observação nas partidas', consolidado: 'Consolidado', reincidente: 'Reincidente',
}
export interface Mastery {
  stage: Stage
  corrected: { ok: number; need: number }
  kept: { ok: number; need: number }
  fresh: { ok: number; total: number; need: number }
  learn: Learning
  /** posições do aluno prontas para a prova de retenção, e quando a próxima fica pronta */
  due: number
  nextDue?: number
}
export const FRESH_NEED = 8
export const FRESH_PCT = 0.7

export function masteryOf(p: Pick<Pattern, 'id' | 'spots'>, games: GameRecord[], logs: TrainLog[], srs: Record<string, SrsItem>, now = Date.now()): Mastery {
  const items = p.spots.map((s) => srs['own:' + ownId(s.game, s.move.ply)]).filter(Boolean)
  const need = Math.min(3, Math.max(1, p.spots.length))
  const corrected = items.filter((i) => i.reps > 0).length
  const kept = items.filter((i) => i.kept).length
  const news = logs.filter((l) => l.p === p.id && l.k === 'new').slice(-3)
  const fresh = { ok: news.reduce((x, l) => x + l.ok, 0), total: news.reduce((x, l) => x + l.total, 0), need: FRESH_NEED }
  const learn = learning(games, logs, p.id)
  const wait = items.filter((i) => i.due > now).map((i) => i.due)
  const out = { corrected: { ok: Math.min(corrected, need), need }, kept: { ok: Math.min(kept, need), need }, fresh, learn, due: items.filter((i) => i.due <= now).length, nextDue: wait.length ? Math.min(...wait) : undefined }
  const generalized = fresh.total >= FRESH_NEED && fresh.ok / fresh.total >= FRESH_PCT
  const stage: Stage = learn.status === 'subiu' ? 'reincidente'
    : !items.length && !news.length ? 'nao-treinado'
      : corrected < need ? 'correcao'
        : kept < need ? 'retencao'
          : !generalized ? 'generalizacao'
            : (learn.status === 'caiu' || learn.status === 'zerou') && learn.after.games >= NEED ? 'consolidado' : 'observacao'
  return { ...out, stage }
}
/** O que fazer agora para avançar. */
export function nextAction(p: { id: string }, m: Mastery): { href: string; label: string } | null {
  const own = '#/treinador/treinar/' + p.id
  if (m.stage === 'nao-treinado' || m.stage === 'correcao' || m.stage === 'reincidente') return { href: own, label: 'Corrigir suas posições' }
  if (m.stage === 'retencao' && m.due) return { href: own, label: 'Provar que ficou na memória' }
  if (m.stage === 'retencao' || m.stage === 'generalizacao') return { href: own + '/novas', label: 'Testar com posições novas' }
  return null
}
