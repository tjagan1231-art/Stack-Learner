import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { initialState } from '../src/engine.mjs'
import { today } from '../src/os/engine.mjs'
import { describe } from '../src/os/describe.mjs'
import { unitById } from '../src/data/os/units.mjs'
import { projectTasks } from '../src/data/os/projectTasks.mjs'
import { incidents } from '../src/data/incidents.mjs'

const DAY = '2026-11-05'
const plan = today(initialState(), DAY)
const firstTitle = describe(plan.next).title
const learnBlock = plan.blocks.find((block) => block.kind === 'learn')
const learnUnit = unitById[learnBlock.unitId]
const firstTask = projectTasks[0]
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const taskName = new RegExp(escape(firstTask.title))
const saved = (page) => expect(page.locator('.storage-status')).toContainText('Saved on device')
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
const card = (page, text) => page.locator('.block-card').filter({ hasText: text }).first()
async function expand(block) {
  const head = block.locator('.block-head')
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click()
}

// Phones show five destinations plus More; desktops show every destination in the sidebar.
async function navigate(page, name) {
  const nav = page.locator('nav:visible')
  const direct = nav.getByRole('button', { name, exact: true })
  if (await direct.count()) return direct.click()
  await nav.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('dialog', { name: 'More destinations' }).getByRole('button', { name, exact: true }).click()
}
async function exportState(page) {
  await page.getByRole('button', { name: 'Settings and backup' }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON', exact: true }).click()
  const download = await pending
  const state = JSON.parse(await readFile(await download.path(), 'utf8'))
  await page.getByRole('button', { name: 'Close dialog' }).click()
  return state
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${DAY}T12:00:00+05:30`))
  await page.goto('/')
  await expect(page.locator('#mission-title')).toContainText(firstTitle)
  await saved(page)
})

test('home asks for today\'s time and answers what, why, how long, resource, problem, mastery and readiness', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'How much time do you realistically have today?' })).toBeVisible()
  const terms = await page.locator('.mission dt').allTextContents()
  expect(terms).toEqual(['Why it matters', 'How long', 'Resource', 'Problem', 'Mastered when', 'Interview ready'])
  await expect(page.locator('.mission dd').nth(1)).toHaveText(`${plan.next.minutes} minutes`)
  await expect(page.locator('.mission dd').nth(2)).toContainText('Built in')
  await expect(page.locator('.block-card')).toHaveCount(plan.blocks.length)
  await expect(page.locator('body')).not.toContainText(/31 Jan|88 days|days to/i)
})

test('choosing 30 minutes rebuilds the plan to fit, and the choice can be changed', async ({ page }) => {
  await page.locator('.time-options').getByRole('button', { name: '30m', exact: true }).click()
  await expect(page.getByText('The plan below fits it.')).toBeVisible()
  const minutes = await page.locator('.block-card .block-title small').allTextContents()
  const total = minutes.reduce((sum, text) => sum + Number(text.match(/(\d+) min/)[1]), 0)
  expect(total).toBeLessThanOrEqual(30)
  await page.getByRole('button', { name: 'Change', exact: true }).click()
  await page.locator('.time-options').getByRole('button', { name: '2h', exact: true }).click()
  await expect(page.locator('.block-card')).toHaveCount(plan.blocks.length)
  const state = await exportState(page)
  expect(state.os.daily[DAY]).toBe(120)
})

test('ticking a learn block persists, earns XP and survives a reload', async ({ page }) => {
  const block = card(page, learnUnit.subtopic)
  const order = await page.locator('.block-card .block-title strong').allTextContents()
  await expand(block)
  await block.getByRole('checkbox', { name: /Read and watched/ }).check()
  await block.getByRole('checkbox', { name: /Code and mini project done/ }).click()
  await expect(block).toHaveClass(/is-done/)
  await expect(page.locator('.block-card .block-title strong')).toHaveText(order)
  await expand(block)
  await block.getByRole('checkbox', { name: /Mastery check passed/ }).check()
  await expect(page.locator('.status-row')).toContainText('1-day streak')
  await expect(page.locator('.status-row')).toContainText('60 XP')
  await saved(page)
  await page.reload()
  await expect(card(page, learnUnit.subtopic)).toHaveClass(/is-done/)
  const state = await exportState(page)
  expect(state.os.events.map((event) => event.k).sort()).toEqual(['check', 'learn', 'practice'].map((part) => `u:${learnUnit.id}:${part}`))
  expect(state.os.events.every((event) => event.d === DAY)).toBe(true)
})

test('focus mode shows one block with a timer', async ({ page }) => {
  await page.getByRole('button', { name: 'Focus mode' }).click()
  const focus = page.getByRole('dialog', { name: 'Focus mode' })
  await expect(focus.getByRole('timer')).toHaveText(`${String(plan.next.minutes).padStart(2, '0')}:00`)
  await expect(focus.locator('.block-card')).toHaveCount(1)
  await expect(focus).toContainText(`Block 1 of ${plan.blocks.length}`)
  expect(await page.evaluate(() => Boolean(document.elementFromPoint(innerWidth / 2, innerHeight - 10)?.closest('.focus-mode')))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(focus).toHaveCount(0)
})

test('path shows a rolling 14-day forecast with no end date', async ({ page }) => {
  await navigate(page, 'Path')
  await expect(page.locator('.day-row')).toHaveCount(14)
  await expect(page.getByRole('tab', { name: /Baseline/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Time by skill' })).toBeVisible()
  await page.locator('.day-row.is-today .day-head').click()
  await expect(page.locator('.day-row.is-today .block-card')).toHaveCount(plan.blocks.length)
})

test('skills tabs route by hash and list items with tier and score', async ({ page }) => {
  await navigate(page, 'Skills')
  await page.getByRole('tab', { name: /^Spark \d+%$/ }).click()
  await expect(page).toHaveURL(/#skills\/spark$/)
  await expect(page.locator('.skill-head h2')).toContainText('Spark')
  await expect(page.locator('.item-list .item').first()).toBeVisible()
  await page.reload()
  await expect(page.locator('.skill-head h2')).toContainText('Spark')
})

test('build tasks keep steps and proof of completion', async ({ page }) => {
  await navigate(page, 'Build')
  await page.getByRole('button', { name: taskName }).click()
  await page.getByRole('checkbox', { name: /Task done/ }).check()
  await page.getByLabel(/Proof of completion/).fill('https://github.com/example/commit/abc123')
  await saved(page)
  await page.reload()
  await page.getByRole('button', { name: taskName }).click()
  await expect(page.getByLabel(/Proof of completion/)).toHaveValue('https://github.com/example/commit/abc123')
  const state = await exportState(page)
  expect(state.os.proofs[firstTask.id]).toBe('https://github.com/example/commit/abc123')
})

test('interview mode narrows the path to must-know items', async ({ page }) => {
  await navigate(page, 'Interview')
  await page.getByRole('checkbox', { name: /Interview mode/ }).check()
  await expect(page.getByText('Interview mode on')).toBeVisible()
  await navigate(page, 'Path')
  await expect(page.getByText('Interview mode is on: only Must-know topics and problems are scheduled.')).toBeVisible()
})

test('readiness dashboard labels evidence and never shows a prediction', async ({ page }) => {
  await navigate(page, 'Interview')
  await expect(page.getByRole('heading', { name: /Overall technical readiness/ })).toBeVisible()
  await expect(page.getByText(/not predictions of any interview or hiring outcome/)).toBeVisible()
  await expect(page.locator('.ready-tile').filter({ hasText: 'System design' })).toContainText('No evidence')
})

test('recall requires an attempt and records the rating', async ({ page }) => {
  await navigate(page, 'Interview')
  await page.getByRole('tab', { name: 'Recall', exact: true }).click()
  await page.getByRole('button', { name: 'Begin recall' }).click()
  const reveal = page.getByRole('button', { name: 'I tried · reveal answer' })
  await expect(reveal).toBeDisabled()
  await page.getByRole('button', { name: 'Yes', exact: true }).click()
  await page.getByLabel('Your first answer').fill('I think a list lookup is constant time.')
  await reveal.click()
  await expect(page.getByRole('heading', { name: 'Go deeper' })).toBeVisible()
  await page.getByRole('button', { name: /Again Missed the idea/ }).click()
  const state = await exportState(page)
  expect(state.reviews['py-01'].due).toBe('2026-11-06')
  expect(state.reviews['py-01'].rating).toBe('Again')
})

test('self-mock hides model answers until submission and feeds readiness', async ({ page }) => {
  await navigate(page, 'Interview')
  await page.getByRole('tab', { name: 'Drills and self-mocks' }).click()
  await page.getByRole('tab', { name: 'Mock interview' }).click()
  await page.getByRole('button', { name: 'Start timed mock' }).click()
  await expect(page.locator('.model-answer')).toHaveCount(0)
  for (const answer of await page.getByRole('textbox', { name: 'Your answer', exact: true }).all())
    await answer.fill('Test attempt: state the assumption, inspect evidence, repair and reconcile.')
  await page.getByRole('button', { name: 'Finish attempt & reveal' }).click()
  await expect(page.locator('.model-answer')).toHaveCount(4)
  await page.getByLabel('One weak area to revisit').fill('Revisit transaction boundaries.')
  await page.getByRole('button', { name: 'Save mock result' }).click()
  await expect(page.getByText('2.0 / 4 · self-assessed')).toBeVisible()
  await page.getByRole('tab', { name: 'Priorities' }).click()
  await expect(page.getByText('1 done · 10 planned')).toBeVisible()
})

test('mock panel asks one question at a time, needs real answers and scores against key points', async ({ page }) => {
  const answer = 'I would start by clarifying the requirement and the volumes, about 50 GB a day, then explain the trade-off I chose because it costs less.'
  await navigate(page, 'Interview')
  await page.getByRole('tab', { name: 'Mock panel' }).click()
  await page.locator('.persona').filter({ hasText: 'Engineering Manager' }).click()
  await page.getByRole('radio', { name: 'Short drill' }).click()
  await page.getByRole('button', { name: /Start the panel/ }).click()
  const box = page.getByRole('textbox', { name: 'Your answer' })
  await box.fill('Too short.')
  await expect(page.getByRole('button', { name: /^Answer/ })).toBeDisabled()
  for (let turn = 0; turn < 12 && (await box.count()); turn += 1) {
    await box.fill(answer)
    await page.getByRole('button', { name: /^Answer/ }).click()
  }
  await expect(page.getByRole('heading', { name: 'Which key points did you actually cover?' })).toBeVisible()
  await page.locator('.assess-item').first().getByRole('checkbox').first().check()
  await page.getByRole('button', { name: 'Score the panel' }).click()
  await expect(page.locator('.report-card h2')).toContainText('/4')
  await expect(page.locator('.report-card')).toContainText('self-assessed')
  const state = await exportState(page)
  expect(state.sim.sessions).toHaveLength(1)
  expect(state.mocks).toHaveLength(1)
})

test('incident lab needs a hypothesis before each clue and a root-cause call before the answer', async ({ page }) => {
  const incident = incidents[0]
  await navigate(page, 'Interview')
  await page.getByRole('tab', { name: 'Incident labs' }).click()
  await page.getByRole('button', { name: new RegExp(escape(incident.title)) }).click()
  const reveal = page.getByRole('button', { name: /see the first clue/ })
  await expect(reveal).toBeDisabled()
  await expect(page.getByText(incident.rootCause)).toHaveCount(0)
  await page.getByRole('textbox').fill('A retry may have appended the same rows twice.')
  await reveal.click()
  await expect(page.locator('.investigation')).toContainText(incident.clues[0].title)
  const correct = incident.options.find((option) => option.correct)
  await page.getByRole('radio', { name: correct.text }).check()
  await page.getByRole('textbox').last().fill('Delete and reload the partition, then make the load an idempotent partition overwrite with a uniqueness gate.')
  await page.getByRole('button', { name: 'Close the incident and compare' }).click()
  await expect(page.getByText(incident.rootCause)).toBeVisible()
})

test('career directory shows sourced facts only and application mode needs a manual switch', async ({ page }) => {
  await navigate(page, 'Career')
  await page.getByLabel('Search companies').fill('Visa')
  await page.getByRole('button', { name: /^C\s*Visa/ }).click()
  await expect(page.locator('.three-signals')).toContainText('Compensation suitability')
  await expect(page.locator('.three-signals')).toContainText('Unknown')
  await expect(page.getByText(/None of them is a probability of being selected/)).toBeVisible()
  await page.getByRole('tab', { name: 'Applications' }).click()
  await expect(page.getByText(/Application tracking is off/)).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'I am ready to apply' }).click()
  await expect(page.getByText('Mode: Application ready')).toBeVisible()
  await expect(page.getByText(/Analytics use only the applications you recorded/)).toBeVisible()
})

test('malformed backup is rejected and a valid round-trip keeps study events', async ({ page }) => {
  const original = await exportState(page)
  await page.getByRole('button', { name: 'Settings and backup' }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":1}') })
  await expect(page.getByRole('alert')).toContainText('Import rejected')
  const restored = { ...original, os: { ...original.os, events: [{ k: `u:${learnUnit.id}:learn`, d: DAY }] } }
  await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(restored)) })
  await page.getByRole('button', { name: 'Export current & import' }).click()
  await saved(page)
  await page.reload()
  const block = card(page, learnUnit.subtopic)
  await expand(block)
  await expect(block.getByRole('checkbox', { name: /Read and watched/ })).toBeChecked()
  expect((await exportState(page)).os.events).toEqual(restored.os.events)
})

test('production app reloads offline with the plan and assets', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('#mission-title')).toContainText(firstTitle)
  await navigate(page, 'Path')
  await expect(page.locator('.day-row')).toHaveCount(14)
  expect(await page.locator('.brand img').evaluate((image) => image.complete && image.naturalWidth === 192)).toBe(true)
  await context.setOffline(false)
})

test('responsive screenshots and no document overflow in all main views', async ({ page }, testInfo) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.screenshot({ path: `artifacts/${testInfo.project.name}-today.png`, fullPage: true })
  if (testInfo.project.name === 'mobile') {
    const title = await page.locator('#mission-title').boundingBox()
    const nav = await page.locator('.bottom-nav').boundingBox()
    expect(await page.locator('.bottom-nav').evaluate((element) => getComputedStyle(element).position)).toBe('fixed')
    expect(title.y + title.height).toBeLessThanOrEqual(nav.y)
    const targets = await page.locator('.time-options button').evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height))
    expect(targets.length).toBeGreaterThan(0)
    expect(targets.every((height) => height >= 44)).toBe(true)
  }
  for (const name of ['Practice', 'Path', 'Skills', 'Build', 'Interview', 'Career', 'Squad']) {
    await navigate(page, name)
    expect(await noOverflow(page), name).toBe(true)
    await page.screenshot({ path: `artifacts/${testInfo.project.name}-${name.toLowerCase()}.png`, fullPage: true })
  }
  await page.goto('/#practice/sql-i08')
  expect(await noOverflow(page), 'SQL workspace').toBe(true)
  await page.screenshot({ path: `artifacts/${testInfo.project.name}-sql-workspace.png`, fullPage: true })
  await page.setViewportSize({ width: 320, height: 740 })
  await navigate(page, 'Today')
  expect(await noOverflow(page)).toBe(true)
  if (testInfo.project.name === 'mobile') {
    const nav = page.locator('.bottom-nav')
    const bounds = await nav.boundingBox()
    expect(bounds).not.toBeNull()
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(740)
    expect(await nav.locator('button').evaluateAll((buttons) => buttons.every((button) => button.getBoundingClientRect().height >= 44))).toBe(true)
  }
  await page.screenshot({ path: `artifacts/${testInfo.project.name}-320.png`, fullPage: true })
  expect(errors).toEqual([])
})
