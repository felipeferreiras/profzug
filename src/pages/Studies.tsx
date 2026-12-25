import { glide } from '../lib/gestos'
import { Icon } from '../components/Icon'
import { useEffect, useMemo, useRef, useState } from 'react'
import StudyBoard from '../components/StudyBoard'
import Coach from '../components/Coach'
import { STUDIES, type StudySeed } from '../data/studies'
import { useStore, setState, getState, gainXp, type StudyRef } from '../lib/store'
import { encodeStudy, decodeStudy, fitsLink, embedUrl, qrDataUrl, type SharedStudy } from '../lib/share'
import { splitPgn, parsePgn, mainline } from '../lib/pgn'
import Mini from '../components/Mini'
import { fetchLichessStudy } from '../lib/lichessAuth'
import { go, toast } from '../lib/router'
import { CHANNELS } from '../config/channels'
import NextSteps from '../components/NextSteps'
import { channelLink, lastChannel } from '../lib/channel'
import { remember } from '../lib/aprendizado'

interface Study { id: string; title: string; subtitle?: string; tags: string[]; chapters: { title: string; pgn: string }[]; video?: string; own?: boolean }

const fromRef = (r: StudyRef): Study => {
  const parts = splitPgn(r.pgn)
  return { id: r.id, title: r.title, tags: r.tags, video: r.video, own: true, chapters: parts.map((p, i) => ({ title: parsePgn(p).headers.ChapterName || `Capítulo ${i + 1}`, pgn: p })) }
}
const fromSeed = (s: StudySeed): Study => ({ ...s })
const fromShared = (s: SharedStudy, id: string): Study => ({ id, title: s.t, tags: ['Compartilhado'], video: s.v, chapters: s.c.map((c) => ({ title: c.t, pgn: c.p })) })

export default function Studies({ args }: { args: string[] }) {
  const own = useStore((s) => s.studies)
  if (args[0] === 'novo') return <Editor />
  if (args[0] === 'editar' && args[1]) {
    const r = own.find((x) => x.id === args[1])
    return r ? <Editor existing={r} /> : <Editor />
  }
  if (args[0] === 'x' && args[1]) {
    const s = decodeStudy(args[1])
    return s ? <Viewer study={fromShared(s, 'x')} shareCode={args[1]} /> : (
      <div className="col" style={{ maxWidth: 560 }}>
        <div className="notice err">Este link de estudo está incompleto, foi cortado ou é grande demais. Peça o link de novo a quem divulgou.</div>
        <div className="row"><a className="btn gold" href="#/estudos">Ver os estudos</a><a className="btn" href="#/hoje">Ir para Hoje</a></div>
      </div>
    )
  }
  if (args[0]) {
    const seed = STUDIES.find((s) => s.id === args[0])
    const mine = own.find((s) => s.id === args[0])
    const study = seed ? fromSeed(seed) : mine ? fromRef(mine) : null
    if (study) return <Viewer study={study} chapter={Number(args[1]) || 0} ply={Number(args[2]) || 0} />
  }
  return <Library />
}

