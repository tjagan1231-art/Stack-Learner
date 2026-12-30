import test from 'node:test'
import assert from 'node:assert/strict'
import { initialState, validateBackup } from '../src/engine.mjs'
import { COMPETENCIES, QUESTIONS, coverage, nextQuestion, storyHints, validatePacks, valuesFor, valueStatus, weakestCompetencies } from '../src/data/behavioural.mjs'
import { packs } from '../src/data/behaviouralPacks.mjs'
import { companyById } from '../src/data/career/companies.mjs'
import { STORY_LIMIT, deleteStory, liveStories, markPracticed, mergeStories, saveStory } from '../src/career/stories.mjs'
import { hasProgress, mergeStates } from '../src/account/sync.mjs'

const story = { title: 'Late orders', situation: 's', task: 't', action: 'a', result: 'r', learned: 'l', competencies: ['dive-deep', 'ownership'] }

test('every company pack is from an official source, names a directory company and maps values to known competencies', () => {
  validatePacks(packs, new Set(Object.keys(companyById)))
  for (const id of ['amazon', 'visa', 'google', 'microsoft', 'comcast']) assert.ok(packs.some((pack) => pack.id === id), id)
  const amazon = packs.find((pack) => pack.id === 'amazon')
  assert.equal(amazon.values.length, 16, 'Amazon publishes 16 Leadership Principles')
  for (const pack of packs) for (const value of pack.values) assert.ok(QUESTIONS.some((item) => value.competencies.includes(item.competency)), `${pack.id}: ${value.name} has practice questions`)
  assert.throws(() => validatePacks([{ ...amazon, source: { ...amazon.source, url: 'http://example.com' } }], new Set(['amazon'])), /official source/)
  assert.throws(() => validatePacks([{ ...amazon, values: [{ ...amazon.values[0], competencies: ['made-up'] }] }], new Set(['amazon'])), /known competencies/)
})

test('every competency has practice questions and question ids are unique', () => {
  for (const item of COMPETENCIES) assert.ok(QUESTIONS.some((question) => question.competency === item.id), item.id)
  assert.equal(new Set(QUESTIONS.map((item) => item.id)).size, QUESTIONS.length)
})

test('stories cover company values through competencies, and practice favours uncovered ones', () => {
  const pack = { name: 'Co', values: [{ name: 'Dig in', summary: 's', competencies: ['dive-deep'] }, { name: 'Be kind', summary: 's', competencies: ['collaboration'] }] }
  const stories = [{ id: 'a', ...story }]
  const result = coverage(pack, stories)
  assert.equal(result.covered, 1)
  assert.equal(result.total, 2)
  assert.deepEqual(result.items[0].stories.map((item) => item.id), ['a'])
  assert.equal(coverage(null, []).total, COMPETENCIES.length, 'without a pack the universal competencies are used')
  const gap = nextQuestion(pack, stories, null, () => 0)
  assert.equal(gap.competency, 'collaboration', 'a value without a story comes first')
  assert.deepEqual(valuesFor(pack, gap), ['Be kind'])
  assert.notEqual(nextQuestion(pack, stories, gap.id, () => 0).id, gap.id, 'the same question is not repeated back to back')
})

test('the story bank saves, marks practice, deletes with a tombstone and survives a backup round trip', () => {
  let state = saveStory(initialState(), 'a', story, 1)
  state = markPracticed(state, 'a', '2026-12-29', 2)
  assert.equal(liveStories(state.career)[0].practiced, '2026-12-29')
  assert.ok(hasProgress(state), 'a story is work worth protecting at first sign-in')
  const restored = validateBackup(JSON.parse(JSON.stringify(state)))
  assert.deepEqual(restored.career.stories, state.career.stories)
  const old = JSON.parse(JSON.stringify(initialState()))
  delete old.career.stories
  assert.deepEqual(validateBackup(old).career.stories, {}, 'an older backup starts with an empty story bank')
  state = deleteStory(state, 'a', 3)
  assert.equal(liveStories(state.career).length, 0)
  assert.throws(() => validateBackup({ ...state, career: { ...state.career, stories: { x: { title: 1, competencies: [], updatedAt: 1 } } } }), /STAR story/)
})

test('merging two devices keeps the newer edit of each story and never resurrects a deleted one', () => {
  const laptop = saveStory(saveStory(initialState(), 'a', story, 10), 'b', { ...story, title: 'Laptop B' }, 30)
  const phone = deleteStory(saveStory(saveStory(initialState(), 'a', story, 10), 'b', { ...story, title: 'Phone B' }, 20), 'a', 40)
  const merged = mergeStates(laptop, phone, { localTime: 1, remoteTime: 2 })
  assert.deepEqual(liveStories(merged.career).map((item) => item.title), ['Laptop B'])
  assert.equal(merged.career.stories.a.deleted, true)
})

test('the story bank has a limit and keeps a bounded number of tombstones', () => {
  let state = initialState()
  for (let index = 0; index < STORY_LIMIT; index += 1) state = saveStory(state, `s${index}`, story, index)
  assert.throws(() => saveStory(state, 'extra', story, 1000), /up to 200 stories/)
  for (let index = 0; index < STORY_LIMIT; index += 1) state = deleteStory(state, `s${index}`, 2000 + index)
  for (let index = 0; index < 50; index += 1) state = deleteStory(saveStory(state, `n${index}`, story, 3000 + index), `n${index}`, 4000 + index)
  assert.ok(Object.keys(state.career.stories).length <= STORY_LIMIT)
  assert.equal(Object.keys(mergeStories(state.career.stories, { z: { deleted: true, updatedAt: 9999 } })).length, STORY_LIMIT)
  validateBackup(state)
})

test('story hints flag "we" answers, results without numbers and long situations, and estimate speaking time', () => {
  const clean = storyHints({ situation: 'A dashboard was wrong.', task: 'I owned it.', action: 'I traced the joins and I fixed the dedupe.', result: 'Variance fell to 0.', learned: 'Reconcile first.' })
  assert.deepEqual(clean.hints, [])
  assert.ok(clean.seconds > 0 && clean.seconds < 30)
  const weak = storyHints({ situation: 'word '.repeat(70), task: 'We owned it.', action: 'We fixed it and our team shipped it.', result: 'It worked much better.', learned: '' })
  assert.deepEqual(weak.hints.map((item) => item.field).sort(), ['action', 'result', 'situation'])
  assert.match(weak.hints.find((item) => item.field === 'action').text, /“we”/)
  assert.ok(storyHints({ action: 'word '.repeat(500) }).hints.some((item) => /Over 3 minutes/.test(item.text)))
})

test('weakest values are the ones with the fewest stories and no practice', () => {
  const pack = { name: 'Co', values: [{ name: 'A', summary: 's', competencies: ['dive-deep'] }, { name: 'B', summary: 's', competencies: ['collaboration'] }, { name: 'C', summary: 's', competencies: ['quality'] }] }
  const stories = [{ id: 'a', ...story, competencies: ['dive-deep'], practiced: '2026-12-29' }, { id: 'b', ...story, competencies: ['quality'] }]
  assert.deepEqual(weakestCompetencies(pack, stories), ['collaboration'])
  assert.equal(nextQuestion(pack, stories, null, () => 0.99, { weakest: true }).competency, 'collaboration')
  assert.deepEqual(coverage(pack, stories).items.map(valueStatus), ['practised', 'gap', 'story'])
})
