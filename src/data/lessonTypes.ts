import type { Color, GameState, IllegalReason } from '../engine/goEngine'
import type { L10n } from '../i18n'

/**
 * A point on a lesson board: either a lower-case letter marked in the current
 * diagram, or a board coordinate such as `B3` (column letter, row from the top).
 */
export type PointRef = string

/** What the player did. */
export type Action = { type: 'point'; idx: number } | { type: 'pass' }

export interface MoveContext {
  before: GameState
  after: GameState
  idx: number
  captured: number[]
  /** Resolves a diagram letter or coordinate to a board index. */
  pt: (ref: PointRef) => number
}

export type Goal =
  /** Play a legal move that satisfies `when`. */
  | { type: 'move'; when: (ctx: MoveContext) => boolean }
  /** Play every listed point, in any order. */
  | { type: 'fill'; points: PointRef[] }
  /** Try a forbidden point and see why it fails. */
  | { type: 'illegal'; reason: IllegalReason; points: PointRef[] }
  /** Point at something on the board without placing a stone. */
  | { type: 'identify'; points: PointRef[] }
  | { type: 'pass' }

export interface Step {
  /**
   * Diagram rows: `X` black, `O` white, `.` empty, lower-case letters name an
   * empty point. Omit to continue from the previous step's board.
   */
  setup?: string[]
  /** Moves shown to the player as the step opens. */
  opening?: { color: Color; at: PointRef }[]
  /** Which colour the player places. Defaults to black. */
  color?: Color
  prompt: L10n
  /** Hint 1: a nudge in words. Hint 2 circles a point that works. */
  hint: L10n
  goal: Goal
  /** The canonical solution, replayed by the lesson test. `pass` presses Pass. */
  solution: PointRef[]
  /** The opponent's scripted answer once the goal is met. */
  reply?: PointRef | ((ctx: MoveContext) => PointRef | null)
  /** The opponent's answer to a wrong move, shown before the board rewinds. */
  punish?: PointRef
  wrong: L10n
  /** One line shown when the step is solved. */
  done: L10n
  /** Shade the owned areas once solved: all of them, or only the listed points. */
  territory?: true | PointRef[]
  /** Show the final count once solved, with this komi. */
  scoreKomi?: number
}

export interface Lesson {
  id: string
  chapter: number
  title: L10n
  size: 5 | 7 | 9
  steps: Step[]
}

export interface Chapter {
  id: number
  title: L10n
  blurb: L10n
  /** The character carved into the chapter's seal. */
  seal: string
}
