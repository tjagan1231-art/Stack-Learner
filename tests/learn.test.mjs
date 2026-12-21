import test from 'node:test'
import assert from 'node:assert/strict'
import { addDays, initialState, validateBackup, GOAL_IDS, LEVEL_IDS } from '../src/engine.mjs'
import { unitById } from '../src/data/os/units.mjs'
import { sqlProblems } from '../src/data/lab/sqlProblems.mjs'
import { UNIT_ORDER, GOALS, LEVELS, buildPlan, today, emptyOs, indexEvents, setEvent } from '../src/os/engine.mjs'
import { LADDER, rateRevision, revisionSchedule, dueRevisions } from '../src/os/revision.mjs'
import { lessonSteps, dayOutline, completion, resumeTarget, skillReport, recommendations, dayFocus, consistency, MIN_EVIDENCE } from '../src/os/learn.mjs'
import { buildIndex, search } from '../src/os/search.mjs'
import { recordAttempt } from '../src/lab/mastery.mjs'

const DAY = '2026-12-07'
const stateWith = (os, extra = {}) => ({ ...initialState(), os: { ...emptyOs(), ...os }, ...extra })
const learn = (ids, date, parts = ['learn']) => ids.flatMap((id) => parts.map((part) => ({ k: `u:${id}:${part}`, d: date })))
const rate = (id, rating, date) => [{ k: `rv:${id}`, d: date }, { k: `rq:${id}:${rating}`, d: date }]
const blocks = (plan, offset = 0) => plan.days[offset].blocks
const skillOf = (block) => block.skill || unitById[block.unitId]?.skill || (block.sqlId ? 'sql' : block.dsaId ? 'dsa' : null)
const minutesBy = (list, skill) => list.filter((block) => skillOf(block) === skill).reduce((sum, block) => sum + block.minutes, 0)
const forecast = (plan) => plan.days.flatMap((day) => day.blocks)
const pass = (state, problem, date, extra = {}) =>
  recordAttempt(state, problem, { status: 'pass', passed: 3, total: 3, mistakes: [], efficiency: [] }, { ms: 60_000, code: problem.solution, ...extra }, date, `${date}T10:00:00.000Z`)

test('revision gaps grow 1, 3, 7, 14, 30, 60 days with good recall and reset after a lapse', () => {
  let schedule = null
  let date = DAY
  const gaps = []
  for (let i = 0; i < 6; i += 1) {
    schedule = rateRevision(schedule, 'Good', date)
    gaps.push((Date.parse(schedule.due) - Date.parse(date)) / 86_400_000)
    date = schedule.due
  }
  assert.deepEqual(gaps, [3, 7, 14, 30, 60, 60])
  const lapse = rateRevision(schedule, 'Again', date)
  assert.equal(lapse.due, addDays(date, 1), 'a wrong answer brings it back tomorrow')
  assert.equal(lapse.lapses, 1)
  const hard = rateRevision({ level: 2 }, 'Hard', DAY)
  assert.equal(hard.due, addDays(DAY, LADDER[1]), 'hard repeats the last gap instead of growing it')
  assert.equal(rateRevision({ level: 1 }, 'Easy', DAY).due, addDays(DAY, LADDER[3]), 'easy skips a step')
})

test('revision schedules come from events, so older recall ticks keep working', () => {
  const legacy = indexEvents(stateWith({ events: [...learn(['py-01'], DAY), { k: 'rv:py-01', d: addDays(DAY, 1) }] }).os)
  const schedule = revisionSchedule(legacy, 'py-01')
  assert.equal(schedule.due, addDays(DAY, 1 + 3), 'an unrated older revision counts as Good')
  assert.equal(schedule.weak, false)
  assert.equal(revisionSchedule(legacy, 'py-02'), null, 'unstudied units have no schedule')
  const weak = indexEvents(stateWith({ events: [...learn(['py-01'], DAY), ...rate('py-01', 'Again', addDays(DAY, 1))] }).os)
  assert.equal(revisionSchedule(weak, 'py-01').weak, true)
  assert.equal(dueRevisions(weak, addDays(DAY, 2))[0].unitId, 'py-01')
  assert.deepEqual(dueRevisions(indexEvents(emptyOs()), DAY), [], 'a new learner has nothing to revise')
})

