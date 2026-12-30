/** Táticas por ciclos: prova de entrada, conjunto fixo, ciclos cada vez mais curtos, descanso e provas depois. */
import { useEffect, useMemo, useRef, useState } from 'react'
import Coach from '../../components/Coach'
import NextSteps from '../../components/NextSteps'
import { logOutcome } from '../../lib/aprendizado'
import Solve from './Solve'
import { MOTIFS } from '../../data/motivos'
import { THEMES } from '../../data/openings'
import { useBank } from '../../lib/bank'
import { forecast, gap, gaveUp, paceOf, isVague, parts, reasons, FAST_FROM, KEEP_N, LAST, MIN_SET, REDO_DAYS, TARGETS, TEST_N, answer, archive, buildSet, byTheme, cur, dayOf, diff, drawTest, extend, freeze, closedTitle, placeOf, gain, isTrapTurn, itemsOf, keepSet, mixOf, nextCycle, nextId, phase, quant, limitFor, live, guard, sameDemand, stockOf, verdicts, start, stats, stubborn, targetOf, tooFast, type Campaign, type Item, type Test, type TestKind, type Trap } from '../../lib/ciclos'
import { levelGuess } from '../../lib/finais'
import { useLimits } from '../../lib/usage'
import { getState, setState, useStore, useToday, gainXp } from '../../lib/store'

const B = '#/taticas/ciclos'
const br = (d: string) => d.split('-').reverse().join('/')
const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`
const pct = (n: number) => `${Math.round(n)}%`
const mins = (s: number) => (s < 1 ? 'menos de 1 s' : s < 60 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`)
/** Conferir a resposta também gasta tempo. */
const CHECK = 12

function useItems(): Map<string, Item> | null | 'erro' {
  const bank = useBank()
  const [traps, setTraps] = useState<Trap[] | null>(null)
  const [alt, setAlt] = useState<Record<string, string[]>>({})
  const [err, setErr] = useState(false)
  useEffect(() => {
    let live = true
    Promise.all([import('../../data/armadilhas.json'), import('../../data/banco-extra.json')]).then(([m, x]) => { if (live) { setAlt(x.default.alt as unknown as Record<string, string[]>); setTraps(m.default as unknown as Trap[]) } }, () => live && setErr(true))
    return () => { live = false }
  }, [])
  return useMemo(() => (err ? 'erro' : bank && traps ? new Map(itemsOf(bank, traps, alt).map((x) => [x.id, x])) : null), [bank, traps, alt, err])
}

export default function Cycles({ args }: { args: string[] }) {
  const items = useItems()
  const c = useStore((s) => s.ciclos.cur)
  // o conjunto é conferido com o banco ao abrir: nada sai em silêncio
  useEffect(() => {
    if (!c || !items || items === 'erro') return
    const g = guard(c, items)
    if (g !== c) setState((s) => { if (s.ciclos.cur?.id === g.id) s.ciclos.cur = g })
  }, [c, items])
  if (args[0] === 'ideias') return <Ideas />
  if (items === 'erro') return <div className="notice err">As posições não carregaram. Confira a conexão e recarregue a página.</div>
  if (!items) return <p className="muted">Carregando posições…</p>
  if (args[0] === 'treino' && c) return <Session items={items} />
  if (args[0] === 'entrada') return <Exam kind="entrada" items={items} />
  const p = c && phase(c)
  if (c && (args[0] === 'final' || args[0] === 'lembrar' || args[0] === 'novo')) return <After key={args[0]} kind={args[0]} open={p?.k === 'fim' && p.test === args[0]} items={items} />
  return c ? <Panel c={c} items={items} /> : <Begin items={items} />
}

/** Decide ao entrar: registrar a prova muda a fase, e o resultado precisa continuar na tela. */
function After({ kind, open, items }: { kind: TestKind; open: boolean; items: Map<string, Item> }) {
  const [ok] = useState(open)
  return ok ? <Exam kind={kind} items={items} /> : <><Coach text="Esta prova ainda não está aberta." /><NextSteps steps={[{ href: B, label: 'Voltar aos ciclos' }]} /></>
}