function Library() {
  const own = useStore((s) => s.studies)
  const [q, setQ] = useState('')
  const [imp, setImp] = useState('')
  const [busy, setBusy] = useState(false)
  const all: Study[] = [...STUDIES.map(fromSeed), ...own.map(fromRef)]
  const list = all.filter((s) => !q || (s.title + s.tags.join(' ')).toLowerCase().includes(q.toLowerCase()))
  const importLichess = async () => {
    setBusy(true)
    try {
      const pgn = await fetchLichessStudy(imp.trim())
      const parts = splitPgn(pgn)
      const h = parsePgn(parts[0]).headers
      const title = (h.StudyName || h.Event || 'Estudo importado').replace(/:.*$/, '')
      const id = 's' + Date.now().toString(36)
      setState((s) => s.studies.unshift({ id, title, pgn, author: 'Lichess', updated: Date.now(), tags: ['Importado'], video: '' }))
      toast(`Importado: ${parts.length} capítulo(s)`)
      go('/estudos/' + id)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Estudos</h1>
          <p>Os complementos dos vídeos: aberturas, planos e partidas clássicas, interativos. Mande o link ou o QR no vídeo.</p>
        </div>
        <div className="spacer" />
        <a className="btn gold" href="#/estudos/novo">＋ Criar estudo</a>
      </div>
      <div className="estudos-barra">
        <input className="input" aria-label="Buscar estudos" placeholder="Buscar estudos…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className="input" aria-label="Link do estudo no Lichess" placeholder="Importar do Lichess: cole o link do estudo" value={imp} onChange={(e) => setImp(e.target.value)} />
          <button className="btn" disabled={busy || !imp} onClick={importLichess}>{busy ? '…' : 'Importar'}</button>
        </div>
      </div>
      <div className="galeria larga">
        {list.map((s) => (
          <a key={s.id} href={'#/estudos/' + s.id}>
            <Mini fen={cover(s)} />
            <b>{s.title}</b>
            {s.subtitle && <span className="small">{s.subtitle}</span>}
            <span className="meta">{s.own ? 'Meu estudo · ' : ''}{s.chapters.length} {s.chapters.length === 1 ? 'capítulo' : 'capítulos'} · {s.tags.slice(0, 2).join(', ')}</span>
          </a>
        ))}
      </div>
      {!list.length && <p>Nenhum estudo com esse nome.</p>}
    </div>
  )
}
/** A posição que representa o estudo: já com as peças desenvolvidas, ou a do fim, se for curto. */
const covers = new Map<string, string>()
function cover(s: Study): string {
  const pgn = s.chapters[0]?.pgn ?? ''
  if (!covers.has(pgn)) { const l = mainline(parsePgn(pgn).root); covers.set(pgn, l[Math.min(l.length - 1, 14)].fen) }
  return covers.get(pgn)!
}

function SharePanel({ study, code }: { study: Study; code?: string }) {
  const [qr, setQr] = useState('')
  // Quem chegou por um canal repassa o link com o mesmo canal; quem não chegou começa sem canal.
  const [canal, setCanal] = useState(lastChannel()?.id ?? '')
  const isSeed = STUDIES.some((s) => s.id === study.id)
  const z = useMemo(() => code ?? encodeStudy({ t: study.title, v: study.video, c: study.chapters.map((c) => ({ t: c.title, p: c.pgn })) }), [study, code])
  const tooBig = !isSeed && !fitsLink(z)
  const url = channelLink(canal || undefined, isSeed ? '#/estudos/' + study.id : '#/estudo/x/' + z)
  const embed = useMemo(() => {
    const z = encodeStudy({ t: study.title, c: study.chapters.slice(0, 1).map((c) => ({ t: c.title, p: c.pgn })) })
    const tail = [canal, isSeed ? study.id : ''].join('/').replace(/\/+$/, '')
    return `<iframe src="${embedUrl(`#/embed/${z}${tail ? '/' + tail : ''}`)}" width="720" height="440" style="border:0;border-radius:12px" title="${study.title.replace(/"/g, '')}"></iframe>`
  }, [study, canal, isSeed])
  useEffect(() => {
    qrDataUrl(url).then(setQr).catch(() => setQr(''))
  }, [url])
  return (
    <details className="card share">
      <summary><Icon n="compartilhar" />Compartilhar este estudo</summary>
      {tooBig ? (
        <div className="notice mt">
          <p style={{ marginTop: 0 }}>Este estudo é grande demais para caber num link. Divida em estudos menores ou envie o PGN.</p>
          <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(study.chapters.map((c) => c.pgn).join('\n\n')); toast('PGN copiado (cole no Lichess → Estudo → Importar)') }}>Copiar PGN</button>
        </div>
      ) : (<>
      <div className="row mt" style={{ alignItems: 'flex-start' }}>
        {qr && <div className="qr"><img src={qr} alt="QR code do estudo" /></div>}
        <div className="grow col" style={{ gap: 8 }}>
          <label className="lbl" htmlFor="share-canal" style={{ margin: 0 }}>Canal de divulgação</label>
          <select id="share-canal" className="input" value={canal} onChange={(e) => setCanal(e.target.value)}>
            {CHANNELS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="">Sem canal</option>
          </select>
          <input className="input" readOnly value={url} onFocus={(e) => e.target.select()} />
          <div className="row">
            <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(url); toast('Link copiado') }}>Copiar link</button>
            {qr && <a className="btn sm" href={qr} download={`qr-${study.id}.png`}>Baixar QR (PNG)</a>}
            <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(embed); toast('Código de incorporação copiado') }}>Copiar &lt;iframe&gt;</button>
            <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(study.chapters.map((c) => c.pgn).join('\n\n')); toast('PGN copiado (cole no Lichess → Estudo → Importar)') }}>PGN p/ Lichess</button>
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>Estudos próprios vão inteiros dentro do link (comprimidos) — funcionam sem servidor. Quem divulga escolhe o canal para saber de qual perfil cada aluno veio. No produto final, o link fica curto e com estatísticas de acesso por vídeo.</p>
        </div>
      </div>
      </>)}
    </details>
  )
}

