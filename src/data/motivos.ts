/** Ideias táticas em uma frase, com o erro mais comum. `t` é o tema no banco de puzzles. */
export interface Motif { name: string; what: string; slip: string; t?: string; href?: string }
export const MOTIFS: { group: string; list: Motif[] }[] = [
  { group: 'Atacar', list: [
    { name: 'Garfo', what: 'Uma peça ameaça duas ao mesmo tempo, e só dá para salvar uma.', slip: 'Esquecer que uma das atacadas pode sair com xeque.', t: 'garfo' },
    { name: 'Cravada', what: 'A peça não pode sair porque atrás dela há algo mais valioso.', slip: 'Contar com a cravada quando o que está atrás não é o rei: a peça pode sair assim mesmo.', t: 'cravada' },
    { name: 'Espeto', what: 'A peça valiosa está na frente, precisa sair e entrega a de trás.', slip: 'Dar o xeque sem ver se a peça de trás ficou protegida.', t: 'espeto' },
    { name: 'Ataque descoberto', what: 'Uma peça sai e abre a linha de outra. A que saiu também ameaça.', slip: 'Olhar só para a linha aberta e perder a peça que se moveu.', t: 'ataqueDescoberto' },
    { name: 'Atração', what: 'Um sacrifício puxa o rei ou outra peça para a casa errada.', slip: 'Calcular só a aceitação. Ele pode recusar.', t: 'atracao' },
    { name: 'Desvio', what: 'A peça que defende é obrigada a largar o posto.', slip: 'Desviar uma peça que não era a única defesa.', t: 'desvio' },
    { name: 'Eliminar o defensor', what: 'Capture ou troque quem segura a posição, depois colha.', slip: 'Trocar sem conferir se outra peça assume a defesa.', t: 'eliminacaoDefensor' },
    { name: 'Abrir a linha', what: 'Tire do caminho a sua própria peça ou o peão, de preferência com ameaça.', slip: 'Abrir linhas perto do próprio rei.', t: 'liberacao' },
    { name: 'Interferência', what: 'Ponha algo entre duas peças dele que se defendem.', slip: 'Não ver que a peça interposta pode ser capturada com xeque.', t: 'interferencia' },
    { name: 'Peça encurralada', what: 'Tire as casas de fuga antes de atacar.', slip: 'Atacar cedo e deixar a peça escapar.', t: 'pecaPresa' },
    { name: 'Última fileira', what: 'O rei preso atrás dos peões não tem para onde ir.', slip: 'Esquecer do próprio rei, que pode estar igual.', t: 'primeiraFileira' },
    { name: 'Lance quieto', what: 'Sem xeque nem captura, mas a ameaça não tem resposta.', slip: 'Descartar tudo o que não é forçado.', t: 'lanceQuieto' },
  ] },
  { group: 'Defender', list: [
    { name: 'Lance intermediário', what: 'Antes de recapturar, um xeque ou uma ameaça maior.', slip: 'Recapturar no automático.', t: 'intermediario' },
    { name: 'Contra-ameaça', what: 'Em vez de defender, crie uma ameaça que ele precisa responder primeiro.', slip: 'Contar errado quem ameaça mais.', t: 'defesa' },
    { name: 'Lance único', what: 'Só um lance segura. Procure por eliminação.', slip: 'Desistir de procurar porque a posição parece perdida.', t: 'defesa' },
    { name: 'Salvar o empate', what: 'Xeque perpétuo, repetição ou material insuficiente.', slip: 'Só procurar vitória.', t: 'igualar' },
  ] },
  { group: 'Finais', list: [
    { name: 'Promoção', what: 'Um peão perto da última fileira muda o valor de tudo.', slip: 'Ignorar xeques no meio da corrida.', t: 'promocao' },
    { name: 'Obrigado a jogar', what: 'Qualquer lance piora a posição de quem tem a vez.', slip: 'Confundir com uma ameaça comum.', t: 'zugzwang' },
    { name: 'Afogamento', what: 'Sem lance legal e sem xeque, é empate. Serve de salvação e de armadilha.', slip: 'Capturar a última peça dele que podia se mover.', href: '#/finais/tema/afogamento' },
  ] },
]
