import { useEffect, useRef } from 'react'
import { chapters, gameLessons, lessons } from '../data/lessons'
import { ui } from '../i18n'
import { go, type Route } from '../state/route'
import { updateSettings, useSettings } from '../state/settings'
import { CloseIcon } from './Icons'
import { Seal } from './Seal'

const entries = [...lessons, ...gameLessons.map((g) => ({ ...g, chapter: 6 }))]

export function ChapterDrawer({ open, route, onClose }: { open: boolean; route: Route; onClose: () => void }) {
  const { lang, completed, seals, atari, confirmTap } = useSettings()
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = ref.current!
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  const visit = (id: Route) => {
    go(id)
    onClose()
  }

  return (
    <dialog ref={ref} className="drawer" aria-label={ui.chapters[lang]} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="drawer-body">
        <header>
          <h2>{ui.chapters[lang]}</h2>
          <button className="tool" onClick={onClose} aria-label={ui.close[lang]}>
            <CloseIcon />
          </button>
        </header>
        <ol className="roadmap">
          {chapters.map((c) => (
            <li key={c.id} className={seals.includes(c.id) ? 'sealed' : undefined}>
              <div className="mark">{seals.includes(c.id) ? <Seal text={c.seal} label={ui.cleared[lang]} /> : <span lang="zh">{c.seal}</span>}</div>
              <div>
                <h3>{c.title[lang]}</h3>
                <p>{c.blurb[lang]}</p>
                <div className="lesson-links">
                  {entries
                    .filter((x) => x.chapter === c.id)
                    .map((x) => (
                      <button key={x.id} aria-current={x.id === route ? 'page' : undefined} onClick={() => visit(x.id)}>
                        <span>{x.id}</span> {x.title[lang]}
                        {completed.includes(x.id) && <i aria-label={ui.cleared[lang]}>✓</i>}
                      </button>
                    ))}
                </div>
              </div>
            </li>
          ))}
        </ol>
        <button className="sandbox-link" aria-current={route === 'sandbox' ? 'page' : undefined} onClick={() => visit('sandbox')}>
          <b>{ui.sandbox[lang]}</b>
          <span>{ui.sandboxNote[lang]}</span>
        </button>
        <fieldset>
          <legend>{ui.settings[lang]}</legend>
          <label>
            <input type="checkbox" checked={atari} onChange={(e) => updateSettings({ atari: e.target.checked })} />
            <span>{ui.atari[lang]}</span>
          </label>
          <label>
            <input type="checkbox" checked={confirmTap} onChange={(e) => updateSettings({ confirmTap: e.target.checked })} />
            <span>
              {ui.confirmTap[lang]}
              <small>{ui.confirmTapNote[lang]}</small>
            </span>
          </label>
        </fieldset>
      </div>
    </dialog>
  )
}
