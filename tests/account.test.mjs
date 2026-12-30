import test from 'node:test'
import assert from 'node:assert/strict'
import { initialState } from '../src/engine.mjs'
import { sqlProblemById } from '../src/data/lab/sqlProblems.mjs'
import { recordAttempt } from '../src/lab/mastery.mjs'
import { accountOf, authMessage, emailProblem, passwordProblems, redirectTo, register } from '../src/account/auth.mjs'
import { canonical, fetchRemote, mergeStates, parseRemote, planPull, resolveChoice, saveRemote, uploadable } from '../src/account/sync.mjs'
import { ACTIVE_PROMPT_MS, OUTAGE_GRACE_MS, SNOOZE_MS, addActiveTime, completedTasks, emptyGate, grace, mergeGates, progressLine, promptFor, readGate, recordCompletions, snooze } from '../src/account/prompt.mjs'

const F01 = sqlProblemById['sql-f01']
const F02 = sqlProblemById['sql-f02']
const pass = (state, problem, date, hour) => recordAttempt(state, problem, { status: 'pass', passed: 3, total: 3, mistakes: [], efficiency: [] }, { ms: 60_000 }, date, `${date}T${hour}:00:00.000Z`)
const row = (state, version = 3, updated = '2026-12-07T10:00:00Z') => ({ state: JSON.parse(JSON.stringify(uploadable(state))), version, updated_at: updated })

// Two devices that both studied: laptop solved F01 on day 1, phone solved F02 on day 2 with a different note.
const laptop = () => {
  const state = pass(initialState(), F01, '2026-12-06', '09')
  return { ...state, notes: { a: 'laptop note', shared: 'old text' }, lab: { ...state.lab, drafts: { [F02.id]: 'select 1' } }, settings: { ...state.settings, name: 'Lap' } }
}
const phone = () => {
  const state = pass(initialState(), F02, '2026-12-07', '10')
  return { ...state, notes: { b: 'phone note', shared: 'new text' }, lab: { ...state.lab, drafts: { [F02.id]: 'select 2' } }, settings: { ...state.settings, name: 'Phone' } }
}

test('merge keeps every study event and Lab attempt from both devices, deduplicated by key', () => {
  const local = laptop()
  const remote = phone()
  const merged = mergeStates(local, remote, { localTime: 1, remoteTime: 2 })
  assert.deepEqual(merged.lab.attempts.map((attempt) => attempt.id), [F01.id, F02.id])
  for (const key of [`lp:${F01.id}`, `lp:${F02.id}`]) assert.ok(merged.os.events.some((event) => event.k === key), key)
  const twice = mergeStates(merged, remote, { localTime: 1, remoteTime: 2 })
  assert.equal(twice.lab.attempts.length, 2, 'merging the same copy again adds nothing')
  assert.equal(twice.os.events.length, merged.os.events.length)
})

test('badge history merges both ways, cancels delivered awards and never sends a deferred queue', () => {
  const a = { ...laptop(), acknowledgedBadges: ['first', 'hash'], pendingBadges: ['comeback', 'mock-1'] }
  const b = { ...phone(), acknowledgedBadges: ['first', 'comeback'] }
  assert.equal('pendingBadges' in uploadable(a), false)
  for (const localTime of [1, 3]) {
    const merged = mergeStates(a, b, { localTime, remoteTime: 2 })
    assert.deepEqual(merged.acknowledgedBadges, ['comeback', 'first', 'hash'])
    assert.deepEqual(merged.pendingBadges, ['mock-1'])
    assert.deepEqual(parseRemote(row(merged)).state.pendingBadges, [])
  }
  const legacy = row(laptop())
  delete legacy.state.acknowledgedBadges
  assert.deepEqual(parseRemote(legacy).state.acknowledgedBadges, ['first', 'query'])
})

