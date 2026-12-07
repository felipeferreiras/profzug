/**
 * Estudos do Zug — complementos dos vídeos. PGN com comentários e desenhos no
 * formato do Lichess ([%cal Ge2e4] setas, [%csl Rd4] círculos), então dá para
 * importar/exportar entre a Fortaleza e o Lichess sem perder nada.
 * Tag [Treino "w"|"b"] = pode ser treinado como repertório.
 */
export interface StudySeed {
  id: string
  title: string
  subtitle: string
  tags: string[]
  video?: string
  chapters: { title: string; pgn: string }[]
}

export const STUDIES: StudySeed[] = [
  {
    id: 'italiana',
    title: 'Jogo Italiano: o plano c3 + d4',
    subtitle: 'A abertura mais clássica do xadrez, explicada lance a lance.',
    tags: ['Abertura', 'Brancas', 'Iniciante'],
    chapters: [
      {
        title: 'Linha principal (Giuoco Piano)',
        pgn: `[Event "Estudo do Zug"]
[Treino "w"]

{ O Jogo Italiano mira f7, o ponto mais fraco das pretas no começo. }
1. e4 { [%csl Gd5,Gf5] Ocupa o centro e abre a dama e o bispo. } 1... e5 2. Nf3 { Desenvolve com ameaça ao peão e5. [%cal Gf3e5] } 2... Nc6 3. Bc4 { [%cal Gc4f7] O bispo italiano: mira f7. } 3... Bc5 { As pretas copiam a ideia, mirando f2. [%cal Rc5f2] } 4. c3 { O lance-chave: prepara d4 para construir um centro forte. [%cal Gc3d4,Gd2d4] } (4. O-O { Também é bom, mas sem o plano d4 imediato. }) 4... Nf6 { Contra-ataca e4. [%cal Rf6e4] } 5. d4 { Agora sim! O centro se abre com as peças brancas mais ativas. } 5... exd4 6. cxd4 { Centro clássico: peões em d4 e e4. [%csl Gd4,Ge4] } 6... Bb4+ { Xeque para trocar peças e aliviar a pressão. } 7. Bd2 { Simples e sólido. } (7. Nc3 { O ataque Møller: muito afiado, para quem gosta de aventura. }) 7... Bxd2+ 8. Nbxd2 d5! { O contragolpe certo: atacar o centro antes que ele avance. [%cal Rd5e4,Rd5c4] } 9. exd5 Nxd5 10. Qb3 { Pressão em d5 e b7. [%cal Gb3d5,Gb3b7] } 10... Nce7 11. O-O O-O 12. Rfe1 { Torre na coluna semiaberta. Posição equilibrada; as brancas têm mais espaço e o peão isolado em d4 é ao mesmo tempo força e alvo. } 12... c6 *`,
      },
    ],
  },
  {
    id: 'dois-cavalos',
    title: 'Dois Cavalos: o Fried Liver e a defesa correta',
    subtitle: 'O ataque que derruba iniciantes — e como as pretas se salvam.',
    tags: ['Abertura', 'Armadilha', 'Pretas'],
    chapters: [
      {
        title: 'O ataque 4.Cg5 e a defesa 5...Ca5!',
        pgn: `[Event "Estudo do Zug"]
[Treino "b"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 { A Defesa dos Dois Cavalos: contra-ataque em e4. } 4. Ng5 { [%cal Gg5f7,Gc4f7] Cavalo e bispo miram f7 juntos. } 4... d5 { A única defesa boa: fechar a diagonal do bispo. } 5. exd5 Na5! { O lance correto: tira o cavalo do ataque e ataca o bispo. [%cal Ga5c4] } (5... Nxd5? { Natural, mas errado. } 6. Nxf7! { O Fried Liver: o cavalo se sacrifica em f7. [%csl Rf7] } 6... Kxf7 7. Qf3+ { [%cal Rf3f7] } 7... Ke6 8. Nc3 { O rei preto está no meio do tabuleiro e cercado. Na prática, as brancas ganham muitas vezes. }) 6. Bb5+ c6 7. dxc6 bxc6 8. Be2 h6 { Expulsa o cavalo; as pretas entregaram um peão, mas ganham tempo e desenvolvimento. } 9. Nf3 e4 10. Ne5 Bd6 { Compensação clara pelas pretas. Moral: no xadrez, o contra-ataque é a melhor defesa. } *`,
      },
    ],
  },
  {
    id: 'londres',
    title: 'Sistema Londres: estrutura e plano',
    subtitle: 'Um sistema que você joga contra quase tudo.',
    tags: ['Abertura', 'Brancas', 'Sistema'],
    chapters: [
      {
        title: 'A estrutura básica',
        pgn: `[Event "Estudo do Zug"]
[Treino "w"]

1. d4 d5 2. Bf4 { O bispo sai ANTES de e3 — senão ele fica preso. [%cal Gc1f4] } 2... Nf6 3. e3 e6 4. Nf3 c5 { As pretas atacam o centro. } 5. c3 { A pirâmide: c3–d4–e3. [%csl Gc3,Gd4,Ge3] } 5... Nc6 6. Nbd2 Bd6 { As pretas oferecem a troca de bispos. } 7. Bg3 { Mantém o bispo e, se ...Bxg3, hxg3 abre a coluna h! [%cal Gh1h7] } 7... O-O 8. Bd3 { Desenvolvimento completo. Plano: Ce5, f4 e ataque na ala do rei. [%cal Gf3e5,Gf2f4] } *`,
      },
    ],
  },
  {
    id: 'mate-pastor',
    title: 'Defendendo o Mate Pastor',
    subtitle: 'Como punir a dama que sai cedo.',
    tags: ['Abertura', 'Iniciante', 'Pretas'],
    chapters: [
      {
        title: 'A defesa ...g6 e o contra-ataque',
        pgn: `[Event "Estudo do Zug"]
[Treino "b"]

1. e4 e5 2. Qh5 { A dama sai cedo, ameaçando e5 e preparando Bc4. [%cal Rh5e5,Rh5f7] } 2... Nc6 { Defende e5. } 3. Bc4 { Agora a ameaça é Dxf7#. [%csl Rf7] } 3... g6! { Expulsa a dama COM ganho de tempo. } (3... Nf6?? 4. Qxf7# { O mate pastor. }) 4. Qf3 { Nova ameaça em f7. } 4... Nf6 { Defende f7 e desenvolve. [%cal Gf6h5] } 5. Ne2 Bg7 { Bispo em fianqueto. } 6. Nbc3 d6 7. d3 Bg4! { Ataca a dama de novo. Quem tirou a dama cedo vai perder tempo com ela o jogo todo. [%cal Rg4f3] } 8. Qg3 *`,
      },
    ],
  },
  {
    id: 'opera',
    title: 'A partida da Ópera — Morphy, 1858',
    subtitle: 'Desenvolvimento, linhas abertas e um mate inesquecível.',
    tags: ['Partida clássica', 'Estratégia', 'Tática'],
    chapters: [
      {
        title: 'Morphy x Duque de Brunswick e Conde Isouard',
        pgn: `[Event "Paris, Ópera Italiana"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duque Karl de Brunswick e Conde Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 { Defesa Philidor. } 3. d4 Bg4?! { Prende o cavalo, mas vai entregar o par de bispos. } 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 { [%cal Gc4f7,Gf3f7] Ameaça Dxf7#. } 6... Nf6 7. Qb3! { Ataque duplo: f7 e b7. [%cal Gb3f7,Gb3b7] } 7... Qe7 8. Nc3 { Morphy prefere desenvolver a ganhar um peão. } 8... c6 9. Bg5 { Crava o cavalo. [%cal Gg5f6,Gf6e7] } 9... b5? 10. Nxb5! { Sacrifício para abrir linhas. } 10... cxb5 11. Bxb5+ Nbd7 12. O-O-O { Torre direto na coluna d. [%cal Gd1d7] } 12... Rd8 13. Rxd7! Rxd7 14. Rd1 { Mais uma peça entra no ataque. } 14... Qe6 15. Bxd7+ Nxd7 16. Qb8+!! { O sacrifício final. [%csl Gb8] } 16... Nxb8 17. Rd8# { Mate com as duas últimas peças. Todas as peças brancas jogaram; as pretas mal saíram de casa. } 1-0`,
      },
    ],
  },
  {
    id: 'imortal',
    title: 'A Imortal — Anderssen, 1851',
    subtitle: 'Entregar duas torres, um bispo e a dama… e dar mate.',
    tags: ['Partida clássica', 'Ataque', 'Sacrifício'],
    chapters: [
      {
        title: 'Anderssen x Kieseritzky, Londres 1851',
        pgn: `[Event "Londres"]
[Date "1851.06.21"]
[White "Adolf Anderssen"]
[Black "Lionel Kieseritzky"]
[Result "1-0"]

1. e4 e5 2. f4 { Gambito do Rei: o romantismo do séc. XIX. } 2... exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1! { Entrega o bispo para ganhar tempo. } 11... cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 { [%cal Gd5c7,Gd5e7] } 17... Qxb2 18. Bd6!! { Entrega as duas torres! } 18... Bxg1 19. e5! Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+!! Nxf6 23. Be7# { Mate com bispo e dois cavalos. A Imortal. } 1-0`,
      },
    ],
  },
  {
    id: 'modelo-video',
    title: 'Modelo: estudo complementar de vídeo',
    subtitle: 'Use como base para o estudo que acompanha cada vídeo do canal.',
    tags: ['Modelo', 'Vídeo'],
    chapters: [
      {
        title: 'Posição do vídeo',
        pgn: `[Event "Estudo do vídeo"]
[FEN "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"]
[SetUp "1"]

{ [%csl Rf7] Posição do vídeo: as pretas acabaram de jogar ...Cf6?? Encontre o lance das brancas antes de avançar. } 4. Qxf7# { Mate pastor. No vídeo eu explico por que ...g6 era obrigatório. } 1-0`,
      },
    ],
  },
]
