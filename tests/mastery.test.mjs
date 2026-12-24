import test from 'node:test'
import assert from 'node:assert/strict'
import { initialState } from '../src/engine.mjs'
import { sqlProblemById } from '../src/data/lab/sqlProblems.mjs'
import { problemStats, conceptMastery, labMetrics, recordAttempt, dueReviews, addDays, startLabDay, validateLab, mistakeNotebook, practiceCode, ATTEMPT_CAP } from '../src/lab/mastery.mjs'

const DAY = '2026-12-07'
const F01 = sqlProblemById['sql-f01']
const F02 = sqlProblemById['sql-f02']
const at = (date, hour = 10) => `${date}T${String(hour).padStart(2, '0')}:00:00.000Z`
const submit = (state, problem, date, status, { hour = 10, ms = 60_000, mistakes = [], hints = 0, revealed = false } = {}) => {
  const lab = { ...state.lab, hints: { ...state.lab.hints, [problem.id]: hints }, revealed: { ...state.lab.revealed, [problem.id]: revealed } }
  if (hints || revealed) lab.helped = { ...state.lab.helped, [problem.id]: date }
  const report = { status, passed: status === 'pass' ? 3 : 1, total: 3, mistakes: mistakes.map((id) => ({ id })), efficiency: [] }
  return recordAttempt({ ...state, lab }, problem, report, { ms }, date, at(date, hour))
}
const pass = (state, problem, date) => recordAttempt(state, problem, { status: 'pass', passed: 3, total: 3, mistakes: [], efficiency: [] }, { ms: 60_000 }, date, at(date, 11))
const localNoon = (date) => new Date(`${date}T12:00:00`).getTime()

test('a later re-solve starts blank without deleting the saved pass or hiding newer work', () => {
  const state = pass(initialState(), F01, DAY)
  state.lab.drafts[F01.id] = F01.solution
  state.lab.draftTimes[F01.id] = Date.parse(at(DAY, 9))
  assert.equal(practiceCode(state.lab, F01.id, DAY, '-- start'), F01.solution)
  assert.equal(practiceCode(state.lab, F01.id, addDays(DAY, 3), '-- start'), '-- start')
  assert.equal(state.lab.drafts[F01.id], F01.solution)
  state.lab.draftTimes[F01.id] = Date.parse(at(DAY, 12))
  state.lab.drafts[F01.id] = 'select another_approach'
  assert.equal(practiceCode(state.lab, F01.id, addDays(DAY, 3), '-- start'), 'select another_approach')
})

test('a notebook issue needs an independent correction, disappears from coaching, and reopens on regression', () => {
  const error = { mistakes: ['strict-boundary'] }
  let state = submit(initialState(), F01, DAY, 'fail', error)
  state = submit(state, F01, DAY, 'fail', { ...error, hour: 11 })
  state = submit(state, F01, DAY, 'pass', { hour: 12, hints: 1 })
  const tomorrow = addDays(DAY, 1)
  const open = mistakeNotebook(state.lab, DAY)[0]
  assert.equal(open.count, 2)
  assert.equal(open.due, tomorrow)
  assert.equal(open.resolved, null)
  state = pass(state, F01, tomorrow)
  assert.equal(mistakeNotebook(state.lab, tomorrow)[0].resolved, tomorrow)
  assert.equal(labMetrics(state.lab, tomorrow).repeated.length, 0)
  assert.equal(labMetrics(state.lab, DAY).repeated.length, 1)
  state = submit(state, F01, addDays(DAY, 2), 'fail', error)
  const reopened = mistakeNotebook(state.lab, addDays(DAY, 2))[0]
  assert.deepEqual(reopened.history, [tomorrow])
  assert.equal(reopened.resolved, null)
})

test('help used on an earlier day stops counting, so the next day can be an unassisted pass that ticks the plan', () => {
  const base = initialState()
  const yesterday = addDays(DAY, -1)
  const lab = { ...base.lab, hints: { [F01.id]: 2 }, revealed: { [F01.id]: true }, helped: { [F01.id]: yesterday } }
  const state = pass({ ...base, lab }, F01, DAY)
  assert.equal(problemStats(state.lab, F01.id).independent, 1)
  assert.ok(state.os.events.some((event) => event.k === `lp:${F01.id}`))
  const sameDay = pass({ ...base, lab: { ...lab, helped: { [F01.id]: DAY } } }, F01, DAY)
  assert.equal(problemStats(sameDay.lab, F01.id).independent, 0, 'help used today still makes the pass assisted')
  const legacy = pass({ ...base, lab: { ...base.lab, hints: { [F01.id]: 1 }, opened: { [F01.id]: localNoon(yesterday) } } }, F01, DAY)
  assert.equal(problemStats(legacy.lab, F01.id).independent, 1, 'older saves without a help date use the day the clock started')
})

