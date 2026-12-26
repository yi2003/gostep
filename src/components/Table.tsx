import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { allGroups, getGroup, lastMove, type Color, type GameState, type Owner } from '../engine/goEngine'
import { playCapture, playStone } from '../engine/sound'
import { ui, type L10n } from '../i18n'
import { BoardRenderer } from '../render/boardRenderer'
import { releaseSmoke } from '../render/smoke'
import { useSettings } from '../state/settings'
import { Bowl } from './Bowl'

/** A stone that has just landed. A new `id` plays its animation and sound once. */
export interface StoneFx {
  id: number
  idx: number
  color: Color
  captured: number[]
}

export interface Callout {
  idx: number
  text: L10n
}

interface Props {
  game: GameState
  /** Colour of the stone under the pointer. */
  color: Color
  /** `place` previews stones; `point` only picks intersections; `off` ignores input. */
  mode: 'place' | 'point' | 'off'
  onPoint: (idx: number) => void
  /** Called instead of inspecting a group when a stone is tapped. */
  onStone?: (idx: number) => void
  showLiberties: boolean
  showAtari: boolean
  fx: StoneFx | null
  hint?: number | null
  picked?: number | null
  cross?: number | null
  callout?: Callout | null
  territory?: readonly Owner[] | null
  dead?: ReadonlySet<number>
  children?: ReactNode
}

