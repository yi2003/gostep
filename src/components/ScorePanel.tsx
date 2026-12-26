import { useEffect, useState } from 'react'
import type { Score } from '../engine/goEngine'
import { ui } from '../i18n'
import { TALLY_STEP_MS } from '../render/boardRenderer'
import { useSettings } from '../state/settings'

/** The final count, tallied in step with the territory wash on the board. */
export function ScorePanel({ score }: { score: Score }) {
  const { lang } = useSettings()
  const total = score.blackTerritory + score.whiteTerritory
  const [counted, setCounted] = useState(0)
  const done = counted >= total

  useEffect(() => {
    if (done) return
    const timer = setInterval(() => setCounted((n) => n + 1), TALLY_STEP_MS)
    return () => clearInterval(timer)
  }, [done])

  const blackArea = done ? score.blackTerritory : Math.min(counted, score.blackTerritory)
  const whiteArea = done ? score.whiteTerritory : Math.max(0, counted - score.blackTerritory)
  const verdict =
    score.winner === 'draw'
      ? ui.draw[lang]
      : `${(score.winner === 'black' ? ui.blackWins : ui.whiteWins)[lang]} ${score.margin} ${ui.points[lang]}`

  return (
    <div className="score">
      <table>
        <thead>
          <tr>
            <td />
            <th>{ui.stones[lang]}</th>
            <th>{ui.territory[lang]}</th>
            <th>{ui.komi[lang]}</th>
            <th>{ui.total[lang]}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>
              <i className="chip black" /> {ui.black[lang]}
            </th>
            <td>{score.blackStones}</td>
            <td>{blackArea}</td>
            <td>–</td>
            <td>{score.blackStones + blackArea}</td>
          </tr>
          <tr>
            <th>
              <i className="chip white" /> {ui.white[lang]}
            </th>
            <td>{score.whiteStones}</td>
            <td>{whiteArea}</td>
            <td>{score.komi}</td>
            <td>{score.whiteStones + whiteArea + score.komi}</td>
          </tr>
        </tbody>
      </table>
      <p className={done ? 'verdict shown' : 'verdict'}>{verdict}</p>
    </div>
  )
}
