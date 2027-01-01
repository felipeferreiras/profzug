/** Ícones de linha (lucide), um tamanho e um traço em todo o app. */
import {
  Castle, ScanSearch, Compass, BookOpen, Clapperboard, Microscope, Star, Settings,
  Flame, Check, X, Lightbulb, RotateCcw, Undo2, ArrowUpDown, Cpu, Target, Trash2, FolderOpen, Link2,
  ExternalLink, Library, Pencil, Save, Share2, Repeat, Globe, ChartColumn, ListChecks, Puzzle, CalendarDays,
  TrendingUp, TriangleAlert, ArrowUp, Brain, ChevronsLeft, ChevronLeft, ChevronRight, ChevronsRight, Play, Menu,
  ChessKnight, ChessRook, Dumbbell, Search, Maximize, Image, Flag, Lock } from 'lucide-react'

const SET = {
  fortaleza: Castle, raiox: ScanSearch, taticas: ChessKnight, treinos: Dumbbell, estrategia: Compass, finais: ChessRook, repertorio: BookOpen,
  estudos: Clapperboard, analise: Microscope, planos: Star, config: Settings, ofensiva: Flame, check: Check, x: X,
  dica: Lightbulb, retry: RotateCcw, undo: Undo2, flip: ArrowUpDown, motor: Cpu, alvo: Target, lixo: Trash2,
  arquivo: FolderOpen, link: Link2, externo: ExternalLink, livro: Library, editar: Pencil, salvar: Save,
  compartilhar: Share2, revisao: Repeat, globo: Globe, temas: ChartColumn, missoes: ListChecks, puzzle: Puzzle,
  plano: CalendarDays, forte: TrendingUp, alerta: TriangleAlert, subir: ArrowUp, revisar: Brain,
  inicio: ChevronsLeft, ant: ChevronLeft, prox: ChevronRight, fim: ChevronsRight, play: Play, mais: Menu, buscar: Search, foco: Maximize, imagem: Image, bandeira: Flag, cadeado: Lock,
} as const

export type IconName = keyof typeof SET

export function Icon({ n, size = 16, className }: { n: IconName; size?: number; className?: string }) {
  const C = SET[n]
  return <C size={size} strokeWidth={1.5} className={'ico' + (className ? ' ' + className : '')} aria-hidden />
}

/** Peça do conjunto cburnett como selo de nível. */
export function PieceBadge({ code, size = 18 }: { code: string; size?: number }) {
  return <img className="piece-badge" src={`pieces/${code}.svg`} width={size} height={size} alt="" />
}
