import { describe, expect, it } from 'vitest'
import { chapters, gameLessons, lessonIdsOfChapter, lessons } from '../src/data/lessons'
import { BLACK, WHITE, allGroups, getGroup, playMove, scoreBoard, type GameState } from '../src/engine/goEngine'
import { attempt, hintTarget, resolvePoint, startStep, type Marks, type StepStart, shadedTerritory } from '../src/engine/lessonRunner'
import type { Lesson } from '../src/data/lessonTypes'

/** Plays the canonical solution, returning the position at the start of each step and at the end. */
function playThrough(lesson: Lesson) {
  const starts: StepStart[] = []
  const ends: GameState[] = []
  let prev: { game: GameState; marks: Marks } | undefined
  lesson.steps.forEach((step, i) => {
    const start = startStep(lesson, i, prev)
    starts.push(start)
    let { game } = start
    let complete = false
    for (const ref of step.solution) {
      expect(complete, `${lesson.id} step ${i + 1} finished before its solution ended`).toBe(false)
      const o = attempt(
        step,
        game,
        start.marks,
        ref === 'pass' ? { type: 'pass' } : { type: 'point', idx: resolvePoint(ref, start.marks, lesson.size) },
      )
      if (o.type === 'correct') {
        game = o.game
        complete = o.complete
      } else if (o.type === 'illegal') complete = o.complete
      else throw new Error(`${lesson.id} step ${i + 1}: ${ref} was judged wrong`)
    }
    expect(complete, `${lesson.id} step ${i + 1} is not solved by its solution`).toBe(true)
    ends.push(game)
    prev = { game, marks: start.marks }
  })
  return { starts, ends }
}

describe('campaign shape', () => {
  it('has six chapters with ordered, unique lesson ids', () => {
    expect(chapters.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6])
    expect([1, 2, 3, 4, 5, 6].map((c) => lessonIdsOfChapter(c).length)).toEqual([4, 4, 3, 4, 3, 3])
    const ids = [...lessons, ...gameLessons].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe.each(lessons.map((x) => [x.id, x] as const))('lesson %s', (_id, lesson) => {
  it('is completed by its canonical solution', () => {
    playThrough(lesson)
  })

  it('starts every step from a possible position', () => {
    for (const s of playThrough(lesson).starts) {
      for (const g of allGroups(s.game.board)) expect(g.liberties.length).toBeGreaterThan(0)
    }
  })

  it('always has a second hint to circle, unless the answer is Pass', () => {
    const { starts } = playThrough(lesson)
    lesson.steps.forEach((step, i) => {
      const target = hintTarget(step, starts[i].game, starts[i].marks)
      if (step.goal.type === 'pass') expect(target).toBeNull()
      else expect(target).not.toBeNull()
    })
  })

  it('has a legal punishment for at least one wrong move wherever one is scripted', () => {
    const { starts } = playThrough(lesson)
    lesson.steps.forEach((step, i) => {
      if (!step.punish) return
      const { game, marks } = starts[i]
      const punished = [...game.board.keys()].some((idx) => {
        const o = attempt(step, game, marks, { type: 'point', idx })
        return o.type === 'wrong' && o.punish !== null
      })
      expect(punished).toBe(true)
    })
  })

  it('keeps every line short and in both languages', () => {
    for (const step of lesson.steps) {
      for (const text of [step.prompt, step.hint, step.wrong, step.done]) {
        expect(text.en.split(/\s+/).length, text.en).toBeLessThanOrEqual(18)
        expect(text.zh.length, text.zh).toBeLessThanOrEqual(26)
        expect(text.zh).toMatch(/\p{Script=Han}/u)
      }
    }
  })
})

describe('what the lessons claim is true on the board', () => {
  const run = (id: string) => {
    const lesson = lessons.find((x) => x.id === id)!
    return { lesson, ...playThrough(lesson) }
  }

  it('2.3 leaves both white stones in atari', () => {
    const { lesson, starts } = run('2.3')
    const { game, marks } = starts[0]
    const o = attempt(lesson.steps[0], game, marks, { type: 'point', idx: marks.a })
    if (o.type !== 'correct') throw new Error()
    const whites = allGroups(o.ply!.game.board).filter((g) => g.color === WHITE)
    expect(whites.map((g) => g.liberties.length)).toEqual([1, 1])
  })

  it('2.4 starts level at two liberties each, and the shared liberty loses', () => {
    const { lesson, starts } = run('2.4')
    const { game, marks } = starts[0]
    expect(getGroup(game.board, 1)!.liberties).toHaveLength(2)
    expect(getGroup(game.board, 3)!.liberties).toHaveLength(2)
    const o = attempt(lesson.steps[0], game, marks, { type: 'point', idx: marks.s })
    expect(o.type === 'wrong' && o.punish!.captured.length).toBe(4)
  })

  it('3.2 captures without starting a ko', () => {
    expect(run('3.2').ends[0].koPoint).toBeNull()
  })

  it('4.2 ends with White unable to play inside', () => {
    const { ends, starts } = run('4.2')
    for (const m of ['b', 'c']) expect(playMove(ends[1], starts[0].marks[m], WHITE)).toEqual({ ok: false, reason: 'SUICIDE' })
  })

  it('4.4 is alive if White gets the vital point first', () => {
    const { starts } = run('4.4')
    const { game, marks } = starts[0]
    const r = playMove(game, marks.a, WHITE)
    if (!r.ok) throw new Error()
    for (const m of ['b', 'c']) expect(playMove(r.state, marks[m], BLACK)).toEqual({ ok: false, reason: 'SUICIDE' })
  })

  it('5.1 walls off exactly four points each time, and shades only those', () => {
    const { lesson, ends, starts } = run('5.1')
    for (const [i, end] of ends.entries()) {
      const own = scoreBoard(end.board, 0).ownership
      const enclosed = allGroupsOfEmpty(end).filter((region) => region.length === 4)
      expect(enclosed).toHaveLength(1)
      expect(enclosed[0].every((i) => own[i] === 'black')).toBe(true)
      const shaded = shadedTerritory(lesson.steps[i], own, starts[i].marks, lesson.size)!
      expect([...shaded.keys()].filter((p) => shaded[p] === 'black')).toEqual([...enclosed[0]].sort((a, b) => a - b))
    }
  })

  it('5.2 and 5.3 finish with no neutral points, and 5.3 is won by half a point', () => {
    expect(scoreBoard(run('5.2').ends[0].board, 0).ownership).not.toContain('neutral')
    const { lesson, ends } = run('5.3')
    const s = scoreBoard(ends[0].board, lesson.steps[0].scoreKomi)
    expect(s.ownership).not.toContain('neutral')
    expect(s).toMatchObject({ winner: 'black', margin: 0.5 })
  })

  it.each([
    ['1.4', 1],
    ['2.1', 2],
  ])('%s: ignoring the danger costs %i stone(s)', (id, lost) => {
    const { lesson, starts } = run(id)
    const { game, marks } = starts[0]
    const o = attempt(lesson.steps[0], game, marks, { type: 'point', idx: 0 })
    expect(o.type === 'wrong' && o.punish!.captured.length).toBe(lost)
  })
})

function allGroupsOfEmpty(game: GameState): number[][] {
  // Reuse the group flood-fill by painting empties black and stones white.
  const painted = game.board.map((c) => (c === 0 ? 1 : -1))
  return allGroups(painted)
    .filter((g) => g.color === BLACK)
    .map((g) => g.stones)
}
