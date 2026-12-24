import test from 'node:test'
import assert from 'node:assert/strict'
import { addDays, dates, initialState, rateReview, validateBackup, mondayOf, weekday } from '../src/engine.mjs'

test('date helpers work across month and year boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2028-03-01', -1), '2028-02-29')
  assert.deepEqual(dates('2026-12-30', '2027-01-02'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  assert.equal(mondayOf('2027-01-03'), '2026-12-28')
  assert.equal(weekday('2027-01-31'), 0)
})

test('review intervals are deterministic and never capped by a deadline', () => {
  assert.equal(rateReview({}, 'Again', '2026-11-05', true).due, '2026-11-06')
  assert.equal(rateReview({}, 'Easy', '2026-11-05', false).due, '2026-11-09')
  let card = {}
  for (const date of ['2027-01-20', '2027-01-25', '2027-02-10', '2027-03-20']) card = rateReview(card, 'Good', date, true)
  assert.ok(card.due > '2027-03-20', 'reviews keep scheduling long after January 2027')
  assert.throws(() => validateBackup({ version: 99 }))
  assert.equal(validateBackup(initialState()).version, 1)
})

test('backup validation rejects malformed nested UI data before state replacement', () => {
  for (const [key, invalid] of [
    ['notes', { topic: { html: 'not text' } }],
    ['reviews', { card: { due: 5, rating: 'Again' } }],
    ['milestones', { milestone: { done: true, evidence: [], checks: 'all' } }],
    ['recalls', [null]],
    ['history', [null]],
    ['mocks', [{ date: '2026-11-05', average: 'four' }]],
    ['active', { mode: 'focus' }],
    ['mockDraft', { ids: 'not an array' }],
  ]) assert.throws(() => validateBackup({ ...initialState(), [key]: invalid }), key)
  assert.throws(() => validateBackup({ ...initialState(), settings: { ...initialState().settings, weekdayMinutes: 2 } }))
})

test('v1 records from the original screens still import', () => {
  const legacy = {
    ...initialState(),
    settings: { weekdayTime: '20:30', weekendTime: '09:00', place: 'Desk', timer: 25 },
    checkins: { '2026-11-05': { energy: 3, focus: 3, mood: 3, minutes: 150, date: '2026-11-05' } },
    tasks: { '2026-11-05:0': { status: 'Done', note: 'Evidence', block: { id: '2026-11-05:0', topicId: 'A-SQL', minutes: 10 } } },
    mastery: { 'A-SQL': { explains: true, implements: true, date: '2026-11-05' } },
    weekly: { '2026-11-02': { targetWeek: '2026-11-09', carry: ['A-SQL'] } },
  }
  delete legacy.lab
  const restored = validateBackup(legacy)
  assert.equal(restored.tasks['2026-11-05:0'].status, 'Done')
  assert.equal(restored.settings.weekdayMinutes, undefined, 'missing typical minutes fall back to defaults in the planner')
  assert.deepEqual(restored.lab.attempts, [])
})

test('a corrupt date cannot reach the planner, and multibyte backups respect the file limit', () => {
  const state = initialState()
  state.os.events.push({ k: 'u:py-01:learn', d: '2028-02-29' })
  assert.equal(validateBackup(state).os.events.length, 1)
  for (const invalid of ['2027-02-29', '2027-13-01', '2027-00-00']) {
    state.os.events[0].d = invalid
    assert.throws(() => validateBackup(state), /learning OS event/)
  }
  const large = { ...initialState(), notes: { sample: '\u20ac'.repeat(3_400_000) } }
  assert.throws(() => validateBackup(large), /10 MB/)
  assert.equal(validateBackup(large, { stored: true }).notes.sample, large.notes.sample)
  assert.throws(() => validateBackup({ ...initialState(), mocks: [{ date: '2026-12-24', scores: [1, 1, 1, 1], average: 5 }] }), /mock assessment/)
})
