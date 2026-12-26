/** Plays the three levels against each other: `npm run arena -- [games per pairing]`. */
import type { Level } from '../src/data/lessons'
import { chooseMove, findDeadStones } from '../src/engine/ai'
import { BLACK, createGame, isGameOver, pass, playMove, removeStones, scoreBoard, type Color } from '../src/engine/goEngine'

const games = Number(process.argv.find((a: string) => /^\d+$/.test(a)) ?? 20)

for (const [strong, weak] of [['apprentice', 'seedling'], ['club', 'apprentice'], ['club', 'seedling']] as [Level, Level][]) {
  let wins = 0
  let slowest = 0
  let length = 0
  for (let g = 0; g < games; g++) {
    const strongColor: Color = g % 2 ? 1 : -1
    let state = createGame(9)
    let color: Color = BLACK
    while (!isGameOver(state) && state.moveHistory.length < 250) {
      const t = performance.now()
      const idx = chooseMove(state, color, color === strongColor ? strong : weak, { timeMs: 320 })
      slowest = Math.max(slowest, performance.now() - t)
      const r = idx === null ? null : playMove(state, idx, color)
      if (r && !r.ok) throw new Error(r.reason)
      state = r ? r.state : pass(state, color)
      color = -color as Color
    }
    length += state.moveHistory.length
    const s = scoreBoard(removeStones(state.board, findDeadStones(state, color)), 5.5)
    if ((s.winner === 'black') === (strongColor === 1)) wins++
  }
  console.log(`${strong} beat ${weak} ${wins}/${games}, average ${(length / games) | 0} moves, slowest move ${slowest.toFixed(0)} ms`)
}
