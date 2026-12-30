import { expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

export const saved = (page) => expect(page.locator('.storage-status')).toContainText('Saved on device')
export const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' })

// The production build has Supabase configured, so guests are asked to sign in. Specs about other features start
// with that prompt put off (as if "Maybe later" was chosen and the service were unreachable) so it never interrupts.
export const SIGN_IN_PUT_OFF = { completed: [], activeMs: 0, snoozedUntil: 4102444800000, graceUntil: 4102444800000 }
export const putOffSignIn = (target) => target.addInitScript((gate) => localStorage.setItem('stack-signin-prompt', JSON.stringify(gate)), SIGN_IN_PUT_OFF)

export async function navigate(page, name) {
  const nav = page.locator('nav:visible')
  const direct = button(nav, name)
  if (await direct.count()) return direct.click()
  await button(nav, 'More').click()
  await button(page.getByRole('dialog', { name: 'More destinations' }), name).click()
}

export async function exportState(page) {
  await button(page, 'Settings and backup').click()
  const pending = page.waitForEvent('download')
  await button(page, 'Export JSON').click()
  const download = await pending
  const state = JSON.parse(await readFile(await download.path(), 'utf8'))
  await button(page, 'Close dialog').click()
  return state
}

export async function importBackup(page, state) {
  await button(page, 'Settings and backup').click()
  await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)) })
  await button(page, 'Export current & import').click()
  await saved(page)
}
