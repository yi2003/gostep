import { useEffect, useState } from 'react'
import { Backdrop } from './components/Backdrop'
import { ChapterDrawer } from './components/ChapterDrawer'
import { GameStage } from './components/GameStage'
import { LessonStage } from './components/LessonStage'
import { SandboxStage } from './components/SandboxStage'
import { TopBar } from './components/TopBar'
import { gameLessons } from './data/lessons'
import { findLesson } from './engine/lessonRunner'
import { firstOpen, useRoute } from './state/route'
import { useSettings } from './state/settings'

export function App() {
  const settings = useSettings()
  const [start] = useState(() => firstOpen(settings.completed))
  const route = useRoute() ?? start
  const [menu, setMenu] = useState(false)
  const lesson = findLesson(route)
  const match = gameLessons.find((g) => g.id === route)
  const libertiesByDefault = lesson ? lesson.chapter <= 3 : !match

  useEffect(() => {
    document.documentElement.lang = settings.lang === 'zh' ? 'zh-Hans' : 'en'
  }, [settings.lang])

  return (
    <>
      <Backdrop />
      <div className="app">
        <TopBar liberties={settings.liberties ?? libertiesByDefault} onMenu={() => setMenu(true)} />
        {lesson ? <LessonStage key={route} lesson={lesson} /> : match ? <GameStage key={route} lesson={match} /> : <SandboxStage />}
      </div>
      <ChapterDrawer open={menu} route={route} onClose={() => setMenu(false)} />
    </>
  )
}