/* ---------- começo ---------- */
const HOW = [
  'Você resolve um conjunto de posições em cerca de quatro semanas. O que resolver vira o seu conjunto, e ele não muda mais.',
  'Descansa um dia inteiro no ritmo fiel ao livro. No flexível, o ciclo seguinte abre já no dia seguinte.',
  'Repete o mesmo conjunto, na mesma ordem, em metade do prazo. Todas as posições, também as que acertou.',
  'Segue assim: 28 dias, 14, 7, 4, 2, 1 e 1. O sexto e o sétimo ciclos têm a mesma meta de um dia. Termina quando o conjunto couber em um dia ou no sétimo ciclo.',
  'Do primeiro ao quinto ciclo, calcule a linha até o fim. No sexto e no sétimo, vale reconhecer a ideia.',
]
function How() {
  return (
    <div className="card">
      <h3>Como funciona</h3>
      <ol style={{ margin: 0, paddingLeft: 20 }}>{HOW.map((h) => <li key={h} style={{ margin: '6px 0' }}>{h}</li>)}</ol>
      <p className="small" style={{ margin: '12px 0 0' }}>O tema nunca aparece antes da resposta. Algumas posições pedem defesa, e em outras o golpe tentador não funciona.</p>
      <p className="tiny muted" style={{ margin: '8px 0 0' }}>O protocolo segue o Woodpecker Method, de Axel Smith e Hans Tikkanen. As posições são do banco aberto do Lichess, e não do livro. Ninguém pode prometer quantos pontos de rating isso rende.</p>
    </div>
  )
}
function Begin({ items }: { items: Map<string, Item> }) {
  const s = useStore((x) => x.ciclos)
  const lim = useLimits()
  const [week, setWeek] = useState(150)
  const [days, setDays] = useState(5)
  const [mode, setMode] = useState<Campaign['mode']>('livre')
  const [scale, setScale] = useState(1)
  const e = s.entry
  if (!e) return (
    <div className="col" style={{ maxWidth: 760, gap: 18 }}>
      <Coach text={`Primeiro, uma prova curta: ${TEST_N} posições novas, sem dica e sem dizer o tema. Ela mede o seu nível e o seu ritmo para montar o conjunto. Não gasta os puzzles do dia.`} />
      <div className="row"><a className="btn pri" href={B + '/entrada'}>Fazer a prova de entrada</a><a className="btn" href={B + '/ideias'}>Rever as ideias táticas</a></div>
      <How />
      <Old />
    </div>
  )
  const pace = paceOf(e)
  const secs = pace.secs + CHECK
  const cap = limitFor(week, secs, e.level, lim.set, stockOf([...items.values()], e.level))
  const fit = cap.size
  const size = Math.max(MIN_SET, Math.round((fit * scale) / 5) * 5)
  const m = mixOf(e.level)
  const base = e.ok / e.n < 0.35 || e.level < 700
  const go = () => {
    const seen = getState().puzzle.seen
    const old = getState().ciclos.past.length ? Object.keys(seen) : []
    const order = buildSet([...items.values()], e.level, size, seen, old.length > 1200 ? [] : old)
    setState((x) => { x.ciclos.cur = start({ mode, minutes: week, days, level: e.level, order }) })
    window.location.hash = B
  }
  return (
    <div className="col" style={{ maxWidth: 760, gap: 18 }}>
      <Coach text={`Prova de entrada em ${br(e.day)}: ${e.ok} de ${e.n}. Nível de táticas perto de ${Math.round(e.level / 10) * 10}${pace.sure ? `, e você leva até ${mins(e.secs)} na maioria das posições` : ''}.${e.traps[1] ? ` Das ${e.traps[1]} armadilhas, evitou ${e.traps[0]}.` : ''}`} />
      {!pace.sure && <div className="notice">Você respondeu {e.tried ?? 'poucas'} de {e.n} posições, e isso não basta para medir o seu ritmo. O conjunto abaixo conta {mins(pace.secs)} por posição, com folga. Para um tamanho mais justo, refaça a prova tentando todas.</div>}
      {base && <div className="notice">Faltaram ideias básicas. O método rende mais para quem já conhece os temas: passe antes pelas <a href={B + '/ideias'}>ideias táticas</a> e refaça a prova. Você também pode começar já, com posições fáceis.</div>}
      {e.weak.length > 0 && <p className="small" style={{ margin: 0 }}>Mais erros em: {e.weak.map((t, i) => <span key={t}>{i > 0 && ', '}<a href={`#/taticas/tema/${t}`}>{THEMES[t] ?? t}</a></span>)}.</p>}
      <div className="card col">
        <h3 style={{ margin: 0 }}>Monte o seu conjunto</h3>
        <div className="grid g2">
          <label className="small">Tempo por semana<select className="input" value={week} onChange={(x) => setWeek(+x.target.value)}>{[60, 90, 150, 240, 360, 480, 600].map((v) => <option key={v} value={v}>{v < 60 ? `${v} min` : `${(v / 60).toLocaleString('pt-BR')} h`}</option>)}</select></label>
          <label className="small">Dias por semana<select className="input" value={days} onChange={(x) => setDays(+x.target.value)}>{[2, 3, 4, 5, 6, 7].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label className="small">Tamanho<select className="input" value={scale} onChange={(x) => setScale(+x.target.value)}><option value={0.6}>Menor, com folga</option><option value={1}>O que cabe em 4 semanas</option></select></label>
          <label className="small">Ritmo<select className="input" value={mode} onChange={(x) => setMode(x.target.value as Campaign['mode'])}><option value="livre">Flexível</option><option value="fiel">Fiel ao livro</option></select></label>
        </div>
        <p className="small muted" style={{ margin: 0 }}>{mode === 'fiel' ? 'Fiel: entre um ciclo e outro, um dia inteiro sem xadrez, nem finais nem partidas.' : 'Flexível: o ciclo seguinte abre já no dia seguinte, e o resto do treino continua. Passar do prazo não apaga nada.'}</p>
        <p style={{ margin: 0 }}><b>{size} posições</b>, cerca de {Math.max(1, Math.ceil(size / (4 * days)))} por dia de treino. {pct(m.easy * 100)} fáceis para você, {pct(m.mid * 100)} do seu nível{m.hard ? ` e ${pct(m.hard * 100)} difíceis` : ''}. Começa pelas fáceis: elas são o que mais aparece nas partidas.</p>
        <p className="tiny muted" style={{ margin: 0 }}>{cap.by === 'plano' ? <>O limite aqui é o plano: até {lim.set} posições por conjunto. <a href="#/planos">Comparar planos</a>. </> : cap.by === 'nivel' ? `O tempo daria para mais, mas até ${fit} é o que recomendamos no seu nível. ` : cap.by === 'estoque' ? `O limite aqui é o banco: há ${fit} posições no seu nível. ` : 'O limite aqui é o tempo que você informou. '}As posições do conjunto não gastam os puzzles do dia, em nenhum ciclo.</p>
        <div className="row"><button className="btn pri" onClick={go}>Começar o ciclo 1</button><a className="btn ghost" href={B + '/entrada'}>Refazer a prova</a></div>
      </div>
      <How />
      <Old />
    </div>
  )
}
function Old() {
  const past = useStore((s) => s.ciclos.past)
  if (!past.length) return null
  return <div className="card"><h3>Conjuntos anteriores</h3>{past.map((p) => <p key={p.id} className="small" style={{ margin: '6px 0' }}>{br(p.day)}: {p.size} posições, {p.first.length} {p.first.length === 1 ? 'ciclo' : 'ciclos'}. Primeiro lance certo de {p.first[0]}% a {p.first[p.first.length - 1]}%, tempo por posição{p.secs.length > 5 ? ', com a linha inteira,' : ''} {sameDemand(p.secs).every((x) => x > 0) ? `de ${mins(p.secs[0])} a ${mins(sameDemand(p.secs).slice(-1)[0])}` : 'sem respostas suficientes para medir'}.</p>)}</div>
}

/* ---------- painel ---------- */
function Panel({ c, items }: { c: Campaign; items: Map<string, Item> }) {
  const day = useToday()
  const p = phase(c, day)
  const lim = useLimits()
  const [sure, setSure] = useState(false)
  const set = (f: (c: Campaign) => Campaign) => setState((s) => { if (s.ciclos.cur) s.ciclos.cur = f(s.ciclos.cur) })
  const shut = () => setState((s) => {
    if (!s.ciclos.cur) return
    s.ciclos.cur = freeze(s.ciclos.cur)
    if (s.last?.href === B + '/treino') s.last = { ...s.last, title: closedTitle(s.ciclos.cur), done: true }
  })
  const more = () => set((x) => extend(x, buildSet([...items.values()], x.level, Math.min(40, lim.set - x.order.length), getState().puzzle.seen, x.order)))
  const quit = () => setState((s) => { if (!s.ciclos.cur) return; if (s.ciclos.cur.frozen) s.ciclos.past = [archive(s.ciclos.cur), ...s.ciclos.past].slice(0, 20); s.ciclos.cur = undefined; s.ciclos.entry = undefined })
  const st = stats(c)
  const weak = byTheme(c, items).slice(0, 5)
  const hard = stubborn(c)
  const lastKeep = c.tests.filter((t) => t.kind === 'lembrar').pop()
  const fin = c.tests.find((t) => t.kind === 'final')
  const left = p.k === 'ativo' ? p.target - p.used + 1 : 0
  const gone = Object.values(c.out ?? {})
  const fresh = c.tests.filter((t) => t.kind === 'novo').pop()
  const fc = forecast(c)
  const v = verdicts(c, getState().ciclos.entry)
  return (
    <div className="col" style={{ gap: 18 }}>
      {c.order.length > lim.set && <div className="notice">Este conjunto tem {c.order.length} posições e o plano atual monta conjuntos de até {lim.set}. Ele continua inteiro até o fim, sem cortes. O limite vale para o próximo conjunto. <a href="#/planos">Comparar planos</a></div>}
      {gone.length > 0 && <div className="notice">{gone.length === 1 ? 'Uma posição foi anulada' : `${gone.length} posições foram anuladas`} porque {gone.includes('saiu') ? 'saiu do banco' : 'a solução foi corrigida'}. Ela sai da conta de todos os ciclos, para a comparação continuar justa. A ordem das outras não mudou.</div>}
      <div className="card col">
        {p.k === 'ativo' && (
          <>
            <span className="meta">Ciclo {p.n}{p.n > LAST ? ' (manutenção)' : ` de no máximo ${LAST}`}</span>
            <h2 style={{ margin: 0 }}>{p.done} de {p.total} posições</h2>
            <div className="bar" role="progressbar" aria-valuenow={p.done} aria-valuemin={0} aria-valuemax={p.total} aria-label="Posições trabalhadas"><i style={{ width: `${(100 * p.done) / p.total}%` }} /></div>
            <p style={{ margin: 0 }}>{left > 0 ? <>Dia {p.used} de {p.target}. {p.doneToday >= p.today ? `Meta de hoje cumprida: ${p.doneToday}.` : <>Hoje: <b>{p.today - p.doneToday} posições</b>{p.doneToday ? `, além das ${p.doneToday} já feitas` : ''}.</>}</> : `O prazo era de ${dias(p.target)}. Siga de onde parou: nada se perde, e o próximo ciclo ajusta o ritmo.`}</p>
            {fc && <p className="small muted" style={{ margin: 0 }}>No seu ritmo atual, faltam cerca de {dias(fc.days)} e {mins(fc.secs)} de treino.{fc.late ? ' Passa do prazo deste ciclo. Não há punição: o que conta é chegar ao fim com precisão.' : ''}</p>}
            {tooFast(c) && <div className="notice">Você está mais rápido, mas acerta menos que no ciclo anterior. Diminua o passo até a precisão voltar.</div>}
            <div className="row"><a className="btn pri" href={B + '/treino'}>{p.done ? 'Continuar' : 'Começar'}</a>
              {!c.frozen && p.done >= MIN_SET && <button className="btn" onClick={() => shut()}>Fechar o conjunto com {p.done}</button>}
            </div>
            {!c.frozen && <p className="tiny muted" style={{ margin: 0 }}>{p.done < MIN_SET ? `A partir de ${MIN_SET} trabalhadas você pode fechar o conjunto antes.` : 'Se as quatro semanas acabarem antes, feche com o que já passou por você: esse é o seu conjunto.'}</p>}
          </>
        )}
        {p.k === 'formar' && (
          <>
            <span className="meta">Ciclo 1 completo</span>
            <h2 style={{ margin: 0 }}>{p.done} posições trabalhadas em {dias(diff(cur(c).start, dayOf()) + 1)}</h2>
            <p style={{ margin: 0 }}>{diff(cur(c).start, dayOf()) < 21 && p.done < lim.set ? 'Você foi mais rápido que as quatro semanas. Pode acrescentar posições ou fechar o conjunto assim.' : 'Feche o conjunto. Ele fica igual até o fim.'}</p>
            <div className="row"><button className="btn pri" onClick={() => shut()}>Fechar o conjunto</button>{p.done < lim.set && <button className="btn" onClick={more}>Acrescentar {Math.min(40, lim.set - p.done)}</button>}</div>
          </>
        )}
        {p.k === 'descanso' && (
          <>
            <span className="meta">Ciclo {p.n - 1} concluído</span>
            <h2 style={{ margin: 0 }}>{c.mode === 'fiel' && day > cur(c).end! ? 'Hoje é dia de descanso' : c.mode === 'fiel' ? 'Amanhã é dia de descanso' : `O ciclo ${p.n} abre amanhã`}</h2>
            <p style={{ margin: 0 }}>{c.mode === 'fiel' ? `${day > cur(c).end! ? 'Um dia inteiro sem xadrez, de nenhum tipo.' : 'Um dia inteiro sem xadrez, de nenhum tipo. O treino de hoje ainda vale.'} Retome em ${br(p.until)}.` : 'As táticas do ciclo acabaram por hoje. Finais, estudos e partidas continuam liberados.'} O ciclo {p.n} terá {dias(targetOf(p.n))}. Se precisar, descanse até uma semana.</p>
          </>
        )}
        {p.k === 'pronto' && (
          <>
            <span className="meta">Descanso cumprido</span>
            <h2 style={{ margin: 0 }}>Ciclo {p.n}: {dias(targetOf(p.n))}</h2>
            <p style={{ margin: 0 }}>As mesmas {live(c).length} posições, na mesma ordem. {p.n >= FAST_FROM ? 'Agora vale reconhecer: só o primeiro lance conta.' : 'Continue calculando até o fim, não só lembrando o primeiro lance.'} {st.length > 0 && targetOf(p.n) === 1 && `No último ciclo você levou ${mins(st[st.length - 1].active)}. Se não couber em um dia, siga no dia seguinte.`}</p>
            <div className="row"><button className="btn pri" onClick={() => { set((x) => nextCycle(x)); window.location.hash = B + '/treino' }}>Começar o ciclo {p.n}</button></div>
          </>
        )}
        {p.k === 'fim' && (
          <>
            <span className="meta">Método concluído em {br(c.ended!)}</span>
            <h2 style={{ margin: 0 }}>{p.test === 'final' ? 'Funciona em posições novas?' : p.test === 'novo' ? 'E um mês depois?' : p.test === 'lembrar' ? 'Você ainda lembra?' : p.redo ? 'Hora de refazer o conjunto' : 'Agora jogue'}</h2>
            <p style={{ margin: 0 }}>{p.test === 'final' ? `Terminar os ciclos não prova que você melhorou. Uma prova com ${TEST_N} posições novas mostra o que mudou desde a entrada.` : p.test === 'novo' ? `Outra prova com ${TEST_N} posições que você nunca viu. Lembrar o conjunto e resolver o que é novo são coisas diferentes, então são medidas em separado.` : p.test === 'lembrar' ? `${KEEP_N} posições sorteadas do seu conjunto, só o primeiro lance de cada linha.` : p.redo ? `Passaram ${dias(REDO_DAYS)}. Refazer o conjunto inteiro, de preferência em um dia, mantém o que você ganhou. Vale também antes de um torneio.` : `Use nas partidas o que treinou e dedique as próximas semanas a outra área. ${p.next ? `Próximo passo aqui em ${br(p.next)}.` : ''}`}</p>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
              <li>Protocolo: concluído, com {live(c).length} posições em {c.cycles.length} ciclos.</li>
              <li>Posições novas: {{ pendente: 'falta a prova final. Acertar o conjunto de memória não prova isto.', melhorou: 'nível mais alto que na entrada.', nao: 'nível mais baixo que na entrada.', incerto: 'sem diferença clara em relação à entrada.' }[v.general]}</li>
              <li>Memória: {{ pendente: 'teste depois de uma semana e de um mês.', sim: 'o conjunto continua com você.', nao: 'parte do conjunto se apagou.' }[v.memory]}</li>
            </ul>
            <div className="row">
              {p.test && <a className="btn pri" href={`${B}/${p.test}`}>{p.test === 'final' ? 'Fazer a prova final' : p.test === 'novo' ? 'Fazer a prova de posições novas' : 'Fazer o teste de memória'}</a>}
              {p.redo && <button className={'btn' + (p.test ? '' : ' pri')} onClick={() => { set((x) => nextCycle(x)); window.location.hash = B + '/treino' }}>Refazer o conjunto</button>}
              <button className="btn" onClick={quit}>Montar outro conjunto</button>
              <a className="btn ghost" href="#/finais">Ir para finais</a>
            </div>
          </>
        )}
      </div>
      {(st.length > 1 || st[0].done > 0) && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <h3>Ciclo a ciclo</h3>
          <p className="small" style={{ marginTop: 0 }}>{(() => { const x = st.filter((y) => y.done).pop()!; const g = x.done - x.tried; return <>Ciclo {x.n}: <b>{x.done} {x.done === 1 ? 'trabalhada' : 'trabalhadas'}, {x.solved} {x.solved === 1 ? 'resolvida' : 'resolvidas'} sem ajuda</b>{x.tried > x.solved ? `, ${x.tried - x.solved} com erro` : ''}{g ? `, ${g} em que você pediu a solução` : ''}.{x.tried > 0 && x.tried < 10 && ` Os tempos vêm de só ${x.tried} ${x.tried === 1 ? 'resposta' : 'respostas'}: amostra pequena.`}</> })()}</p>
          <table className="tbl" style={{ minWidth: 720 }}><thead><tr><th>Ciclo</th><th>Dias</th><th>Tempo total</th><th>Metade em até</th><th>3 em cada 4 em até</th><th>1º lance</th><th>Lances corretos</th><th>Resolvidas por inteiro</th></tr></thead><tbody>
            {st.map((x) => <tr key={x.n}><td>{x.n}{!x.end && ' (em curso)'}</td><td>{x.days}{x.n <= LAST && ` (meta ${TARGETS[x.n - 1]})`}</td><td>{mins(x.active)}</td><td>{x.tried ? mins(x.median) : x.done ? 'sem resposta' : ''}{x.tried > 0 && x.n >= FAST_FROM && ' (só o 1º lance)'}</td><td>{x.tried ? mins(x.slow) : ''}</td><td>{x.done ? pct(x.first) : ''}</td><td>{!x.done ? '' : x.n >= FAST_FROM ? 'só o 1º lance' : `${pct(x.full)} · ${x.pts} de ${x.max}`}</td><td>{!x.done ? '' : x.n >= FAST_FROM ? 'não cobrada' : `${pct((100 * x.solved) / x.done)} · ${x.solved} de ${x.done}`}</td></tr>)}
          </tbody></table>
          <p className="tiny muted" style={{ marginBottom: 0 }}>“Dias” conta só os dias em que você treinou. “Lances corretos” soma todos os lances cobrados; “resolvidas por inteiro” conta só as posições certas do começo ao fim. Quem pede a solução não entra nos tempos. Eles vão até você responder: metade das posições e três em cada quatro saem nesse tempo. Do sexto ciclo em diante só o primeiro lance é cobrado, então esses tempos não se comparam com os anteriores.</p>
        </div>
      )}
      {st[0].done > 0 && <Parts c={c} items={items} />}
      {(fin || lastKeep) && (
        <div className="card">
          <h3>Depois do método</h3>
          {fin && getState().ciclos.entry && <Compare a={getState().ciclos.entry!} b={fin} />}
          {fresh && getState().ciclos.entry && <><p className="small" style={{ margin: '6px 0 0' }}><b>Um mês depois</b></p><Compare a={getState().ciclos.entry!} b={fresh} /></>}
          {c.tests.filter((t) => t.kind === 'lembrar').map((t) => <p key={t.day} className="small" style={{ margin: '6px 0' }}>Memória em {br(t.day)}: {t.ok} de {t.n}.</p>)}
        </div>
      )}
      {(weak.length > 0 || hard.length > 0) && (
        <div className="card">
          <h3>Onde você erra neste ciclo</h3>
          {weak.length > 0 && <ul style={{ margin: 0, paddingLeft: 18 }}>{weak.map((w) => <li key={w.theme} style={{ margin: '4px 0' }}>{w.theme === 'armadilha' ? 'Armadilhas' : <a href={`#/taticas/tema/${w.theme}`}>{THEMES[w.theme] ?? w.theme}</a>}: {w.miss} de {w.n}{w.n < 12 && ' (amostra pequena)'}</li>)}</ul>}
          {hard.length > 0 && <p className="small" style={{ marginBottom: 0 }}>{hard.length === 1 ? 'Uma posição falhou' : `${hard.length} posições falharam`} em dois ciclos ou mais. Olhe com calma fora do horário de treino: {hard.slice(0, 6).map((id, i) => <span key={id}>{i > 0 && ', '}<a href={`#/analise/fen/${encodeURIComponent(items.get(id)?.fen ?? '')}`}>posição {c.order.indexOf(id) + 1}</a></span>)}.</p>}
          <WhyList c={c} />
        </div>
      )}
      <div className="row small">
        <a href={B + '/ideias'}>Ideias táticas</a>
        {p.k !== 'fim' && (sure ? <><span>Largar este conjunto? O progresso dele se perde{c.frozen ? ', fica só o resumo' : ''}.</span><button className="btn sm" onClick={quit}>Largar</button><button className="btn sm ghost" onClick={() => setSure(false)}>Continuar com ele</button></> : <button className="btn sm ghost" onClick={() => setSure(true)}>Trocar de conjunto</button>)}
      </div>
    </div>
  )
}
function WhyList({ c }: { c: Campaign }) {
  const l = reasons(c)
  if (!l.length) return null
  return <p className="small muted" style={{ marginBottom: 0 }}>Motivos que você marcou, em {l[0].of} {l[0].of === 1 ? 'erro' : 'erros'}: {l.map((x) => `${x.why.toLowerCase()} (${l[0].of >= 10 ? `${pct((100 * x.n) / x.of)}, ` : ''}${x.n})`).join(', ')}.</p>
}
/** Componentes do que se costuma chamar de automatização, sem somar tudo numa nota. */
function Parts({ c, items }: { c: Campaign; items: Map<string, Item> }) {
  const l = parts(c, items)
  return (
    <div className="card">
      <h3>O que já ficou automático?</h3>
      <p className="small muted" style={{ marginTop: 0 }}>Cinco medidas separadas. Não existe nota única: ir bem em uma não compensa a outra, e responder mais rápido não aumenta nenhuma delas.</p>
      <dl className="parts">
        {l.map((x) => (
          <div key={x.id}>
            <dt>{x.name}</dt>
            <dd>{x.n ? <><b>{pct((100 * x.ok) / x.n)}</b> <span className="small muted">{x.ok} de {x.n}, {x.from}{x.goal ? ` · meta ${x.goal}%` : ''}{x.n < 20 ? ' · amostra pequena' : ''}</span></> : <span className="small muted">Sem dado ainda: {x.from}.</span>}
              <span className="tiny muted">{x.what}</span></dd>
          </div>
        ))}
      </dl>
      {gap(l) && <div className="notice">Você lembra o conjunto, mas ainda erra bastante em posições novas. É sinal de memória da posição, não da ideia. Vale treinar os temas mais errados em outras posições antes de um conjunto novo.</div>}
      <p className="tiny muted" style={{ marginBottom: 0 }}>As metas são do projeto, não do livro, e podem ser ajustadas com o uso.</p>
    </div>
  )
}
function Compare({ a, b }: { a: Test; b: Test }) {
  const d = Math.round((b.level - a.level) / 10) * 10
  return <p className="small" style={{ margin: '6px 0' }}>Posições novas: nível perto de {Math.round(a.level / 10) * 10} na entrada e {Math.round(b.level / 10) * 10} na final. {paceOf(a).sure && paceOf(b).sure ? `Tempo na maioria das posições: ${mins(a.secs)} e ${mins(b.secs)}.` : 'Faltam respostas para comparar os tempos.'} Armadilhas evitadas: {a.traps[0]} de {a.traps[1]} e {b.traps[0]} de {b.traps[1]}. {Math.abs(d) < 150 ? 'Com tão poucas posições, uma diferença desse tamanho pode ser acaso.' : 'A diferença é grande para uma prova curta. Confirme nas suas partidas.'}</p>
}

