import { test, expect } from '@playwright/test'
import { sqlProblems } from '../src/data/lab/sqlProblems.mjs'
import { pyProblems } from '../src/data/lab/pyProblems.mjs'

const SQL = sqlProblems.find((problem) => problem.id === 'sql-f01')
const PY = pyProblems.find((problem) => problem.id === 'py-f01')
const saved = (page) => expect(page.locator('.storage-status')).toContainText('Saved on device')

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-05T12:00:00+05:30'))
})

test('SQL Lab grades on real PostgreSQL under the production CSP, recognises a known mistake and records a pass', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await page.goto('/#practice/sql-f01')
  await saved(page)
  await expect(page.getByRole('heading', { name: SQL.title })).toBeVisible()
  await expect(page.locator('.data-table').first()).toContainText('payment_id')
  await expect(page.getByRole('button', { name: /Reveal the solution without attempting/ })).toBeVisible()
  await expect(page.locator('.debrief')).toHaveCount(0)
  const editor = page.getByRole('textbox', { name: 'Your SQL' })
  await editor.fill("SELECT payment_id, merchant_id, amount FROM payments WHERE status = 'FAILED' AND amount > 5000 ORDER BY amount DESC, payment_id;")
  await page.getByRole('button', { name: /Run on sample/ }).click()
  await expect(page.locator('.lab-work .data-table')).toContainText('15250.50', { timeout: 90_000 })
  await page.getByRole('button', { name: /Submit for grading/ }).click()
  await expect(page.locator('.report')).toContainText('Known mistake: Used > instead of >=', { timeout: 30_000 })
  await expect(page.locator('.debrief')).toHaveCount(0)
  await editor.fill(SQL.solution)
  await page.getByRole('button', { name: /Submit for grading/ }).click()
  await expect(page.locator('.report h3')).toContainText('Passed without help', { timeout: 30_000 })
  await expect(page.locator('.debrief')).toBeVisible()
  await saved(page)
  await page.goto('/#home')
  await expect(page.locator('.block-card.is-done')).toContainText(SQL.title)
  expect(errors.filter((text) => /Content Security Policy|EvalError|unsafe-eval/i.test(text))).toEqual([])
})

test('Python Lab grades on Python 3 under the production CSP and checks complexity', async ({ page }) => {
  test.setTimeout(150_000)
  await page.goto('/#practice/py-f01')
  await saved(page)
  await page.getByRole('textbox', { name: 'Your Python code' }).fill(PY.solution)
  await page.getByLabel('Time complexity').selectOption('O(n)')
  await page.getByLabel('Space complexity').selectOption('O(n)')
  await page.getByRole('button', { name: /Submit for grading/ }).click()
  await expect(page.locator('.report h3')).toContainText('Passed without help', { timeout: 120_000 })
  await expect(page.locator('.report')).toContainText('time matches')
})

test('an infinite loop is stopped and the engine recovers', async ({ page }) => {
  test.setTimeout(150_000)
  await page.goto('/#practice/py-f01')
  await saved(page)
  const editor = page.getByRole('textbox', { name: 'Your Python code' })
  await editor.fill('while True:\n    pass\n')
  await page.getByRole('button', { name: /Run code/ }).click()
  await expect(page.locator('.result-error')).toContainText('Stopped after 15 seconds', { timeout: 140_000 })
  await editor.fill('print("back")\n')
  await page.getByRole('button', { name: /Run code/ }).click()
  await expect(page.locator('.stdout')).toContainText('back', { timeout: 120_000 })
})
