import type { Level } from '../data/lessons'
import { B, EMPTY, FastBoard, W } from './fastBoard'
import { allGroups, lastMove, type Color, type GameState } from './goEngine'

export type Rng = () => number

export interface AiOptions {
  komi?: number
  /** Thinking time for searching levels. */
  timeMs?: number
  rng?: Rng
}

export type HintReason =
  | { kind: 'capture'; count: number }
  | { kind: 'save' }
  | { kind: 'doubleAtari' }
  | { kind: 'atari' }
  | { kind: 'cut' }
  | { kind: 'connect' }
  | { kind: 'corner' }
  | { kind: 'border' }
  | { kind: 'grow' }

export interface Hint {
  /** null means passing is best. */
  idx: number | null
  reason: HintReason | null
}

const code = (c: Color) => (c === 1 ? B : W)
const DEFAULT_KOMI = 5.5

// ─── Playouts ──────────────────────────────────────────────────────────────

class Playouts {
  readonly board: FastBoard
  /** First colour to play each point, for the search's move statistics. */
  readonly firstPlay: Uint8Array

  constructor(
    size: number,
    private readonly rng: Rng,
  ) {
    this.board = new FastBoard(size)
    this.firstPlay = new Uint8Array(this.board.cells.length)
  }

  /** Plays `this.board` out to the end; `last` steers replies to local fights. */
  run(toMove: number, last: number): void {
    const { board, firstPlay } = this
    let color = toMove
    let passes = 0
    const cap = board.size * board.size * 3
    for (let n = 0; n < cap && passes < 2; n++) {
      const p = this.pick(color, last)
      if (p === 0) {
        passes++
        board.ko = 0
      } else {
        passes = 0
        board.play(p, color)
        if (firstPlay[p] === 0) firstPlay[p] = color
      }
      last = p
      color = 3 - color
    }
  }

  private pick(c: number, last: number): number {
    const { board, rng } = this
    if (last !== 0 && board.cells[last] !== EMPTY) {
      // Take the stone just played, or rescue a neighbour it put in atari.
      if (board.inAtari(last) && rng() < 0.9) {
        const p = board.atariPoint(last)
        if (board.isLegal(p, c)) return p
      }
      if (rng() < 0.9) {
        for (let d = 0; d < 4; d++) {
          const n = board.neighbor(last, d)
          if (board.cells[n] !== c || !board.inAtari(n)) continue
          const p = board.atariPoint(n)
          if (board.isLegal(p, c) && !board.isSelfAtari(p, c)) return p
        }
      }
      // Otherwise lean towards answering nearby.
      if (rng() < 0.35) {
        const start = (rng() * 8) | 0
        for (let i = 0; i < 8; i++) {
          const p = last + this.around[(start + i) & 7]
          if (this.acceptable(p, c, 0.95)) return p
        }
      }
    }
    const { empties, emptyCount } = board
    if (emptyCount === 0) return 0
    const start = (rng() * emptyCount) | 0
    for (let i = 0; i < emptyCount; i++) {
      const p = empties[(start + i) % emptyCount]
      if (this.acceptable(p, c, 0.6)) return p
    }
    return 0
  }

  private get around(): readonly number[] {
    const s = this.board.stride
    return (this.aroundCache ??= [-s - 1, -s, -s + 1, 1, s + 1, s, s - 1, -1])
  }
  private aroundCache?: number[]

  private acceptable(p: number, c: number, rejectSelfAtari: number): boolean {
    const { board } = this
    if (board.cells[p] !== EMPTY || !board.isLegal(p, c) || board.isEye(p, c)) return false
    // Throw-ins are sometimes needed to kill, so only most self-ataris are skipped.
    if (!board.isSelfAtari(p, c)) return true
    for (let d = 0; d < 4; d++) {
      const n = board.neighbor(p, d)
      if (board.cells[n] === c && board.chainSize(n) >= 5) return false
    }
    return this.rng() >= rejectSelfAtari
  }

  /** Owner of a point once a playout has finished. */
  owner(p: number): number {
    const v = this.board.cells[p]
    if (v !== EMPTY) return v
    let owner = 0
    for (let d = 0; d < 4; d++) {
      const n = this.board.cells[this.board.neighbor(p, d)]
      if (n !== B && n !== W) continue
      if (owner === 0) owner = n
      else if (owner !== n) return 0
    }
    return owner
  }

