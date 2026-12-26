import type { Level } from '../data/lessons'
import { chooseMove, coachHint, findDeadStones, type Hint } from './ai'
import type { Color, GameState } from './goEngine'

export type AiRequest =
  | { id: number; type: 'move'; state: GameState; color: Color; level: Level; komi: number }
  | { id: number; type: 'hint'; state: GameState; color: Color; komi: number }
  | { id: number; type: 'dead'; state: GameState; color: Color }

export type AiResponse = { id: number; move?: number | null; hint?: Hint; dead?: number[] }

/** Leaves headroom under the 400 ms budget for messaging. */
const THINK_MS = 320

self.onmessage = (e: MessageEvent<AiRequest>) => {
  const r = e.data
  const out: AiResponse = { id: r.id }
  if (r.type === 'move') out.move = chooseMove(r.state, r.color, r.level, { komi: r.komi, timeMs: THINK_MS })
  else if (r.type === 'hint') out.hint = coachHint(r.state, r.color, { komi: r.komi, timeMs: THINK_MS })
  else out.dead = findDeadStones(r.state, r.color)
  self.postMessage(out)
}
