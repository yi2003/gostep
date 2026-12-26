import { useEffect, useRef } from 'react'
import { mountSmoke } from '../render/smoke'
import { mountainLayer, paperTile } from '../render/textures'

/** Xuan paper, two slow ranges of misty mountains, and the smoke layer above everything. */
export function Backdrop() {
  const paper = useRef<HTMLDivElement>(null)
  const far = useRef<HTMLDivElement>(null)
  const near = useRef<HTMLDivElement>(null)
  const smoke = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let grain = ''
    let gone = false
    paperTile().toBlob((blob) => {
      if (!blob || gone) return
      grain = URL.createObjectURL(blob)
      paper.current!.style.backgroundImage = `url(${grain})`
    })
    const layers = [
      [far.current!, mountainLayer(1500, 420, 12, 0.62, 0.16)],
      [near.current!, mountainLayer(1500, 420, 47, 0.42, 0.22)],
    ] as const
    for (const [host, canvas] of layers) host.replaceChildren(canvas)
    const unmountSmoke = mountSmoke(smoke.current!)
    return () => {
      gone = true
      URL.revokeObjectURL(grain)
      unmountSmoke()
    }
  }, [])

  return (
    <>
      <div className="backdrop" aria-hidden="true">
        <div className="grain" ref={paper} />
        <div className="range far" ref={far} />
        <div className="range near" ref={near} />
      </div>
      <canvas className="smoke" ref={smoke} aria-hidden="true" />
    </>
  )
}
