// Optional accounts end to end against an in-memory Supabase (auth + user_state + delete RPC), with two and three
// browser profiles standing in for separate devices. The live email round trip is replaced by marking the user
// confirmed in the mock and opening the confirmation redirect.
import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { initialState } from '../src/engine.mjs'
import { today } from '../src/os/engine.mjs'
import { unitById } from '../src/data/os/units.mjs'
import { putOffSignIn } from './workspace.mjs'

const DAY = '2026-11-05'
const NEXT_DAY = '2026-11-06'
const SUPABASE = 'https://mock.supabase.co'
const CONFIG = { url: SUPABASE, key: 'sb_publishable_mock_key_for_tests_0001' }
const EMAIL = 'learner@example.com'
const PASSWORD = 'stack2026'

const learnUnit = (day) => unitById[today(initialState(), day).blocks.find((block) => block.kind === 'learn').unitId]
const saved = (page) => expect(page.locator('.storage-status')).toContainText('Saved on device')
const card = (page, text) => page.locator('.block-card').filter({ hasText: text }).first()
const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')

function mockSupabase() {
  const users = new Map()
  const tokens = new Map()
  const rows = new Map()
  const log = []
  let tick = 0
  const stamp = () => new Date(Date.UTC(2026, 10, 5, 6, 30, ++tick)).toISOString()
  const userJson = (user) => ({
    id: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: user.confirmed ? '2026-11-05T06:30:00Z' : null,
    confirmed_at: user.confirmed ? '2026-11-05T06:30:00Z' : null,
    is_anonymous: false,
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    identities: [],
    created_at: '2026-11-05T06:00:00Z',
    updated_at: '2026-11-05T06:00:00Z',
  })
  const session = (user) => {
    const exp = 4102444800
    const access = `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', exp, is_anonymous: false, session_id: `s-${tokens.size}` })}.signature`
    tokens.set(access, user.id)
    return { access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: `refresh-${user.id}-${tokens.size}`, user: userJson(user) }
  }

  async function handle(route) {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const path = url.pathname
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] || '*',
      'access-control-expose-headers': '*',
    }
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const reply = (status, body) =>
      route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json', 'x-supabase-api-version': '2024-01-01' }, body: body === undefined ? '' : JSON.stringify(body) })
    const fail = (status, code, message) => reply(status, { code, error_code: code, msg: message, message })
    const body = request.postData() ? JSON.parse(request.postData()) : {}
    const token = (request.headers().authorization || '').replace(/^Bearer /, '')
    const userId = tokens.get(token)
    log.push(`${method} ${path}${url.search}`)

    if (path === '/auth/v1/signup') {
      if ([...users.values()].some((user) => user.email === body.email)) return reply(200, userJson(users.get(body.email)))
      const user = { id: crypto.randomUUID(), email: body.email, password: body.password, confirmed: false, redirect: url.searchParams.get('redirect_to') }
      users.set(user.email, user)
      return reply(200, userJson(user))
    }
    if (path === '/auth/v1/token') {
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        const user = [...users.values()].find((item) => body.refresh_token?.startsWith(`refresh-${item.id}-`))
        return user ? reply(200, session(user)) : fail(400, 'refresh_token_not_found', 'Invalid Refresh Token')
      }
      const user = users.get(body.email)
      if (!user || user.password !== body.password) return fail(400, 'invalid_credentials', 'Invalid login credentials')
      if (!user.confirmed) return fail(400, 'email_not_confirmed', 'Email not confirmed')
      return reply(200, session(user))
    }
    if (path === '/auth/v1/resend' || path === '/auth/v1/recover' || path === '/auth/v1/otp') return reply(200, {})
    if (path === '/auth/v1/user') {
      const user = [...users.values()].find((item) => item.id === userId)
      return user ? reply(200, userJson(user)) : fail(401, 'bad_jwt', 'invalid JWT')
    }
    if (path === '/auth/v1/logout') {
      tokens.delete(token)
      return route.fulfill({ status: 204, headers: cors })
    }

    if (!userId) return reply(401, { code: '42501', message: 'permission denied for table user_state' })
    if (path === '/rest/v1/user_state') {
      const owner = url.searchParams.get('user_id')?.replace(/^eq\./, '') || body.user_id
      if (owner !== userId) return reply(200, [])
      const row = rows.get(userId)
      if (method === 'GET') return reply(200, row ? [{ state: row.state, version: row.version, updated_at: row.updated_at }] : [])
      if (method === 'POST') {
        if (row) return reply(409, { code: '23505', message: 'duplicate key value violates unique constraint "user_state_pkey"' })
        const next = { state: body.state, version: 1, updated_at: stamp() }
        rows.set(userId, next)
        return reply(201, { version: next.version, updated_at: next.updated_at })
      }
      if (method === 'PATCH') {
        if (!row || String(row.version) !== url.searchParams.get('version')?.replace(/^eq\./, '')) return reply(200, [])
        const next = { state: body.state, version: row.version + 1, updated_at: stamp() }
        rows.set(userId, next)
        return reply(200, [{ version: next.version, updated_at: next.updated_at }])
      }
    }
    if (path === '/rest/v1/rpc/delete_my_account') {
      rows.delete(userId)
      for (const [email, user] of users) if (user.id === userId) users.delete(email)
      return route.fulfill({ status: 204, headers: cors })
    }
    return reply(404, { message: `Mock has no route for ${method} ${path}` })
  }
  return { users, rows, log, handle }
}

