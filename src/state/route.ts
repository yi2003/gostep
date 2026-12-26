import { useSyncExternalStore } from 'react'
import { gameLessons, lessons } from '../data/lessons'

/** A lesson id (`1.3`), a game id (`6.2`) or `sandbox`. */
export type Route = string

const order = [...lessons.map((x) => x.id), ...gameLessons.map((x) => x.id)]
const known = new Set([...order, 'sandbox'])

export const nextRoute = (id: Route): Route | null => {
  const i = order.indexOf(id)
  return i >= 0 && i < lessons.length ? order[i + 1] : null
}

export const firstOpen = (completed: readonly string[]): Route => lessons.find((x) => !completed.includes(x.id))?.id ?? '6.1'

export const go = (route: Route): void => {
  window.location.hash = `/${route}`
}

const read = (): Route | null => {
  const id = window.location.hash.replace(/^#\/?/, '')
  return known.has(id) ? id : null
}

export const useRoute = (): Route | null =>
  useSyncExternalStore((f) => {
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, read)