test("a lesson studied yesterday is revised today, today's plan holds still after rating, and the next gap follows the rating", () => {
  const studied = learn(['py-01'], addDays(DAY, -1), ['learn', 'practice'])
  const morning = today(stateWith({ events: studied }), DAY)
  const revise = morning.blocks.find((block) => block.kind === 'revise')
  assert.deepEqual(revise?.unitIds, ['py-01'])
  const after = today(stateWith({ events: [...studied, ...rate('py-01', 'Good', DAY)] }), DAY)
  assert.deepEqual(after.blocks.map((block) => block.kind), morning.blocks.map((block) => block.kind), 'rating does not reshuffle today')
  assert.equal(after.blocks.find((block) => block.kind === 'revise').done, true)
  const good = stateWith({ events: [...studied, ...rate('py-01', 'Good', DAY)] })
  assert.ok(!today(good, addDays(DAY, 1)).blocks.some((block) => block.kind === 'revise' && block.unitIds.includes('py-01')))
  assert.ok(today(good, addDays(DAY, 3)).blocks.some((block) => block.kind === 'revise' && block.unitIds.includes('py-01')), 'due again after 3 days')
  const again = stateWith({ events: [...studied, ...rate('py-01', 'Again', DAY)] })
  assert.ok(today(again, addDays(DAY, 1)).blocks.some((block) => block.kind === 'revise' && block.unitIds.includes('py-01')), 'a lapse is due tomorrow')
})

test('short and in-between durations fit the day and keep SQL first', () => {
  for (const minutes of [20, 30, 45, 60, 90]) {
    const now = today(stateWith({ daily: { [DAY]: minutes } }), DAY)
    const used = now.blocks.reduce((sum, block) => sum + block.minutes, 0)
    assert.ok(now.blocks.length > 0, `${minutes} min plans something`)
    assert.ok(used <= minutes, `${minutes} min plans ${used}`)
    assert.ok(now.blocks.some((block) => skillOf(block) === 'sql'), `${minutes} min includes SQL`)
  }
})

test('goals shift time toward their skills without breaking prerequisite order', () => {
  const settings = (goal) => ({ ...initialState().settings, goal })
  const base = forecast(buildPlan(emptyOs(), DAY, { settings: settings('job-ready') }))
  const sql = forecast(buildPlan(emptyOs(), DAY, { settings: settings('sql') }))
  const aws = forecast(buildPlan(emptyOs(), DAY, { settings: settings('aws') }))
  assert.ok(minutesBy(sql, 'sql') > minutesBy(base, 'sql'))
  assert.ok(minutesBy(aws, 'aws') > minutesBy(base, 'aws'))
  for (const plan of [sql, aws]) {
    const seen = plan.filter((block) => block.kind === 'learn').map((block) => block.unitId)
    for (const id of seen) {
      const track = UNIT_ORDER.filter((unit) => unitById[unit].skill === unitById[id].skill)
      const index = track.indexOf(id)
      if (index > 0) assert.ok(seen.indexOf(track[index - 1]) > -1 && seen.indexOf(track[index - 1]) < seen.indexOf(id), `${id} after ${track[index - 1]}`)
    }
  }
  assert.deepEqual(GOALS.map((goal) => goal.id), GOAL_IDS, 'backup validation knows every goal')
  assert.deepEqual(LEVELS.map((level) => level.id), LEVEL_IDS)
})

test('the revision goal leaves room for more revision', () => {
  const studied = learn(UNIT_ORDER.slice(0, 8), addDays(DAY, -1), ['learn', 'practice'])
  const normal = today(stateWith({ events: studied }), DAY).blocks.find((block) => block.kind === 'revise')
  const revise = today(stateWith({ events: studied }, { settings: { ...initialState().settings, goal: 'revise' } }), DAY).blocks.find((block) => block.kind === 'revise')
  assert.equal(normal.unitIds.length, 3)
  assert.equal(revise.unitIds.length, 6)
})

test('beginners do not get optional topics', () => {
  const plan = buildPlan(emptyOs(), DAY, { settings: { ...initialState().settings, level: 'beginner' }, horizon: 60 })
  const learned = forecast(plan).filter((block) => block.kind === 'learn').map((block) => unitById[block.unitId].tier)
  assert.ok(learned.length > 0 && !learned.includes('optional'))
})

test("focusing on one skill changes only today's plan", () => {
  const normal = buildPlan(emptyOs(), DAY)
  const focused = buildPlan({ ...emptyOs(), focus: { [DAY]: 'spark' } }, DAY)
  assert.equal(focused.focus, 'spark')
  assert.ok(minutesBy(blocks(focused), 'spark') > minutesBy(blocks(normal), 'spark'))
  assert.ok(blocks(focused).some((block) => skillOf(block) === 'sql') || minutesBy(blocks(focused), 'spark') >= 60, 'focus still fits the day')
  assert.deepEqual(buildPlan({ ...emptyOs(), focus: { [addDays(DAY, -1)]: 'spark' } }, DAY).days[0].blocks, blocks(normal), 'yesterday\'s focus does not carry over')
})