async function device(browser, server, testInfo, day = DAY, { signInPrompt = false } = {}) {
  const { baseURL, viewport, timezoneId } = testInfo.project.use
  const context = await browser.newContext({ baseURL, viewport, timezoneId, serviceWorkers: 'block' })
  // Intercept baked-in deployment URLs too; account tests must never contact a live project.
  await context.route('https://*.supabase.co/**', server.handle)
  await context.addInitScript((config) => localStorage.setItem('stack-squad-config', JSON.stringify(config)), CONFIG)
  if (!signInPrompt) await putOffSignIn(context)
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
  await page.clock.setFixedTime(new Date(`${day}T12:00:00+05:30`))
  await page.goto('/')
  await saved(page)
  return { context, page, problems }
}

async function tickLearn(page, day) {
  const unit = learnUnit(day)
  const block = card(page, unit.subtopic)
  const head = block.locator('.block-head')
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click()
  await block.getByRole('checkbox', { name: /Read and watched/ }).check()
  await page.getByRole('dialog', { name: /Achievement Unlocked/i }).getByRole('button', { name: 'Continue Learning' }).click()
  await saved(page)
  return block
}

async function openSync(page) {
  const sync = page.locator('#sync-section')
  if (!(await sync.isVisible())) await page.locator('.account-button').click()
  await expect(sync).toBeVisible()
  return sync
}

async function signIn(page, email = EMAIL) {
  const sync = await openSync(page)
  await sync.getByRole('group', { name: 'Account action' }).getByRole('button', { name: 'Sign in' }).click()
  const form = sync.getByRole('form', { name: 'Sign in' })
  await form.getByLabel('Email').fill(email)
  await form.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await form.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(sync).toContainText(`Signed in as ${email}`)
  return sync
}

async function exportState(page) {
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON', exact: true }).click()
  return JSON.parse(await readFile(await (await pending).path(), 'utf8'))
}

test('a new Squad membership form defaults to watching and separates optional sharing from account sync', async ({ browser }, testInfo) => {
  const server = mockSupabase()
  const { page, context } = await device(browser, server, testInfo)
  try {
    await page.goto('/#squad')
    const watch = page.getByRole('button', { name: 'Watch only' })
    await expect(watch).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Share my progress' }).click()
    await expect(watch).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByText(/Private account sync is separate/)).toBeVisible()
    await watch.click()
    await expect(watch).toHaveAttribute('aria-pressed', 'true')
    expect(server.log).toEqual([])
  } finally {
    await context.close()
  }
})

