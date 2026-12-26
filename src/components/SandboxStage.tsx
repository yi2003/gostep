import { useState } from 'react'
import { BLACK, createGame, opponent, pass, playMove, type Color, type GameState } from '../engine/goEngine'
import { playInvalid } from '../engine/sound'
import { ui } from '../i18n'
import { useSettings } from '../state/settings'
import { nextFxId, useTimeline } from '../state/useTimeline'
import { ScorePanel } from './ScorePanel'
import { Table, type Callout, type StoneFx } from './Table'
import { useScoring } from './useScoring'

const KOMI = 5.5

/** A free 9×9 board with alternating colours. */
export function SandboxStage() {
  const settings = useSettings()
  const { lang } = settings
  const timeline = useTimeline()
  const [history, setHistory] = useState<GameState[]>(() => [createGame(9)])
  const [fx, setFx] = useState<StoneFx | null>(null)
  const [callout, setCallout] = useState<Callout | null>(null)
  const game = history[history.length - 1]
  const { dead, setDead, score, toggle } = useScoring(game, KOMI)
  const lastColor = game.moveHistory.at(-1)?.color
  const color: Color = lastColor ? opponent(lastColor) : BLACK

  const place = async (idx: number) => {
    const wait = timeline()
    const result = playMove(game, idx, color)
    if (!result.ok) {
      playInvalid()
      setCallout({ idx, text: result.reason === 'KO' ? ui.ko : ui.suicide })
      if (await wait(2400)) setCallout(null)
      return
    }
    setCallout(null)
    setHistory([...history, result.state])
    setFx({ id: nextFxId(), idx, color, captured: result.captured })
  }

  const rewind = (next: GameState[]) => {
    timeline()
    setFx(null)
    setCallout(null)
    setDead(null)
    setHistory(next)
  }

  return (
    <main className="stage">
      <Table
        game={game}
        color={color}
        mode={score ? 'off' : 'place'}
        onPoint={(idx) => void place(idx)}
        onStone={score ? toggle : undefined}
        showLiberties={settings.liberties ?? true}
        showAtari={settings.atari}
        fx={fx}
        cross={callout?.idx ?? null}
        callout={callout}
        territory={score?.ownership ?? null}
        dead={dead ?? undefined}
      />
      <section className="card" aria-label={ui.sandbox[lang]}>
        <header>
          <h1>{ui.sandbox[lang]}</h1>
        </header>
        <div className="words" aria-live="polite">
          <p className="praise">{(score ? ui.deadNote : ui.sandboxNote)[lang]}</p>
          {!score && (
            <p className="prompt">
              <i className={`chip ${color === 1 ? 'black' : 'white'}`} />
              {(color === 1 ? ui.toMoveBlack : ui.toMoveWhite)[lang]}
            </p>
          )}
          {score && <ScorePanel score={score} />}
        </div>
        <div className="actions">
          <button onClick={() => setDead(score ? null : new Set())} disabled={history.length < 2}>
            {(score ? ui.backToPlay : ui.count)[lang]}
          </button>
          <button onClick={() => rewind([...history, pass(game, color)])} disabled={!!score}>
            {ui.pass[lang]}
          </button>
          <button onClick={() => rewind(history.slice(0, -1))} disabled={history.length < 2}>
            {ui.undo[lang]}
          </button>
          <button onClick={() => rewind([createGame(9)])} disabled={history.length < 2}>
            {ui.startOver[lang]}
          </button>
        </div>
      </section>
    </main>
  )
}