  /** Black area minus White area, before komi. */
  margin(): number {
    let m = 0
    for (const p of this.board.points) {
      const o = this.owner(p)
      if (o === B) m++
      else if (o === W) m--
    }
    return m
  }
}

/** Average result per board index: +1 surely Black's, −1 surely White's. */
export function estimateOwnership(state: GameState, toMove: Color, playouts = 160, rng: Rng = Math.random): Float32Array {
  const root = FastBoard.from(state.board, state.size, state.koPoint)
  const sim = new Playouts(state.size, rng)
  const own = new Float32Array(state.board.length)
  for (let i = 0; i < playouts; i++) {
    sim.board.copyFrom(root)
    sim.run(i % 2 ? 3 - code(toMove) : code(toMove), 0)
    for (let j = 0; j < own.length; j++) {
      const o = sim.owner(root.points[j])
      if (o === B) own[j]++
      else if (o === W) own[j]--
    }
  }
  for (let j = 0; j < own.length; j++) own[j] /= playouts
  return own
}

/** Stones that would not survive, as a starting point for end-of-game counting. */
export function findDeadStones(state: GameState, toMove: Color, rng: Rng = Math.random): number[] {
  const own = estimateOwnership(state, toMove, 400, rng)
  const dead: number[] = []
  for (const g of allGroups(state.board)) {
    const mean = g.stones.reduce((s, i) => s + own[i], 0) / g.stones.length
    if (mean * g.color < -0.3) dead.push(...g.stones)
  }
  return dead
}

// ─── Shared move knowledge ─────────────────────────────────────────────────

interface Tactics {
  captured: number
  /** Own stones rescued from atari. */
  saved: number
  /** Distinct enemy chains left with one liberty. */
  ataris: number
  atariStones: number
  selfAtari: boolean
  ownChains: number
  enemyChains: number
}

function tactics(b: FastBoard, p: number, c: number): Tactics {
  const t: Tactics = { captured: 0, saved: 0, ataris: 0, atariStones: 0, selfAtari: b.isSelfAtari(p, c), ownChains: 0, enemyChains: 0 }
  const seen: number[] = []
  let threatened = 0
  for (let d = 0; d < 4; d++) {
    const n = b.neighbor(p, d)
    const v = b.cells[n]
    if ((v !== B && v !== W) || seen.includes(b.chain(n))) continue
    seen.push(b.chain(n))
    if (v === c) {
      t.ownChains++
      if (b.inAtari(n)) threatened += b.chainSize(n)
    } else {
      t.enemyChains++
      if (b.inAtari(n)) {
        t.captured += b.chainSize(n)
        // Capturing also frees any of our chains that the captured stones held in atari.
        const freed: number[] = []
        b.forEachStone(n, (s) => {
          for (let e = 0; e < 4; e++) {
            const q = b.neighbor(s, e)
            if (b.cells[q] === c && b.inAtari(q) && !freed.includes(b.chain(q))) freed.push(b.chain(q))
          }
        })
        for (const h of freed) if (!seen.includes(h)) t.saved += b.chainSize(h)
      } else if (b.liberties(n, 3).length === 2) {
        t.ataris++
        t.atariStones += b.chainSize(n)
      }
    }
  }
  if (!t.selfAtari) t.saved += threatened
  return t
}

function stonesOnBoard(b: FastBoard): number {
  return b.points.length - b.emptyCount
}

function nearestStone(b: FastBoard, p: number): number {
  const x = p % b.stride
  const y = (p / b.stride) | 0
  let best = 99
  for (const q of b.points) {
    if (b.cells[q] === EMPTY) continue
    best = Math.min(best, Math.abs((q % b.stride) - x) + Math.abs(((q / b.stride) | 0) - y))
  }
  return best
}

/** Legal, not filling an own eye, and not inside an area that is already decided. */
function usefulMoves(b: FastBoard, c: number, own: Float32Array): number[] {
  const out: number[] = []
  for (const p of b.points) {
    if (!b.isLegal(p, c) || b.isEye(p, c)) continue
    const t = tactics(b, p, c)
    if (Math.abs(own[b.toIdx(p)]) > 0.9 && stonesOnBoard(b) > b.size) {
      // Settled area: worth a move only if a chain in atari could still get away.
      const enemyEscapes = t.captured > 0 && b.isLegal(p, 3 - c) && !b.isSelfAtari(p, 3 - c)
      const contested = enemyEscapes || t.saved >= 3 || ((t.captured > 0 || t.saved > 0) && !settledAround(b, p, own))
      if (!contested) continue
    }
    out.push(p)
  }
  return out
}

