/**
 * Identidade da plataforma. Troque aqui o nome e os textos: nada no código
 * depende de um canal ou professor específico. O index.html e o título da aba
 * são gerados a partir deste arquivo no build.
 */
export const BRAND = {
  /** Nome completo, usado no menu, no título da aba e nos embeds. */
  name: 'Chess Mission',
  /** Nome curto, para o menu do celular e frases curtas. */
  short: 'Chess Mission',
  /** Linha abaixo do nome no menu. */
  tagline: 'Análise e treino de xadrez',
  /** Descrição para buscadores e prévias de link. */
  description: 'Análise do seu perfil no Chess.com e no Lichess, táticas, finais, estratégia e estudos interativos.',
  /** Identificador sem espaços: chave do app no Lichess (OAuth) e nome de arquivos exportados. */
  slug: 'fortaleza-xadrez',
  /** Endereço público, para buscadores e prévias de link. */
  site: 'https://chessmission.com',
  /** E-mail de contato (planos para turmas). Vazio esconde o botão. */
  contact: '' as string,
} as const
