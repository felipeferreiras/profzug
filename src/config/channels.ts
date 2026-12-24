/**
 * Perfis de divulgação (Instagram, YouTube, TikTok…). Cada um divulga um link
 * próprio, como  https://seusite/?canal=exemplo-instagram
 * O app registra de onde o aluno veio e, se o canal tiver um estudo em destaque,
 * mostra esse estudo logo na tela inicial.
 *
 * Os dois canais abaixo são exemplos: troque pelos seus perfis.
 */
export type Platform = 'instagram' | 'youtube' | 'tiktok' | 'site' | 'outro'

export interface Channel {
  /** Vai no link (?canal=…). Só letras minúsculas, números e hífen. */
  id: string
  /** Nome que aparece para você nos relatórios. */
  name: string
  platform: Platform
  /** Endereço do perfil, opcional. */
  url?: string
  /** Id de um estudo da biblioteca para destacar a quem chega por este canal. */
  featuredStudy?: string
  /** Link do vídeo que divulga esse estudo, para o aluno poder voltar a ele. */
  featuredVideo?: string
}

export const CHANNELS: Channel[] = [
  { id: 'exemplo-instagram', name: 'Instagram (exemplo)', platform: 'instagram', featuredStudy: 'italiana' },
  { id: 'exemplo-youtube', name: 'YouTube (exemplo)', platform: 'youtube', featuredStudy: 'londres' },
]

export const PLATFORM_PT: Record<Platform, string> = { instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', site: 'Site', outro: 'Outro' }