/* ---------- sessão ---------- */
function Session({ items }: { items: Map<string, Item> }) {
  const c = useStore((s) => s.ciclos.cur)!
  const n = c.cycles.length
  // o ciclo pode fechar na última resposta: a posição atual fica na tela até o aluno seguir
  const [id, setId] = useState<string | undefined>(() => { const p = phase(c).k; return p === 'ativo' ? nextId(c) : undefined })
  const [at] = useState(n)
  const [run, setRun] = useState({ n: 0, ok: 0, secs: 0 })
  const goal = useRef((() => { const p = phase(c); return p.k === 'ativo' ? Math.max(0, p.today - p.doneToday) : 0 })())
  const pend = useRef(0)
  const it = id ? items.get(id) : undefined
  // anulada enquanto estava na vez: segue para a próxima que vale
  useEffect(() => {
    if (id && !it) setId(getState().ciclos.cur && nextId(getState().ciclos.cur!))
  }, [id, it, c.out])
  if (!it) return <Out run={run} />
  const next = () => {
    const x = getState().ciclos.cur
    setId(x && phase(x).k === 'ativo' && x.cycles.length === at ? nextId(x) : undefined)
  }
  return (
    <div className="col">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="small muted">{placeOf(c, at, id!)}{run.n > 0 && ` · ${run.ok} de ${run.n} nesta sessão`}</span>
        <a className="btn sm ghost" href={B}>Parar por agora</a>
      </div>
      {goal.current > 0 && run.n === goal.current && <div className="notice">Meta de hoje cumprida. Pode parar aqui ou adiantar.</div>}
      <Solve key={id} it={it} fast={at >= FAST_FROM} ask={(w) => setState((s) => { if (s.ciclos.cur) s.ciclos.cur.why[id!] = w })}
        place={{ title: placeOf(c, at, id!), href: B + '/treino' }}
        onScore={(sc, _m, _w, o) => {
          pend.current = sc[3]
          // reenvio ou outra aba: vale a primeira resposta, sem XP repetido
          const again = !!getState().ciclos.cur?.cycles[at - 1]?.log[id!]
          setState((s) => {
            if (!s.ciclos.cur) return
            s.ciclos.cur = answer(s.ciclos.cur, id!, sc, sc[3])
            s.puzzle.seen[id!] ??= Date.now()
          })
          setRun((r) => ({ n: r.n + 1, ok: r.ok + sc[0], secs: r.secs + sc[3] }))
          if (o && !again) logOutcome('taticas', o)
          if (sc[0] && !again) gainXp(at === 1 ? 5 : 2, 'puzzles')
        }}
        onNext={(all) => {
          // o tempo de conferir entra no total do dia, não no da posição
          const extra = Math.max(0, all - pend.current)
          setState((s) => { const y = s.ciclos.cur?.cycles[at - 1]; if (y) y.days[dayOf()] = (y.days[dayOf()] ?? 0) + extra })
          next()
        }} />
    </div>
  )
}
function Out({ run }: { run: { n: number; ok: number; secs: number } }) {
  return <div className="col"><Coach tone="certo" text={run.n ? `Você completou a volta. Nesta sessão: ${run.ok} de ${run.n} no primeiro lance.` : 'Não há posições para resolver agora.'} /><NextSteps steps={[{ href: B, label: 'Ver o painel dos ciclos' }]} /></div>
}