function Viewer({ study, chapter = 0, ply = 0, shareCode }: { study: Study; chapter?: number; ply?: number; shareCode?: string }) {
  const [ch, setCh] = useState(Math.min(chapter, study.chapters.length - 1))
  const seen = useRef(false)
  useEffect(() => {
    if (!seen.current) {
      seen.current = true
      setState((s) => (s.studyProgress[study.id] = Math.max(s.studyProgress[study.id] ?? 0, ch + 1)))
      gainXp(10, 'study')
    }
  }, [study.id, ch])
  const saveCopy = () => {
    const id = 's' + Date.now().toString(36)
    setState((s) => s.studies.unshift({ id, title: study.title, pgn: study.chapters.map((c) => c.pgn).join('\n\n'), author: 'eu', updated: Date.now(), tags: study.tags.filter((t) => t !== 'Compartilhado'), video: study.video }))
    toast('Cópia salva nos seus estudos')
    go('/estudos/editar/' + id)
  }
  return (
    <div>
      <div className="page-head">
        <div>
          <a className="small" href="#/estudos">← Estudos</a>
          <h1>{study.title}</h1>
          {study.subtitle && <p>{study.subtitle}</p>}
        </div>
        <div className="spacer" />
        {study.video && <a className="btn" href={study.video} target="_blank" rel="noreferrer"><Icon n="play" />Ver o vídeo</a>}
        {study.own ? <a className="btn" href={'#/estudos/editar/' + study.id}><Icon n="editar" />Editar</a> : <button className="btn" onClick={saveCopy}><Icon n="editar" />Copiar e editar</button>}
      </div>
      {study.chapters.length > 1 && (
        <div className="tabs mb">
          {study.chapters.map((c, i) => <button key={i} className={i === ch ? 'on' : ''} onClick={() => setCh(i)}>{i + 1}. {c.title}</button>)}
        </div>
      )}
      <StudyBoard
        key={study.id + ch}
        pgn={study.chapters[ch].pgn}
        start={ch === chapter ? ply : 0}
        // estudo recebido por link não fica guardado aqui: não há para onde voltar
        onAt={shareCode ? undefined : (n, fen) => remember({ title: `Estudo: ${study.title}`, href: `#/estudos/${study.id}/${ch}/${n}` }, fen, fen.split(' ')[1] as 'w' | 'b')}
        afterPractice={
          <div className="mt">
            <NextSteps
              steps={[
                ch + 1 < study.chapters.length && { onClick: () => setCh(ch + 1), label: `Capítulo ${ch + 2}: ${study.chapters[ch + 1].title}`, icon: 'prox' },
                /\[Treino "[wb]"\]/.test(study.chapters[ch].pgn) && { href: '#/aberturas/' + study.id, label: 'Repetir no repertório', icon: 'repertorio' },
                { href: '#/perfil', label: 'Ver no Raio-X se você joga isso', icon: 'raiox' },
              ]}
            />
          </div>
        }
      />
      <div className="mt"><SharePanel study={study} code={shareCode} /></div>
    </div>
  )
}

