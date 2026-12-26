import { useSyncExternalStore } from 'react'
import { lessonIdsOfChapter } from '../data/lessons'
import { setSoundEnabled } from '../engine/sound'
import type { Lang } from '../i18n'

export interface Saved {
  lang: Lang
  sound: boolean
  /** null follows the chapter: on in chapters 1–3, off afterwards. */
  liberties: boolean | null
  atari: boolean
  confirmTap: boolean
  completed: string[]
  /** Chapters whose seal has been earned. */
  seals: number[]
}

const KEY = 'gostep:v1'

const defaults = (): Saved => ({
  lang: typeof navigator !== 'undefined' && /^zh/i.test(navigator.language) ? 'zh' : 'en',
  sound: true,
  liberties: null,
  atari: true,
  confirmTap: false,
  completed: [],
  seals: [],
})

function load(): Saved {
  const base = defaults()
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw || typeof raw !== 'object') return base
    const r = raw as Partial<Record<keyof Saved, unknown>>
    return {
      lang: r.lang === 'en' || r.lang === 'zh' ? r.lang : base.lang,
      sound: typeof r.sound === 'boolean' ? r.sound : base.sound,
      liberties: typeof r.liberties === 'boolean' ? r.liberties : null,
      atari: typeof r.atari === 'boolean' ? r.atari : base.atari,
      confirmTap: typeof r.confirmTap === 'boolean' ? r.confirmTap : base.confirmTap,
      completed: Array.isArray(r.completed) ? r.completed.filter((x) => typeof x === 'string') : [],
      seals: Array.isArray(r.seals) ? r.seals.filter((x) => typeof x === 'number') : [],
    }
  } catch {
    // Storage can be blocked or corrupt; the game still works without it.
    return base
  }
}

let current = load()
setSoundEnabled(current.sound)
const listeners = new Set<() => void>()

export function updateSettings(patch: Partial<Saved>): void {
  current = { ...current, ...patch }
  setSoundEnabled(current.sound)
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Not being able to save must not interrupt play.
  }
  listeners.forEach((f) => f())
}

export function useSettings(): Saved {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => listeners.delete(f)
    },
    () => current,
  )
}

/** One finished game is enough for chapter 6; other chapters need every lesson. */
export function chapterCleared(chapter: number, completed: readonly string[]): boolean {
  const ids = lessonIdsOfChapter(chapter)
  return chapter === 6 ? ids.some((id) => completed.includes(id)) : ids.every((id) => completed.includes(id))
}

/** Records a lesson and returns true when it just earned the chapter seal. */
export function completeLesson(id: string, chapter: number): boolean {
  const completed = current.completed.includes(id) ? current.completed : [...current.completed, id]
  const earned = !current.seals.includes(chapter) && chapterCleared(chapter, completed)
  updateSettings({ completed, seals: earned ? [...current.seals, chapter] : current.seals })
  return earned
}
