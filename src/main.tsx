import '@fontsource/ma-shan-zheng/400.css'
import '@fontsource/noto-serif-sc/600.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

/** Seals and the ko marker are drawn on canvas, which needs the glyphs up front. */
const glyphs = document.fonts.load('600 40px "Noto Serif SC"', '劫悟通气连活空弈CLEAR+1')
const patience = new Promise((resolve) => setTimeout(resolve, 1500))

void Promise.race([glyphs.catch(() => undefined), patience]).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
