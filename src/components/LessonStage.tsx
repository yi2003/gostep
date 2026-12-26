import { useCallback, useEffect, useRef, useState } from 'react'
import { chapters, playerColor } from '../data/lessons'
import type { Action, Lesson } from '../data/lessonTypes'
import { createGame, scoreBoard, type GameState, type Owner, type Score } from '../engine/goEngine'
import { attempt, hintTarget, parseSetup, shadedTerritory, startStep, type Marks, type Ply } from '../engine/lessonRunner'
import { playClear, playInvalid } from '../engine/sound'
import { ui, type L10n } from '../i18n'
import { go, nextRoute } from '../state/route'
import { completeLesson, useSettings } from '../state/settings'
import { nextFxId, useTimeline } from '../state/useTimeline'
import { ScorePanel } from './ScorePanel'
import { Seal } from './Seal'
import { Table, type Callout, type StoneFx } from './Table'

interface View {
  step: number
  game: GameState
  marks: Marks
  /** `busy` while stones move by themselves, `solved` before a new diagram, `clear` at the end. */
  phase: 'play' | 'busy' | 'solved' | 'clear'
  praise: L10n | null
  wrong: L10n | null
  hintLevel: 0 | 1 | 2
  cross: number | null
  picked: number | null
  callout: Callout | null
  territory: Owner[] | null
  score: Score | null
}

const OPENING_MS = 550
const REPLY_MS = 520
const PUNISH_MS = 650
const REWIND_MS = 1300
const ADVANCE_MS = 700
const CALLOUT_MS = 2400