test('opening a problem on a new day clears old help and the old clock; assisted work restarts from a blank editor', () => {
  const yesterday = addDays(DAY, -1)
  const lab = { ...initialState().lab, drafts: { [F01.id]: 'SELECT 1', [F02.id]: 'SELECT 2' }, hints: { [F01.id]: 1 }, helped: { [F01.id]: yesterday }, opened: { [F01.id]: localNoon(yesterday), [F02.id]: localNoon(yesterday) } }
  const next = startLabDay(lab, F01.id, DAY, '-- start')
  assert.equal(next.drafts[F01.id], '-- start')
  assert.equal(validateLab(next).drafts[`${F01.id}:assisted:${yesterday}`], 'SELECT 1')
  assert.equal(next.hints[F01.id], undefined)
  assert.equal(next.helped[F01.id], undefined)
  assert.equal(next.opened[F01.id], undefined)
  const updated = { ...lab, draftTimes: { [F01.id]: localNoon(DAY) } }
  assert.equal(startLabDay(updated, F01.id, DAY, '-- start').drafts[F01.id], 'SELECT 1', 'a newer edit is not yesterday’s assisted draft')
  const clockOnly = startLabDay(next, F02.id, DAY, '-- start')
  assert.equal(clockOnly.drafts[F02.id], 'SELECT 2', 'unassisted work keeps its draft')
  assert.equal(clockOnly.opened[F02.id], undefined)
  const today = { ...lab, helped: { [F01.id]: DAY }, opened: { [F01.id]: localNoon(DAY) } }
  assert.equal(startLabDay(today, F01.id, DAY, '-- start'), today, 'nothing changes within the same day')
  assert.throws(() => validateLab({ attempts: [], helped: { [F01.id]: 'yesterday' } }))
})

test('only unassisted passes count as independent; help earlier the same day still counts', () => {
  let state = submit(initialState(), F01, DAY, 'fail', { hints: 1 })
  state = submit(state, F01, DAY, 'pass', { hour: 11 })
  assert.equal(problemStats(state.lab, F01.id).independent, 0, 'same-day pass after a hint is assisted')
  assert.ok(!state.os.events.some((event) => event.k === `lp:${F01.id}`))
  state = submit(state, F01, addDays(DAY, 1), 'pass')
  assert.equal(problemStats(state.lab, F01.id).independent, 1, 'next day, unassisted, counts')
  assert.ok(state.os.events.some((event) => event.k === `lp:${F01.id}` && event.d === addDays(DAY, 1)))
})

test('spaced re-solves follow 3, 7, 21 and 60 days and a failed re-solve comes back tomorrow', () => {
  let state = submit(initialState(), F01, DAY, 'pass')
  assert.equal(problemStats(state.lab, F01.id).due, addDays(DAY, 3))
  state = submit(state, F01, addDays(DAY, 3), 'pass')
  assert.equal(problemStats(state.lab, F01.id).due, addDays(DAY, 10))
  assert.ok(state.os.events.some((event) => event.k === `lr:${F01.id}` && event.d === addDays(DAY, 3)), 're-solves are recorded separately')
  state = submit(state, F01, addDays(DAY, 10), 'fail')
  const stats = problemStats(state.lab, F01.id)
  assert.equal(stats.due, addDays(DAY, 11))
  assert.equal(stats.regression, addDays(DAY, 10))
  assert.deepEqual(dueReviews(state.lab, addDays(DAY, 11)).map((item) => item.id), [F01.id])
})

test('mastery climbs only with stronger evidence and never from reading', () => {
  const base = initialState()
  assert.equal(conceptMastery(base.lab, 'select-filter', DAY).state, 'not-started')
  let state = submit(base, F01, DAY, 'fail')
  assert.equal(conceptMastery(state.lab, 'select-filter', DAY).state, 'learning')
  state = submit(state, F01, DAY, 'pass', { hour: 11, hints: 2 })
  assert.equal(conceptMastery(state.lab, 'select-filter', DAY).state, 'practising')
  state = submit(state, F01, addDays(DAY, 1), 'pass', { ms: 60 * 60_000 })
  assert.equal(conceptMastery(state.lab, 'select-filter', addDays(DAY, 1)).state, 'developing')
  const nulls = conceptMastery(state.lab, 'null-logic', addDays(DAY, 1))
  assert.equal(nulls.state, 'developing', 'first attempt failed, so accuracy is below 50%')
})

