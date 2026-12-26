/**
 * Plays the built game in headless Chrome with software rendering.
 * Never opens a visible window and never touches the GPU.
 */
import { mkdirSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { preview } from 'vite'
import { gameLessons, lessons } from '../src/data/lessons'
import { attempt, resolvePoint, startStep, type Marks } from '../src/engine/lessonRunner'
import type { GameState } from '../src/engine/goEngine'
import { boardGeometry } from '../src/render/textures'

const SHOTS = 'shots'
mkdirSync(SHOTS, { recursive: true })
delete process.env.GALLIUM_DRIVER
delete process.env.MESA_LOADER_DRIVER_OVERRIDE

const cache = join(homedir(), '.cache/ms-playwright')
const shell = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().at(-1)
if (!shell) throw new Error('No headless Chrome found')

const server = await preview({ preview: { port: 4319 }, logLevel: 'error' })
const base = server.resolvedUrls!.local[0]
const browser = await chromium.launch({
  headless: true,
  executablePath: join(cache, shell, 'chrome-headless-shell-linux64/chrome-headless-shell'),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
})

const problems: string[] = []
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`)
  if (!ok) problems.push(what)
}

async function open(width: number, height: number, route: string, saved: object = {}, touch = false): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch })
  await context.addInitScript((s) => {
    if (!localStorage.getItem('gostep:v1')) localStorage.setItem('gostep:v1', s)
  }, JSON.stringify({ lang: 'zh', ...saved }))
  // Records how long the AI worker takes to answer each request.
  await context.addInitScript(() => {
    const log: number[] = ((window as unknown as { aiMs: number[] }).aiMs = [])
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (this: Worker, message: { id: number; type: string }) {
      const sent = performance.now()
      const heard = (e: MessageEvent) => {
        if (e.data.id !== message.id) return
        if (message.type === 'move') log.push(performance.now() - sent)
        this.removeEventListener('message', heard)
      }
      this.addEventListener('message', heard)
      post.call(this, message)
    }
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`))
  await page.goto(`${base}#/${route}`)
  await page.waitForSelector('.board canvas')
  return page
}

