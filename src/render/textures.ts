import { fbm, makeCanvas, mulberry, noise2 } from './noise'

export const INK = '#2B2621'
export const VERMILION = '#B83B2A'
export const CELADON = '#4F7A65'
export const SERIF = '"Noto Serif SC", "Songti SC", STSong, SimSun, Georgia, serif'

/** Tileable xuan-paper grain with scattered fibres, drawn over the CSS paper colour. */
export function paperTile(size = 512): HTMLCanvasElement {
  const [c, g] = makeCanvas(size, size, true)
  const img = g.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cloud = fbm((x / size) * 6, (y / size) * 6, 3, 3, 6) - 0.5
      const grain = noise2((x / size) * 170, (y / size) * 170, 9, 170) - 0.5
      const v = cloud * 0.09 + grain * 0.05
      const i = (y * size + x) * 4
      const dark = v < 0
      img.data[i] = dark ? 92 : 255
      img.data[i + 1] = dark ? 74 : 252
      img.data[i + 2] = dark ? 46 : 240
      img.data[i + 3] = Math.min(255, Math.abs(v) * 255 * 1.6)
    }
  }
  g.putImageData(img, 0, 0)

  const rng = mulberry(21)
  g.lineCap = 'round'
  for (let i = 0; i < 150; i++) {
    const x = rng() * size
    const y = rng() * size
    const angle = rng() * Math.PI * 2
    const len = 8 + rng() * 34
    const bend = (rng() - 0.5) * 18
    g.strokeStyle = rng() < 0.55 ? `rgba(110,88,54,${0.05 + rng() * 0.08})` : `rgba(255,253,244,${0.2 + rng() * 0.25})`
    g.lineWidth = 0.4 + rng() * 0.7
    // Repeat across the seams so the tile stays seamless.
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const ex = x + Math.cos(angle) * len
        const ey = y + Math.sin(angle) * len
        g.beginPath()
        g.moveTo(x + ox, y + oy)
        g.quadraticCurveTo((x + ex) / 2 - Math.sin(angle) * bend + ox, (y + ey) / 2 + Math.cos(angle) * bend + oy, ex + ox, ey + oy)
        g.stroke()
      }
    }
  }
  return c
}

