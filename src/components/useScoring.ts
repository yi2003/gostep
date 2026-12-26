import { useMemo, useState } from 'react'
import { getGroup, removeStones, scoreBoard, type GameState } from '../engine/goEngine'

/** Dead-stone marking and the score that follows from it. */
export function useScoring(game: GameState, komi: number) {
  const [dead, setDead] = useState<ReadonlySet<number> | null>(null)
  const score = useMemo(() => (dead ? scoreBoard(removeStones(game.board, dead), komi) : null), [dead, game.board, komi])
  const toggle = (idx: number) => {
    const group = getGroup(game.board, idx)
    if (!group || !dead) return
    const next = new Set(dead)
    for (const s of group.stones) dead.has(idx) ? next.delete(s) : next.add(s)
    setDead(next)
  }
  return { dead, setDead, score, toggle }
}