async function pointAt(page: Page, idx: number, size: number) {
  const box = (await page.locator('.board canvas').boundingBox())!
  const { origin, cell } = boardGeometry(box.width, size)
  return { x: box.x + origin + cell * (idx % size), y: box.y + origin + cell * Math.floor(idx / size) }
}
async function tap(page: Page, idx: number, size: number, touch = false) {
  const p = await pointAt(page, idx, size)
  await (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y))
}
const phase = (page: Page, value: string, timeout = 30000) => page.waitForSelector(`.stage[data-phase="${value}"]`, { timeout })
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` })

const fits = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = []
    const root = document.documentElement
    if (root.scrollWidth > innerWidth) out.push('horizontal overflow')
    for (const el of document.querySelectorAll('.topbar button, .board, .card, .bowl, .card button, .words p, .card h1')) {
      const r = el.getBoundingClientRect()
      if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) {
        out.push(`${el.className || el.tagName} "${(el.textContent ?? '').slice(0, 16)}" ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`)
      }
    }
    return out
  })

/** Solves a lesson with real clicks, checking it clears. */
async function solve(page: Page, id: string, touch = false, each?: (step: number) => Promise<void>) {
  const lesson = lessons.find((x) => x.id === id)!
  let previous: { game: GameState; marks: Marks } | undefined
  for (const [i, step] of lesson.steps.entries()) {
    await page.waitForSelector(`.stage[data-step="${i}"][data-phase="play"]`, { timeout: 30000 })
    let { game, marks } = startStep(lesson, i, previous)
    await each?.(i)
    for (const ref of step.solution) {
      await phase(page, 'play')
      if (ref === 'pass') {
        await page.getByRole('button', { name: '停一手' }).click()
        game = (attempt(step, game, marks, { type: 'pass' }) as { game: GameState }).game
        continue
      }
      const idx = resolvePoint(ref, marks, lesson.size)
      const o = attempt(step, game, marks, { type: 'point', idx })
      if (o.type === 'correct') game = o.game
      await tap(page, idx, lesson.size, touch)
    }
    previous = { game, marks }
    if (lesson.steps[i + 1]?.setup) {
      await phase(page, 'solved')
      await page.getByRole('button', { name: '继续', exact: true }).click()
    }
  }
  await phase(page, 'clear')
}

/** Overlaps that clipping alone does not reveal: seal over text, bowls touching, board off-centre. */
const crowded = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = []
    const textBox = (el: Element) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return range.getBoundingClientRect()
    }
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    const seal = document.createElement('div')
    seal.className = 'card-seal'
    seal.style.aspectRatio = '1'
    document.querySelector('.card')!.append(seal)
    const stamp = seal.getBoundingClientRect()
    seal.remove()
    // Only lessons (the stages with a step) are ever stamped.
    const stamped = document.querySelector('.stage[data-step]') ? document.querySelectorAll('.card h1, .words > *') : []
    for (const el of stamped) if (hit(stamp, textBox(el))) out.push(`seal covers "${el.textContent}"`)
    const board = document.querySelector('.board')!.getBoundingClientRect()
    const labels = [...document.querySelectorAll('.bowl-label')].map(textBox)
    if (hit(labels[0], labels[1]) || (Math.abs(labels[0].top - labels[1].top) < 4 && labels[1].left - labels[0].right < 8)) out.push('bowl labels touch')
    if (labels.some((l) => hit(l, board))) out.push('a bowl label touches the board')
    if (innerHeight > innerWidth && Math.abs(board.left + board.width / 2 - innerWidth / 2) > 1) out.push('board is off centre')
    return out
  })

try {
  // 1. Every lesson, back to back, using only what a player can click.
  const desk = await open(1100, 720, '1.1')
  await desk.waitForTimeout(400)
  await shot(desk, 'desktop-1.1-start')
  for (const lesson of lessons) {
    await desk.waitForFunction((id) => document.querySelector('.card h1 span')?.textContent === id, lesson.id)
    let ok = true
    try {
      await solve(desk, lesson.id)
    } catch (e) {
      ok = false
      await shot(desk, `failed-${lesson.id}`)
      console.log(String(e).split('\n')[0])
    }
    check(ok, `lesson ${lesson.id} clears through the interface`)
    if (!ok) {
      await desk.evaluate((id) => (location.hash = `/${id}`), lessons[lessons.indexOf(lesson) + 1]?.id ?? '6.1')
      continue
    }
    if (['1.1', '1.2', '3.3', '5.1', '5.3'].includes(lesson.id)) {
      await desk.waitForTimeout(lesson.id.startsWith('5') ? 2600 : 800)
      await shot(desk, `desktop-${lesson.id}-clear`)
    }
    await desk.getByRole('button', { name: '下一课' }).click()
  }
  const saved = await desk.evaluate(() => JSON.parse(localStorage.getItem('gostep:v1')!))
  check(saved.completed.length === lessons.length && saved.seals.join() === '1,2,3,4,5', 'progress and five chapter seals are saved')
  await desk.getByRole('button', { name: '章节' }).click()
  await desk.waitForTimeout(400)
  await shot(desk, 'desktop-drawer')
  await desk.keyboard.press('Escape')
  await desk.reload()
  await desk.waitForSelector('.card')
  check((await desk.evaluate(() => JSON.parse(localStorage.getItem('gostep:v1')!).seals.length)) === 5, 'progress survives a reload')

  // 2. Games against the worker, timed from tap to White's answer.
  for (const level of gameLessons) {
    await desk.evaluate((id) => (location.hash = `/${id}`), level.id)
    await desk.waitForFunction((id) => document.querySelector('.card h1 span')?.textContent === id, level.id)
    await desk.evaluate(() => ((window as unknown as { aiMs: number[] }).aiMs.length = 0))
    for (const idx of [40, 20, 24, 56, 60, 38, 42]) {
      await phase(desk, 'you')
      await tap(desk, idx, 9)
      await desk.waitForTimeout(80)
    }
    await phase(desk, 'you')
    const ms = await desk.evaluate(() => (window as unknown as { aiMs: number[] }).aiMs)
    check(ms.length >= 5 && Math.max(...ms) < 400, `${level.level}: ${ms.length} worker replies, slowest ${Math.round(Math.max(...ms))} ms`)
    if (level.level === 'club') {
      await desk.getByRole('button', { name: '指点一手' }).click()
      await desk.waitForSelector('.hint')
      await shot(desk, 'desktop-game-hint')
      for (let i = 0; i < 6 && !(await desk.$('.score')); i++) {
        await desk.getByRole('button', { name: '停一手' }).click()
        await desk.waitForSelector('.stage[data-phase="you"], .stage[data-phase="over"]')
      }
      console.log('     game ended by passing:', !!(await desk.$('.score')))
    }
  }

  // Every open page keeps the software renderer busy, so each one is closed when finished.
  await desk.context().close()

  // 3. Mistakes, captures and the ko callout, mid-animation.
  const bad = await open(1280, 800, '1.2')
  await phase(bad, 'play')
  const cap = lessons.find((x) => x.id === '1.2')!
  const first = startStep(cap, 0)
  await tap(bad, 0, cap.size)
  await bad.waitForSelector('.wrong')
  await phase(bad, 'play')
  check(true, 'a wrong move is answered and rewound')
  const hintButton = bad.getByRole('button', { name: /提示/ })
  await hintButton.click()
  await hintButton.last().click()
  await bad.waitForTimeout(200)
  await shot(bad, 'desktop-hint-2')
  await tap(bad, resolvePoint(cap.steps[0].solution[0], first.marks, cap.size), cap.size)
  await bad.waitForTimeout(620)
  await shot(bad, 'desktop-smoke')

  const ko = await open(1280, 800, '3.3')
  const koLesson = lessons.find((x) => x.id === '3.3')!
  for (const [i, step] of koLesson.steps.entries()) if (i === 0) console.log('     3.3 goal:', step.goal.type)
  await shot(ko, 'desktop-3.3')
  await ko.context().close()

  // 4. JavaScript cost of a busy frame (software rendering says nothing about a real GPU's fps).
  const cost = await bad.evaluate(async () => {
    const real = window.requestAnimationFrame.bind(window)
    const spent = new Map<number, number>()
    window.requestAnimationFrame = (f) =>
      real((t) => {
        const a = performance.now()
        f(t)
        spent.set(t, (spent.get(t) ?? 0) + performance.now() - a)
      })
    ;[...document.querySelectorAll<HTMLButtonElement>('.actions button')].find((b) => b.textContent === '重来')!.click()
    await new Promise((r) => setTimeout(r, 300))
    return new Promise<number[]>((resolve) => {
      ;(window as unknown as { done: () => void }).done = () => resolve([...spent.values()])
      setTimeout(() => (window as unknown as { done: () => void }).done(), 2500)
    })
  })
  cost.sort((a, b) => a - b)
  if (cost.length) console.log(`     canvas JS per frame: median ${cost[cost.length >> 1].toFixed(2)} ms, worst ${cost.at(-1)!.toFixed(2)} ms over ${cost.length} frames`)

  await bad.context().close()

  // 5. Layout at several sizes, in both languages, with the longest texts.
  for (const [w, h, name, touch] of [
    [375, 667, 'phone', true],
    [390, 844, 'tall-phone', true],
    [667, 375, 'landscape-phone', true],
    [820, 1180, 'tablet', true],
    [1024, 768, 'small-desktop', false],
    [1440, 900, 'desktop', false],
  ] as const) {
    for (const lang of ['zh', 'en'] as const) {
      const bad: string[] = []
      const page = await open(w, h, '1.1', { lang }, touch)
      for (const route of [...lessons.map((x) => x.id), '6.2', 'sandbox']) {
        await page.evaluate((r) => (location.hash = `/${r}`), route)
        await page.waitForTimeout(60)
        for (const f of await fits(page)) bad.push(`${route}: ${f}`)
        for (const f of await crowded(page)) bad.push(`${route}: ${f}`)
        if (route === '6.2' || (route === '2.1' && name !== 'desktop')) await shot(page, `${name}-${lang}-${route}`)
      }
      const dpr = await page.evaluate(() => {
        const c = document.querySelector<HTMLCanvasElement>('.board canvas')!
        return c.width / c.clientWidth
      })
      check(bad.length === 0 && dpr >= 1.99, `${w}×${h} ${lang}: nothing is cut off or overlapping, canvas is ${dpr.toFixed(2)}×`)
      bad.slice(0, 6).forEach((b) => console.log('      ', b))
      await page.context().close()
    }
  }

  // 6. Touch: direct tap, and preview-then-confirm.
  const phone = await open(375, 667, '1.1', {}, true)
  await solve(phone, '1.1', true)
  await phone.waitForTimeout(700)
  await shot(phone, 'phone-clear')
  check((await fits(phone)).length === 0, 'phone: a cleared lesson fits')
  await phone.evaluate(() => (location.hash = '/5.3'))
  await phone.waitForFunction(() => document.querySelector('.card h1 span')?.textContent === '5.3')
  await solve(phone, '5.3', true)
  await phone.waitForTimeout(2800)
  await shot(phone, 'phone-score')
  const over = await fits(phone)
  check(over.length === 0, `phone: the score fits ${over.join(' | ')}`)

  await phone.context().close()

  const careful = await open(375, 667, 'sandbox', { confirmTap: true }, true)
  await tap(careful, 40, 9, true)
  const previewing = await careful.waitForSelector('.board-note', { timeout: 1000 }).then(() => true, () => false)
  await tap(careful, 40, 9, true)
  await careful.waitForTimeout(200)
  check(previewing && !!(await careful.$('.prompt .chip.white')), 'confirm-tap previews first and places on the second tap')

  // 7. Keyboard.
  const keys = await open(1280, 800, 'sandbox')
  await keys.locator('.board canvas').focus()
  for (const k of ['ArrowUp', 'ArrowUp', 'Enter']) await keys.keyboard.press(k)
  check(!!(await keys.waitForSelector('.prompt .chip.white', { timeout: 1000 })), 'the board can be played from the keyboard')
} finally {
  await browser.close()
  await server.close()
}

console.log(problems.length ? `\n${problems.length} problem(s):\n${[...new Set(problems)].join('\n')}` : '\nAll browser checks passed.')
process.exit(problems.length ? 1 : 0)