export function LessonStage({ lesson }: { lesson: Lesson }) {
  const settings = useSettings()
  const { lang } = settings
  const timeline = useTimeline()
  const [view, setView] = useState<View>(() => blank(lesson))
  const [fx, setFx] = useState<StoneFx | null>(null)
  const [past, setPast] = useState<View[]>([])
  const [seal, setSeal] = useState<'lesson' | 'chapter' | null>(null)
  const latest = useRef(view)
  latest.current = view

  const patch = useCallback((p: Partial<View>) => setView((v) => ({ ...v, ...p })), [])
  const land = useCallback(
    (ply: Ply) => {
      patch({ game: ply.game })
      setFx({ id: nextFxId(), idx: ply.idx, color: ply.color, captured: ply.captured })
    },
    [patch],
  )

  const begin = useCallback(
    async (index: number, previous?: { game: GameState; marks: Marks }, praise: L10n | null = null) => {
      const wait = timeline()
      const step = lesson.steps[index]
      const { game, marks, opening } = startStep(lesson, index, previous)
      const before = !opening.length
        ? game
        : step.setup
          ? createGame(lesson.size, parseSetup(step.setup, lesson.size).board)
          : (previous?.game ?? game)
      if (step.setup) setFx(null)
      setView({ ...blank(lesson), step: index, game: before, marks, praise, phase: opening.length ? 'busy' : 'play' })
      for (const ply of opening) {
        if (!(await wait(OPENING_MS))) return
        land(ply)
      }
      if (opening.length) patch({ phase: 'play' })
    },
    [lesson, timeline, land, patch],
  )

  const restart = useCallback(() => {
    setPast([])
    setSeal(null)
    setFx(null)
    void begin(0)
  }, [begin])

  useEffect(restart, [restart])

  const act = async (action: Action) => {
    const start = latest.current
    if (start.phase !== 'play') return
    const step = lesson.steps[start.step]
    const outcome = attempt(step, start.game, start.marks, action)
    const wait = timeline()
    const clean = { wrong: null, callout: null, cross: null, picked: null }

    if (outcome.type === 'illegal') {
      playInvalid()
      const text = outcome.reason === 'KO' ? ui.ko : ui.suicide
      patch({ ...clean, callout: { idx: outcome.idx, text }, cross: outcome.idx, phase: outcome.complete ? 'busy' : 'play' })
      if (!outcome.complete) {
        if (await wait(CALLOUT_MS)) patch({ callout: null, cross: null })
        return
      }
      setPast((p) => [...p, start])
      if (!(await wait(900))) return
      return finish(start, start.game, wait)
    }

    if (outcome.type === 'wrong') {
      if (!outcome.ply) {
        playInvalid()
        const idx = action.type === 'point' ? action.idx : null
        patch({ ...clean, wrong: step.wrong, cross: idx })
        if (await wait(1100)) patch({ cross: null })
        return
      }
      patch({ ...clean, phase: 'busy' })
      land(outcome.ply)
      if (outcome.punish) {
        if (!(await wait(PUNISH_MS))) return
        land(outcome.punish)
      }
      patch({ wrong: step.wrong })
      if (!(await wait(REWIND_MS))) return
      setFx(null)
      patch({ game: start.game, phase: 'play' })
      return
    }

    setPast((p) => [...p, start])
    if (outcome.ply) land(outcome.ply)
    if (!outcome.complete) return patch({ ...clean, hintLevel: 0 })
    patch({ ...clean, phase: 'busy', hintLevel: 0, picked: !outcome.ply && action.type === 'point' ? action.idx : null })
    if (outcome.reply) {
      if (!(await wait(REPLY_MS))) return
      land(outcome.reply)
    }
    await finish(start, outcome.game, wait)
  }

  const finish = async (start: View, game: GameState, wait: (ms: number) => Promise<boolean>) => {
    const step = lesson.steps[start.step]
    const following = lesson.steps[start.step + 1]
    const score = scoreBoard(game.board, step.scoreKomi ?? 0)
    patch({
      game,
      praise: step.done,
      hintLevel: 0,
      territory: shadedTerritory(step, score.ownership, start.marks, lesson.size),
      score: step.scoreKomi !== undefined ? score : null,
    })
    if (!following) {
      if (!(await wait(450))) return
      patch({ phase: 'clear' })
      setSeal(completeLesson(lesson.id, lesson.chapter) ? 'chapter' : 'lesson')
      playClear()
    } else if (following.setup) {
      patch({ phase: 'solved' })
    } else if (await wait(ADVANCE_MS)) {
      void begin(start.step + 1, { game, marks: start.marks }, step.done)
    }
  }

  const undo = () => {
    const target = past.at(-1)
    if (!target) return
    timeline()
    setPast(past.slice(0, -1))
    setSeal(null)
    setFx(null)
    setView({ ...target, phase: 'play', wrong: null, callout: null, cross: null, picked: null, hintLevel: 0 })
  }

  const step = lesson.steps[view.step]
  const color = playerColor(step)
  const playing = view.phase === 'play'
  const solved = view.phase === 'solved' || view.phase === 'clear'
  const target = view.hintLevel === 2 && playing ? hintTarget(step, view.game, view.marks) : null
  const chapter = chapters[lesson.chapter - 1]
  const next = nextRoute(lesson.id)

  return (
    <main className="stage" data-phase={view.phase} data-step={view.step}>
      <Table
        game={view.game}
        color={color}
        mode={!playing ? 'off' : step.goal.type === 'identify' ? 'point' : 'place'}
        onPoint={(idx) => void act({ type: 'point', idx })}
        showLiberties={settings.liberties ?? lesson.chapter <= 3}
        showAtari={settings.atari}
        fx={fx}
        hint={target}
        picked={view.picked}
        cross={view.cross}
        callout={view.callout}
        territory={view.territory}
      />
      <section className="card" aria-label={lesson.title[lang]}>
        <header>
          <p className="eyebrow">{chapter.title[lang]}</p>
          <h1>
            <span>{lesson.id}</span> {lesson.title[lang]}
          </h1>
          <ol className="dots" aria-label={`${view.step + 1} / ${lesson.steps.length}`}>
            {lesson.steps.map((_, i) => (
              <li key={i} className={i < view.step || (i === view.step && solved) ? 'done' : i === view.step ? 'now' : undefined} />
            ))}
          </ol>
        </header>
        {seal && (
          <div className="card-seal">
            {seal === 'chapter' ? <Seal stamp text="通" label={ui.cleared[lang]} /> : <Seal stamp text={lang === 'zh' ? '悟' : 'CLEAR'} label={ui.cleared[lang]} />}
          </div>
        )}
        <div className="words" aria-live="polite">
          {view.praise && <p className="praise">{view.praise[lang]}</p>}
          {view.wrong && !solved && <p className="wrong">{view.wrong[lang]}</p>}
          {!solved && (
            <p className="prompt">
              <i className={`chip ${color === 1 ? 'black' : 'white'}`} />
              {step.prompt[lang]}
            </p>
          )}
          {view.hintLevel > 0 && playing && <p className="hint">{step.hint[lang]}</p>}
          {view.score && <ScorePanel score={view.score} />}
        </div>
        <div className="actions">
          <button onClick={() => patch({ hintLevel: view.hintLevel === 0 ? 1 : 2 })} disabled={!playing || view.hintLevel === 2}>
            {ui.hint[lang]}
            {playing && view.hintLevel < 2 && <small>{view.hintLevel + 1}/2</small>}
          </button>
          <button onClick={undo} disabled={!past.length}>
            {ui.undo[lang]}
          </button>
          <button onClick={restart}>{ui.reset[lang]}</button>
          {step.goal.type === 'pass' && !solved && (
            <button className={view.hintLevel === 2 ? 'nudge' : undefined} onClick={() => void act({ type: 'pass' })} disabled={!playing}>
              {ui.pass[lang]}
            </button>
          )}
          {view.phase === 'solved' && (
            <button className="cta" onClick={() => void begin(view.step + 1, { game: view.game, marks: view.marks })}>
              {ui.continue[lang]}
            </button>
          )}
          {view.phase === 'clear' && next && (
            <button className="cta" onClick={() => go(next)}>
              {ui.next[lang]}
            </button>
          )}
        </div>
      </section>
    </main>
  )
}

function blank(lesson: Lesson): View {
  const { game, marks } = startStep(lesson, 0)
  return {
    step: 0,
    game,
    marks,
    phase: 'play',
    praise: null,
    wrong: null,
    hintLevel: 0,
    cross: null,
    picked: null,
    callout: null,
    territory: null,
    score: null,
  }
}
