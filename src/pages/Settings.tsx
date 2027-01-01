import { BRAND } from '../config/brand'
import { useState, type ChangeEvent } from 'react'
import { systemCalm } from '../lib/movimento'
import { useStore, useDemo, setState, resetAll, exportBackup, importBackup, previewBackup } from '../lib/store'
import { loginLichess, logoutLichess } from '../lib/lichessAuth'
import { patenteDe, TABULEIROS, type Tabuleiro } from '../lib/patentes'
import { validProxy } from '../lib/proxy'
import { sair, useConta } from '../lib/conta'
import { toast } from '../lib/router'
import Board from '../components/Board'
import Segurar from '../components/Segurar'
import ChannelLinks from '../components/ChannelLinks'

/** quando esta versão foi montada; vem do vite.config.ts */
declare const __VERSAO__: string

export default function Settings() {
  const s = useStore((x) => x)
  const pat = patenteDe(s)
  const proxima = Object.values(TABULEIROS).find((t) => t.patente === pat.i + 1)
  const demo = useDemo()
  const [proxy, setProxy] = useState(s.settings.proxy ?? '')
  /** arquivo lido, esperando a pessoa conferir */
  const [pend, setPend] = useState<{ text: string; cmp: Awaited<ReturnType<typeof previewBackup>> } | null>(null)
  /** progresso de antes da importação, enquanto a página estiver aberta */
  const [before, setBefore] = useState('')
  const apply = async () => {
    if (!pend) return
    const old = await exportBackup()
    importBackup(pend.text)
    setBefore(old)
    setPend(null)
    toast('Backup importado')
  }
  const saveProxy = () => {
    const p = proxy.trim()
    if (p && !validProxy(p)) return toast('Use um endereço que comece com https://')
    setState((st) => (st.settings.proxy = p || undefined))
    toast(p ? 'Proxy salvo' : 'Proxy removido')
  }
  const restoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const f = input.files?.[0]
    if (!f) return
    try {
      const text = await f.text()
      input.value = '' // permite escolher o mesmo arquivo de novo
      setPend({ text, cmp: await previewBackup(text) })
      setBefore('')
    } catch (err) {
      toast((err as Error).message)
    }
  }
  const logado = !!useConta().d?.user
  /** Com conta: guarda o que falta, sai e só então apaga daqui. */
  const apagar = async () => {
    try { if (logado) await sair(true); else { void logoutLichess(); resetAll() } } catch (e) { return toast((e as Error).message) }
    toast(logado ? 'Apagado deste navegador. Na conta continua.' : 'Tudo apagado deste navegador')
  }
  return (
    <div>
      <div className="page-head"><div><h1>Configurações</h1><p>Preferências, contas conectadas e seus dados.</p></div></div>
      <div className="grid g2">
        <div className="card col">
          <h3>Você</h3>
          <div><label className="lbl" htmlFor="nome">Como devemos te chamar?</label><input id="nome" className="input" value={s.name} onChange={(e) => setState((st) => (st.name = e.target.value))} /></div>
          <h3 className="mt">Tabuleiro</h3>
          <div className="row">
            {(Object.keys(TABULEIROS) as Tabuleiro[]).filter((t) => TABULEIROS[t].patente <= pat.i || s.settings.boardTheme === t).map((t) => (
              <button key={t} className={'theme-chip' + (s.settings.boardTheme === t ? ' on' : '')} onClick={() => setState((st) => (st.settings.boardTheme = t))}>{TABULEIROS[t].nome}</button>
            ))}
          </div>
          {pat.next && <p className="tiny muted" style={{ margin: 0 }}>Cada nova patente libera mais uma cor. A próxima é {proxima?.nome.toLowerCase()}, com a patente {pat.next.nome}.</p>}
          <div style={{ maxWidth: 220 }}><Board fen="r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3" /></div>
          <label className="row"><input type="checkbox" checked={s.settings.coords} onChange={(e) => setState((st) => (st.settings.coords = e.target.checked))} /> Mostrar coordenadas</label>
          <label className="row"><input type="checkbox" checked={s.settings.sound} onChange={(e) => setState((st) => (st.settings.sound = e.target.checked))} /> Sons</label>
          <label className="row"><input type="checkbox" checked={!s.settings.pieceAnim} onChange={(e) => setState((st) => (st.settings.pieceAnim = !e.target.checked))} /> Reduzir movimento</label>
          <p className="tiny muted" style={{ margin: 0 }}>{systemCalm() ? 'Seu aparelho já pede menos movimento, e o site respeita isso. ' : ''}Sem animação, as peças trocam de casa na hora e as sequências só avançam quando você manda. A origem, o destino e a pausa antes da resposta continuam.</p>
        </div>
        <div className="col">
          <div className="card col">
            <h3>Lichess</h3>
            {s.settings.lichessToken ? (
              <div className="row"><span className="tag ok">Conectado {s.profile.lichess && `como ${s.profile.lichess}`}</span><button className="btn sm" onClick={logoutLichess}>Desconectar</button></div>
            ) : (
              <>
                <p className="small muted" style={{ margin: 0 }}>Conecte para usar o Explorador de Aberturas e importar estudos privados. Login OAuth oficial — nunca vemos sua senha.</p>
                <button className="btn pri" onClick={loginLichess}>Conectar com Lichess</button>
              </>
            )}
            <h3 className="mt">Chess.com</h3>
            <p className="small muted" style={{ margin: 0 }}>Não precisa de login: basta informar o seu usuário no <a href="#/perfil">Raio-X</a>.</p>
          </div>
          <div className="card col">
            <h3>Seus dados</h3>
            {demo ? <p className="small" style={{ margin: 0 }}>Você está na demonstração. Saia dela para exportar, importar ou apagar o seu progresso.</p> : <>
            <p className="small muted" style={{ margin: 0 }}>{logado ? 'O progresso fica neste navegador e guardado na sua conta, inclusive as partidas analisadas no Raio-X. O backup é uma cópia extra em arquivo.' : 'Tudo fica salvo só neste navegador, inclusive as partidas analisadas no Raio-X. Faça backup para levar para outro aparelho.'} O arquivo não inclui o login do Lichess.</p>
            <div className="row">
              <button className="btn sm" onClick={async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await exportBackup()], { type: 'application/json' })); a.download = `${BRAND.slug}-backup.json`; a.click() }}>Exportar backup</button>
              <label className="btn sm">Importar backup<input type="file" hidden accept=".json" onChange={restoreFile} /></label>
              <Segurar ask={logado ? 'Sair da conta e apagar o progresso deste navegador? Na conta ele continua.' : 'Apagar todo o progresso e desconectar o Lichess?'} onDone={() => void apagar()}>Apagar tudo</Segurar>
            </div>
            {pend && (
              <div className="notice col" role="group" aria-label="Conferir o backup">
                <b>{pend.cmp.less ? 'Atenção: este arquivo tem menos progresso que este navegador em alguma linha.' : 'Confira antes de importar.'}</b>
                <table className="tbl"><thead><tr><th></th><th>Aqui</th><th>No arquivo</th></tr></thead><tbody>
                  {pend.cmp.rows.map((r) => <tr key={r.label}><td>{r.label}</td><td>{r.now}</td><td>{r.file < r.now ? <b>{r.file} (menos)</b> : r.file}</td></tr>)}
                </tbody></table>
                <p className="small" style={{ margin: 0 }}>{pend.cmp.last ? `Último treino no arquivo: ${pend.cmp.last.split('-').reverse().join('/')}. ` : ''}Importar troca o que está aqui pelo arquivo, sem somar: repetir o mesmo arquivo não duplica nada.</p>
                <div className="row"><button className="btn pri" onClick={apply}>Trocar pelo arquivo</button><button className="btn" onClick={() => setPend(null)}>Manter como está</button></div>
              </div>
            )}
            {before && <div className="notice row" role="status"><span className="grow">Backup importado. Se foi engano, dá para voltar enquanto esta página estiver aberta.</span><button className="btn sm" onClick={() => { importBackup(before); setBefore(''); toast('Progresso anterior de volta') }}>Desfazer</button></div>}
            </>}
          </div>
          <div className="card">
            <h3>Créditos e licenças</h3>
            <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>
              <li>Motor: Stockfish 18 (GPLv3) via stockfish.js — roda como arquivo separado; código-fonte em github.com/official-stockfish e github.com/nmrugg/stockfish.js.</li>
              <li>Modelo de jogadores: Maia-2, do CSSLab da Universidade de Toronto (MIT), convertido e comprimido por nós. Roda com ONNX Runtime Web, da Microsoft (MIT).</li>
              <li>Puzzles: base pública do Lichess (CC0), além de 40 selecionados à mão.</li>
              <li>Repetição espaçada: ts-fsrs (MIT), do projeto Open Spaced Repetition.</li>
              <li>Peças: set “cburnett” de Colin M.L. Burnett (GPLv2+), com ajustes de cor.</li>
              <li>Leitura de imagem: silhuetas de cburnett, chessnut (Alexis Luengas), fantasy, spatial e celtic (Maurizio Monge), rhosgfx e kiwen-suwi (neverRare, CC BY 4.0). <a href="/licencas/silhuetas.txt">Licenças</a></li>
              <li>Peças em 3D da abertura e das capas: “A Beautiful Game”, © 2020 MaterialX Project (ASWF), convertido por Ed Mackey, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Usamos as formas das peças com materiais, tabuleiro, luz e câmera nossos.</li>
              <li>Fontes: Montserrat, Playfair Display e IBM Plex Mono (SIL Open Font License 1.1), hospedadas aqui.</li>
              <li>Regras/PGN: chess.js (BSD-2). QR: qrcode (MIT). Compressão: lz-string (MIT).</li>
              <li>Dados: API pública do Chess.com e API do Lichess. Puzzle diário e explorador: Lichess (dados CC0).</li>
              <li>Lições inspiradas em obras em domínio público (Capablanca 1921, Nimzowitsch 1925, Philidor 1749, Réti 1921); textos originais.</li>
            </ul>
          </div>
        </div>
      </div>
      <details className="card mt">
        <summary>Avançado: para quem administra a plataforma ou um canal</summary>
        <div className="col mt" style={{ gap: 18 }}>
          <div className="col">
            <h3 style={{ margin: 0 }}>Proxy do Chess.com</h3>
            <p className="small muted" style={{ margin: 0 }}>Só é útil se o navegador bloquear as consultas (CORS) ou se houver limite de taxa. Use um proxy com cache (ver <code>server/proxy-worker.js</code>). Só as consultas ao Chess.com passam por ele, nunca as do Lichess. No site publicado, o endereço também precisa estar liberado em <code>cabecalhos.json</code>.</p>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" aria-label="Endereço do proxy" placeholder="https://seu-proxy.workers.dev" value={proxy} onChange={(e) => setProxy(e.target.value)} />
              <button className="btn sm" onClick={saveProxy}>Salvar</button>
            </div>
          </div>
          <ChannelLinks />
        </div>
      </details>
      <p className="tiny muted mt">Versão de {__VERSAO__}</p>
    </div>
  )
}