/** One range of distant mountains: dark along the ridge, dissolving into mist below. */
export function mountainLayer(width: number, height: number, seed: number, peak: number, roughness: number): HTMLCanvasElement {
  const [c, g] = makeCanvas(width, height)
  const img = g.createImageData(c.width, c.height)
  for (let x = 0; x < c.width; x++) {
    const u = x / height
    const massif = Math.pow(fbm(u * 1.1, 0.5, 2, seed), 1.6)
    const crags = fbm(u * 5, 1.5, 4, seed + 5) - 0.5
    const ridge = height * (1 - peak * (0.35 + massif * 1.15) - crags * roughness)
    const fade = height * (0.34 + 0.3 * noise2(u * 2, 7, seed))
    for (let y = Math.max(0, Math.floor(ridge) - 2); y < c.height; y++) {
      const d = y - ridge
      const edge = Math.min(1, Math.max(0, (d + 2) / 4))
      const body = Math.max(0, 1 - d / fade)
      // Vertical ink texture strokes (皴) that follow the slope.
      const strokes = 0.72 + 0.5 * (fbm(x * 0.045 + d * 0.012, d * 0.014, 3, seed + 11) - 0.3)
      const mist = 0.6 + 0.6 * fbm(u * 2.4, (y / height) * 3, 3, seed + 23)
      const a = edge * body * body * strokes * mist
      const i = (y * c.width + x) * 4
      img.data[i] = 46
      img.data[i + 1] = 50
      img.data[i + 2] = 54
      img.data[i + 3] = Math.min(255, Math.max(0, a * 255))
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

export interface BoardGeometry {
  /** Side of the square canvas. */
  px: number
  size: number
  frame: number
  cell: number
  origin: number
}

export function boardGeometry(px: number, size: number): BoardGeometry {
  const frame = px * 0.024
  const margin = 0.72
  const cell = (px - frame * 2) / (size - 1 + margin * 2)
  return { px, size, frame, cell, origin: frame + cell * margin }
}

export const starPoints = (size: number): number[] =>
  (size === 9
    ? [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]]
    : size === 7
      ? [[3, 3]]
      : [[2, 2]]
  ).map(([x, y]) => y * size + x)

/** Wood, walnut border and hand-brushed grid, in device pixels. */
export function boardSurface(geo: BoardGeometry): HTMLCanvasElement {
  const { px, size, frame, cell, origin } = geo
  const [c, g] = makeCanvas(px, px)

  // Border: dark walnut with a faint grain.
  g.fillStyle = '#33251B'
  g.fillRect(0, 0, px, px)
  const rng = mulberry(size * 31)
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(${rng() < 0.5 ? '18,11,7' : '104,76,52'},${0.06 + rng() * 0.12})`
    g.fillRect(0, rng() * px, px, 0.5 + rng() * (px / 300))
  }

  // Playing surface: aged camphor, generated small and scaled up.
  const n = 420
  const [wood, w] = makeCanvas(n, n)
  const img = w.createImageData(n, n)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n
      const v = y / n
      const warp = fbm(u * 1.6, v * 0.7, 3, 40) * 5
      const rings = 0.5 + 0.5 * Math.sin((u * 7 + warp) * Math.PI * 2)
      const fibre = noise2(u * 150, v * 5, 41)
      const cloud = fbm(u * 3, v * 3, 3, 43)
      const t = rings * 0.2 + fibre * 0.35 + cloud * 0.45
      const i = (y * n + x) * 4
      img.data[i] = 206 + t * 27
      img.data[i + 1] = 180 + t * 31
      img.data[i + 2] = 133 + t * 36
      img.data[i + 3] = 255
    }
  }
  w.putImageData(img, 0, 0)
  const inner = px - frame * 2
  g.imageSmoothingQuality = 'high'
  g.drawImage(wood, frame, frame, inner, inner)

  // Light from the upper left, darker towards the lower right.
  const light = g.createLinearGradient(frame, frame, px - frame, px - frame)
  light.addColorStop(0, 'rgba(255,246,220,0.22)')
  light.addColorStop(0.5, 'rgba(255,246,220,0)')
  light.addColorStop(1, 'rgba(72,46,20,0.14)')
  g.fillStyle = light
  g.fillRect(frame, frame, inner, inner)
  // The border casts a small inner shadow.
  g.strokeStyle = 'rgba(38,24,12,0.55)'
  g.lineWidth = Math.max(1, px / 420)
  g.strokeRect(frame, frame, inner, inner)
  for (let i = 1; i <= 6; i++) {
    g.strokeStyle = `rgba(38,24,12,${0.07 * (1 - i / 7)})`
    g.lineWidth = px / 420
    const o = frame + (i * px) / 420
    g.strokeRect(o, o, px - o * 2, px - o * 2)
  }

  // Grid lines: filled ribbons whose width wavers like a brush stroke.
  g.fillStyle = INK
  const weight = Math.max(1.3, px / 560)
  const span = cell * (size - 1)
  const ribbon = (fixed: number, vertical: boolean, seed: number, outer: boolean) => {
    const steps = 64
    const left: [number, number][] = []
    const right: [number, number][] = []
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const along = origin + span * t
      const drift = (noise2(t * 5, seed, 60) - 0.5) * weight * 0.5
      const half = (weight * (outer ? 1.45 : 1) * (0.78 + 0.5 * noise2(t * 11, seed, 61))) / 2
      left.push([along, fixed + drift - half])
      right.push([along, fixed + drift + half])
    }
    g.globalAlpha = outer ? 0.92 : 0.8
    g.beginPath()
    for (const [a, b] of [...left, ...right.reverse()]) vertical ? g.lineTo(b, a) : g.lineTo(a, b)
    g.closePath()
    g.fill()
  }
  for (let i = 0; i < size; i++) {
    const p = origin + cell * i
    const outer = i === 0 || i === size - 1
    ribbon(p, false, i + 1, outer)
    ribbon(p, true, i + 40, outer)
  }
  g.globalAlpha = 0.9
  for (const s of starPoints(size)) {
    g.beginPath()
    g.arc(origin + cell * (s % size), origin + cell * Math.floor(s / size), Math.max(2.4, cell * 0.052), 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
  return c
}

export interface StoneSprites {
  /** Sprite side; the stone is centred with radius `r`. */
  side: number
  r: number
  black: HTMLCanvasElement
  blackLit: HTMLCanvasElement
  white: HTMLCanvasElement
  whiteLit: HTMLCanvasElement
  shadow: HTMLCanvasElement
}

export function stoneSprites(cell: number): StoneSprites {
  const r = cell * 0.468
  const side = Math.ceil(r * 2.9)
  const mid = side / 2

  const disc = (paint: (g: CanvasRenderingContext2D) => void, glow?: string) => {
    const [c, g] = makeCanvas(side, side)
    if (glow) {
      const halo = g.createRadialGradient(mid, mid, r * 0.9, mid, mid, r * 1.38)
      halo.addColorStop(0, glow)
      halo.addColorStop(1, 'rgba(79,122,101,0)')
      g.fillStyle = halo
      g.fillRect(0, 0, side, side)
    }
    g.save()
    g.beginPath()
    g.arc(mid, mid, r, 0, Math.PI * 2)
    g.clip()
    paint(g)
    g.restore()
    return c
  }
  const radial = (g: CanvasRenderingContext2D, x: number, y: number, from: number, to: number, stops: [number, string][]) => {
    const grad = g.createRadialGradient(mid + x * r, mid + y * r, from * r, mid + x * r * 0.4, mid + y * r * 0.4, to * r)
    for (const [t, color] of stops) grad.addColorStop(t, color)
    g.fillStyle = grad
    g.fillRect(0, 0, side, side)
  }

  const blackStone = (lit: boolean) => (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#1A1B1E'
    g.fillRect(0, 0, side, side)
    radial(g, -0.42, -0.48, 0, 1.25, [
      [0, 'rgba(196,204,206,0.34)'],
      [0.28, 'rgba(140,150,152,0.15)'],
      [0.7, 'rgba(60,66,68,0.04)'],
      [1, 'rgba(0,0,0,0.3)'],
    ])
    // Yunzi let a little green through at the rim, away from the light.
    const rim = g.createRadialGradient(mid - r * 0.09, mid - r * 0.11, r * 0.76, mid, mid, r * 1.02)
    rim.addColorStop(0, 'rgba(46,106,82,0)')
    rim.addColorStop(1, lit ? 'rgba(74,158,122,0.78)' : 'rgba(46,104,82,0.34)')
    g.fillStyle = rim
    g.fillRect(0, 0, side, side)
  }
  const whiteStone = (lit: boolean) => (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#F6F1E6'
    g.fillRect(0, 0, side, side)
    radial(g, -0.36, -0.42, 0, 1.4, [
      [0, 'rgba(255,253,246,0.95)'],
      [0.45, 'rgba(246,241,230,0.2)'],
      [0.78, 'rgba(150,144,134,0.22)'],
      [1, 'rgba(96,92,88,0.52)'],
    ])
    g.strokeStyle = lit ? 'rgba(79,122,101,0.85)' : 'rgba(92,84,74,0.5)'
    g.lineWidth = Math.max(1, r * (lit ? 0.075 : 0.04))
    g.beginPath()
    g.arc(mid, mid, r - g.lineWidth / 2, 0, Math.PI * 2)
    g.stroke()
  }

  const [shadow, s] = makeCanvas(side, side)
  const grad = s.createRadialGradient(mid, mid, r * 0.55, mid, mid, r * 1.3)
  grad.addColorStop(0, 'rgba(36,24,14,0.6)')
  grad.addColorStop(0.55, 'rgba(36,24,14,0.26)')
  grad.addColorStop(1, 'rgba(36,24,14,0)')
  s.fillStyle = grad
  s.fillRect(0, 0, side, side)

  return {
    side,
    r,
    black: disc(blackStone(false)),
    blackLit: disc(blackStone(true), 'rgba(63,138,106,0.55)'),
    white: disc(whiteStone(false)),
    whiteLit: disc(whiteStone(true), 'rgba(79,122,101,0.5)'),
    shadow,
  }
}

/** Irregular soft ink blots, used for smoke and washes. */
export function inkBlots(side: number, color: [number, number, number], count: number): HTMLCanvasElement[] {
  return Array.from({ length: count }, (_, k) => {
    const [c, g] = makeCanvas(side, side)
    const img = g.createImageData(side, side)
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const dx = (x / side) * 2 - 1
        const dy = (y / side) * 2 - 1
        const d = Math.hypot(dx, dy)
        const wobble = fbm(x / side * 3.2, y / side * 3.2, 3, 70 + k * 9)
        const a = Math.max(0, 1 - d * (0.75 + wobble * 0.65))
        const i = (y * side + x) * 4
        img.data[i] = color[0]
        img.data[i + 1] = color[1]
        img.data[i + 2] = color[2]
        img.data[i + 3] = 255 * Math.pow(a, 1.5) * (0.45 + wobble * 0.8) * Math.min(1, (1 - d) * 5 > 0 ? (1 - d) * 5 : 0)
      }
    }
    g.putImageData(img, 0, 0)
    return c
  })
}

const sealCache = new Map<string, string>()

/** A carved cinnabar seal with worn edges and uneven ink, as a data URL. */
export function sealImage(text: string, px = 192): string {
  const key = `${text}@${px}`
  const hit = sealCache.get(key)
  if (hit) return hit
  const [c, g] = makeCanvas(px, px, true)
  const pad = px * 0.06
  const rng = mulberry(text.charCodeAt(0))
  g.fillStyle = VERMILION
  g.beginPath()
  const edge = (t: number, side: number) => (noise2(t * 14, side, text.charCodeAt(0)) - 0.5) * px * 0.03
  const run = px - pad * 2
  for (let i = 0; i <= 40; i++) g.lineTo(pad + (run * i) / 40, pad + edge(i / 40, 1))
  for (let i = 0; i <= 40; i++) g.lineTo(px - pad + edge(i / 40, 2), pad + (run * i) / 40)
  for (let i = 40; i >= 0; i--) g.lineTo(pad + (run * i) / 40, px - pad + edge(i / 40, 3))
  for (let i = 40; i >= 0; i--) g.lineTo(pad + edge(i / 40, 4), pad + (run * i) / 40)
  g.closePath()
  g.fill()

  // Everything below is carved out of the ink.
  g.globalCompositeOperation = 'destination-out'
  g.lineWidth = px * 0.022
  g.strokeRect(pad + px * 0.055, pad + px * 0.055, run - px * 0.11, run - px * 0.11)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const latin = /^[\x00-\x7f]+$/.test(text)
  g.font = `600 ${px * (latin ? 0.25 : 0.62)}px ${SERIF}`
  const m = g.measureText(text)
  const dy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
  g.fillText(text, px / 2, px / 2 + dy)
  for (let i = 0; i < px * 2.4; i++) {
    g.globalAlpha = 0.25 + rng() * 0.6
    g.beginPath()
    g.arc(rng() * px, rng() * px, rng() * rng() * px * 0.011, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
  const url = c.toDataURL()
  sealCache.set(key, url)
  return url
}