test('an offline draft cannot be wiped before confirmation, and resumes in another profile after reconnecting', async ({ browser }, testInfo) => {
  const server = mockSupabase()
  const id = crypto.randomUUID()
  server.users.set(EMAIL, { id, email: EMAIL, password: PASSWORD, confirmed: true })
  const a = await device(browser, server, testInfo)
  const b = await device(browser, server, testInfo)
  try {
    await signIn(a.page)
    await expect.poll(() => server.rows.get(id)?.version).toBe(1)
    await a.page.getByRole('button', { name: 'Close dialog' }).click()
    await a.page.goto('/#practice/sql-i01')
    const code = 'SELECT 1 AS pending_work'
    const editor = a.page.getByLabel('Your SQL', { exact: true })
    await expect(editor).toBeVisible()
    await expect(a.page.locator('.account-button')).toHaveAccessibleName(/Synced/)
    await a.context.setOffline(true)
    await editor.fill(code)
    const sync = await openSync(a.page)
    await expect(sync).toContainText('Offline')
    await sync.getByRole('button', { name: 'Sign out', exact: true }).click()
    await sync.getByRole('button', { name: 'Sign out and remove data here' }).click()
    await expect(sync.getByRole('alert')).toContainText('Could not confirm the cloud copy')
    expect(server.rows.get(id).state.lab.drafts['sql-i01']).toBeUndefined()
    await a.context.setOffline(false)
    await expect.poll(() => server.rows.get(id)?.state.lab.drafts['sql-i01'], { timeout: 10000 }).toBe(code)
    await signIn(b.page)
    await expect(b.page.locator('.account-button')).toHaveAccessibleName(/Synced/)
    await b.page.getByRole('button', { name: 'Close dialog' }).click()
    await b.page.getByRole('button', { name: /Resume: Current status per payment/ }).click()
    await expect(b.page.getByLabel('Your SQL', { exact: true })).toHaveValue(code)
  } finally {
    await a.context.close()
    await b.context.close()
  }
})

test('a second learner cannot automatically upload the prior workspace to an empty account', async ({ browser }, testInfo) => {
  const server = mockSupabase()
  const other = 'other@example.com'
  for (const email of [EMAIL, other]) server.users.set(email, { id: crypto.randomUUID(), email, password: PASSWORD, confirmed: true })
  const { page, context } = await device(browser, server, testInfo)
  try {
    await tickLearn(page, DAY)
    const sync = await signIn(page)
    await expect(sync.getByRole('status').first()).toContainText('Synced')
    await sync.getByRole('button', { name: 'Sign out', exact: true }).click()
    await sync.getByRole('button', { name: 'Sign out, keep data here' }).click()
    await expect(sync).toContainText('Signed out.')
    await signIn(page, other)
    const choice = page.getByRole('dialog', { name: 'Different account on this device' })
    await expect(choice).toBeVisible()
    expect(server.rows.has(server.users.get(other).id)).toBe(false)
    await choice.getByRole('button', { name: 'Back up local data and switch' }).click()
    await expect.poll(() => server.rows.get(server.users.get(other).id)?.state.os.events).toEqual([])
    expect(server.rows.get(server.users.get(EMAIL).id).state.os.events).toHaveLength(1)
  } finally {
    await context.close()
  }
})

