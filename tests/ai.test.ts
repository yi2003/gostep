import { describe, expect, it } from 'vitest'
import { chooseMove, coachHint, explainMove, findDeadStones, type Rng } from '../src/engine/ai'
import { B, FastBoard, W } from '../src/engine/fastBoard'
import { BLACK, WHITE, createGame, isGameOver, pass, playMove, type Color, type GameState } from '../src/engine/goEngine'

function seeded(seed: number): Rng {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const from = (...rows: string[]): GameState =>
  createGame(
    rows.length,
    rows.join('').split('').map((c) => (c === 'X' ? 1 : c === 'O' ? -1 : 0)),
  )

describe('FastBoard agrees with the rules engine', () => {
  it.each([5, 7, 9])('over random %i×%i games', (size) => {
    const rng = seeded(size)
    for (let game = 0; game < 30; game++) {
      let state = createGame(size)
      const fast = new FastBoard(size)
      let color: Color = BLACK
      for (let n = 0; n < size * size * 2; n++) {
        const legal: number[] = []
        for (let i = 0; i < state.board.length; i++) {
          const ok = playMove(state, i, color).ok
          expect(fast.isLegal(fast.fromIdx(i), color === BLACK ? B : W)).toBe(ok)
          if (ok) legal.push(i)
        }
        if (!legal.length) break
        const idx = legal[(rng() * legal.length) | 0]
        const r = playMove(state, idx, color)
        if (!r.ok) throw new Error()
        fast.play(fast.fromIdx(idx), color === BLACK ? B : W)
        expect(fast.lastCaptured).toBe(r.captured.length)
        state = r.state
        expect(Array.from(state.board, (v) => (v === 1 ? B : v === -1 ? W : 0))).toEqual(fast.points.map((p) => fast.cells[p]))
        color = -color as Color
      }
    }
  })
})

describe.each(['seedling', 'apprentice', 'club'] as const)('%s', (level) => {
  it('plays a whole legal game that ends by passing', () => {
    const rng = seeded(7)
    let state = createGame(9)
    let color: Color = BLACK
    let moves = 0
    while (!isGameOver(state)) {
      const idx = chooseMove(state, color, level, { rng, timeMs: 15 })
      if (idx === null) state = pass(state, color)
      else {
        const r = playMove(state, idx, color)
        if (!r.ok) throw new Error(`${level} played an illegal move: ${r.reason}`)
        state = r.state
      }
      color = -color as Color
      expect(++moves).toBeLessThan(250)
    }
  }, 30_000)

  it('passes on a finished board', () => {
    const state = pass(from(...Array<string>(9).fill('...XO....')), BLACK)
    expect(chooseMove(state, WHITE, level, { rng: seeded(1), timeMs: 30 })).toBeNull()
  })
})

describe('tactics', () => {
  const big = from(
    '.........',
    '...XX....',
    '..XOOX...',
    '..XOO....',
    '...XX....',
    '......O..',
    '..O......',
    '.....O...',
    '.........',
  )
  it('apprentice takes a large group in atari', () => {
    expect(chooseMove(big, BLACK, 'apprentice', { rng: seeded(3) })).toBe(3 * 9 + 5)
  })

  it.each(['apprentice', 'club'] as const)('%s finds the capture that decides the game', (level) => {
    const wall = '....XO...'
    const state = from(wall, wall, wall, '.XXXXO...', 'XOOO.O...', '.XXXXO...', wall, wall, wall)
    for (let seed = 0; seed < 5; seed++) {
      expect(chooseMove(state, BLACK, level, { rng: seeded(seed), timeMs: 100 })).toBe(4 * 9 + 4)
      expect(chooseMove(state, WHITE, level, { rng: seeded(seed), timeMs: 100 })).toBe(4 * 9 + 4)
    }
  })

  it('explains captures and rescues', () => {
    expect(explainMove(big, BLACK, 3 * 9 + 5)).toEqual({ kind: 'capture', count: 4 })
    expect(explainMove(big, WHITE, 3 * 9 + 5)).toEqual({ kind: 'save' })
  })

  it('coach opens away from the edge', () => {
    for (let seed = 0; seed < 8; seed++) {
      const h = coachHint(createGame(9), BLACK, { rng: seeded(seed), timeMs: 40 })
      expect(h.reason?.kind).toBe('corner')
      const x = h.idx! % 9
      const y = (h.idx! - x) / 9
      expect(Math.min(x, y, 8 - x, 8 - y)).toBeGreaterThanOrEqual(2)
    }
  })

  it('marks a hopeless stone dead and leaves living groups alone', () => {
    const state = from(
      '...XO....',
      '.O.XO....',
      '...XO....',
      '...XO....',
      '...XO....',
      '...XO....',
      '...XO....',
      '...XO....',
      '...XO....',
    )
    expect(findDeadStones(state, BLACK, seeded(2))).toEqual([10])
  })
})
