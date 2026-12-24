// Optional, slower coverage sweep. Use a local production preview, never an existing browser profile.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { units } from '../src/data/os/units.mjs'
import { fieldNotes } from '../src/data/os/fieldNotes.mjs'
import { practiceLinks } from '../src/data/os/practiceLinks.mjs'
import { dsaDays } from '../src/data/os/dsa.mjs'
import { sqlDays } from '../src/data/os/sql.mjs'
import { labProblemById } from '../src/lab/mastery.mjs'
import { incidents } from '../src/data/incidents.mjs'
import { cases } from '../src/data/cases.mjs'
import { PERSONAS, FORMATS, pickQuestions, questionById } from '../src/data/simulator.mjs'

const base = new URL(process.env.APP_URL || 'http://localhost:4173')
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname), 'Use a loopback preview.')
const browser = await chromium.launch({ channel: 'msedge' })
const errors = []
const check = (ok, issue) => { if (!ok) errors.push(issue) }
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' })
const start = async (width, height) => {
  const context = await browser.newContext({
    viewport: { width, height }, timezoneId: 'Asia/Kolkata', reducedMotion: 'reduce',
    isMobile: width < 768, hasTouch: width < 768, serviceWorkers: 'block',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12_000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (line) => { if (line.type() === 'error') errors.push(line.text()) })
  page.on('response', (response) => check(response.status() < 400, `${response.status()} ${new URL(response.url()).pathname}`))
  page.on('requestfailed', (request) => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`${request.failure()?.errorText} ${new URL(request.url()).pathname}`)
  })
  await page.goto(base.href)
  await page.waitForSelector('#mission-title')
  return page
}
const route = async (page, hash, selector) => {
  await page.goto(`${base.href}#${hash}`)
  await page.locator(selector).first().waitFor()
}

async function timings(width) {
  const samples = []
  for (let i = 0; i < 3; i++) {
    const page = await start(width, 844)
    const home = await page.evaluate(() => performance.now())
    const time = async (action) => {
      const t = performance.now()
      await action()
      return Math.round(performance.now() - t)
    }
    const studio = await time(() => route(page, 'practice/sql-f01', '.lab-editor'))
    const engineRequests = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\.(wasm|data)$|\/vendor\/pyodide/.test(r.name)).length)
    check(!engineRequests, 'Runtime fetched before execution')
    const edit = await time(() => page.getByLabel('Your SQL').fill('select count(*) from payments'))
    const run = async (action, selector) => time(async () => {
      await button(page, action).click()
      await page.locator(selector).first().waitFor({ timeout: 120_000 })
    })
    const sql = await run('Run on sample', '.lab-results .data-table')
    await route(page, 'practice/py-f01', '[aria-label="Your Python code"]')
    await page.getByLabel('Your Python code').fill('print(sum(range(100000)))')
    const python = await run('Run code', '.stdout')
    assert.equal(await page.locator('.stdout').textContent(), '4999950000\n')
    samples.push([Math.round(home), studio, edit, sql, python])
    await page.context().close()
  }
  console.log(width, 'ms [home, studio, fill, first SQL sample, first Python run]', JSON.stringify(samples))
}

function layout() {
  const root = document.querySelector('dialog[open]') || document.documentElement
  const small = []
  const unnamed = []
  const contrast = []
  const luminance = (rgb) => rgb.map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0)
  const rgb = (value) => value.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1).map(Number)
  for (const el of root.querySelectorAll('button, summary, select, input, textarea, a[href]')) {
    if (!el.checkVisibility() || el.disabled || el.classList.contains('sr-only')) continue
    const label = el.labels?.[0]
    const name = el.getAttribute('aria-label') || label?.textContent || el.textContent || el.title
    if (!name?.trim() && !el.getAttribute('aria-labelledby')) unnamed.push(el.outerHTML.slice(0, 64))
    const hit = el.matches('input[type=checkbox],input[type=radio]') && label ? label : el
    const rect = hit.getBoundingClientRect()
    if (rect.width < 44 || rect.height < 44) small.push(`${name?.trim().slice(0, 26)}:${rect.width}x${rect.height}`)
  }
  for (const el of root.querySelectorAll('p,button,h1,h2,h3,small,label,summary')) {
    if (!el.checkVisibility() || el.disabled || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
    const style = getComputedStyle(el)
    const fg = rgb(style.color)
    if (!fg) continue
    let bg
    for (let ancestor = el; ancestor; ancestor = ancestor.parentElement) {
      const parent = getComputedStyle(ancestor)
      if (parent.backgroundImage !== 'none' || parent.opacity !== '1') break
      if (parent.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        bg = rgb(parent.backgroundColor)
        break
      }
    }
    if (!bg) continue
    const ratio = (luminance(fg) + 0.05) / (luminance(bg) + 0.05)
    const large = parseFloat(style.fontSize) >= (Number(style.fontWeight) >= 700 ? 18.67 : 24)
    if (Math.max(ratio, 1 / ratio) < (large ? 3 : 4.5)) contrast.push(el.textContent.trim().slice(0, 38))
  }
  const r = root.getBoundingClientRect()
  const clipped = root.tagName === 'DIALOG' && (r.top < -1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1)
  return { overflow: root.scrollWidth > root.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1, clipped, small, unnamed, contrast }
}

