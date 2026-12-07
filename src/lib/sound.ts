/** Sons sintetizados (WebAudio) — sem arquivos, sem direitos autorais. */
import { getState } from './store'

let ctx: AudioContext | null = null
function ac() {
  if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
  return ctx
}
function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.15, when = 0) {
  const c = ac()
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(gain, c.currentTime + when)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + when + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + when)
  o.stop(c.currentTime + when + dur + 0.02)
}
function knock(gain = 0.35, freq = 180) {
  const c = ac()
  const len = 0.06
  const buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6)
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq * 6
  const g = c.createGain()
  g.gain.value = gain
  src.connect(f).connect(g).connect(c.destination)
  src.start()
  tone(freq, 0.05, 'triangle', gain * 0.4)
}

export type Sfx = 'move' | 'capture' | 'check' | 'ok' | 'fail' | 'win' | 'notify'
export function sfx(kind: Sfx) {
  if (!getState().settings.sound) return
  try {
    switch (kind) {
      case 'move': knock(0.35, 170); break
      case 'capture': knock(0.5, 120); knock(0.25, 260); break
      case 'check': knock(0.4, 170); tone(880, 0.12, 'square', 0.04, 0.03); break
      case 'ok': tone(660, 0.1, 'sine', 0.12); tone(990, 0.16, 'sine', 0.12, 0.08); break
      case 'fail': tone(220, 0.18, 'sawtooth', 0.06); tone(180, 0.22, 'sawtooth', 0.06, 0.1); break
      case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.12, i * 0.09)); break
      case 'notify': tone(740, 0.1, 'sine', 0.08); break
    }
  } catch {
    /* navegador sem áudio */
  }
}
export function sfxForSan(san: string) {
  if (san.includes('#') || san.includes('+')) sfx('check')
  else if (san.includes('x')) sfx('capture')
  else sfx('move')
}