test('repeated write conflicts never show Synced until a write is confirmed', async ({ browser }, testInfo) => {
  const server = mockSupabase()
  const id = crypto.randomUUID()
  server.users.set(EMAIL, { id, email: EMAIL, password: PASSWORD, confirmed: true })
  const { page, context } = await device(browser, server, testInfo)
  try {
    const sync = await signIn(page)
    await expect.poll(() => server.rows.get(id)?.version).toBe(1)
    const matcher = 'https://*.supabase.co/rest/v1/user_state**'
    await context.route(matcher, (route) => route.request().method() === 'PATCH'
      ? route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: [] })
      : server.handle(route))
    await page.getByLabel('Your name').fill('Ada')
    await expect(sync).toContainText('Changes pending')
    await expect(sync).toContainText('Progress changed during sync', { timeout: 15000 })
    expect(server.rows.get(id).state.settings.name).toBe('')
    await context.unroute(matcher)
    await sync.getByRole('button', { name: 'Sync now' }).click()
    await expect.poll(() => server.rows.get(id).state.settings.name).toBe('Ada')
    await expect(sync).toContainText('Synced')
  } finally {
    await context.close()
  }
})

test('register, confirm, sign in, sync to a second profile, merge a third and delete the account', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Profiles are separate browser contexts; one viewport is enough.')
  test.setTimeout(120_000)
  const server = mockSupabase()

  // Device A studies signed out, exactly as before accounts existed.
  const a = await device(browser, server, testInfo)
  await expect(a.page.locator('.account-button')).toContainText('Sign in')
  await tickLearn(a.page, DAY)
  expect(server.log).toEqual([])

  // Register: rules are shown up front and validated inline.
  await a.page.getByRole('button', { name: /Sign in to sync across devices/ }).click()
  const sync = a.page.locator('#sync-section')
  await expect(sync.getByRole('heading', { name: 'Sync across devices' })).toBeVisible()
  await sync.getByRole('group', { name: 'Account action' }).getByRole('button', { name: 'Register' }).click()
  const register = sync.getByRole('form', { name: 'Create an account' })
  await expect(register.getByRole('list', { name: 'Password rules' })).toContainText('At least 8 characters')
  await register.getByLabel('Email').fill('not-an-email')
  await register.getByLabel('Password', { exact: true }).fill('short')
  await register.getByRole('button', { name: 'Create account' }).click()
  await expect(register.locator('.field-error').first()).toBeVisible()
  await expect(register.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true')
  expect(server.log).toEqual([])
  await register.getByLabel('Email').fill(EMAIL)
  await register.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await register.getByLabel('Confirm password').fill(PASSWORD)
  await register.getByRole('button', { name: 'Create account' }).click()
  await expect(register.getByRole('status')).toContainText(`Check ${EMAIL}`)
  expect(server.users.get(EMAIL).redirect).toBe(new URL('/?auth=confirm', testInfo.project.use.baseURL).href)

  // Signing in before confirming explains why and offers a new email.
  await sync.getByRole('group', { name: 'Account action' }).getByRole('button', { name: 'Sign in' }).click()
  const form = sync.getByRole('form', { name: 'Sign in' })
  await form.getByLabel('Email').fill(EMAIL)
  await form.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await form.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(form.getByRole('alert')).toContainText(/confirm your email/i)
  await expect(form.getByRole('button', { name: 'Send the confirmation email again' })).toBeVisible()

  // The learner opens the confirmation link.
  server.users.get(EMAIL).confirmed = true
  await a.page.goto('/?auth=confirm')
  await expect(a.page.locator('#sync-section')).toContainText('Email confirmed. Sign in with your email and password.')
  expect(new URL(a.page.url()).search).toBe('')
  await signIn(a.page)
  await expect.poll(() => server.rows.get([...server.users.values()][0].id)?.version).toBe(1)
  const uploaded = server.rows.get(server.users.get(EMAIL).id).state
  expect(uploaded.os.events.map((event) => event.k)).toEqual([`u:${learnUnit(DAY).id}:learn`])
  expect(uploaded.active).toBeUndefined()
  expect(uploaded.acknowledgedBadges).toEqual(['first'])
  expect(uploaded.pendingBadges).toBeUndefined()
  await a.page.getByRole('button', { name: 'Close dialog' }).click()
  await expect(a.page.locator('.account-button')).toHaveAttribute('aria-label', new RegExp(`Account ${EMAIL}`))

  // Device B (a second profile) has nothing yet, so signing in brings the progress over.
  const b = await device(browser, server, testInfo)
  await expect(card(b.page, learnUnit(DAY).subtopic)).not.toHaveClass(/is-done/)
  await b.page.getByRole('button', { name: /Sign in to sync across devices/ }).click()
  await signIn(b.page)
  await b.page.getByRole('button', { name: 'Close dialog' }).click()
  const bBlock = card(b.page, learnUnit(DAY).subtopic)
  await bBlock.locator('.block-head').click()
  await expect(bBlock.getByRole('checkbox', { name: /Read and watched/ })).toBeChecked()
  await expect(b.page.locator('.award-dialog')).toHaveCount(0)

  // A change on B is pushed after the debounce, then A pulls it when it becomes visible again.
  await bBlock.getByRole('checkbox', { name: /Code and mini project done/ }).click()
  await expect(bBlock).toHaveClass(/is-done/)
  await expect.poll(() => server.rows.get(server.users.get(EMAIL).id).version, { timeout: 15_000 }).toBe(2)
  expect(server.log.some((line) => line.startsWith('PATCH /rest/v1/user_state') && line.includes('version=eq.1'))).toBe(true)
  await a.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(card(a.page, learnUnit(DAY).subtopic)).toHaveClass(/is-done/)
  await expect(a.page.locator('.award-dialog')).toHaveCount(0)

  // Device C studied on its own the next day: the first meeting asks, and Merge keeps both sides.
  const c = await device(browser, server, testInfo, NEXT_DAY)
  await tickLearn(c.page, NEXT_DAY)
  await c.page.getByRole('button', { name: /Sign in to sync across devices/ }).click()
  await signIn(c.page)
  const dialog = c.page.getByRole('dialog', { name: 'This device and your account both have progress' })
  await expect(dialog).toContainText('This device: 1 study events')
  await expect(dialog).toContainText('Your account: 2 study events')
  await dialog.getByRole('button', { name: /^Merge/ }).click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => server.rows.get(server.users.get(EMAIL).id).version, { timeout: 15_000 }).toBe(3)
  const merged = server.rows.get(server.users.get(EMAIL).id).state.os.events.map((event) => `${event.k}@${event.d}`).sort()
  expect(server.rows.get(server.users.get(EMAIL).id).state.acknowledgedBadges).toEqual(['first'])
  expect(merged).toEqual([`u:${learnUnit(DAY).id}:learn@${DAY}`, `u:${learnUnit(DAY).id}:practice@${DAY}`, `u:${learnUnit(NEXT_DAY).id}:learn@${NEXT_DAY}`].sort())

  // Sign out asks before removing data; keeping it leaves the device untouched.
  const cSync = await openSync(c.page)
  await cSync.getByRole('button', { name: 'Sign out', exact: true }).click()
  await cSync.getByRole('button', { name: 'Sign out, keep data here' }).click()
  await expect(cSync).toContainText('Signed out. Your study data stays on this device.')
  expect((await exportState(c.page)).os.events).toHaveLength(3)

  // Deleting the account removes the cloud copy and the login, never the device data.
  await expect(b.page.locator('.account-button')).toHaveAttribute('aria-label', `Account ${EMAIL}: Synced`)
  const bSync = await openSync(b.page)
  await bSync.getByText('Delete my account and cloud data').click()
  const remove = bSync.getByRole('button', { name: 'Delete account and cloud data' })
  await expect(remove).toBeDisabled()
  await bSync.getByLabel('Confirmation').fill('DELETE')
  await remove.click()
  await expect(bSync).toContainText('Your account and its cloud copy were deleted.')
  expect(server.rows.size).toBe(0)
  expect(server.users.size).toBe(0)
  expect((await exportState(b.page)).os.events.length).toBeGreaterThan(0)

  for (const profile of [a, b, c]) {
    expect(profile.problems.filter((text) => /Content Security Policy|refused to connect/i.test(text))).toEqual([])
    await profile.context.close()
  }
})