const NO_STONES: ReadonlySet<number> = new Set()

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The board between its two bowls. */
export function Table(props: Props) {
  const { game, color, mode, onPoint, onStone, showLiberties, showAtari, fx } = props
  const { hint = null, picked = null, cross = null, callout = null, territory = null, dead = NO_STONES } = props
  const { lang, confirmTap } = useSettings()
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<BoardRenderer | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [preview, setPreview] = useState<number | null>(null)
  const [cursor, setCursor] = useState<number | null>(null)
  const [side, setSide] = useState(0)
  const playedFx = useRef(0)
  const { size, board } = game

  useLayoutEffect(() => {
    const el = canvas.current!
    const r = new BoardRenderer(el)
    r.calm = reducedMotion()
    renderer.current = r
    const observer = new ResizeObserver(() => setSide(el.clientWidth))
    observer.observe(el)
    setSide(el.clientWidth)
    return () => {
      observer.disconnect()
      r.dispose()
    }
  }, [])

  useLayoutEffect(() => {
    if (side) renderer.current!.resize(side, size)
  }, [side, size])

  // A pending preview or inspection does not survive a change of position.
  useEffect(() => {
    setPreview(null)
    setSelected(fx && board[fx.idx] === fx.color ? fx.idx : null)
  }, [board, fx])

  const inspected = useMemo(() => {
    if (territory || mode === 'point') return null
    const idx = hover !== null && board[hover] !== 0 ? hover : selected
    return idx === null ? null : getGroup(board, idx)
  }, [board, hover, selected, territory, mode])
  const hovering = hover !== null && board[hover] !== 0

  const atari = useMemo(
    () => (showAtari && !territory ? allGroups(board).filter((g) => g.liberties.length === 1).map((g) => g.liberties[0]) : []),
    [board, showAtari, territory],
  )

  const last = lastMove(game)
  useLayoutEffect(() => {
    renderer.current!.setScene({
      size,
      board,
      lastMove: last?.idx ?? null,
      koPoint: territory ? null : game.koPoint,
      ghost: mode === 'place' && hover !== null && hover !== game.koPoint && preview === null ? { idx: hover, color } : null,
      preview: preview !== null ? { idx: preview, color } : null,
      cursor: cursor ?? picked ?? (mode === 'point' ? hover : null),
      lit: inspected && hovering ? new Set(inspected.stones) : NO_STONES,
      liberties: inspected && showLiberties ? inspected.liberties : [],
      atari: [...new Set(atari)],
      hint,
      cross,
      territory,
      dead,
    })
  }, [size, board, last, game.koPoint, mode, hover, preview, color, cursor, picked, inspected, hovering, showLiberties, atari, hint, cross, territory, dead])

  useEffect(() => {
    if (!fx || fx.id === playedFx.current) return
    playedFx.current = fx.id
    const r = renderer.current!
    r.animateMove(fx.idx, fx.color, fx.captured)
    playStone()
    if (!fx.captured.length) return
    playCapture(fx.captured.length)
    const bowl = document.querySelector(`[data-bowl="${fx.color}"]`)
    if (r.calm || !bowl) return
    const box = canvas.current!.getBoundingClientRect()
    const to = bowl.getBoundingClientRect()
    let cell = 0
    const from = fx.captured.map((idx) => {
      const p = r.pointCss(idx)
      cell = p.cell
      return { x: box.left + p.x, y: box.top + p.y, color: -fx.color as Color }
    })
    releaseSmoke(from, { x: to.left + to.width / 2, y: to.top + to.height * 0.34 }, cell)
  }, [fx])

  const choose = useCallback(
    (idx: number, confirm: boolean) => {
      if (mode === 'point') return onPoint(idx)
      if (board[idx] !== 0) {
        if (onStone) onStone(idx)
        else setSelected((s) => (s === idx ? null : idx))
        return
      }
      if (mode === 'off') return
      if (confirm && preview !== idx) return setPreview(idx)
      setPreview(null)
      onPoint(idx)
    },
    [mode, onPoint, onStone, board, preview],
  )

  const locate = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect()
    return renderer.current!.hit(e.clientX - box.left, e.clientY - box.top)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    const at = cursor ?? Math.floor(board.length / 2)
    if (step) {
      e.preventDefault()
      if (cursor === null) return setCursor(at)
      const x = Math.min(size - 1, Math.max(0, (at % size) + step[0]))
      const y = Math.min(size - 1, Math.max(0, Math.floor(at / size) + step[1]))
      setCursor(y * size + x)
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor !== null) {
      e.preventDefault()
      choose(cursor, false)
    }
  }

  return (
    <div className="table">
      <div className="table-inner">
        <Bowl color={-1} prisoners={game.captures.white} />
        <div className="board">
          <canvas
            ref={canvas}
            tabIndex={0}
            role="application"
            aria-label={ui.board[lang]}
            className={mode === 'off' && !onStone ? 'idle' : undefined}
            onPointerMove={(e) => e.pointerType === 'mouse' && setHover(locate(e))}
            onPointerLeave={() => setHover(null)}
            onPointerDown={() => setCursor(null)}
            onPointerUp={(e) => {
              if (e.button !== 0) return
              const idx = locate(e)
              if (idx !== null) choose(idx, confirmTap)
            }}
            onKeyDown={onKeyDown}
            onBlur={() => setCursor(null)}
          />
          {callout && side > 0 && <CalloutTip key={callout.idx} {...callout} at={renderer.current!.pointCss(callout.idx)} side={side} />}
          {preview !== null && <p className="board-note">{ui.confirmSpot[lang]}</p>}
        </div>
        <Bowl color={1} prisoners={game.captures.black} />
      </div>
    </div>
  )
}

function CalloutTip({ text, at, side }: Callout & { at: { x: number; y: number; cell: number }; side: number }) {
  const { lang } = useSettings()
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => setWidth(ref.current!.offsetWidth), [lang, text])
  const left = Math.max(4, Math.min(side - width - 4, at.x - width / 2))
  const below = at.y < at.cell * 1.7
  return (
    <div
      ref={ref}
      className={below ? 'callout below' : 'callout'}
      role="alert"
      style={{ left, top: below ? at.y + at.cell * 0.55 : at.y - at.cell * 0.55, ['--tail' as string]: `${at.x - left}px` }}
    >
      {text[lang]}
    </div>
  )
}
