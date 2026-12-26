import { inkBlots } from './textures'

/** Ink smoke that carries captured stones to a bowl, drawn on one full-window canvas. */
interface Wisp {
  born: number
  life: number
  x: number
  y: number
  tx: number
  ty: number
  swirl: number
  phase: number
  size: number
  spin: number
  alpha: number
  blot: HTMLCanvasElement
}

const DARK: [number, number, number] = [30, 29, 30]
const PALE: [number, number, number] = [104, 98, 90]

let canvas: HTMLCanvasElement | null = null
let wisps: Wisp[] = []
let raf = 0
let blots: { dark: HTMLCanvasElement[]; pale: HTMLCanvasElement[] } | null = null

// Smoke is soft, so it does not need full device resolution.
const scale = () => Math.min(1.25, window.devicePixelRatio || 1)

export function mountSmoke(el: HTMLCanvasElement): () => void {
  canvas = el
  const resize = () => {
    el.width = Math.round(window.innerWidth * scale())
    el.height = Math.round(window.innerHeight * scale())
  }
  resize()
  window.addEventListener('resize', resize)
  return () => {
    window.removeEventListener('resize', resize)
    cancelAnimationFrame(raf)
    raf = 0
    wisps = []
    canvas = null
  }
}

export interface SmokeSource {
  x: number
  y: number
  color: 1 | -1
}

/** Coordinates are CSS pixels in the window. */
export function releaseSmoke(from: SmokeSource[], to: { x: number; y: number }, cell: number): void {
  if (!canvas || !from.length) return
  blots ??= { dark: inkBlots(96, DARK, 4), pale: inkBlots(96, PALE, 4) }
  const now = performance.now()
  const each = Math.max(5, Math.min(12, Math.round(72 / from.length)))
  from.forEach((s, k) => {
    const set = s.color === 1 ? blots!.dark : blots!.pale
    for (let i = 0; i < each; i++) {
      const a = Math.random() * Math.PI * 2
      const d = Math.random() * cell * 0.3
      wisps.push({
        born: now + 90 + k * 45 + Math.random() * 180,
        life: 950 + Math.random() * 650,
        x: s.x + Math.cos(a) * d,
        y: s.y + Math.sin(a) * d,
        tx: to.x + (Math.random() - 0.5) * 26,
        ty: to.y + (Math.random() - 0.5) * 16,
        swirl: cell * (0.25 + Math.random() * 0.6) * (Math.random() < 0.5 ? -1 : 1),
        phase: Math.random() * Math.PI * 2,
        size: cell * (0.5 + Math.random() * 0.5),
        spin: (Math.random() - 0.5) * 2.4,
        alpha: 0.3 + Math.random() * 0.25,
        blot: set[(Math.random() * set.length) | 0],
      })
    }
  })
  if (!raf) raf = requestAnimationFrame(frame)
}

function frame(now: number): void {
  raf = 0
  if (!canvas) return
  const g = canvas.getContext('2d')!
  const k = scale()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, canvas.width, canvas.height)
  wisps = wisps.filter((w) => now < w.born + w.life)
  for (const w of wisps) {
    const t = (now - w.born) / w.life
    if (t < 0) continue
    // Billow in place first, then get drawn towards the bowl.
    const pull = t * t * t
    const dx = w.tx - w.x
    const dy = w.ty - w.y
    const len = Math.hypot(dx, dy) || 1
    const sway = Math.sin(t * 5.2 + w.phase) * w.swirl * Math.sin(Math.PI * Math.min(1, t * 1.05))
    const x = w.x + dx * pull + (-dy / len) * sway
    const y = w.y + dy * pull + (dx / len) * sway - Math.sin(Math.PI * t) * w.size * 0.45
    const s = w.size * (0.55 + Math.sin(Math.PI * Math.min(1, t * 1.2)) * 0.95) * (1 - pull * 0.5)
    g.globalAlpha = w.alpha * Math.min(1, t * 7) * (1 - pull)
    const angle = w.phase + w.spin * t
    const c = Math.cos(angle) * k
    const n = Math.sin(angle) * k
    g.setTransform(c, n, -n, c, x * k, y * k)
    g.drawImage(w.blot, -s, -s, s * 2, s * 2)
  }
  g.globalAlpha = 1
  if (wisps.length) raf = requestAnimationFrame(frame)
}
