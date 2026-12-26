import { ui } from '../i18n'
import { updateSettings, useSettings } from '../state/settings'
import { LibertyIcon, MenuIcon, SoundIcon } from './Icons'

export function TopBar({ liberties, onMenu }: { liberties: boolean; onMenu: () => void }) {
  const { lang, sound } = useSettings()
  return (
    <header className="topbar">
      <button className="tool menu" onClick={onMenu} aria-haspopup="dialog">
        <MenuIcon />
        <span>{ui.chapters[lang]}</span>
      </button>
      <p className="logo">
        <b lang="zh">弈步</b>
        <span>GoStep</span>
      </p>
      <div className="tools">
        <div className="lang" role="group" aria-label={ui.language[lang]}>
          <button aria-pressed={lang === 'en'} onClick={() => updateSettings({ lang: 'en' })} lang="en">
            EN
          </button>
          <button aria-pressed={lang === 'zh'} onClick={() => updateSettings({ lang: 'zh' })} lang="zh">
            中文
          </button>
        </div>
        <button className="tool" aria-pressed={liberties} aria-label={ui.liberties[lang]} title={ui.liberties[lang]} onClick={() => updateSettings({ liberties: !liberties })}>
          <LibertyIcon />
        </button>
        <button className="tool" aria-pressed={sound} aria-label={ui.sound[lang]} title={ui.sound[lang]} onClick={() => updateSettings({ sound: !sound })}>
          <SoundIcon on={sound} />
        </button>
      </div>
    </header>
  )
}