function settledAround(b: FastBoard, p: number, own: Float32Array): boolean {
  for (let d = 0; d < 4; d++) {
    const n = b.neighbor(p, d)
    if ((b.cells[n] === B || b.cells[n] === W || b.cells[n] === EMPTY) && Math.abs(own[b.toIdx(n)]) < 0.8) return false
  }
  return true
}

function estimatedMargin(own: Float32Array): number {
  let m = 0
  for (const o of own) m += o > 0.3 ? 1 : o < -0.3 ? -1 : 0
  return m
}

// ─── Seedling ──────────────────────────────────────────────────────────────

function seedling(b: FastBoard, c: number, moves: number[], last: number, rng: Rng): number | null {
  const early = stonesOnBoard(b) < b.size
  const weighted: { p: number; w: number }[] = []
  for (const p of moves) {
    const t = tactics(b, p, c)
    if (t.selfAtari) continue
    let w = 1
    const line = b.line(p)
    if (line === 1) w *= early ? 0.02 : 0.4
    else if (line === 2) w *= early ? 0.4 : 1
    else if (early) w *= 2
    if (last && Math.abs((p % b.stride) - (last % b.stride)) + Math.abs(((p / b.stride) | 0) - ((last / b.stride) | 0)) <= 2) w *= 2.5
    // Notices some captures and rescues, and misses plenty.
    if (t.captured) w *= 6
    if (t.saved) w *= 3
    weighted.push({ p, w })
  }
  if (!weighted.length) return null
  let r = rng() * weighted.reduce((s, m) => s + m.w, 0)
  for (const m of weighted) if ((r -= m.w) <= 0) return m.p
  return weighted[weighted.length - 1].p
}

// ─── Apprentice ────────────────────────────────────────────────────────────

/** Area by nearest stone, discounting chains that `toMove` could capture at once. */
function evaluate(b: FastBoard, c: number, toMove: number): number {
  const dist = new Int8Array(b.cells.length).fill(-1)
  const owner = new Uint8Array(b.cells.length)
  const queue: number[] = []
  let score = 0
  let mustSpendMove = false
  for (const p of b.points) {
    const v = b.cells[p]
    if (v === EMPTY) continue
    const libs = b.liberties(p, 4).length
    const lost = libs === 1 && v !== toMove
    const sign = v === c ? 1 : -1
    if (lost) {
      mustSpendMove = true
      score -= sign * 1.6
      continue
    }
    score += sign * (libs === 1 ? 0.2 : libs === 2 ? 0.75 : libs === 3 ? 0.95 : 1)
    dist[p] = 0
    owner[p] = v
    queue.push(p)
  }
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]
    if (owner[p] === 0) continue
    for (let d = 0; d < 4; d++) {
      const n = b.neighbor(p, d)
      if (b.cells[n] === 3) continue
      if (dist[n] === -1) {
        dist[n] = dist[p] + 1
        owner[n] = owner[p]
        queue.push(n)
      } else if (dist[n] === dist[p] + 1 && owner[n] !== owner[p]) owner[n] = 0
    }
  }
  for (const p of b.points) {
    if (b.cells[p] !== EMPTY || owner[p] === 0) continue
    // Nearby claims are firmer, and corners and sides are easier to keep.
    const weight = (dist[p] <= 2 ? 0.8 : 0.45) + (b.line(p) <= 2 ? 0.1 : 0)
    score += owner[p] === c ? weight : -weight
  }
  // Collecting those stones costs the turn, which is worth several points on 9×9.
  if (mustSpendMove) score -= (toMove === c ? 1 : -1) * 7
  return score
}

function shape(b: FastBoard, p: number, c: number, t: Tactics): number {
  const stones = stonesOnBoard(b)
  let s = 0
  if (stones < b.size) {
    const line = b.line(p)
    s += line === 1 ? -6 : line === 2 ? -1.5 : line === 3 ? 1.2 : 0.8
    if (stones === 0 || nearestStone(b, p) > 2) s += 0.6
  }
  // Stones that could still run are worth taking off the board; doomed ones can wait.
  const urgent = t.captured > 0 && b.isLegal(p, 3 - c) && !b.isSelfAtari(p, 3 - c)
  s += t.captured * (urgent ? 3 : 1) + t.saved * 3 + (t.ataris >= 2 ? 3 : t.ataris * 0.5)
  if (t.ownChains >= 2) s += 0.5
  if (t.enemyChains >= 2) s += 0.6
  if (t.selfAtari) s -= 4
  // Do not fall into empty triangles of one's own stones.
  let own = 0
  for (let d = 0; d < 4; d++) if (b.cells[b.neighbor(p, d)] === c) own++
  if (own >= 3) s -= 1.5
  return s
}

