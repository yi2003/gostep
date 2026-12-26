import { useCallback, useEffect, useRef } from 'react'

/**
 * Lets a component run timed sequences that a newer action can cancel. `start`
 * begins a sequence and returns its `wait`, which resolves to false once stale.
 */
export function useTimeline() {
  const run = useRef(0)
  const start = useCallback(() => {
    const id = ++run.current
    return (ms: number) => new Promise<boolean>((resolve) => setTimeout(() => resolve(run.current === id), ms))
  }, [])
  useEffect(
    () => () => {
      run.current++
    },
    [],
  )
  return start
}

let fxId = 0
export const nextFxId = () => ++fxId
