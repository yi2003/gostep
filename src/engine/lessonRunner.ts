import { lessons, playerColor } from '../data/lessons'
import type { Action, Lesson, MoveContext, PointRef, Step } from '../data/lessonTypes'
import {
  createGame,
  opponent,
  pass,
  playMove,
  type Color,
  type GameState,
  type IllegalReason,
  type Owner,
} from './goEngine'

/** One stone landing on the board, ready to be animated. */
export interface Ply {
  idx: number
  color: Color
  captured: number[]
  game: GameState
}

export type Marks = Record<string, number>

export interface StepStart {
  game: GameState
  marks: Marks
  opening: Ply[]
}

export type Outcome =
  /** The move counts. `complete` is false while a multi-stone goal is unfinished. */
  | { type: 'correct'; ply: Ply | null; reply: Ply | null; complete: boolean; game: GameState }
  /** Legal but not the goal: show it, let the opponent punish it, then rewind. */
  | { type: 'wrong'; ply: Ply | null; punish: Ply | null }
  /** Refused by the rules. `complete` when discovering that was the goal. */
  | { type: 'illegal'; reason: IllegalReason; idx: number; complete: boolean }

export function parseSetup(rows: string[], size: number): { board: number[]; marks: Marks } {
  if (rows.length !== size || rows.some((r) => r.length !== size)) throw new Error(`Setup is not ${size}×${size}`)
  const marks: Marks = {}
  const board = rows
    .join('')
    .split('')
    .map((c, i) => {
      if (c === 'X') return 1
      if (c === 'O') return -1
      if (/[a-z]/.test(c)) {
        if (c in marks) throw new Error(`Duplicate mark ${c}`)
        marks[c] = i
      } else if (c !== '.') throw new Error(`Unknown symbol ${c}`)
      return 0
    })
  return { board, marks }
}

export function resolvePoint(ref: PointRef, marks: Marks, size: number): number {
  if (ref in marks) return marks[ref]
  const m = /^([A-I])([1-9])$/.exec(ref)
  if (!m) throw new Error(`Unknown point ${ref}`)
  const x = m[1].charCodeAt(0) - 65
  const y = Number(m[2]) - 1
  if (x >= size || y >= size) throw new Error(`Point ${ref} is off the board`)
  return y * size + x
}

/** The ownership a solved step shows; null when it shades nothing. */
export function shadedTerritory(step: Step, ownership: Owner[], marks: Marks, size: number): Owner[] | null {
  if (!step.territory) return null
  if (step.territory === true) return ownership
  const shown = new Set(step.territory.map((ref) => resolvePoint(ref, marks, size)))
  return ownership.map((owner, i) => (shown.has(i) ? owner : 'neutral'))
}

function ply(game: GameState, idx: number, color: Color): Ply | null {
  const r = playMove(game, idx, color)
  return r.ok ? { idx, color, captured: r.captured, game: r.state } : null
}

/** Marks persist until a step brings its own diagram. */
export function startStep(lesson: Lesson, stepIndex: number, previous?: { game: GameState; marks: Marks }): StepStart {
  const step = lesson.steps[stepIndex]
  let game: GameState
  let marks: Marks
  if (step.setup) {
    const parsed = parseSetup(step.setup, lesson.size)
    game = createGame(lesson.size, parsed.board)
    marks = parsed.marks
  } else {
    game = previous?.game ?? createGame(lesson.size)
    marks = previous?.marks ?? {}
  }
  const opening = (step.opening ?? []).map((o) => {
    const p = ply(game, resolvePoint(o.at, marks, lesson.size), o.color)
    if (!p) throw new Error(`Illegal opening move in ${lesson.id}`)
    game = p.game
    return p
  })
  return { game, marks, opening }
}

export function attempt(step: Step, game: GameState, marks: Marks, action: Action): Outcome {
  const { size } = game
  const color = playerColor(step)
  const pt = (ref: PointRef) => resolvePoint(ref, marks, size)
  const { goal } = step

  if (action.type === 'pass') {
    if (goal.type !== 'pass') return { type: 'wrong', ply: null, punish: null }
    return { type: 'correct', ply: null, reply: null, complete: true, game: pass(pass(game, color), opponent(color)) }
  }

  const { idx } = action
  if (goal.type === 'identify') {
    return goal.points.some((p) => pt(p) === idx)
      ? { type: 'correct', ply: null, reply: null, complete: true, game }
      : { type: 'wrong', ply: null, punish: null }
  }

  const result = playMove(game, idx, color)
  if (!result.ok) {
    const complete = goal.type === 'illegal' && goal.reason === result.reason && goal.points.some((p) => pt(p) === idx)
    return { type: 'illegal', reason: result.reason, idx, complete }
  }

  const own: Ply = { idx, color, captured: result.captured, game: result.state }
  const ctx: MoveContext = { before: game, after: result.state, idx, captured: result.captured, pt }

  let correct = false
  let complete = true
  if (goal.type === 'move') correct = goal.when(ctx)
  else if (goal.type === 'fill') {
    correct = goal.points.some((p) => pt(p) === idx)
    complete = goal.points.every((p) => result.state.board[pt(p)] === color)
  }

  if (!correct) {
    return { type: 'wrong', ply: own, punish: step.punish ? ply(own.game, pt(step.punish), opponent(color)) : null }
  }

  const ref = !complete ? null : typeof step.reply === 'function' ? step.reply(ctx) : (step.reply ?? null)
  const reply = ref === null ? null : ply(own.game, pt(ref), opponent(color))
  if (ref !== null && !reply) throw new Error(`Illegal scripted reply ${ref}`)
  return { type: 'correct', ply: own, reply, complete, game: (reply ?? own).game }
}

/** The point Hint 2 should circle: one that satisfies the goal right now. */
export function hintTarget(step: Step, game: GameState, marks: Marks): number | null {
  const works = (idx: number) => {
    const o = attempt(step, game, marks, { type: 'point', idx })
    return o.type === 'correct' || (o.type === 'illegal' && o.complete)
  }
  for (const ref of step.solution) {
    if (ref === 'pass') return null
    const idx = resolvePoint(ref, marks, game.size)
    if (game.board[idx] === 0 && works(idx)) return idx
  }
  for (let i = 0; i < game.board.length; i++) if (game.board[i] === 0 && works(i)) return i
  return null
}

export const findLesson = (id: string) => lessons.find((x) => x.id === id)
