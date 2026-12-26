/** Pure, immutable Go rules. Every function returns new state and never mutates its input. */

export type Color = 1 | -1
export const BLACK: Color = 1
export const WHITE: Color = -1

/** `idx === null` is a pass. */
export interface Move {
  idx: number | null
  color: Color
  captured: number[]
}

export interface GameState {
  /** Row-major cells: 0 empty, 1 black, -1 white. */
  board: Int8Array
  size: number
  /** The point that may not be played on this turn because of simple ko. */
  koPoint: number | null
  /** Prisoners taken by each side. */
  captures: { black: number; white: number }
  moveHistory: Move[]
}

export type IllegalReason = 'OCCUPIED' | 'KO' | 'SUICIDE' | 'OUT_OF_BOUNDS'

export type PlayResult =
  | { ok: true; state: GameState; captured: number[] }
  | { ok: false; reason: IllegalReason }

export interface Group {
  color: Color
  stones: number[]
  liberties: number[]
}

export type Owner = 'black' | 'white' | 'neutral'

export interface Score {
  /** Area: stones + surrounded points. White's total includes komi. */
  black: number
  white: number
  blackStones: number
  whiteStones: number
  blackTerritory: number
  whiteTerritory: number
  komi: number
  winner: 'black' | 'white' | 'draw'
  margin: number
  ownership: Owner[]
}

export function createGame(size: number, board?: ArrayLike<number>): GameState {
  const cells = new Int8Array(size * size)
  if (board) {
    if (board.length !== cells.length) throw new Error(`Expected ${cells.length} cells, got ${board.length}`)
    cells.set(board)
  }
  return { board: cells, size, koPoint: null, captures: { black: 0, white: 0 }, moveHistory: [] }
}

export const opponent = (color: Color): Color => (color === BLACK ? WHITE : BLACK)

const neighborTables = new Map<number, number[][]>()

export function neighborsOf(idx: number, size: number): number[] {
  let table = neighborTables.get(size)
  if (!table) {
    table = Array.from({ length: size * size }, (_, i) => {
      const x = i % size
      const y = (i - x) / size
      const out: number[] = []
      if (y > 0) out.push(i - size)
      if (x > 0) out.push(i - 1)
      if (x < size - 1) out.push(i + 1)
      if (y < size - 1) out.push(i + size)
      return out
    })
    neighborTables.set(size, table)
  }
  return table[idx]
}

const sizeOf = (board: Int8Array) => Math.sqrt(board.length)

/** Flood-fills the group at `idx`; null when the point is empty. */
export function getGroup(board: Int8Array, idx: number): Group | null {
  const color = board[idx]
  if (color !== BLACK && color !== WHITE) return null
  const size = sizeOf(board)
  const seen = new Set([idx])
  const stones = [idx]
  const liberties: number[] = []
  for (let i = 0; i < stones.length; i++) {
    for (const n of neighborsOf(stones[i], size)) {
      if (seen.has(n)) continue
      if (board[n] === 0) {
        seen.add(n)
        liberties.push(n)
      } else if (board[n] === color) {
        seen.add(n)
        stones.push(n)
      }
    }
  }
  return { color, stones, liberties }
}

export function allGroups(board: Int8Array): Group[] {
  const seen = new Set<number>()
  const groups: Group[] = []
  for (let i = 0; i < board.length; i++) {
    if (seen.has(i)) continue
    const group = getGroup(board, i)
    if (!group) continue
    group.stones.forEach((s) => seen.add(s))
    groups.push(group)
  }
  return groups
}

export function playMove(state: GameState, idx: number, color: Color): PlayResult {
  const { size } = state
  if (!Number.isInteger(idx) || idx < 0 || idx >= state.board.length) return { ok: false, reason: 'OUT_OF_BOUNDS' }
  if (state.board[idx] !== 0) return { ok: false, reason: 'OCCUPIED' }
  if (idx === state.koPoint) return { ok: false, reason: 'KO' }

  const board = state.board.slice()
  board[idx] = color

  // Opponent groups come off first, which is what makes a capture beat suicide.
  const captured: number[] = []
  for (const n of neighborsOf(idx, size)) {
    if (board[n] !== -color) continue
    const group = getGroup(board, n)!
    if (group.liberties.length > 0) continue
    for (const s of group.stones) {
      board[s] = 0
      captured.push(s)
    }
  }

  const own = getGroup(board, idx)!
  if (own.liberties.length === 0) return { ok: false, reason: 'SUICIDE' }

  const isKo = captured.length === 1 && own.stones.length === 1 && own.liberties.length === 1
  const captures = { ...state.captures }
  captures[color === BLACK ? 'black' : 'white'] += captured.length

  return {
    ok: true,
    captured,
    state: {
      board,
      size,
      koPoint: isKo ? captured[0] : null,
      captures,
      moveHistory: [...state.moveHistory, { idx, color, captured }],
    },
  }
}

export function pass(state: GameState, color: Color): GameState {
  return {
    ...state,
    koPoint: null,
    moveHistory: [...state.moveHistory, { idx: null, color, captured: [] }],
  }
}

/** Two consecutive passes end the game. */
export function isGameOver(state: GameState): boolean {
  const h = state.moveHistory
  return h.length >= 2 && h[h.length - 1].idx === null && h[h.length - 2].idx === null
}

export function lastMove(state: GameState): Move | null {
  return state.moveHistory[state.moveHistory.length - 1] ?? null
}

export function removeStones(board: Int8Array, stones: Iterable<number>): Int8Array {
  const next = board.slice()
  for (const s of stones) next[s] = 0
  return next
}

/** Chinese area scoring. Dead stones must already be removed (see `removeStones`). */
export function scoreBoard(board: Int8Array, komi = 5.5): Score {
  const size = sizeOf(board)
  const ownership: Owner[] = new Array(board.length).fill('neutral')
  const seen = new Uint8Array(board.length)
  let blackStones = 0
  let whiteStones = 0
  let blackTerritory = 0
  let whiteTerritory = 0

  for (let i = 0; i < board.length; i++) {
    if (board[i] === BLACK) {
      ownership[i] = 'black'
      blackStones++
    } else if (board[i] === WHITE) {
      ownership[i] = 'white'
      whiteStones++
    } else if (!seen[i]) {
      const region = [i]
      seen[i] = 1
      let touchesBlack = false
      let touchesWhite = false
      for (let r = 0; r < region.length; r++) {
        for (const n of neighborsOf(region[r], size)) {
          if (board[n] === BLACK) touchesBlack = true
          else if (board[n] === WHITE) touchesWhite = true
          else if (!seen[n]) {
            seen[n] = 1
            region.push(n)
          }
        }
      }
      if (touchesBlack !== touchesWhite) {
        for (const r of region) ownership[r] = touchesBlack ? 'black' : 'white'
        if (touchesBlack) blackTerritory += region.length
        else whiteTerritory += region.length
      }
    }
  }

  const black = blackStones + blackTerritory
  const white = whiteStones + whiteTerritory + komi
  return {
    black,
    white,
    blackStones,
    whiteStones,
    blackTerritory,
    whiteTerritory,
    komi,
    winner: black > white ? 'black' : white > black ? 'white' : 'draw',
    margin: Math.abs(black - white),
    ownership,
  }
}
