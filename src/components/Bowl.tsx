import { useEffect, useId, useRef, useState } from 'react'
import type { Color } from '../engine/goEngine'
import { ui } from '../i18n'
import { useSettings } from '../state/settings'

/** Smoke needs this long to reach the bowl. */
const ARRIVAL_MS = 850

/** A lidless bowl of one player's stones, with the prisoners that player has taken. */
export function Bowl({ color, prisoners }: { color: Color; prisoners: number }) {
  const { lang } = useSettings()
  const [shown, setShown] = useState(prisoners)
  const previous = useRef(prisoners)
  const id = useId()

  useEffect(() => {
    const rising = prisoners > previous.current
    previous.current = prisoners
    const timer = setTimeout(() => setShown(prisoners), rising ? ARRIVAL_MS : 0)
    return () => clearTimeout(timer)
  }, [prisoners])

  const black = color === 1
  const name = black ? ui.black[lang] : ui.white[lang]
  // Black keeps a dark wooden bowl, White a glazed ceramic one.
  const [rim, body, foot] = black ? ['#5A412E', '#3B2A1E', '#20160F'] : ['#6F7B74', '#4A564F', '#2A332E']
  const stones: [number, number][] = [[30, 24], [44, 21], [58, 21], [71, 24], [37, 28], [51, 27], [64, 28]]

  return (
    <div className={`bowl ${black ? 'black' : 'white'}`} role="group" aria-label={`${name} · ${ui.prisoners[lang]} ${prisoners}`}>
      <svg viewBox="0 0 100 74" data-bowl={color} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="0.35">
            <stop offset="0" stopColor={rim} />
            <stop offset="0.45" stopColor={body} />
            <stop offset="1" stopColor={foot} />
          </linearGradient>
          <radialGradient id={`${id}s`} cx="0.36" cy="0.3" r="0.8">
            <stop offset="0" stopColor={black ? '#4C5253' : '#FBF7EC'} />
            <stop offset="1" stopColor={black ? '#1A1B1E' : '#D3CBBB'} />
          </radialGradient>
        </defs>
        <ellipse cx="52" cy="68" rx="38" ry="5" fill="rgba(43,38,33,0.2)" />
        <path d="M6 25C6 50 24 69 50 69S94 50 94 25z" fill={`url(#${id}b)`} />
        <path d="M14 38C19 53 32 63 48 65" stroke="rgba(255,244,222,0.16)" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <ellipse cx="50" cy="25" rx="44" ry="16" fill={rim} />
        <ellipse cx="50" cy="25.5" rx="38" ry="12.5" fill="#17110D" />
        {stones.map(([x, y]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="9.5" ry="5.4" fill={`url(#${id}s)`} stroke={black ? '#0D0E10' : '#A9A193'} strokeWidth="0.5" />
        ))}
      </svg>
      <span className="bowl-label">
        {ui.prisoners[lang]}
        <b key={shown} className={shown ? 'bump' : undefined}>
          {shown}
        </b>
      </span>
    </div>
  )
}