test('a later settings edit cannot reset a newer code draft, an active hint, or lesson position', () => {
  const editing = laptop()
  const old = phone()
  editing.lessons['sp-01'] = { step: 3, at: '2026-12-07', edited: 50 }
  old.lessons['sp-01'] = { step: 1, at: '2026-12-07', edited: 40 }
  editing.lab.draftTimes[F02.id] = 50
  old.lab.draftTimes[F02.id] = 40
  editing.lab.hints[F02.id] = 1
  editing.lab.helped[F02.id] = '2026-12-07'
  old.settings.theme = 'light'
  const merged = mergeStates(editing, old, { localTime: 50, remoteTime: 60 })
  assert.equal(merged.settings.theme, 'light')
  assert.equal(merged.lab.drafts[F02.id], 'select 1')
  assert.equal(merged.lab.hints[F02.id], 1)
  assert.equal(merged.lessons['sp-01'].step, 3)
})

test('merge takes the newer side for settings and drafts but keeps notes that exist on only one side', () => {
  const remoteNewer = mergeStates(laptop(), phone(), { localTime: 1, remoteTime: 2 })
  assert.equal(remoteNewer.settings.name, 'Phone')
  assert.equal(remoteNewer.lab.drafts[F02.id], 'select 2')
  assert.deepEqual(remoteNewer.notes, { a: 'laptop note', b: 'phone note', shared: 'new text' })
  const localNewer = mergeStates(laptop(), phone(), { localTime: 3, remoteTime: 2 })
  assert.equal(localNewer.settings.name, 'Lap')
  assert.equal(localNewer.lab.drafts[F02.id], 'select 1')
  assert.equal(localNewer.notes.shared, 'old text')
})

test('different outcomes recorded in the same millisecond on two devices survive a repeat merge', () => {
  const a = laptop()
  const b = laptop()
  b.lab.attempts[0] = { ...b.lab.attempts[0], passed: 1, status: 'fail' }
  const merged = mergeStates(a, b)
  assert.deepEqual(merged.lab.attempts.map(({ status }) => status).sort(), ['fail', 'pass'])
  assert.equal(mergeStates(merged, a).lab.attempts.length, 2)
})

test('merge keeps an interrupted panel and timed mock, never revives completed ones and reports incompatible drafts', () => {
  const a = laptop()
  const b = phone()
  const day = '2026-12-07'
  a.mockDraft = { ids: ['py-01'], minutes: 20, startedAt: 100, date: day, submitted: false, answers: { 'py-01': 'Use a set for membership.' } }
  a.sim.draft = {
    id: 'interrupted', persona: 'sql', format: 'short', startedAt: `${day}T08:00:00Z`, phase: 'interview', cursor: { item: 0, stage: -1 },
    workingAnswer: 'Break ties with a stable key.', items: [{ qid: 'sql-rank', answer: '', followUps: [], flags: [], covered: [], struggled: [] }],
  }
  const merged = mergeStates(a, b, { localTime: 1, remoteTime: 2 })
  assert.deepEqual(merged.sim.draft, a.sim.draft)
  assert.deepEqual(merged.mockDraft, a.mockDraft)
  b.sim.draft = { ...a.sim.draft, id: 'different' }
  assert.throws(() => mergeStates(a, b), /Different interviews/)
  b.sim.draft = null
  b.sim.sessions.push({ ...a.sim.draft, finishedAt: `${day}T08:40:00Z` })
  b.mocks.push({ date: day, startedAt: 100, scores: [1, 1, 1, 1], average: 1 })
  const done = mergeStates(a, b)
  assert.equal(done.mockDraft, null)
  assert.equal(done.sim.draft, null)
})

