import { Icon, PieceBadge, type IconName } from '../components/Icon'
import { useStore, levelOf, dueItems, today } from '../lib/store'
import { ZugAvatar } from '../components/Zug'
import Board from '../components/Board'
import puzzles from '../data/puzzles.json'
import { STUDIES } from '../data/studies'

const TIPS = [
  'Antes de cada lance, pergunte: o que o meu adversário quer?',
  'Xeques, capturas e ameaças — nessa ordem — antes de qualquer lance.',
  'Peão passado deve andar. Peão do adversário deve ser bloqueado.',
  'No final, o rei vira peça de ataque. Centralize.',
  'Perdeu duas seguidas? Levante, beba água e volte em 10 minutos.',
  'Torres adoram colunas abertas e a 7ª fileira.',
  'Cavalo na borda é triste. (Eu sei bem.)',
]

export default function Home() {
  const s = useStore((x) => x)
  const lvl = levelOf(s.xp)
  const due = dueItems(s.srs).length + dueItems(s.repertoire).length
  const tip = TIPS[new Date().getDate() % TIPS.length]
  const daily = puzzles[new Date().getDate() % puzzles.length]
  const days = Array.from({ length: 28 }, (_, i) => {
    const d = new Date(Date.now() - (27 - i) * 864e5).toISOString().slice(0, 10)
    return s.activity[d] ?? 0
  })
  const report = s.profile.report as { skills?: Record<string, number>; plan?: { title: string; why: string; route: string; minutes: number }[] } | undefined
  return (
    <div className="col" style={{ gap: 22 }}>
      <section className="hero">
        <div>
                    <h1>{s.name ? `Bora treinar, ${s.name}?` : 'Seu xadrez, sob a lupa do Prof. Zug'}</h1>
          <p>
            Conecte seus perfis do Chess.com e do Lichess, descubra onde você perde pontos e treine exatamente isso: táticas, finais, estratégia dos clássicos e os estudos que acompanham os vídeos do canal.
          </p>
          <div className="row">
            <a className="btn pri" href="#/perfil"><Icon n="raiox" />Fazer meu Raio-X</a>
            <a className="btn" href="#/taticas"><Icon n="taticas" />Treinar táticas</a>
                      </div>
        </div>
        <ZugAvatar expr="bemHumorado" arms="point" size={260} />
      </section>

      <div className="grid g4">
        <div className="card flat kpi"><b className="kpi-lvl"><PieceBadge code={lvl.icon} size={26} />{lvl.name}</b><span>{s.xp} XP{lvl.next ? ` · faltam ${lvl.next.xp - s.xp} para ${lvl.next.name}` : ''}</span></div>
        <div className="card flat kpi"><b>{s.streak.days}</b><span>{s.streak.days === 1 ? 'dia' : 'dias'} de ofensiva {s.streak.last === today() ? '· treinou hoje' : '· falta treinar hoje'}</span></div>
        <div className="card flat kpi"><b>{s.puzzle.rating}</b><span>rating de puzzles · {s.puzzle.solved}/{s.puzzle.attempts} resolvidos</span></div>
        <div className="card flat kpi"><b>{due}</b><span>revisões para hoje</span></div>
      </div>

      <div className="grid g2">
        <div className="card">
          <h3>Missões de hoje</h3>
          {s.missions.list.map((m) => (
            <div className="mission" key={m.id}>
              <div className={'chk' + (m.progress >= m.target ? ' done' : '')}>{m.progress >= m.target ? <Icon n="check" size={14} /> : ''}</div>
              <div className="grow">
                <div style={{ fontWeight: 500 }}>{m.label}</div>
                <div className="bar" style={{ marginTop: 4 }}><i style={{ width: `${(m.progress / m.target) * 100}%` }} /></div>
              </div>
              <span className="meta">+{m.xp} XP</span>
            </div>
          ))}
          <div className="mt">
            <div className="meta" style={{ marginBottom: 8 }}>Últimas 4 semanas</div>
            <div className="heat">
              {days.map((v, i) => (
                <i key={i} title={`${v} XP`} style={{ background: v === 0 ? undefined : `rgba(189,153,91,${Math.min(1, 0.25 + v / 150)})` }} />
              ))}
            </div>
          </div>
        </div>
        <div className="card">
          <h3>Puzzle do dia</h3>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <div style={{ width: 240 }}>
              <Board fen={daily.fen} orientation={daily.fen.split(' ')[1] as 'w' | 'b'} coords={false} />
            </div>
            <div className="grow">
              <b>{daily.title}</b>
              <p className="small muted">{daily.fen.split(' ')[1] === 'w' ? 'Brancas' : 'Pretas'} jogam. Rating {daily.rating}.</p>
              <a className="btn pri sm" href={`#/taticas/p/${daily.id}`}>Resolver</a>
              <p className="small mt quote">“{tip}” <span className="muted">· Prof. Zug</span></p>
            </div>
          </div>
        </div>
      </div>

      {report?.plan?.length ? (
        <div className="card hl">
          <h3>Seu plano da semana</h3>
          <div className="grid g3">
            {report.plan.map((p) => (
              <a key={p.title} className="card flat click" href={p.route}>
                <b>{p.title}</b>
                <p className="small muted" style={{ margin: '6px 0 0' }}>{p.why}</p>
                {p.minutes > 0 && <span className="meta mt">{p.minutes} min por dia</span>}
              </a>
            ))}
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="row">
            <div className="grow">
              <h3>Ainda não sei nada do seu jogo…</h3>
              <p className="muted small">Faça o Raio-X: eu leio suas últimas partidas e monto um plano de treino só seu.</p>
            </div>
            <a className="btn gold" href="#/perfil">Começar Raio-X</a>
          </div>
        </div>
      )}

      <div>
        <h2>Trilhas da Fortaleza</h2>
        <div className="grid g3">
          {[
            ['#/taticas', 'taticas', 'Táticas por tema', `${puzzles.length} puzzles conferidos pelo motor, o diário do Lichess, corrida contra o relógio e os erros das suas partidas.`],
            ['#/estrategia', 'estrategia', 'Estratégia dos clássicos', 'Capablanca, Nimzowitsch e Lasker em lições de “encontre o plano”, com o motor conferindo.'],
            ['#/finais', 'finais', 'Finais teóricos', 'Lucena, Philidor, Réti, oposição e mates básicos, jogados contra o Stockfish.'],
            ['#/aberturas', 'repertorio', 'Repertório', 'Treine suas aberturas lance a lance, com repetição espaçada.'],
            ['#/estudos', 'estudos', 'Estudos do Zug', `${STUDIES.length} estudos interativos. Crie, compartilhe por link/QR no vídeo e importe do Lichess.`],
            ['#/analise', 'analise', 'Análise de partidas', 'Cole um PGN ou link, veja os lances classificados e a precisão de cada lado.'],
          ].map(([href, ic, t, d]) => (
            <a key={href} className="card click" href={href}>
              <h3 className="trail-t"><Icon n={ic as IconName} size={18} />{t}</h3>
              <p className="small muted" style={{ margin: 0 }}>{d}</p>
            </a>
          ))}
        </div>
      </div>
    </div>
  )
}