function apprentice(b: FastBoard, c: number, moves: number[], own: Float32Array, rng: Rng): number | null {
  const next = new FastBoard(b.size)
  const reply = new FastBoard(b.size)
  const enemy = 3 - c
  let best: number | null = null
  let bestScore = -Infinity
  for (const p of moves) {
    next.copyFrom(b)
    next.play(p, c)
    let worst = evaluate(next, c, enemy)
    // Second ply: every enemy answer, so candidates are compared on equal terms.
    for (const q of next.points) {
      if (!next.isLegal(q, enemy)) continue
      reply.copyFrom(next)
      reply.play(q, enemy)
      worst = Math.min(worst, evaluate(reply, c, c))
    }
    // Nearest-stone area overrates diving into an enclosed enemy area.
    const hostility = own[b.toIdx(p)] * (c === B ? -1 : 1)
    const score = worst + shape(b, p, c, tactics(b, p, c)) - Math.max(0, hostility - 0.5) * 16 + rng() * 0.8
    if (score > bestScore) {
      bestScore = score
      best = p
    }
  }
  return best
}

// ─── Club: Monte Carlo tree search ─────────────────────────────────────────

class Node {
  children: Node[] | null = null
  constructor(
    readonly move: number,
    public visits: number,
    public wins: number,
    /** All-moves-as-first statistics, seeded with the heuristic prior. */
    public amafVisits: number,
    public amafWins: number,
  ) {}
}

function expand(b: FastBoard, c: number, last: number, allowed: number[] | null): Node[] {
  const early = stonesOnBoard(b) < b.size
  const nodes: Node[] = []
  for (const p of allowed ?? b.points) {
    if (!b.isLegal(p, c) || b.isEye(p, c)) continue
    const t = tactics(b, p, c)
    let q = 0.5
    if (t.captured) q += 0.25 + Math.min(0.2, t.captured * 0.06)
    if (t.saved) q += 0.15 + Math.min(0.15, t.saved * 0.05)
    if (t.ataris >= 2) q += 0.2
    else if (t.ataris) q += 0.06
    if (t.enemyChains >= 2 || t.ownChains >= 2) q += 0.04
    if (t.selfAtari) q -= 0.3
    if (last) {
      const dx = Math.abs((p % b.stride) - (last % b.stride))
      const dy = Math.abs(((p / b.stride) | 0) - ((last / b.stride) | 0))
      if (Math.max(dx, dy) <= 1) q += 0.06
      else if (dx + dy <= 3) q += 0.03
    }
    if (early) {
      const line = b.line(p)
      if (line === 1) q -= 0.3
      else if (line === 2) q -= 0.08
      else q += 0.05
    }
    const prior = 14
    nodes.push(new Node(p, 0, 0, prior, prior * Math.max(0.05, Math.min(0.95, q))))
  }
  return nodes
}

const RAVE_BIAS = 400

function select(node: Node, rng: Rng): Node {
  const logN = Math.log(node.visits + 1)
  let best: Node = node.children![0]
  let bestValue = -Infinity
  for (const ch of node.children!) {
    const amaf = ch.amafWins / ch.amafVisits
    const beta = Math.sqrt(RAVE_BIAS / (3 * ch.visits + RAVE_BIAS))
    const mean = ch.visits ? ch.wins / ch.visits : amaf
    const value = (1 - beta) * mean + beta * amaf + 0.12 * Math.sqrt(logN / (ch.visits + 1)) + rng() * 1e-4
    if (value > bestValue) {
      bestValue = value
      best = ch
    }
  }
  return best
}

export interface SearchResult {
  move: number | null
  playouts: number
  winRate: number
}