test('the first meeting of an account and a device with different progress asks; otherwise nothing is lost silently', () => {
  const user = 'u1'
  const remote = parseRemote(row(phone()))
  assert.equal(planPull({ userId: user, meta: null, local: laptop(), remote, dirty: false }), 'ask')
  assert.equal(planPull({ userId: user, meta: null, local: initialState(), remote, dirty: false }), 'take', 'an empty device just takes the account copy')
  assert.equal(planPull({ userId: user, meta: null, local: laptop(), remote: parseRemote(row(initialState())), dirty: false }), 'upload', 'an empty account takes the device copy')
  assert.equal(planPull({ userId: user, meta: null, local: phone(), remote, dirty: false }), 'adopt', 'identical copies need no question')
  assert.equal(planPull({ userId: user, meta: { user: 'someone-else', version: 3 }, local: laptop(), remote, dirty: false }), 'ask', 'a different account on this device asks again')
  assert.equal(planPull({ userId: user, meta: null, local: laptop(), remote: null, dirty: true }), 'upload')
})

test('after the first sync: same version uploads only local changes, a newer cloud copy is taken or merged', () => {
  const remote = parseRemote(row(phone(), 5))
  const base = { userId: 'u1', local: laptop(), remote }
  assert.equal(planPull({ ...base, meta: { user: 'u1', version: 5 }, dirty: false }), 'none')
  assert.equal(planPull({ ...base, meta: { user: 'u1', version: 5 }, dirty: true }), 'upload')
  assert.equal(planPull({ ...base, meta: { user: 'u1', version: 4 }, dirty: false }), 'take')
  assert.equal(planPull({ ...base, meta: { user: 'u1', version: 4 }, dirty: true }), 'merge')
})

test('each conflict choice produces the expected state and upload decision', () => {
  const local = { ...laptop(), active: null }
  const remote = parseRemote(row(phone()))
  const times = { localTime: 1, remoteTime: 2 }
  const device = resolveChoice('device', local, remote, times)
  assert.equal(device.state, local)
  assert.equal(device.upload, true)
  const account = resolveChoice('account', local, remote, times)
  assert.equal(account.upload, false)
  assert.deepEqual(account.state.lab.attempts.map((attempt) => attempt.id), [F02.id])
  const merge = resolveChoice('merge', local, remote, times)
  assert.equal(merge.upload, true)
  assert.equal(merge.state.lab.attempts.length, 2)
  assert.throws(() => resolveChoice('both', local, remote, times))
})

test('pulled data is validated before use and bad cloud copies are rejected without touching the device', () => {
  assert.equal(parseRemote(null), null)
  const good = parseRemote(row(phone(), 2))
  assert.equal(good.version, 2)
  assert.equal(good.state.active, null)
  assert.throws(() => parseRemote({ ...row(phone()), state: { version: 2 } }), /cloud copy was rejected.*Unsupported backup version/)
  const tampered = row(phone())
  tampered.state.os.events.push({ k: 'x', d: 'not-a-date' })
  assert.throws(() => parseRemote(tampered), /rejected/)
  assert.throws(() => parseRemote({ ...row(phone()), version: '3' }), /damaged/)
})

test('uploads never include the running timer, and equality ignores jsonb key order', () => {
  const state = { ...laptop(), active: { block: { id: 'b', topicId: 't', minutes: 25 }, date: '2026-12-07', mode: 'focus', running: true, duration: 1, remaining: 1, startedAt: 1, focusSeconds: 0 } }
  assert.equal('active' in uploadable(state), false)
  assert.equal(canonical({ b: 1, a: [{ d: 2, c: 1 }] }), canonical({ a: [{ c: 1, d: 2 }], b: 1 }))
})

// A tiny stand-in for the PostgREST query builder, enough for fetchRemote/saveRemote.
function fakeClient(table) {
  const query = (op, body) => {
    const filters = {}
    const builder = {
      select: () => builder,
      eq: (field, value) => ((filters[field] = value), builder),
      maybeSingle: () => Promise.resolve({ data: table.row && table.row.user_id === filters.user_id ? table.row : null, error: null }),
      single: () => builder.then((result) => ({ data: result.data?.[0] ?? null, error: result.error })),
      then(resolve) {
        if (op === 'insert') {
          if (table.row) return resolve({ data: null, error: { code: '23505', message: 'duplicate key' } })
          table.row = { ...body, version: 1, updated_at: '2026-12-07T10:00:00Z' }
          return resolve({ data: [table.row], error: null })
        }
        if (!table.row || table.row.version !== filters.version) return resolve({ data: [], error: null })
        table.row = { ...table.row, ...body, version: table.row.version + 1, updated_at: '2026-12-07T11:00:00Z' }
        return resolve({ data: [table.row], error: null })
      },
    }
    return builder
  }
  return { from: () => ({ select: () => query('select'), insert: (body) => query('insert', body), update: (body) => query('update', body) }) }
}

