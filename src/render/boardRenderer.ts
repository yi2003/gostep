import type { Color, Owner } from '../engine/goEngine'
import { CELADON, SERIF, VERMILION, boardGeometry, boardSurface, inkBlots, stoneSprites, type BoardGeometry, type StoneSprites } from './textures'

/** Everything the board shows. The renderer redraws only when this or an animation changes. */
export interface Scene {
  size: number
  board: Int8Array
  lastMove: number | null
  koPoint: number | null
  /** Translucent stone under the pointer. */
  ghost: { idx: number; color: Color } | null
  /** Tapped once and waiting for confirmation. */
  preview: { idx: number; color: Color } | null
  /** Keyboard cursor, or the pointer while identifying a point. */
  cursor: number | null
  /** Stones of the inspected group, and its liberties. */
  lit: ReadonlySet<number>
  liberties: readonly number[]
  /** Last liberties of groups in atari. */
  atari: readonly number[]
  hint: number | null
  cross: number | null
  territory: readonly Owner[] | null
  dead: ReadonlySet<number>
}

export const emptyScene = (size: number): Scene => ({
  size,
  board: new Int8Array(size * size),
  lastMove: null,
  koPoint: null,
  ghost: null,
  preview: null,
  cursor: null,
  lit: new Set(),
  liberties: [],
  atari: [],
  hint: null,
  cross: null,
  territory: null,
  dead: new Set(),
})

const DROP_MS = 170
const RIPPLE_MS = 850
const FADE_MS = 420
/** Slow pulses need no more than about 30 frames a second. */
const BREATH_MS = 24
/** Delay between neighbouring points when territory is counted. */
export const TALLY_STEP_MS = 42
const TALLY_POP_MS = 620

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