function search(b: FastBoard, c: number, moves: number[], last: number, komi: number, timeMs: number, rng: Rng): SearchResult {
  const sim = new Playouts(b.size, rng)
  const root = new Node(0, 0, 0, 1, 0.5)
  root.children = expand(b, c, last, moves)
  if (!root.children.length) return { move: null, playouts: 0, winRate: 0.5 }
  const deadline = performance.now() + timeMs
  let playouts = 0
  while ((playouts & 7) !== 0 || performance.now() < deadline) {
    playouts++
    sim.board.copyFrom(b)
    sim.firstPlay.fill(0)
    const path = [root]
    let node = root
    let color = c
    let prev = last
    while (node.children && node.children.length) {
      node = select(node, rng)
      sim.board.play(node.move, color)
      if (sim.firstPlay[node.move] === 0) sim.firstPlay[node.move] = color
      prev = node.move
      color = 3 - color
      path.push(node)
      if (path.length > 60) break
    }
    if (!node.children && node.visits >= 4 && path.length < 60) node.children = expand(sim.board, color, prev, null)
    sim.run(color, prev)
    const margin = sim.margin() - komi
    const blackWin = margin > 0 ? 1 : margin < 0 ? 0 : 0.5
    // `mover` is whoever chose the node at each depth.
    let mover = 3 - c
    for (const n of path) {
      n.visits++
      n.wins += mover === B ? blackWin : 1 - blackWin
      const nextMover = 3 - mover
      if (n.children) {
        const win = nextMover === B ? blackWin : 1 - blackWin
        for (const ch of n.children) {
          if (sim.firstPlay[ch.move] !== nextMover) continue
          ch.amafVisits++
          ch.amafWins += win
        }
      }
      mover = nextMover
    }
  }
  const best = root.children.reduce((a, x) => (x.visits > a.visits ? x : a))
  return { move: best.move, playouts, winRate: best.visits ? best.wins / best.visits : 0.5 }
}

// ─── Entry points ──────────────────────────────────────────────────────────

const lastPoint = (state: GameState, b: FastBoard) => {
  const m = lastMove(state)
  return m && m.idx !== null ? b.fromIdx(m.idx) : 0
}

/** Picks a move for `color`; null is a pass. */
export function chooseMove(state: GameState, color: Color, level: Level, options: AiOptions = {}): number | null {
  const { komi = DEFAULT_KOMI, timeMs = 300, rng = Math.random } = options
  const started = performance.now()
  const b = FastBoard.from(state.board, state.size, state.koPoint)
  const c = code(color)
  const own = estimateOwnership(state, color, level === 'club' ? 80 : 120, rng)

  // The opponent passed: agree to stop when already ahead.
  const last = lastMove(state)
  if (last && last.idx === null && stonesOnBoard(b) > state.size) {
    const lead = (estimatedMargin(own) - komi) * color
    if (lead > 0) return null
  }

  let moves = usefulMoves(b, c, own)
  if (!moves.length) return null
  if (level === 'club' && stonesOnBoard(b) < 4) {
    // A short search cannot tell first moves apart, and the coach must not teach opening on the edge.
    const open = moves.filter((p) => b.line(p) >= 3)
    if (open.length) moves = open
  }
  const lp = lastPoint(state, b)
  const p =
    level === 'seedling'
      ? seedling(b, c, moves, lp, rng)
      : level === 'apprentice'
        ? apprentice(b, c, moves, own, rng)
        : search(b, c, moves, lp, komi, Math.max(20, timeMs - (performance.now() - started)), rng).move
  return p === null ? null : b.toIdx(p)
}

export function explainMove(state: GameState, color: Color, idx: number): HintReason {
  const b = FastBoard.from(state.board, state.size, state.koPoint)
  const p = b.fromIdx(idx)
  const t = tactics(b, p, code(color))
  if (t.captured) return { kind: 'capture', count: t.captured }
  if (t.saved) return { kind: 'save' }
  if (t.ataris >= 2 && !t.selfAtari) return { kind: 'doubleAtari' }
  if (t.ataris && !t.selfAtari) return { kind: 'atari' }
  if (t.enemyChains >= 2) return { kind: 'cut' }
  if (t.ownChains >= 2) return { kind: 'connect' }
  if (stonesOnBoard(b) < state.size) return { kind: 'corner' }
  if (t.enemyChains && t.ownChains) return { kind: 'border' }
  return { kind: 'grow' }
}

/** The coach always reads with the strongest search. */
export function coachHint(state: GameState, color: Color, options: AiOptions = {}): Hint {
  const idx = chooseMove(state, color, 'club', options)
  return { idx, reason: idx === null ? null : explainMove(state, color, idx) }
}
