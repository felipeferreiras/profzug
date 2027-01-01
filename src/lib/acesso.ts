/**
 * Quem pode abrir o quê. Sem entrar na conta, só a apresentação, os planos, a conta e os créditos.
 * É uma porta de tela: o que tem custo ou é de alguém (progresso, assinatura) o servidor confere de novo.
 */
import { useState } from 'react'
import { useConta } from './conta'
import { donoAqui } from './nuvem'

const LIVRE = new Set(['conhecer', 'planos', 'conta', 'config'])
/** Só existe no site de teste, onde não há cadastro: deixa ver as telas de dentro. */
export const PREVIA = import.meta.env?.VITE_PREVIA === '1'
const CHAVE = 'previa-dentro'
const passou = () => { try { return PREVIA && sessionStorage.getItem(CHAVE) === '1' } catch { return false } }
export const passarNaPrevia = () => { sessionStorage.setItem(CHAVE, '1'); location.reload() }

export type Acesso = 'dentro' | 'fora' | 'vendo' | 'falhou'
/** `vendo`: o servidor ainda não respondeu. Quem já usou a conta neste navegador entra sem esperar, e também sem internet. */
export function useAcesso(): Acesso {
  const { d, falhou } = useConta()
  const [previa] = useState(passou)
  if (previa) return 'dentro'
  if (d) return d.ativo && !d.user ? 'fora' : 'dentro'
  return donoAqui() ? 'dentro' : falhou ? 'falhou' : 'vendo'
}
export const livre = (rota: string) => LIVRE.has(rota)
