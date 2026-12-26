import { useMemo } from 'react'
import { sealImage } from '../render/textures'

/** A vermilion seal. `stamp` plays the press-and-shake animation as it appears. */
export function Seal({ text, label, stamp = false }: { text: string; label: string; stamp?: boolean }) {
  const src = useMemo(() => sealImage(text), [text])
  return <img className={stamp ? 'seal stamp' : 'seal'} src={src} alt={label} draggable={false} />
}