/* ---------- provas ---------- */
function Exam({ kind, items }: { kind: TestKind; items: Map<string, Item> }) {
  const all = useMemo(() => [...items.values()], [items])
  const keep = useMemo(() => (kind === 'lembrar' ? keepSet(getState().ciclos.cur!).map((i) => items.get(i)).filter((x): x is Item => !!x) : null), [kind, items])
  const N = keep ? keep.length : TEST_N
  const [i, setI] = useState(0)
  const level = useRef(kind === 'final' || kind === 'novo' ? getState().ciclos.entry?.level ?? 1200 : Math.min(2200, Math.max(500, getState().puzzle.attempts >= 20 ? getState().puzzle.rating : levelGuess(getState()) || 1100)))
  const used = useRef(new Set<string>())
  const log = useRef<{ it: Item; ok: boolean; secs: number; gave: boolean; whole?: boolean }[]>([])
  const draw = (n: number) => {
    const it = keep ? keep[n] : drawTest(all, n, level.current, getState().puzzle.seen, used.current)
    used.current.add(it.id)
    return it
  }
  const [it, setIt] = useState(() => draw(0))
  const [out, setOut] = useState<Test | null>(null)
  const done = () => {
    const l = log.current
    const tr = l.filter((x) => x.it.trap)
    const did = l.filter((x) => !x.gave).map((x) => x.secs)
    const miss = new Map<string, number>()
    for (const x of l) if (!x.ok) for (const t of x.it.themes) if (!isVague(t)) miss.set(t, (miss.get(t) ?? 0) + 1)
    const t: Test = { kind, day: dayOf(), ok: l.filter((x) => x.ok).length, n: l.length, level: Math.round(level.current), secs: Math.round(quant(did, 0.75)), tried: did.length, traps: [tr.filter((x) => x.ok).length, tr.length], weak: [...miss].filter((x) => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 4).map((x) => x[0]) }
    const wh = l.filter((x) => x.whole !== undefined)
    if (wh.length) t.whole = [wh.filter((x) => x.whole).length, wh.length]
    setState((s) => { if (kind === 'entrada') s.ciclos.entry = t; else s.ciclos.cur?.tests.push(t) })
    gainXp(20, 'puzzles')
    setOut(t)
  }
  if (out) return (
    <div className="col" style={{ maxWidth: 760 }}>
      <Coach tone={kind === 'lembrar' && out.ok / out.n < 0.8 ? 'atencao' : 'certo'} text={kind === 'lembrar' ? `${out.ok} de ${out.n}. ${out.ok / out.n >= 0.8 ? 'O conjunto continua com você.' : 'Parte do conjunto se apagou. Refazer uma volta inteira resolve melhor do que rever só os erros.'}` : `${out.ok} de ${out.n}. Nível de táticas perto de ${Math.round(out.level / 10) * 10}.`} />
      {out.whole && <p className="small" style={{ margin: 0 }}>Linhas de mais de um lance dadas inteiras, sem precisar da resposta do adversário no meio: {out.whole[0]} de {out.whole[1]}.</p>}
      {(kind === 'final' || kind === 'novo') && getState().ciclos.entry && <Compare a={getState().ciclos.entry!} b={out} />}
      <NextSteps steps={[{ href: B, label: kind === 'entrada' ? 'Montar o conjunto' : 'Voltar aos ciclos' }]} />
    </div>
  )
  return (
    <div className="col">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="small muted">{kind === 'entrada' ? 'Prova de entrada' : kind === 'final' ? 'Prova final' : kind === 'novo' ? 'Posições novas' : 'Teste de memória'} · {i + 1} de {N}</span>
        <a className="btn sm ghost" href={B}>Parar sem registrar</a>
      </div>
      {i === 0 && <p className="small" style={{ margin: 0 }}>Nesta prova nada é corrigido antes de você confirmar. {keep ? 'Basta o primeiro lance.' : 'Você move os dois lados, pode desfazer, e a correção vem depois da linha.'}</p>}
      <Solve key={it.id} it={it} exam fast={!!keep} last={i + 1 === N}
        onScore={(sc, _m, whole, o) => {
          if (o) logOutcome('taticas', o)
          const ok = keep ? sc[0] === 1 : sc[1] === sc[2]
          log.current.push({ it, ok, secs: sc[3], gave: gaveUp(sc), whole })
          if (!keep && !isTrapTurn(i)) level.current = Math.min(2700, Math.max(400, level.current + (ok ? 0.5 : -0.5) * gain(i) * (ok === it.rating >= level.current ? 1.1 : 0.9)))
          setState((s) => { s.puzzle.seen[it.id] = Date.now() })
        }}
        onNext={() => { if (i + 1 === N) return done(); setI(i + 1); setIt(draw(i + 1)) }} />
    </div>
  )
}

/* ---------- ideias ---------- */
function Ideas() {
  return (
    <div className="col" style={{ gap: 18 }}>
      <Coach text="Conheça cada ideia em separado antes de misturar. Nos ciclos ninguém avisa qual delas está na posição." />
      {MOTIFS.map((g) => (
        <section key={g.group}>
          <h2>{g.group}</h2>
          <div className="grid g3">{g.list.map((m) => (
            <div key={m.name} className="card col" style={{ gap: 8 }}>
              <h3 style={{ margin: 0 }}>{m.name}</h3>
              <p className="small" style={{ margin: 0 }}>{m.what}</p>
              <p className="small muted" style={{ margin: 0 }}><b>Erro comum:</b> {m.slip}</p>
              <a className="small" style={{ marginTop: 'auto' }} href={m.href ?? `#/taticas/tema/${m.t}`}>Treinar só isto</a>
            </div>
          ))}</div>
        </section>
      ))}
      <div className="row"><a className="btn pri" href={B}>Voltar aos ciclos</a></div>
    </div>
  )
}