test('skipping a block moves it out of today only and never touches evidence', () => {
  const normal = buildPlan(emptyOs(), DAY)
  const lab = blocks(normal).find((block) => block.kind === 'lab')
  const skipped = buildPlan({ ...emptyOs(), skip: { [DAY]: [lab.problemId] } }, DAY)
  assert.ok(!blocks(skipped).some((block) => block.problemId === lab.problemId), 'gone from today')
  assert.ok(skipped.days.slice(1).some((day) => day.blocks.some((block) => block.problemId === lab.problemId)), 'back later in the forecast')
  const lesson = blocks(normal).find((block) => block.kind === 'learn')
  const track = UNIT_ORDER.filter((id) => unitById[id].skill === unitById[lesson.unitId].skill)
  const held = buildPlan({ ...emptyOs(), skip: { [DAY]: [lesson.unitId] } }, DAY)
  assert.ok(!blocks(held).some((block) => block.unitId === lesson.unitId || block.unitId === track[track.indexOf(lesson.unitId) + 1]), 'a skipped lesson holds back the lesson that builds on it')
  assert.deepEqual(held.skipped, [lesson.unitId])
})

test('lesson steps add up to the lesson time and adapt to the learner level', () => {
  for (const id of ['py-01', 'sp-01', 'dm-04']) {
    const unit = unitById[id]
    for (const level of LEVEL_IDS) assert.equal(lessonSteps(unit, level).reduce((sum, step) => sum + step.minutes, 0), unit.minutes, `${id} ${level}`)
    const concept = (level) => lessonSteps(unit, level).find((step) => step.id === 'concept').minutes
    assert.ok(concept('beginner') > concept('advanced'))
  }
  assert.ok(!lessonSteps(unitById['py-01']).some((step) => step.id === 'example'), 'no empty example step')
  assert.ok(lessonSteps(unitById['dm-04']).some((step) => step.id === 'example'))
  assert.deepEqual(lessonSteps(unitById['py-01']).map((step) => step.id), ['goal', 'concept', 'practice', 'interview', 'check'])
})

test('the day outline groups blocks into steps and completion follows evidence', () => {
  const now = today(stateWith({}), DAY)
  const outline = dayOutline(now.blocks)
  assert.equal(outline.reduce((sum, step) => sum + step.minutes, 0), now.blocks.reduce((sum, block) => sum + block.minutes, 0))
  assert.ok(outline.some((step) => step.phase === 'learn') && outline.some((step) => step.phase === 'practice'))
  assert.equal(completion(now.blocks).percent, 0)
  assert.equal(dayFocus(now.blocks, () => false).unitId, now.blocks.find((block) => block.kind === 'learn').unitId)
  const all = now.blocks.map((block) => ({ ...block, done: true }))
  assert.deepEqual([completion(all).percent, completion(all).allDone, dayFocus(all, () => false)], [100, true, null])
  assert.deepEqual(completion([]), { minutes: 0, done: 0, percent: 0, allDone: false })
})

test('resume returns the lesson you left mid-way, then today\'s next block', () => {
  const state = stateWith({}, { lessons: { 'sp-01': { step: 3, at: DAY }, 'py-01': { step: 2, at: addDays(DAY, -2) } } })
  const now = today(state, DAY)
  assert.deepEqual(resumeTarget(state, now), { kind: 'lesson', unitId: 'sp-01', step: 3, title: unitById['sp-01'].subtopic })
  const checked = { ...state, os: { ...state.os, events: learn(['sp-01'], DAY, ['learn', 'check']) } }
  assert.equal(resumeTarget(checked, today(checked, DAY)).unitId, 'py-01', 'a finished lesson is not resumed')
  const fresh = stateWith({})
  const target = resumeTarget(fresh, today(fresh, DAY))
  assert.equal(target.kind, 'block')
  assert.equal(target.index, 0)
})

test('progress needs real evidence: reading is not enough, graded solves are', () => {
  const empty = skillReport(stateWith({}), DAY)
  assert.ok(empty.every((skill) => skill.mastery === null && skill.status === 'Not enough evidence yet' && skill.howToImprove))
  const reading = skillReport(stateWith({ events: learn(UNIT_ORDER.filter((id) => unitById[id].skill === 'spark'), DAY) }), DAY).find((skill) => skill.id === 'spark')
  assert.equal(reading.mastery, null, 'opening and reading lessons does not produce a score')
  assert.equal(reading.lessons.studied, reading.lessons.total)
  let state = stateWith({})
  for (const problem of sqlProblems.slice(0, MIN_EVIDENCE)) state = pass(state, problem, DAY)
  const sql = skillReport(state, DAY).find((skill) => skill.id === 'sql')
  assert.equal(sql.solved, MIN_EVIDENCE)
  assert.ok(Number.isInteger(sql.mastery) && sql.mastery > 0)
  assert.equal(sql.basis, 'graded')
  assert.ok(sql.next.label)
})

