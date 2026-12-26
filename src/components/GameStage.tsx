import { useCallback, useEffect, useRef, useState } from 'react'
import { chapters, gameLessons, type GameLesson } from '../data/lessons'
import type { Hint } from '../engine/ai'
import { AiClient } from '../engine/aiClient'
import { BLACK, WHITE, createGame, isGameOver, pass, playMove, type Color, type GameState } from '../engine/goEngine'
import { playClear, playInvalid } from '../engine/sound'
import { reasonText, ui, type L10n } from '../i18n'
import { go } from '../state/route'
import { completeLesson, useSettings } from '../state/settings'
import { nextFxId, useTimeline } from '../state/useTimeline'
import { ScorePanel } from './ScorePanel'
import { Seal } from './Seal'
import { Table, type Callout, type StoneFx } from './Table'
import { useScoring } from './useScoring'

const SIZE = 9
const KOMI = 5.5
/** White never answers faster than this, so its move is easy to follow. */
const MIN_REPLY_MS = 420
/** Passing out an untouched board does not count as a finished game. */
const MIN_MOVES = 10

type Status = 'you' | 'thinking' | 'scoring' | 'over' | 'error'

export function GameStage({ lesson }: { lesson: GameLesson }) {
  const settings = useSettings()
  const { lang } = settings
  const timeline = useTimeline()
  const [game, setGame] = useState<GameState>(() => createGame(SIZE))
  const [past, setPast] = useState<GameState[]>([])
  const [status, setStatus] = useState<Status>('you')
  const [note, setNote] = useState<L10n | null>(null)
  const [hint, setHint] = useState<Hint | null>(null)
  const [callout, setCallout] = useState<Callout | null>(null)
  const [fx, setFx] = useState<StoneFx | null>(null)
  const [seal, setSeal] = useState<'lesson' | 'chapter' | null>(null)
  const { dead, setDead, score, toggle } = useScoring(game, KOMI)
  const ai = useRef<AiClient | null>(null)

  const freshAi = useCallback(() => {
    ai.current?.dispose()
    ai.current = new AiClient()
  }, [])
  useEffect(() => {
    freshAi()
    return () => {
      ai.current?.dispose()
      ai.current = null
    }
  }, [freshAi])

  const land = (state: GameState, idx: number, color: Color, captured: number[]) => {
    setGame(state)
    setFx({ id: nextFxId(), idx, color, captured })
  }

  const clearNotes = () => {
    setNote(null)
    setHint(null)
    setCallout(null)
  }

  const restart = () => {
    timeline()
    if (status !== 'you') freshAi()
    clearNotes()
    setDead(null)
    setSeal(null)
    setFx(null)
    setPast([])
    setGame(createGame(SIZE))
    setStatus('you')
  }

  const fail = (e: unknown) => {
    console.error(e)
    setStatus('error')
  }

  const count = async (final: GameState, toMove: Color, wait: (ms: number) => Promise<boolean>) => {
    setStatus('scoring')
    const found = await ai.current!.deadStones(final, toMove)
    if (!(await wait(250))) return
    setDead(new Set(found))
    setStatus('over')
    if (final.moveHistory.length < MIN_MOVES) return
    setSeal(completeLesson(lesson.id, 6) ? 'chapter' : 'lesson')
    playClear()
  }

  const answer = async (state: GameState) => {
    const wait = timeline()
    setStatus('thinking')
    try {
      if (isGameOver(state)) return await count(state, WHITE, wait)
      const [idx, current] = await Promise.all([ai.current!.move(state, WHITE, lesson.level, KOMI), wait(MIN_REPLY_MS)])
      if (!current) return
      const result = idx === null ? null : playMove(state, idx, WHITE)
      if (result?.ok) {
        land(result.state, idx!, WHITE, result.captured)
        setStatus('you')
        return
      }
      const passed = pass(state, WHITE)
      setGame(passed)
      setFx(null)
      if (isGameOver(passed)) return await count(passed, BLACK, wait)
      setNote(ui.aiPassed)
      setStatus('you')
    } catch (e) {
      if (await wait(0)) fail(e)
    }
  }

  const place = async (idx: number) => {
    if (status !== 'you') return
    const result = playMove(game, idx, BLACK)
    if (!result.ok) {
      const wait = timeline()
      playInvalid()
      setCallout({ idx, text: result.reason === 'KO' ? ui.ko : ui.suicide })
      if (await wait(2400)) setCallout(null)
      return
    }
    clearNotes()
    setPast([...past, game])
    land(result.state, idx, BLACK, result.captured)
    void answer(result.state)
  }

  const passTurn = () => {
    clearNotes()
    setPast([...past, game])
    setFx(null)
    const next = pass(game, BLACK)
    setGame(next)
    void answer(next)
  }

  const undo = () => {
    const target = past.at(-1)
    if (!target) return
    timeline()
    if (status === 'thinking' || status === 'error') freshAi()
    clearNotes()
    setDead(null)
    setSeal(null)
    setFx(null)
    setPast(past.slice(0, -1))
    setGame(target)
    setStatus('you')
  }

  const coach = async () => {
    const wait = timeline()
    clearNotes()
    try {
      const found = await ai.current!.hint(game, BLACK, KOMI)
      if (await wait(0)) setHint(found)
    } catch (e) {
      if (await wait(0)) fail(e)
    }
  }

  const words =
    status === 'thinking' ? ui.thinking : status === 'scoring' ? ui.scoring : status === 'error' ? ui.engineError : status === 'over' ? ui.deadNote : (note ?? ui.yourTurn)

  return (
    <main className="stage" data-phase={status}>
      <Table
        game={game}
        color={BLACK}
        mode={status === 'you' ? 'place' : 'off'}
        onPoint={(idx) => void place(idx)}
        onStone={status === 'over' ? toggle : undefined}
        showLiberties={settings.liberties ?? false}
        showAtari={settings.atari}
        fx={fx}
        hint={hint?.idx ?? null}
        cross={callout?.idx ?? null}
        callout={callout}
        territory={score?.ownership ?? null}
        dead={dead ?? undefined}
      />
      <section className="card" aria-label={chapters[5].title[lang]}>
        <header>
          <p className="eyebrow">{chapters[5].title[lang]}</p>
          <h1>
            <span>{lesson.id}</span> {lesson.title[lang]}
          </h1>
        </header>
        {seal && (
          <div className="card-seal">
            <Seal stamp text={seal === 'chapter' ? '通' : lang === 'zh' ? '悟' : 'CLEAR'} label={ui.cleared[lang]} />
          </div>
        )}
        <div className="levels" role="group" aria-label={ui.opponent[lang]}>
          {gameLessons.map((g) => (
            <button key={g.id} aria-pressed={g.id === lesson.id} onClick={() => go(g.id)}>
              {g.title[lang]} <small>{g.rank}</small>
            </button>
          ))}
        </div>
        <div className="words" aria-live="polite">
          {!score && past.length === 0 && <p className="praise">{lesson.blurb[lang]}</p>}
          <p className={status === 'error' ? 'wrong' : 'prompt'}>
            {!score && status !== 'error' && <i className={`chip ${status === 'thinking' ? 'white' : 'black'}`} />}
            {words[lang]}
          </p>
          {hint && <p className="hint">{(hint.idx === null || !hint.reason ? ui.noHint : reasonText(hint.reason))[lang]}</p>}
          {score && <ScorePanel score={score} />}
        </div>
        <div className="actions">
          {!score && (
            <>
              <button onClick={() => void coach()} disabled={status !== 'you'}>
                {ui.coach[lang]}
              </button>
              <button onClick={passTurn} disabled={status !== 'you'}>
                {ui.pass[lang]}
              </button>
            </>
          )}
          <button onClick={undo} disabled={!past.length}>
            {ui.undo[lang]}
          </button>
          <button className={score ? 'cta' : undefined} onClick={restart} disabled={!past.length}>
            {ui.newGame[lang]}
          </button>
        </div>
      </section>
    </main>
  )
}