async function viewports() {
  const routes = [
    ['home', '#mission-title'], ['skills/python', '.skill-head'], ['learn/py-01', '#step-title'],
    ['practice', '.library-filters'], ['practice/sql-i08', '.lab-editor'], ['practice/py-f01', '[aria-label="Your Python code"]'],
    ['build', '.project-panel'], ['interview', '.ready-tile'], ['interview/simulator', '.persona-grid'],
    ['interview/incidents', '[aria-label="Search incidents"]'], ['interview/cases', '[aria-label="Search cases"]'],
    ['progress', '.activity-map'], ['path', '.day-row'], ['notes', '#main h1'], ['career', '[aria-label="Search companies"]'],
    ['squad', '#main h1'], ['revise', '.revision'],
  ]
  const small = new Set()
  const contrast = new Set()
  let count = 0
  for (const [width, height] of [[320, 568], [360, 740], [390, 844], [430, 932], [768, 1024], [1024, 768], [1366, 768], [1440, 900], [1920, 1080], [844, 390], [683, 320]]) {
    const page = await start(width, height)
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      const measure = async (name) => {
        await page.evaluate(() => document.fonts.ready.then(() => new Promise(requestAnimationFrame)))
        const result = await page.evaluate(layout)
        const label = `${width} ${colorScheme} ${name}`
        check(!result.clipped && !result.overflow, `Clipped or overflow: ${label}`)
        check(!result.unnamed.length, `Unnamed: ${label} ${result.unnamed.join(' ')}`)
        if (width <= 430) for (const item of result.small) small.add(item)
        for (const item of result.contrast) contrast.add(item)
        count++
      }
      for (const [hash, selector] of routes) {
        await route(page, hash, selector)
        if (hash === 'notes' || hash === 'squad') await page.locator('main h1').filter({ hasText: new RegExp(hash, 'i') }).waitFor()
        await measure(hash)
      }
      await button(page, 'Settings and backup').click()
      await measure('Settings')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Control+k')
      await page.getByRole('dialog', { name: 'Search' }).waitFor()
      await measure('Search')
      await page.keyboard.press('Escape')
    }
    await page.context().close()
  }
  console.log('Layout states:', count, 'small mobile target shapes:', small.size, [...small].slice(0, 25))
  console.log('Opaque text contrast samples below threshold:', contrast.size, [...contrast].slice(0, 12))
  check(!small.size, 'Small mobile controls found')
  check(!contrast.size, 'Low contrast found on the sampled opaque backgrounds')
}

