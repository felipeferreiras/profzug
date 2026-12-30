/**
 * Perguntas de plano por estrutura. `{b5}` é uma casa vista de quem tem as brancas no lado A:
 * com as cores trocadas, ela é espelhada. Os lances errados são errados pela própria estrutura.
 */
export interface PlanQ { ok: string; no: [string, string][] }
export const PLAN_Q: Record<string, PlanQ> = {
  'carlsbad:a': { ok: 'Avançar {b4} e {b5} para deixar um peão fraco em {c6}', no: [['Avançar o peão d para {d5}', 'A casa {d5} está ocupada pelo peão adversário.'], ['Avançar o peão c para ganhar espaço', 'O peão c já foi trocado nesta estrutura.']] },
  'carlsbad:b': { ok: 'Pôr um cavalo em {e4} e jogar na ala do rei, de olho na ruptura {b5}', no: [['Avançar o peão d para {d4}', 'A casa {d4} está ocupada pelo peão adversário.'], ['Romper no centro com o peão e', 'O peão e já foi trocado nesta estrutura.']] },
  'maroczy:a': { ok: 'Manter o espaço e controlar as rupturas {b5} e {d5}', no: [['Trocar logo as peças leves', 'Trocas aliviam quem tem menos espaço, e esse é o adversário.'], ['Avançar o peão d para ganhar mais espaço', 'O peão d já foi trocado nesta estrutura.']] },
  'maroczy:b': { ok: 'Trocar peças leves e preparar {b5} ou {f5}', no: [['Evitar qualquer troca', 'Com menos espaço, as trocas ajudam você.'], ['Romper com o peão c', 'O peão c já foi trocado nesta estrutura.']] },
  'francesa:a': { ok: 'Jogar na ala do rei e manter {d4} defendido', no: [['Avançar o peão d para {d5}', 'A casa {d5} está ocupada pelo peão adversário.'], ['Avançar o peão e para {e6}', 'A casa {e6} está ocupada pelo peão adversário.']] },
  'francesa:b': { ok: 'Atacar a base da cadeia com {c5} e a ponta com {f6}', no: [['Avançar o peão e para {e5}', 'A casa {e5} está ocupada pelo peão adversário.'], ['Avançar o peão d para {d4}', 'A casa {d4} está ocupada pelo peão adversário.']] },
  'india:a': { ok: 'Jogar na ala da dama, com {c4} e {c5}', no: [['Avançar o peão e para {e5}', 'A casa {e5} está ocupada pelo peão adversário.'], ['Avançar o peão d para {d6}', 'A casa {d6} está ocupada pelo peão adversário.']] },
  'india:b': { ok: 'Romper com {f5} e avançar na ala do rei', no: [['Avançar o peão e para {e4}', 'A casa {e4} está ocupada pelo peão adversário.'], ['Avançar o peão d para {d5}', 'A casa {d5} está ocupada pelo peão adversário.']] },
  'siciliana:a': { ok: 'Usar a iniciativa e a casa {d5} para um cavalo', no: [['Avançar o peão d para tomar o centro', 'O peão d já foi trocado nesta estrutura.'], ['Trocar peças e esperar o final', 'Sem iniciativa, o peão central a mais favorece o adversário.']] },
  'siciliana:b': { ok: 'Pressionar a coluna c e preparar a ruptura {d5}', no: [['Avançar o peão c para ganhar espaço', 'O peão c já foi trocado nesta estrutura.'], ['Avançar o peão d até {d4} sem apoio', 'Antes disso ele passa por {d5}, atacado pelo peão de {e4}.']] },
}
/** Escreve as casas do ponto de vista certo: `white` é a cor de quem tem o lado A. */
export const squares = (t: string, aIsWhite: boolean) => t.replace(/\{([a-h])([1-8])\}/g, (_, f: string, r: string) => f + (aIsWhite ? r : 9 - +r))