function Editor({ existing }: { existing?: StudyRef }) {
  const initial = existing ? fromRef(existing) : null
  const [title, setTitle] = useState(initial?.title ?? '')
  const [video, setVideo] = useState(initial?.video ?? '')
  const [tags, setTags] = useState((initial?.tags ?? ['Vídeo']).join(', '))
  const [chapters, setChapters] = useState<{ title: string; pgn: string }[]>(initial?.chapters ?? [{ title: 'Capítulo 1', pgn: '[Event "Estudo"]\n\n*' }])
  const latest = useRef(chapters.map((c) => c.pgn))
  const [cur, setCur] = useState(0)
  const [ver, setVer] = useState(0) // força remontar o tabuleiro ao trocar/colar capítulo
  const [paste, setPaste] = useState('')
  const id = useRef(existing?.id ?? 's' + Date.now().toString(36))

  const withChapterName = (pgn: string, name: string) => (/\[ChapterName /.test(pgn) ? pgn.replace(/\[ChapterName "[^"]*"\]/, `[ChapterName "${name}"]`) : `[ChapterName "${name}"]\n` + pgn)
  const save = () => {
    const pgns = chapters.map((c, i) => withChapterName(latest.current[i] ?? c.pgn, c.title))
    setState((s) => {
      const ref: StudyRef = { id: id.current, title: title || 'Estudo sem título', pgn: pgns.join('\n\n'), author: 'eu', updated: Date.now(), tags: tags.split(',').map((t) => t.trim()).filter(Boolean), video }
      const i = s.studies.findIndex((x) => x.id === id.current)
      if (i >= 0) s.studies[i] = ref
      else s.studies.unshift(ref)
    })
    toast('Estudo salvo')
    go('/estudos/' + id.current)
  }
  const addChapter = () => {
    latest.current.push('[Event "Estudo"]\n\n*')
    setChapters((c) => [...c, { title: `Capítulo ${c.length + 1}`, pgn: '[Event "Estudo"]\n\n*' }])
    setCur(chapters.length)
    setVer((v) => v + 1)
  }
  /** leva o capítulo aberto para outra posição, com o que já foi escrito nele */
  const moveChapter = (from: number, to: number) => {
    if (from === to || to < 0 || to >= chapters.length) return
    const shift = <T,>(l: T[]) => { const c = [...l]; c.splice(to, 0, ...c.splice(from, 1)); return c }
    latest.current = shift(latest.current)
    setChapters(shift)
    setCur(cur === from ? to : from < cur && to >= cur ? cur - 1 : from > cur && to <= cur ? cur + 1 : cur)
  }
  const drag = useRef(-1)
  const usePaste = () => {
    const parts = splitPgn(paste)
    if (!parts.length) return
    const isFen = /^\s*([rnbqkpRNBQKP1-8]+\/){7}/.test(paste.trim())
    const pgn = isFen ? `[FEN "${paste.trim()}"]\n[SetUp "1"]\n\n*` : parts[0]
    latest.current[cur] = pgn
    setChapters((c) => c.map((x, i) => (i === cur ? { ...x, pgn } : x)))
    setVer((v) => v + 1)
    setPaste('')
  }
  const del = () => {
    if (!existing) return go('/estudos')
    const at = getState().studies.findIndex((x) => x.id === existing.id)
    setState((s) => (s.studies = s.studies.filter((x) => x.id !== existing.id)))
    go('/estudos')
    toast('Estudo apagado', () => setState((s) => { if (!s.studies.some((x) => x.id === existing.id)) s.studies.splice(Math.max(0, at), 0, existing) }))
  }
  return (
    <div>
      <div className="page-head">
        <div>
          <a className="small" href="#/estudos">← Estudos</a>
          <h1>{existing ? 'Editar estudo' : 'Novo estudo'}</h1>
          <p>Monte o complemento do vídeo: jogue os lances, comente, desenhe setas e compartilhe.</p>
        </div>
        <div className="spacer" />
        <button className="btn ghost" onClick={del}>{existing ? 'Apagar' : 'Cancelar'}</button>
        <button className="btn gold" onClick={save}><Icon n="salvar" />Salvar</button>
      </div>
      <div className="grid g3 mb">
        <div><label className="lbl">Título</label><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: O plano da Italiana (vídeo #12)" /></div>
        <div><label className="lbl">Link do vídeo (YouTube/Instagram)</label><input className="input" value={video} onChange={(e) => setVideo(e.target.value)} placeholder="https://…" /></div>
        <div><label className="lbl">Tags (vírgula)</label><input className="input" value={tags} onChange={(e) => setTags(e.target.value)} /></div>
      </div>
      <div className="row mb">
        <div className="tabs" ref={glide}>
          {chapters.map((c, i) => <button key={i} className={i === cur ? 'on' : ''} draggable onDragStart={(e) => { drag.current = i; e.dataTransfer.effectAllowed = 'move' }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); moveChapter(drag.current, i); setVer((v) => v + 1) }} onClick={() => { setCur(i); setVer((v) => v + 1) }}>{i + 1}. {c.title}</button>)}
        </div>
        {chapters.length > 1 && <><button className="btn sm icon" aria-label="Mover o capítulo para trás" disabled={cur === 0} onClick={() => { moveChapter(cur, cur - 1); setVer((v) => v + 1) }}><Icon n="ant" /></button><button className="btn sm icon" aria-label="Mover o capítulo para a frente" disabled={cur === chapters.length - 1} onClick={() => { moveChapter(cur, cur + 1); setVer((v) => v + 1) }}><Icon n="prox" /></button></>}
        <button className="btn sm" onClick={addChapter}>＋ Capítulo</button>
        <input className="input" style={{ maxWidth: 240 }} value={chapters[cur]?.title ?? ''} onChange={(e) => setChapters((c) => c.map((x, i) => (i === cur ? { ...x, title: e.target.value } : x)))} />
      </div>
      <StudyBoard key={cur + ':' + ver} pgn={chapters[cur].pgn} editable onChange={(p) => (latest.current[cur] = p)} />
      <div className="card mt">
        <label className="lbl">Começar este capítulo a partir de um PGN ou FEN (substitui o capítulo)</label>
        <textarea className="input" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Cole aqui um PGN (com comentários e [%cal]) ou um FEN" />
        <button className="btn mt" onClick={usePaste}>Usar</button>
      </div>
      <div className="mt"><Coach compact tone="neutro" text="Dica: um estudo bom tem uma pergunta por capítulo. Comente o PORQUÊ, não só o lance." /></div>
    </div>
  )
}