test('a guest is invited to sign in after the first completed task and can put it off for a day', async ({ browser }, testInfo) => {
  const server = mockSupabase()
  const { page, context, problems } = await device(browser, server, testInfo, DAY, { signInPrompt: true })
  const prompt = page.getByRole('dialog', { name: 'Great job! Your progress matters.' })
  try {
    await page.waitForTimeout(2_000)
    await expect(prompt).toHaveCount(0)
    await tickLearn(page, DAY)
    await expect(prompt).toBeVisible()
    await expect(prompt).toContainText('Continue across your phone and laptop')
    await expect(prompt.locator('.signin-progress')).toContainText(/You’ve earned \d+ XP/)
    await expect(prompt.getByRole('button', { name: 'Create free account' })).toBeFocused()
    const box = await prompt.boundingBox()
    const viewport = page.viewportSize()
    if (viewport.width <= 600) {
      expect(Math.round(box.width), 'a bottom sheet on phones').toBe(viewport.width)
      expect(Math.round(box.y + box.height)).toBe(viewport.height)
    } else {
      expect(box.width).toBeLessThan(600)
      expect(box.y + box.height).toBeLessThan(viewport.height - 20)
    }
    await prompt.getByRole('button', { name: 'Maybe later' }).click()
    await expect(prompt).toHaveCount(0)
    expect(await page.evaluate(() => document.activeElement !== document.body), 'focus returns to the page, not the document body').toBe(true)
    await page.reload()
    await saved(page)
    await page.waitForTimeout(2_000)
    await expect(prompt).toHaveCount(0)
    expect(server.log, 'showing the prompt never contacts the account service').toEqual([])
    expect(problems).toEqual([])
  } finally {
    await context.close()
  }
})