test('saves only over the version this device last saw, so another device is never overwritten blindly', async () => {
  const table = {}
  const client = fakeClient(table)
  const first = await saveRemote(client, 'u1', laptop(), null)
  assert.equal(first.version, 1)
  assert.deepEqual(await saveRemote(client, 'u1', laptop(), null), { conflict: true }, 'a second insert is a conflict')
  assert.equal((await saveRemote(client, 'u1', phone(), 1)).version, 2)
  assert.deepEqual(await saveRemote(client, 'u1', laptop(), 1), { conflict: true }, 'stale version is a conflict')
  const pulled = await fetchRemote(client, 'u1')
  assert.equal(pulled.version, 2)
  assert.equal(pulled.state.settings.name, 'Phone')
})

test('email and password rules, and friendly auth errors', () => {
  assert.equal(emailProblem(''), 'Enter your email address.')
  assert.match(emailProblem('nope'), /valid email/)
  assert.equal(emailProblem(' learner@example.com '), '')
  assert.deepEqual(passwordProblems('abc'), ['At least 8 characters', 'A number'])
  assert.deepEqual(passwordProblems('stack2026'), [])
  assert.match(authMessage({ code: 'invalid_credentials', message: 'Invalid login credentials' }), /wrong/)
  assert.match(authMessage({ code: 'email_not_confirmed', message: 'Email not confirmed' }), /Confirm your email/)
  assert.match(authMessage({ status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' }), /Too many attempts/)
  assert.match(authMessage({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }), /offline/)
  assert.match(authMessage({ message: 'anything' }, false), /offline/)
})

test('email links return to the page the app is served from, whatever the base path', () => {
  assert.equal(redirectTo('http://localhost:4173/#home', 'confirm'), 'http://localhost:4173/?auth=confirm')
  assert.equal(redirectTo('https://example.vercel.app/stack/?auth=old#practice/sql-f01', 'recovery'), 'https://example.vercel.app/stack/?auth=recovery')
})

test('registering from an anonymous Squad session upgrades the same user instead of creating a new one', async () => {
  const calls = []
  const client = (user) => ({
    auth: {
      getSession: async () => ({ data: { session: user ? { user } : null } }),
      updateUser: async (...args) => (calls.push(['updateUser', ...args]), { data: {}, error: null }),
      signUp: async (...args) => (calls.push(['signUp', ...args]), { data: { session: null }, error: null }),
    },
  })
  const upgraded = await register(client({ id: 'anon', is_anonymous: true }), { email: 'a@b.co', password: 'stack2026', redirect: 'r' })
  assert.deepEqual(upgraded, { upgraded: true })
  assert.equal(calls[0][0], 'updateUser')
  assert.equal(calls[0][1].email, 'a@b.co')
  assert.equal(calls[0][1].password, undefined, 'the password is set only after the email is confirmed')
  const fresh = await register(client(null), { email: 'a@b.co', password: 'stack2026', redirect: 'r' })
  assert.deepEqual(fresh, { upgraded: false, signedIn: false })
  assert.equal(calls[1][0], 'signUp')
  assert.equal(accountOf({ id: 'x', is_anonymous: false, email: 'a@b.co', user_metadata: { stack_password_pending: true } }).needsPassword, true)
})

const guest = { online: true, signedIn: false, configured: true }
const solved = (...problems) => problems.map((problem, index) => ({ k: `lp:${problem.id}`, d: `2026-12-0${index + 1}` }))

test('only newly completed, XP-earning tasks count towards the sign-in prompt', () => {
  const before = [{ k: `la:${F01.id}`, d: '2026-12-01' }]
  const after = [...before, { k: `la:${F02.id}`, d: '2026-12-01' }, ...solved(F01)]
  assert.deepEqual(completedTasks(before, after), [`lp:${F01.id}|2026-12-01`], 'attempts earn no XP and are not completions')
  assert.deepEqual(completedTasks(after, before), [], 'removing a tick is not a completion')
  const again = recordCompletions(recordCompletions(emptyGate(), completedTasks([], solved(F01))), completedTasks([], solved(F01)))
  assert.equal(again.completed.length, 1, 'ticking the same item off and on again on one day counts once')
})

test('the prompt is suggested after one task or ten active minutes and required after three tasks', () => {
  const now = Date.parse('2026-12-29T12:00:00Z')
  assert.equal(promptFor(emptyGate(), { ...guest, now }), null)
  const one = recordCompletions(emptyGate(), completedTasks([], solved(F01)))
  assert.equal(promptFor(one, { ...guest, now }), 'suggested')
  assert.equal(promptFor(addActiveTime(emptyGate(), ACTIVE_PROMPT_MS - 1), { ...guest, now }), null)
  assert.equal(promptFor(addActiveTime(addActiveTime(emptyGate(), ACTIVE_PROMPT_MS - 1), 1), { ...guest, now }), 'suggested')
  const three = recordCompletions(emptyGate(), completedTasks([], solved(F01, F02, sqlProblemById['sql-f03'])))
  assert.equal(promptFor(three, { ...guest, now }), 'required')

  const later = snooze(one, now)
  assert.equal(promptFor(later, { ...guest, now: now + SNOOZE_MS - 1 }), null, 'Maybe later waits a day')
  assert.equal(promptFor(later, { ...guest, now: now + SNOOZE_MS }), 'suggested', 'a returning guest is reminded')
  assert.equal(promptFor(snooze(three, now), { ...guest, now }), 'required', 'the required prompt cannot be snoozed')
  assert.equal(promptFor(grace(three, now), { ...guest, now: now + OUTAGE_GRACE_MS - 1 }), null, 'an unreachable account service steps aside')
  assert.equal(promptFor(grace(three, now), { ...guest, now: now + OUTAGE_GRACE_MS }), 'required')
})

test('signed-in, offline and unconfigured learners are never prompted', () => {
  const three = recordCompletions(emptyGate(), completedTasks([], solved(F01, F02, sqlProblemById['sql-f03'])))
  const now = Date.now()
  assert.equal(promptFor(three, { ...guest, now, signedIn: true }), null)
  assert.equal(promptFor(three, { ...guest, now, online: false }), null)
  assert.equal(promptFor(three, { ...guest, now, configured: false }), null)
})

test('a damaged or older prompt record starts fresh, and two tabs never undo each other', () => {
  assert.deepEqual(readGate(null), emptyGate())
  assert.deepEqual(readGate('nonsense'), emptyGate())
  assert.deepEqual(readGate({ completed: [1, 'a', 'a', 'b', 'c', 'd'], activeMs: -5, snoozedUntil: 'x' }), { completed: ['a', 'b', 'c'], activeMs: 0, snoozedUntil: 0, graceUntil: 0 })
  const merged = mergeGates({ ...emptyGate(), completed: ['a'], activeMs: 5, snoozedUntil: 9 }, { ...emptyGate(), completed: ['b'], activeMs: 7, graceUntil: 3 })
  assert.deepEqual(merged, { completed: ['a', 'b'], activeMs: 7, snoozedUntil: 9, graceUntil: 3 })
})

test('the sign-in prompt names real progress and says nothing for a brand-new guest', () => {
  assert.equal(progressLine(initialState().os, '2026-12-02'), null)
  const os = { ...initialState().os, events: solved(F01, F02) }
  assert.match(progressLine(os, '2026-12-02'), /^You’ve earned \d+ XP, solved 2 labs and kept a 2-day streak\.$/)
})
