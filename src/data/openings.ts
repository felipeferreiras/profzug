/** Nomes de aberturas em pt-BR (famílias) e temas de puzzles. */
export const OPENINGS_PT: Record<string, string> = {
  'Sicilian Defense': 'Defesa Siciliana', 'Sicilian Defence': 'Defesa Siciliana',
  'Italian Game': 'Jogo Italiano', 'Giuoco Piano': 'Giuoco Piano',
  'Ruy Lopez': 'Ruy López (Espanhola)', 'Spanish Game': 'Ruy López (Espanhola)', 'Ruy Lopez Opening': 'Ruy López (Espanhola)',
  'French Defense': 'Defesa Francesa', 'Caro-Kann Defense': 'Defesa Caro-Kann', 'Caro Kann Defense': 'Defesa Caro-Kann',
  "Queen's Gambit": 'Gambito da Dama', "Queen's Gambit Declined": 'Gambito da Dama Recusado', "Queen's Gambit Accepted": 'Gambito da Dama Aceito',
  'Queens Gambit': 'Gambito da Dama', 'Queens Gambit Declined': 'Gambito da Dama Recusado', 'Queens Gambit Accepted': 'Gambito da Dama Aceito',
  'London System': 'Sistema Londres', 'Scandinavian Defense': 'Defesa Escandinava',
  "King's Indian Defense": 'Índia do Rei', 'Kings Indian Defense': 'Índia do Rei', "King's Indian Attack": 'Ataque Índio do Rei', 'Kings Indian Attack': 'Ataque Índio do Rei',
  "Queen's Indian Defense": 'Índia da Dama', 'Nimzo-Indian Defense': 'Nimzoíndia', 'Nimzo Indian Defense': 'Nimzoíndia',
  'Pirc Defense': 'Defesa Pirc', 'Modern Defense': 'Defesa Moderna', 'Philidor Defense': 'Defesa Philidor',
  "Petrov's Defense": 'Defesa Petrov', 'Petrovs Defense': 'Defesa Petrov', 'Russian Game': 'Defesa Petrov',
  'Scotch Game': 'Abertura Escocesa', 'English Opening': 'Abertura Inglesa', "Bishop's Opening": 'Abertura do Bispo', 'Bishops Opening': 'Abertura do Bispo',
  'Vienna Game': 'Jogo de Viena', "Queen's Pawn Game": 'Peão da Dama', 'Queens Pawn Opening': 'Peão da Dama', "Queen's Pawn Opening": 'Peão da Dama',
  "King's Pawn Game": 'Peão do Rei', 'Kings Pawn Opening': 'Peão do Rei', "King's Pawn Opening": 'Peão do Rei',
  'Four Knights Game': 'Quatro Cavalos', 'Three Knights Opening': 'Três Cavalos', 'Two Knights Defense': 'Defesa dos Dois Cavalos',
  'Alekhine Defense': 'Defesa Alekhine', "Alekhine's Defense": 'Defesa Alekhine', 'Dutch Defense': 'Defesa Holandesa',
  'Slav Defense': 'Defesa Eslava', 'Semi-Slav Defense': 'Semi-Eslava', 'Grunfeld Defense': 'Defesa Grünfeld', 'Grünfeld Defense': 'Defesa Grünfeld',
  'Benoni Defense': 'Defesa Benoni', 'Benko Gambit': 'Gambito Benko', 'Catalan Opening': 'Abertura Catalã',
  "King's Gambit": 'Gambito do Rei', 'Kings Gambit': 'Gambito do Rei', 'Englund Gambit': 'Gambito Englund', 'Owen Defense': 'Defesa Owen',
  'Center Game': 'Jogo do Centro', 'Danish Gambit': 'Gambito Dinamarquês', 'Ponziani Opening': 'Abertura Ponziani',
  'Bird Opening': 'Abertura Bird', 'Zukertort Opening': 'Abertura Zukertort', 'Reti Opening': 'Abertura Réti', 'Réti Opening': 'Abertura Réti',
  'Nimzowitsch-Larsen Attack': 'Ataque Nimzowitsch-Larsen', 'Trompowsky Attack': 'Ataque Trompowsky', 'Colle System': 'Sistema Colle',
  'Elephant Gambit': 'Gambito do Elefante', 'Latvian Gambit': 'Gambito Letão', 'Hungarian Opening': 'Abertura Húngara',
  'Polish Opening': 'Abertura Polonesa', 'Van Geet Opening': 'Abertura Van Geet', 'Mieses Opening': 'Abertura Mieses',
  "Scholar's Mate": 'Mate Pastor', 'Scholars Mate': 'Mate Pastor', 'Blackmar-Diemer Gambit': 'Gambito Blackmar-Diemer',
  'Indian Defense': 'Defesa Índia', 'Horwitz Defense': 'Defesa Horwitz', 'Rat Defense': 'Defesa do Rato', 'Robatsch Defense': 'Defesa Moderna',
  'Nimzowitsch Defense': 'Defesa Nimzowitsch', 'St. George Defense': 'Defesa São Jorge', 'Goring Gambit': 'Gambito Göring', 'Evans Gambit': 'Gambito Evans',
}
export function openingPt(name: string): string {
  if (!name) return 'Desconhecida'
  if (OPENINGS_PT[name]) return OPENINGS_PT[name]
  for (const k of Object.keys(OPENINGS_PT)) if (name.startsWith(k)) return OPENINGS_PT[k]
  return name
}

export const THEMES: Record<string, string> = {
  mateEm1: 'Mate em 1', mateEm2: 'Mate em 2', primeiraFileira: 'Mate do corredor', mateAbafado: 'Mate abafado', sacrificio: 'Sacrifício',
  garfo: 'Garfo', espeto: 'Espeto', cravada: 'Cravada', ataqueDescoberto: 'Ataque descoberto', xequeDescoberto: 'Xeque descoberto',
  mateBoden: 'Mate de Boden', mateArabe: 'Mate árabe', mateAnastasia: 'Mate de Anastasia', mateLegal: 'Mate de Légal',
  rupturaPeoes: 'Ruptura de peões', final: 'Final', promocao: 'Promoção', subpromocao: 'Subpromoção', abertura: 'Armadilha de abertura',
  grandeDiagonal: 'Grande diagonal', peao: 'Tática de peão', desvio: 'Desvio', eliminacaoDefensor: 'Eliminação do defensor',
  mateEm3: 'Mate em 3', xequeDuplo: 'Xeque duplo', pecaSolta: 'Peça sem defesa', pecaPresa: 'Peça sem saída', atracao: 'Atração', interferencia: 'Interferência',
  intermediario: 'Lance intermediário', liberacao: 'Liberação de linha', raioX: 'Raio-X', reiExposto: 'Rei exposto', ataqueRei: 'Ataque ao rei', f2f7: 'Ataque a f2 ou f7',
  defesa: 'Defesa', lanceQuieto: 'Lance quieto', zugzwang: 'Zugzwang', peaoAvancado: 'Peão avançado', finalPeoes: 'Final de peões', finalTorres: 'Final de torres',
  finalBispos: 'Final de bispos', finalCavalos: 'Final de cavalos', finalDamas: 'Final de damas', meioJogo: 'Meio-jogo', igualar: 'Salvar a posição',
}