async function content() {
  const page = await start(1024, 768)
  for (const unit of units) {
    await page.goto(`${base.href}#learn/${unit.id}`)
    await page.getByRole('heading', { level: 1, name: unit.subtopic, exact: true }).waitFor()
    const field = fieldNotes[unit.id]
    await page.getByText(field.predict, { exact: true }).waitFor()
    await button(page, /^Next: Understand/).click()
    await button(page, 'Compare my reasoning').click()
    await page.locator('.prediction-card [role=status]').filter({ hasText: field.decision }).waitFor()
    const step = page.locator('.stepper')
    await button(step, /Hands-on practice/).click()
    await page.getByText(field.change, { exact: true }).waitFor()
    await button(step, /Knowledge check/).click()
    await page.locator('.question-list').filter({ hasText: unit.check }).waitFor()
  }
  console.log('Lesson checks:', units.length)
  let linked = 0
  for (const unit of units.filter((item) => item.skill === 'python')) {
    const problems = Object.values(labProblemById).filter((p) => p.unit === unit.id)
    for (const problem of problems) {
      await page.goto(`${base.href}#learn/${unit.id}`)
      await page.getByRole('heading', { level: 1, name: unit.subtopic, exact: true }).waitFor()
      await button(page.locator('.stepper'), /Hands-on practice/).click()
      await button(page, problem.title).click()
      await page.getByRole('heading', { level: 1, name: problem.title, exact: true }).waitFor()
      assert.equal(new URL(page.url()).hash, `#practice/${problem.id}`)
      linked++
    }
  }
  assert.equal(linked, Object.values(labProblemById).filter((p) => p.skill === 'python').length)
  console.log('Python lesson to practice transitions:', linked)
  for (const day of [...sqlDays, ...dsaDays].filter((d) => practiceLinks[d.id])) {
    const problem = labProblemById[practiceLinks[day.id]]
    await route(page, `skills/${day.skill}`, '.skill-head')
    await page.locator('.item-title').getByText(day.topic, { exact: true }).click()
    await button(page, `Try: ${problem.title}`).click()
    await page.getByRole('heading', { name: problem.title, exact: true }).waitFor()
    assert.equal(new URL(page.url()).hash, `#practice/${problem.id}`)
  }
  console.log('External topic to practice transitions:', Object.keys(practiceLinks).length)
  for (const item of cases) {
    await page.goto(`${base.href}#interview/cases:${item.id}`)
    await page.getByRole('heading', { name: item.title, exact: true }).waitFor()
    assert.equal(await button(page, 'Reveal worked solution').isDisabled(), true)
    await page.getByLabel(/Your response/).fill(`Define the grain first. Check recovery for: ${item.failure}`)
    await button(page, 'Reveal worked solution').click()
    await page.getByText(item.reasoning, { exact: true }).waitFor()
  }
  console.log('Case comparisons:', cases.length)
  for (const item of incidents) {
    await page.goto(`${base.href}#interview/incidents:${item.id}`)
    await page.getByRole('heading', { name: item.title, exact: true }).waitFor()
    for (const clue of item.clues) {
      const reveal = button(page, /first clue|Next clue/)
      assert.equal(await reveal.isDisabled(), true)
      await page.locator('#incident-note').fill(`Check whether the upstream inputs changed. Compare ${clue.title} against a good run.`)
      await reveal.click()
      await page.locator('.investigation').filter({ hasText: clue.title }).waitFor()
    }
    await page.getByLabel(item.options.find((o) => o.correct).text, { exact: true }).check()
    await page.locator('#incident-fix').fill(`Pause publication, repair and verify against control totals. ${item.prevention[0]}`)
    await button(page, 'Close the incident and compare').click()
    await page.locator('.debrief').filter({ hasText: item.rootCause }).waitFor()
  }
  await page.reload()
  await page.locator('.debrief').waitFor()
  console.log('Incidents closed after every clue:', incidents.length)
  await route(page, 'interview/simulator', '.persona-grid')
  while (await page.locator('.award-dialog').count()) await page.keyboard.press('Escape')
  for (const persona of PERSONAS) for (const format of FORMATS) {
    await page.locator('.persona').filter({ hasText: persona.name }).click()
    await page.getByRole('radio', { name: format.name }).click()
    await button(page, /Start the panel/).click()
    const questions = pickQuestions(persona.id, format.id)
    await page.locator('.ask').filter({ hasText: questionById[questions[0]].prompt }).waitFor()
    assert.match(await page.locator('.panel-run .eyebrow').innerText(), new RegExp(`1 OF ${questions.length}`, 'i'))
    page.once('dialog', (dialog) => dialog.accept())
    await button(page, 'Abandon panel').click()
  }
  console.log('Panel starts and confirmed abandonment:', PERSONAS.length * FORMATS.length)
  await page.context().close()
}

try {
  console.log('Browser', browser.version())
  const only = process.argv[2]
  if (!only || only === 'timings') for (const width of [390, 1366]) await timings(width)
  if (!only || only === 'layout') await viewports()
  if (!only || only === 'content') await content()
  assert.deepEqual(errors, [])
  console.log('No page, console or network errors observed.')
} finally {
  await browser.close()
}