test('after three completed tasks a guest must sign in, offline use is never blocked, and guest progress is kept', async ({ browser }, testInfo) => {
  const server = mockSupabase()
  const id = crypto.randomUUID()
  server.users.set(EMAIL, { id, email: EMAIL, password: PASSWORD, confirmed: true })
  const { page, context } = await device(browser, server, testInfo, DAY, { signInPrompt: true })
  const unit = learnUnit(DAY)
  try {
    const block = await tickLearn(page, DAY)
    await page.getByRole('dialog', { name: 'Great job! Your progress matters.' }).getByRole('button', { name: 'Maybe later' }).click()
    await block.getByRole('checkbox', { name: /Code and mini project done/ }).check()
    await saved(page)
    await block.getByRole('checkbox', { name: /Mastery check passed/ }).check()
    await saved(page)
    const award = page.getByRole('dialog', { name: /Achievement Unlocked/i })
    if (await award.isVisible()) await award.getByRole('button', { name: 'Continue Learning' }).click()

    const required = page.getByRole('dialog', { name: 'Create a free account to keep going' })
    await expect(required).toBeVisible()
    await expect(required).toContainText('You have completed 3 tasks as a guest')
    await expect(required.getByRole('button', { name: 'Close dialog' })).toHaveCount(0)
    await expect(required.getByRole('button', { name: 'Maybe later' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(required).toBeVisible()

    await context.setOffline(true)
    await expect(required).toHaveCount(0)
    await context.setOffline(false)
    await expect(required).toBeVisible()

    await required.getByRole('button', { name: 'Already have an account? Sign in' }).click()
    const form = required.getByRole('form', { name: 'Sign in' })
    await form.getByLabel('Email').fill(EMAIL)
    await form.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await form.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(required).toHaveCount(0)
    await expect(page.locator('.storage-status')).toContainText('Synced')
    const uploaded = server.rows.get(id).state.os.events.map((event) => event.k)
    for (const part of ['learn', 'practice', 'check']) expect(uploaded).toContain(`u:${unit.id}:${part}`)
  } finally {
    await context.close()
  }
})
