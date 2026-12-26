/** Every sound is synthesised with Web Audio; there are no audio files. */

type Ctx = AudioContext

let ctx: Ctx | null = null
let master: GainNode | null = null
let room: ConvolverNode | null = null
let enabled = true

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo)

export function setSoundEnabled(on: boolean): void {
  enabled = on
  if (master && ctx) master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.02)
}

/** Browsers only allow audio after a gesture, so the context is created on demand. */
function audio(): { ctx: Ctx; out: GainNode; room: ConvolverNode } | null {
  if (!enabled || typeof AudioContext === 'undefined') return null
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.8
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    master.connect(limiter).connect(ctx.destination)

    // A short, dark, wooden room.
    room = ctx.createConvolver()
    const len = Math.floor(ctx.sampleRate * 1.6)
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = impulse.getChannelData(ch)
      let low = 0
      for (let i = 0; i < len; i++) {
        low += (Math.random() * 2 - 1 - low) * 0.35
        d[i] = low * Math.pow(1 - i / len, 3.2)
      }
    }
    room.buffer = impulse
    const wet = ctx.createGain()
    wet.gain.value = 0.28
    room.connect(wet).connect(master)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return { ctx, out: master!, room: room! }
}

function tone(c: Ctx, dest: AudioNode, freq: number, at: number, peak: number, decay: number, type: OscillatorType = 'sine', bendTo?: number): void {
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  if (bendTo) osc.frequency.exponentialRampToValueAtTime(bendTo, at + decay)
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(peak, at + 0.0015)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay)
  osc.connect(gain).connect(dest)
  osc.start(at)
  osc.stop(at + decay + 0.02)
}

let noiseBuffer: AudioBuffer | null = null

function noise(c: Ctx, dest: AudioNode, at: number, duration: number, filter: BiquadFilterType, from: number, to: number, q: number, peak: number, attack: number): void {
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = noiseBuffer.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = c.createBufferSource()
  src.buffer = noiseBuffer
  const f = c.createBiquadFilter()
  f.type = filter
  f.Q.value = q
  f.frequency.setValueAtTime(from, at)
  f.frequency.exponentialRampToValueAtTime(to, at + duration)
  const gain = c.createGain()
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(peak, at + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  src.connect(f).connect(gain).connect(dest)
  src.start(at, Math.random() * 0.4)
  src.stop(at + duration + 0.02)
}

/** Yunzi on wood: a crisp click over a warm board resonance. */
export function playStone(): void {
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime
  const board = rand(130, 180)
  tone(a.ctx, a.out, board, t, 0.55, 0.16, 'sine', board * 0.86)
  tone(a.ctx, a.out, board * 2.42, t, 0.16, 0.07)
  noise(a.ctx, a.out, t, 0.022, 'bandpass', rand(1800, 3000), 1800, 2.2, 0.75, 0.0008)
  tone(a.ctx, a.room, rand(2300, 2900), t, 0.06, 0.035)
}

/** Stones clinking together while a brush sweeps the paper. */
export function playCapture(count: number): void {
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime + 0.06
  noise(a.ctx, a.out, t, 0.55, 'bandpass', 700, 2600, 0.7, 0.1, 0.16)
  const clinks = Math.min(9, 2 + count)
  let at = t + 0.05
  for (let i = 0; i < clinks; i++) {
    const f = rand(2100, 3600) * (1 - i * 0.03)
    tone(a.ctx, a.room, f, at, 0.13, 0.07)
    tone(a.ctx, a.out, f * 1.51, at, 0.05, 0.045)
    tone(a.ctx, a.out, rand(380, 520), at, 0.05, 0.05)
    at += rand(0.035, 0.085)
  }
}

/** A muted, hollow wooden tap for refused moves. */
export function playInvalid(): void {
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime
  tone(a.ctx, a.out, 112, t, 0.4, 0.13, 'triangle', 84)
  noise(a.ctx, a.out, t, 0.05, 'lowpass', 520, 200, 0.8, 0.3, 0.002)
}

/**
 * One plucked silk string (Karplus–Strong). The averaging filter makes the loop
 * `n + 0.5` samples long, so playback rate corrects the pitch exactly.
 */
function pluck(c: Ctx, freq: number, seconds: number): { buffer: AudioBuffer; rate: number } {
  const n = Math.max(2, Math.round(c.sampleRate / freq - 0.5))
  const buffer = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate)
  const out = buffer.getChannelData(0)
  const line = new Float32Array(n)
  let low = 0
  for (let i = 0; i < n; i++) {
    low += (Math.random() * 2 - 1 - low) * 0.4
    line[i] = low
  }
  for (let i = 0, p = 0; i < out.length; i++) {
    const next = p + 1 === n ? 0 : p + 1
    out[i] = line[p]
    line[p] = (line[p] + line[next]) * 0.5 * 0.9975
    p = next
  }
  const fade = Math.floor(c.sampleRate * 0.3)
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade
  return { buffer, rate: (freq * (n + 0.5)) / c.sampleRate }
}

/** D-pentatonic guqin harmonics for a cleared lesson. */
export function playClear(): void {
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime + 0.12
  // D3 A3 D4 F♯4 A4 D5
  const notes = [146.83, 220, 293.66, 369.99, 440, 587.33]
  notes.forEach((f, i) => {
    const src = a.ctx.createBufferSource()
    const string = pluck(a.ctx, f, 2.8)
    src.buffer = string.buffer
    src.playbackRate.value = string.rate
    const gain = a.ctx.createGain()
    gain.gain.value = 0.42 - i * 0.035
    const soft = a.ctx.createBiquadFilter()
    soft.type = 'lowpass'
    soft.frequency.value = 2400
    src.connect(soft).connect(gain)
    gain.connect(a.out)
    gain.connect(a.room)
    const at = t + i * 0.13
    src.start(at)
    // The octave above rings faintly, like a touched harmonic.
    tone(a.ctx, a.room, f * 2, at, 0.05, 1.6)
  })
}
