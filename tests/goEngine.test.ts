import { describe, expect, it } from 'vitest'
import {
  BLACK,
  WHITE,
  allGroups,
  createGame,
  getGroup,
  isGameOver,
  pass,
  playMove,
  scoreBoard,
  type Color,
  type GameState,
} from '../src/engine/goEngine'

const from = (...rows: string[]) =>
  createGame(
    rows.length,
    rows.join('').split('').map((c) => (c === 'X' ? 1 : c === 'O' ? -1 : 0)),
  )

const at = (s: GameState, x: number, y: number) => y * s.size + x

function must(state: GameState, x: number, y: number, color: Color) {
  const r = playMove(state, at(state, x, y), color)
  if (!r.ok) throw new Error(`illegal ${x},${y}: ${r.reason}`)
  return r
}

describe('liberties', () => {
  it.each([5, 7, 9])('counts 4 / 3 / 2 for centre, edge and corner on %i×%i', (size) => {
    const g = createGame(size)
    const mid = (size - 1) / 2
    for (const [x, y, n] of [[mid, mid, 4], [mid, 0, 3], [0, 0, 2]]) {
      const r = must(g, x, y, BLACK)
      expect(getGroup(r.state.board, at(g, x, y))!.liberties).toHaveLength(n)
    }
  })

  it('counts a shared liberty once and does not wrap around edges', () => {
    const g = from('XX...', 'X....', '.....', '.....', '....O')
    const group = getGroup(g.board, 0)!
    expect(group.stones).toHaveLength(3)
    expect([...group.liberties].sort((a, b) => a - b)).toEqual([2, 6, 10])
    const row = from('....X', 'X....', '.....', '.....', '.....')
    expect(getGroup(row.board, 4)!.stones).toEqual([4])
  })

  it('returns null for empty points and lists every group', () => {
    const g = from('X.X..', '.....', '..OO.', '.....', '.....')
    expect(getGroup(g.board, 1)).toBeNull()
    expect(allGroups(g.board)).toHaveLength(3)
  })
})

describe('capture', () => {
  it('captures a single stone and credits the prisoner', () => {
    const g = from('.....', '..X..', '.XOX.', '.....', '.....')
    const r = must(g, 2, 3, BLACK)
    expect(r.captured).toEqual([at(g, 2, 2)])
    expect(r.state.board[at(g, 2, 2)]).toBe(0)
    expect(r.state.captures).toEqual({ black: 1, white: 0 })
  })

  it('captures a connected group', () => {
    const g = from('.....', '.XX..', 'XOO..', '.XX..', '.....')
    const r = must(g, 3, 2, BLACK)
    expect(r.captured).toHaveLength(2)
    expect(r.state.koPoint).toBeNull()
  })

  it('captures several separate groups with one move', () => {
    const g = from('.XO..', 'XO.OX', '.XOX.', '..X..', '.....')
    // (2,0) and (3,1) still breathe at (3,0); the other two have only (2,1).
    const r = must(g, 2, 1, BLACK)
    expect(r.captured).toHaveLength(2)
    expect(r.captured).toContain(at(g, 1, 1))
    expect(r.captured).toContain(at(g, 2, 2))
  })

  it('never mutates the previous state', () => {
    const g = from('.....', '..X..', '.XOX.', '.....', '.....')
    const before = g.board.slice()
    must(g, 2, 3, BLACK)
    expect(g.board).toEqual(before)
    expect(g.captures).toEqual({ black: 0, white: 0 })
    expect(g.moveHistory).toHaveLength(0)
  })
})

describe('illegal moves', () => {
  it('rejects occupied and out-of-range points', () => {
    const g = from('X....', '.....', '.....', '.....', '.....')
    expect(playMove(g, 0, WHITE)).toEqual({ ok: false, reason: 'OCCUPIED' })
    expect(playMove(g, 25, WHITE)).toEqual({ ok: false, reason: 'OUT_OF_BOUNDS' })
    expect(playMove(g, -1, WHITE)).toEqual({ ok: false, reason: 'OUT_OF_BOUNDS' })
  })

  it('rejects single-stone and group suicide', () => {
    const one = from('.....', '..O..', '.O.O.', '..O..', '.....')
    expect(playMove(one, at(one, 2, 2), BLACK)).toEqual({ ok: false, reason: 'SUICIDE' })
    expect(playMove(one, at(one, 2, 2), WHITE).ok).toBe(true)
    const many = from('.XO..', 'XXO..', 'OO...', '.....', '.....')
    expect(playMove(many, 0, BLACK)).toEqual({ ok: false, reason: 'SUICIDE' })
  })

  it('lets a capture override suicide', () => {
    const g = from('.XOX.', '.XOX.', '.O.O.', '..O..', '.....')
    const r = must(g, 2, 2, BLACK)
    expect(r.captured).toHaveLength(2)
  })
})

describe('ko', () => {
  const ko = () => from('.OX..', 'OX.X.', '.OX..', '.....', '.....')

  it('blocks the immediate recapture only', () => {
    const taken = must(ko(), 2, 1, WHITE).state
    expect(taken.koPoint).toBe(at(taken, 1, 1))
    expect(playMove(taken, taken.koPoint!, BLACK)).toEqual({ ok: false, reason: 'KO' })

    const threat = must(taken, 4, 4, BLACK).state
    expect(threat.koPoint).toBeNull()
    const reply = must(threat, 4, 3, WHITE).state
    const back = must(reply, 1, 1, BLACK)
    expect(back.captured).toEqual([at(taken, 2, 1)])
    expect(back.state.koPoint).toBe(at(taken, 2, 1))
  })

  it('is cleared by a pass', () => {
    const taken = must(ko(), 2, 1, WHITE).state
    expect(pass(taken, BLACK).koPoint).toBeNull()
  })

  it('does not trigger when the capturing stone has another liberty', () => {
    const g = from('.....', '..X..', '.XOX.', '.....', '.....')
    expect(must(g, 2, 3, BLACK).state.koPoint).toBeNull()
  })
})

describe('passing', () => {
  it('ends the game only after two consecutive passes', () => {
    let g = pass(createGame(9), BLACK)
    expect(isGameOver(g)).toBe(false)
    g = must(g, 4, 4, WHITE).state
    g = pass(g, BLACK)
    expect(isGameOver(g)).toBe(false)
    expect(isGameOver(pass(g, WHITE))).toBe(true)
  })
})

describe('area scoring', () => {
  it('counts stones, surrounded points and komi', () => {
    const g = from('..XO.', '..XO.', '..XO.', '..XO.', '..XO.')
    const s = scoreBoard(g.board, 5.5)
    expect(s).toMatchObject({ black: 15, white: 15.5, winner: 'white', margin: 0.5, blackTerritory: 10, whiteTerritory: 5 })
    expect(s.ownership[0]).toBe('black')
    expect(s.ownership[4]).toBe('white')
  })

  it('leaves shared points neutral, and an empty board to nobody', () => {
    const g = from('.X.O.', '.X.O.', '.X.O.', '.X.O.', '.X.O.')
    const s = scoreBoard(g.board, 0)
    expect(s).toMatchObject({ black: 10, white: 10, winner: 'draw' })
    expect(s.ownership[2]).toBe('neutral')
    expect(scoreBoard(createGame(5).board, 0).ownership.every((o) => o === 'neutral')).toBe(true)
  })

  it('defaults komi to 5.5', () => {
    expect(scoreBoard(createGame(9).board).white).toBe(5.5)
  })
})