export class BoardRenderer {
  private readonly g: CanvasRenderingContext2D
  private scene: Scene = emptyScene(9)
  private geo: BoardGeometry = boardGeometry(2, 9)
  private surface: HTMLCanvasElement | null = null
  private sprites: StoneSprites | null = null
  private raf = 0
  private pulse = 0
  /** Set while drawing something that only pulses slowly. */
  private breathing = false
  private drops = new Map<number, number>()
  private fading: { idx: number; color: Color; at: number }[] = []
  private territoryAt = 0
  private tallyOrder: number[] = []
  private crossAt = 0
  private washes: { black: HTMLCanvasElement[]; white: HTMLCanvasElement[] } | null = null
  /** Set for `prefers-reduced-motion`. */
  calm = false

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!
  }

  /** `cssPx` is the displayed side; the backing store is at least 2× that. */
  resize(cssPx: number, size: number): void {
    const px = Math.round(cssPx * Math.min(3, Math.max(2, window.devicePixelRatio || 1)))
    if (px === this.geo.px && size === this.geo.size && this.surface) return
    this.canvas.width = px
    this.canvas.height = px
    this.geo = boardGeometry(px, size)
    this.surface = boardSurface(this.geo)
    this.sprites = stoneSprites(this.geo.cell)
    this.invalidate()
  }

  setScene(next: Scene): void {
    const now = performance.now()
    if (next.territory !== this.scene.territory && next.territory) {
      const changed = !this.scene.territory || next.territory.some((o, i) => o !== this.scene.territory![i])
      if (changed && !this.scene.territory) this.territoryAt = now
      this.tallyOrder = tallyOrder(next)
    }
    if (next.cross !== null && next.cross !== this.scene.cross) this.crossAt = now
    if (next.size !== this.scene.size) {
      this.drops.clear()
      this.fading = []
    }
    this.scene = next
    this.invalidate()
  }

  /** Animates a stone that `scene.board` already contains, plus anything it captured. */
  animateMove(idx: number, color: Color, captured: readonly number[]): void {
    if (this.calm) return
    const now = performance.now()
    this.drops.set(idx, now)
    for (const c of captured) this.fading.push({ idx: c, color: -color as Color, at: now + 60 })
    this.invalidate()
  }

  /** Centre of a point in CSS pixels relative to the canvas. */
  pointCss(idx: number): { x: number; y: number; cell: number } {
    const k = this.canvas.clientWidth / this.geo.px
    const { x, y } = this.at(idx)
    return { x: x * k, y: y * k, cell: this.geo.cell * k }
  }

  /** Nearest intersection to a canvas-relative CSS position. */
  hit(cssX: number, cssY: number): number | null {
    const k = this.geo.px / this.canvas.clientWidth
    const { origin, cell, size } = this.geo
    const x = Math.round((cssX * k - origin) / cell)
    const y = Math.round((cssY * k - origin) / cell)
    return x >= 0 && y >= 0 && x < size && y < size ? y * size + x : null
  }

  dispose(): void {
    cancelAnimationFrame(this.raf)
    clearTimeout(this.pulse)
    this.raf = -1
  }

  private at(idx: number) {
    const { origin, cell, size } = this.geo
    return { x: origin + cell * (idx % size), y: origin + cell * Math.floor(idx / size) }
  }

  private invalidate(): void {
    if (this.raf === 0) this.raf = requestAnimationFrame(this.frame)
  }

  private readonly frame = (now: number) => {
    this.raf = 0
    this.breathing = false
    if (this.draw(now)) this.invalidate()
    else if (this.breathing) {
      clearTimeout(this.pulse)
      this.pulse = window.setTimeout(() => this.invalidate(), BREATH_MS)
    }
  }

  /** Paints one frame and reports whether a full-speed animation is running. */
  private draw(now: number): boolean {
    const { g, scene, geo, sprites, surface } = this
    if (!surface || !sprites || scene.size !== geo.size) return false
    let active = false
    g.globalAlpha = 1
    g.drawImage(surface, 0, 0)

    if (scene.territory) active = this.drawTerritory(now) || active

    // Ink ripples spread on the wood beneath the stones.
    for (const [idx, at] of this.drops) {
      const t = (now - at - DROP_MS * 0.6) / RIPPLE_MS
      if (t >= 1) {
        this.drops.delete(idx)
        continue
      }
      active = true
      if (t > 0) this.drawRipple(idx, t)
    }

    const stone = (idx: number, color: Color, alpha: number, lift: number, isLit = false) => {
      const { x, y } = this.at(idx)
      const { side, r } = sprites
      g.globalAlpha = alpha * (1 - lift * 0.5)
      const off = r * (0.1 + lift * 0.7)
      g.drawImage(sprites.shadow, x - side / 2 + off, y - side / 2 + off * 1.25)
      const s = side * (1 + lift * 0.28)
      g.globalAlpha = alpha
      const img = color === 1 ? (isLit ? sprites.blackLit : sprites.black) : isLit ? sprites.whiteLit : sprites.white
      g.drawImage(img, x - s / 2, y - s / 2 - lift * r * 0.5, s, s)
      g.globalAlpha = 1
    }

    this.fading = this.fading.filter((f) => now < f.at + FADE_MS)
    for (const f of this.fading) {
      active = true
      const t = Math.max(0, (now - f.at) / FADE_MS)
      stone(f.idx, f.color, (1 - t) * (1 - t), 0)
    }

    const falling: number[] = []
    for (let i = 0; i < scene.board.length; i++) {
      const c = scene.board[i]
      if (c === 0) continue
      const at = this.drops.get(i)
      if (at !== undefined && now - at < DROP_MS) falling.push(i)
      else stone(i, c as Color, scene.dead.has(i) ? 0.42 : 1, 0, scene.lit.has(i))
    }
    for (const i of falling) {
      const t = Math.min(1, Math.max(0, (now - this.drops.get(i)!) / DROP_MS))
      stone(i, scene.board[i] as Color, Math.min(1, 0.4 + t), 1 - t * t)
    }

    const last = scene.lastMove
    if (last !== null && scene.board[last] !== 0 && !falling.includes(last)) {
      const { x, y } = this.at(last)
      g.strokeStyle = VERMILION
      g.lineWidth = Math.max(2, geo.cell * 0.045)
      g.beginPath()
      g.arc(x, y, geo.cell * 0.17, 0, Math.PI * 2)
      g.stroke()
    }

    if (scene.ghost && scene.board[scene.ghost.idx] === 0) stone(scene.ghost.idx, scene.ghost.color, 0.46, 0)
    if (scene.preview && scene.board[scene.preview.idx] === 0) {
      this.breathing = true
      const breathe = 0.5 + 0.5 * Math.sin(now / 260)
      stone(scene.preview.idx, scene.preview.color, 0.62, 0.12 + breathe * 0.1)
      this.brushRing(scene.preview.idx, geo.cell * 0.56, VERMILION, 0.5 + breathe * 0.3, 0.035)
    }
    if (scene.cursor !== null) this.brushRing(scene.cursor, geo.cell * 0.4, '#2B2621', 0.55, 0.03)

    if (scene.koPoint !== null && scene.board[scene.koPoint] === 0) this.drawKo(scene.koPoint)

    // Celadon liberty dots breathe slowly.
    for (const [i, p] of scene.liberties.entries()) {
      if (scene.board[p] !== 0) continue
      this.breathing = !this.calm
      const b = this.calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 620 + i * 0.5)
      const { x, y } = this.at(p)
      const r = geo.cell * (0.135 + b * 0.025)
      const halo = g.createRadialGradient(x, y, r * 0.4, x, y, r * 2.3)
      halo.addColorStop(0, `rgba(79,122,101,${0.34 + b * 0.16})`)
      halo.addColorStop(1, 'rgba(79,122,101,0)')
      g.fillStyle = halo
      g.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8)
      g.globalAlpha = 0.82 + b * 0.16
      g.fillStyle = CELADON
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
      g.globalAlpha = 1
    }

    for (const p of scene.atari) {
      this.breathing = !this.calm
      const b = this.calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 380)
      this.brushRing(p, geo.cell * (0.27 + b * 0.05), VERMILION, 0.4 + b * 0.35, 0.05)
    }

    if (scene.hint !== null) {
      this.breathing = !this.calm
      const b = this.calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 520)
      this.brushRing(scene.hint, geo.cell * (0.44 + b * 0.03), '#2B2621', 0.6 + b * 0.25, 0.085)
    }

    if (scene.cross !== null) {
      const t = this.calm ? 1 : Math.min(1, (now - this.crossAt) / 200)
      active = active || t < 1
      this.drawCross(scene.cross, easeOut(t))
    }
    return active
  }

  private drawRipple(idx: number, t: number): void {
    const { g, geo } = this
    const { x, y } = this.at(idx)
    for (const lag of [0, 0.16]) {
      const u = (t - lag) / (1 - lag)
      if (u <= 0) continue
      const r = geo.cell * (0.45 + easeOut(u) * 0.62)
      const w = geo.cell * (0.2 - 0.1 * u)
      const a = 0.25 * (1 - u) * (lag ? 0.6 : 1)
      const ring = g.createRadialGradient(x, y, Math.max(0, r - w), x, y, r + w * 0.45)
      ring.addColorStop(0, 'rgba(43,38,33,0)')
      ring.addColorStop(0.72, `rgba(43,38,33,${a})`)
      ring.addColorStop(1, 'rgba(43,38,33,0)')
      g.fillStyle = ring
      const e = r + w
      g.fillRect(x - e, y - e, e * 2, e * 2)
    }
  }

  /** An open ring with a tapering stroke, like one turn of a brush. */
  private brushRing(idx: number, r: number, color: string, alpha: number, weight: number): void {
    const { g, geo } = this
    const { x, y } = this.at(idx)
    const start = -Math.PI * 0.62
    const sweep = Math.PI * 1.9
    const steps = 44
    g.globalAlpha = alpha
    g.fillStyle = color
    g.beginPath()
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k <= steps; k++) {
        const t = pass ? 1 - k / steps : k / steps
        const a = start + sweep * t
        const half = (geo.cell * weight * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)))) / 2
        const rr = r * (1 + 0.035 * Math.sin(t * 7 + 1)) + (pass ? -half : half)
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
      }
    }
    g.closePath()
    g.fill()
    g.globalAlpha = 1
  }

  private drawKo(idx: number): void {
    const { g, geo } = this
    const { x, y } = this.at(idx)
    const s = geo.cell * 0.5
    g.fillStyle = VERMILION
    g.globalAlpha = 0.94
    g.beginPath()
    g.roundRect(x - s / 2, y - s / 2, s, s, s * 0.1)
    g.fill()
    g.globalAlpha = 1
    g.fillStyle = '#F6EFE0'
    g.font = `600 ${s * 0.74}px ${SERIF}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const m = g.measureText('劫')
    g.fillText('劫', x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
  }

  private drawCross(idx: number, t: number): void {
    const { g, geo } = this
    const { x, y } = this.at(idx)
    const r = geo.cell * 0.24
    g.fillStyle = VERMILION
    g.globalAlpha = 0.92
    const stroke = (x0: number, y0: number, x1: number, y1: number, part: number) => {
      if (part <= 0) return
      const ex = x0 + (x1 - x0) * part
      const ey = y0 + (y1 - y0) * part
      const nx = -(y1 - y0)
      const ny = x1 - x0
      const len = Math.hypot(nx, ny)
      const w = geo.cell * 0.05
      g.beginPath()
      g.moveTo(x0 + (nx / len) * w, y0 + (ny / len) * w)
      g.quadraticCurveTo((x0 + ex) / 2 + (nx / len) * w * 0.9, (y0 + ey) / 2 + (ny / len) * w * 0.9, ex, ey)
      g.quadraticCurveTo((x0 + ex) / 2 - (nx / len) * w * 0.6, (y0 + ey) / 2 - (ny / len) * w * 0.6, x0 - (nx / len) * w, y0 - (ny / len) * w)
      g.closePath()
      g.fill()
    }
    stroke(x - r, y - r, x + r * 1.1, y + r * 1.05, Math.min(1, t * 2))
    stroke(x + r, y - r * 1.05, x - r * 1.05, y + r, t * 2 - 1)
    g.globalAlpha = 1
  }

  private drawTerritory(now: number): boolean {
    const { g, scene, geo } = this
    this.washes ??= { black: inkBlots(128, [24, 24, 28], 3), white: inkBlots(128, [255, 243, 205], 3) }
    const elapsed = this.calm ? Infinity : now - this.territoryAt
    let active = false
    g.save()
    g.beginPath()
    g.rect(geo.frame, geo.frame, geo.px - geo.frame * 2, geo.px - geo.frame * 2)
    g.clip()
    const pops: { x: number; y: number; t: number; black: boolean }[] = []
    this.tallyOrder.forEach((idx, k) => {
      const owner = scene.territory![idx]
      const t = Math.min(1, (elapsed - k * TALLY_STEP_MS) / TALLY_POP_MS)
      if (t < 1) active = true
      if (t <= 0) return
      const { x, y } = this.at(idx)
      const black = owner === 'black'
      const set = black ? this.washes!.black : this.washes!.white
      const s = geo.cell * (0.66 + easeOut(t) * 0.3)
      g.globalAlpha = easeOut(t) * (black ? 0.5 : 0.9)
      g.drawImage(set[idx % set.length], x - s, y - s, s * 2, s * 2)
      if (t < 1) pops.push({ x, y, t, black })
    })
    g.restore()
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `600 ${geo.cell * 0.3}px ${SERIF}`
    for (const p of pops) {
      g.globalAlpha = Math.sin(Math.PI * p.t)
      g.fillStyle = p.black ? '#1A1B1E' : '#7A5A1E'
      g.fillText('+1', p.x, p.y - geo.cell * 0.32 * easeOut(p.t))
    }
    g.globalAlpha = 1
    return active
  }
}

/** Points tallied one by one: empty or dead points with an owner, Black's first. */
export function tallyOrder(scene: Pick<Scene, 'territory' | 'board' | 'dead'>): number[] {
  const { territory, board, dead } = scene
  if (!territory) return []
  const pick = (o: Owner) => [...territory.keys()].filter((i) => territory[i] === o && (board[i] === 0 || dead.has(i)))
  return [...pick('black'), ...pick('white')]
}