test('interview capable needs two different problems, one in time, and decent first-attempt accuracy', () => {
  let state = submit(initialState(), F01, DAY, 'pass', { ms: 5 * 60_000 })
  state = submit(state, F02, DAY, 'pass', { hour: 11, ms: 30 * 60_000 })
  const nulls = conceptMastery(state.lab, 'null-logic', DAY)
  assert.equal(nulls.state, 'interview')
  assert.equal(nulls.firstAccuracy, 1)
})

test('stale mastery is capped at developing until you re-solve', () => {
  let state = submit(initialState(), F01, DAY, 'pass', { ms: 5 * 60_000 })
  state = submit(state, F02, DAY, 'pass', { hour: 11, ms: 5 * 60_000 })
  assert.equal(conceptMastery(state.lab, 'null-logic', addDays(DAY, 30)).state, 'interview')
  const later = conceptMastery(state.lab, 'null-logic', addDays(DAY, 90))
  assert.equal(later.state, 'developing')
  assert.equal(later.stale, true)
})

test('metrics report first-attempt accuracy, repeated mistakes and overdue re-solves', () => {
  let state = submit(initialState(), F01, DAY, 'fail', { mistakes: ['strict-boundary'] })
  state = submit(state, F01, DAY, 'fail', { hour: 11, mistakes: ['strict-boundary'] })
  state = submit(state, F02, DAY, 'pass', { hour: 12 })
  const metrics = labMetrics(state.lab, addDays(DAY, 5))
  assert.equal(metrics.sql.attempted, 2)
  assert.equal(metrics.sql.independent, 1)
  assert.equal(metrics.sql.firstAccuracy, 50)
  assert.equal(metrics.repeated[0].mistakeId, 'strict-boundary')
  assert.equal(metrics.repeated[0].count, 2)
  assert.equal(metrics.overdue, 1)
  assert.ok(metrics.weak.some((item) => item.id === 'select-filter'))
})

test('one day cannot earn a spaced re-solve; conditional aggregation needs depth and delayed recall', () => {
  const easy = sqlProblemById['sql-f04']
  const medium = sqlProblemById['sql-i08']
  const hard = sqlProblemById['sql-a04']
  let state = pass(pass(initialState(), easy, DAY), easy, DAY)
  assert.ok(!state.os.events.some(({ k }) => k.startsWith('lr:')))
  assert.equal(problemStats(state.lab, easy.id).due, addDays(DAY, 3))
  state = pass(state, medium, DAY)
  const score = (days) => conceptMastery(state.lab, 'conditional-agg', addDays(DAY, days)).score
  assert.equal(score(0), 75)
  state = pass(state, hard, DAY)
  assert.equal(score(0), 90)
  state = pass(state, easy, addDays(DAY, 7))
  assert.equal(score(7), 100)
  state = submit(state, hard, addDays(DAY, 8), 'fail')
  assert.equal(score(8), 90)
  assert.equal(score(66), 100)
  assert.equal(score(67), 50)
})

test('history limits reject a new snapshot instead of displacing the oldest evidence', () => {
  const code = ' '.repeat(6200) + F01.solution
  const state = recordAttempt(initialState(), F01, { status: 'pass', passed: 3, total: 3 }, { code }, DAY, at(DAY))
  assert.equal(validateLab(state.lab).attempts[0].code, code)
  const item = state.lab.attempts[0]
  for (const invalid of [{ d: '2026-13-32' }, { ms: -1 }, { passed: 1 }, { at: 'not a timestamp' }])
    assert.throws(() => validateLab({ attempts: [{ ...item, ...invalid }] }), /lab attempt/)
  state.lab.attempts = [item, ...Array(ATTEMPT_CAP - 1).fill({ ...item, code: '', id: F02.id })]
  const candidate = pass(state, F02, addDays(DAY, 1))
  assert.throws(() => validateLab(candidate.lab), /Too many lab attempts/)
  assert.equal(state.lab.attempts[0].code, code)
  assert.equal(candidate.lab.attempts[0].code, code)
})