test('recommendations are explained and come from weak evidence', () => {
  const events = [...learn(['py-01'], addDays(DAY, -3), ['learn', 'practice']), ...rate('py-01', 'Hard', addDays(DAY, -2))]
  const state = stateWith({ events })
  const list = recommendations(state, DAY, today(state, DAY))
  const revise = list.find((item) => item.id === 'revise:py-01')
  assert.ok(revise, JSON.stringify(list))
  assert.match(revise.reason, /rated it Hard/)
  assert.ok(list.every((item) => item.reason && item.action?.tab))
  const problem = sqlProblems[0]
  const mistake = problem.mistakes[0].id
  let lab = stateWith({})
  for (const d of [addDays(DAY, -2), addDays(DAY, -1)]) lab = recordAttempt(lab, problem, { status: 'fail', passed: 1, total: 3, mistakes: [{ id: mistake }], efficiency: [] }, { ms: 60_000, code: 'x' }, d, `${d}T10:00:00.000Z`)
  const repeated = recommendations(lab, DAY, today(lab, DAY))
  assert.ok(repeated.some((item) => item.id.startsWith('mistake:') || item.id.startsWith('concept:')), JSON.stringify(repeated))
})

test('consistency counts active days without resetting for a missed day', () => {
  const os = { ...emptyOs(), events: [{ k: 'u:py-01:learn', d: addDays(DAY, -6) }, { k: 'u:py-02:learn', d: addDays(DAY, -2) }, { k: 'u:py-03:learn', d: DAY }] }
  assert.deepEqual(consistency(os, DAY), { week: 3, month: 3 })
})

test('search finds lessons, problems and your notes, with type filters', () => {
  const index = buildIndex({ 'lesson:dm-04': 'Remember the half-open interval trick', 'lesson:nope': 'ignored' })
  const scd = search(index, 'slowly changing')
  assert.ok(scd.some((entry) => entry.type === 'lesson' && entry.id === 'dm-04'))
  assert.ok(search(index, 'scd', 'problem').every((entry) => entry.type === 'problem'))
  assert.ok(search(index, 'scd', 'problem').some((entry) => entry.id === 'sql-a01'))
  assert.equal(search(index, 'half-open interval', 'note')[0].route[1], 'dm-04')
  assert.ok(!index.some((entry) => entry.id === 'lesson:nope'), 'notes for unknown lessons are not indexed')
  assert.deepEqual(search(index, '   '), [])
  assert.equal(search(index, 'window functions')[0].haystackTitle.includes('window') || search(index, 'window functions')[0].haystack.includes('window'), true)
})

test('older backups gain the new preferences and records; malformed ones are rejected', () => {
  const legacy = { ...initialState(), settings: { weekdayTime: '20:30', weekendTime: '09:00', place: 'Desk', timer: 25 } }
  delete legacy.lessons
  delete legacy.noteFlags
  legacy.os = { events: [{ k: 'u:py-01:learn', d: DAY }], proofs: {}, short: {}, interviewMode: false }
  const restored = validateBackup(JSON.parse(JSON.stringify(legacy)))
  assert.equal(restored.settings.goal, 'job-ready')
  assert.equal(restored.settings.level, 'intermediate')
  assert.equal(restored.settings.place, 'Desk', 'existing settings are kept')
  assert.deepEqual([restored.lessons, restored.noteFlags, restored.os.skip, restored.os.focus], [{}, {}, {}, {}])
  assert.equal(restored.os.events.length, 1, 'events are untouched')
  assert.throws(() => validateBackup({ ...initialState(), settings: { ...initialState().settings, goal: 'get-rich' } }))
  assert.throws(() => validateBackup({ ...initialState(), lessons: { 'py-01': { step: -1, at: DAY } } }))
  assert.throws(() => validateBackup({ ...initialState(), os: { ...emptyOs(), skip: { [DAY]: 'everything' } } }))
  const full = { ...initialState(), lessons: { 'py-01': { step: 2, at: DAY } }, noteFlags: { 'lesson:py-01': true }, notes: { 'lesson:py-01': 'my note' }, os: setEvent(emptyOs(), 'rq:py-01:Good', DAY, true) }
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(full))).lessons, full.lessons)
})
