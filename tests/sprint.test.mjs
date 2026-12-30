import test from 'node:test'
import assert from 'node:assert/strict'
import { addDays, initialState, validateBackup } from '../src/engine.mjs'
import { buildPlan, planFor, UNIT_ORDER } from '../src/os/engine.mjs'
import { unitById } from '../src/data/os/units.mjs'
import { taskById } from '../src/data/os/projectTasks.mjs'
import { endSprint, extendSprint, feasibility, newSprint, pauseSprint, resumeSprint, sprintMilestones, sprintPace, sprintScope, sprintStatus } from '../src/os/sprint.mjs'
import { mergeStates } from '../src/account/sync.mjs'

const DAY = '2026-12-29'
const withSprint = (sprint, minutes = [300, 300], base = initialState()) => ({ ...base, settings: { ...base.settings, weekdayMinutes: minutes[0], weekendMinutes: minutes[1], ...(sprint ? { sprint } : {}) } })
const planned = (plan) => plan.days.flatMap((day) => day.blocks.filter((block) => !block.extra).map((block) => ({ ...block, date: day.date })))

test('without an active sprint the rolling plan is exactly what it was', () => {
  const rolling = buildPlan(initialState().os, DAY, { settings: withSprint(null).settings })
  for (const sprint of [endSprint(newSprint(DAY), DAY), pauseSprint(newSprint(DAY), DAY), newSprint(addDays(DAY, 30))]) {
    assert.deepEqual(buildPlan(initialState().os, DAY, { settings: withSprint(sprint).settings }), rolling, JSON.stringify(sprint))
  }
})

test('a 60-day sprint plan fits each day’s minutes, keeps lesson order and stays in scope', () => {
  const state = withSprint(newSprint(DAY))
  const plan = planFor(state, DAY, { horizon: 60 })
  for (const day of plan.days) assert.ok(day.blocks.filter((block) => !block.extra).reduce((sum, block) => sum + block.minutes, 0) <= day.budget, day.date)
  const blocks = planned(plan)
  const scope = sprintScope(state.settings.sprint)
  const lessons = blocks.filter((block) => block.kind === 'learn').map((block) => block.unitId)
  for (const id of lessons) assert.ok(scope.units.has(id), `${id} is in scope`)
  assert.ok(!lessons.some((id) => ['platform', 'ai'].includes(unitById[id].skill)), 'platform and AI are deferred')
  for (const skill of ['python', 'spark', 'aws']) {
    const order = lessons.filter((id) => unitById[id].skill === skill)
    assert.deepEqual(order, UNIT_ORDER.filter((id) => order.includes(id)), `${skill} lessons keep prerequisite order`)
  }
  const projects = blocks.filter((block) => block.kind === 'project').flatMap((block) => block.chunks.map((chunk) => taskById[chunk.taskId].project))
  assert.deepEqual([...new Set(projects)].sort(), ['lakehouse', 'warehouse'])
  assert.equal(plan.tasksUnscheduled.length, 0, 'both projects fit at five hours a day')
  const firstQuarter = blocks.filter((block) => block.date < addDays(DAY, 15))
  assert.ok(!firstQuarter.some((block) => ['project', 'mock'].includes(block.kind)), 'weeks 1–2 are SQL and Python first')
  const sqlPython = firstQuarter.filter((block) => block.skill === 'sql' || block.kind === 'sql' || block.skill === 'python' || unitById[block.unitId]?.skill === 'python')
  assert.ok(sqlPython.reduce((sum, block) => sum + block.minutes, 0) > firstQuarter.reduce((sum, block) => sum + block.minutes, 0) / 2, 'SQL and Python take most of the first two weeks')
  const mocks = blocks.filter((block) => block.kind === 'mock')
  assert.ok(mocks.length >= 8 && mocks.every((block) => block.date >= addDays(DAY, 42)), 'mocks come in the final weeks')
  assert.equal(mocks[0].mockId, 'mock-behavioral', 'the behavioural round is rehearsed first')
})

test('an Amazon target keeps AWS and the lakehouse and defers the Snowflake warehouse project', () => {
  const sprint = newSprint(DAY, { focus: 'company', company: 'amazon' })
  const scope = sprintScope(sprint)
  assert.deepEqual(scope.projects, ['lakehouse'])
  assert.ok(scope.units.has('aws-07') && scope.units.has('aws-08'), 'Redshift and Kinesis lessons are included')
  assert.ok(!scope.mocks.includes('mock-snowflake'))
  const weeks = sprintMilestones(withSprint(sprint), sprint, DAY)
  assert.ok(weeks.some((week) => week.week <= 8 && week.criteria.some((item) => /16 Amazon Leadership Principles/.test(item.label))), 'full Leadership Principles coverage is due by the projects phase')
})

test('feasibility says when a sprint does not fit and each suggested fix makes it fit', () => {
  const sprint = newSprint(DAY)
  const state = withSprint(sprint, [120, 360])
  const check = feasibility(state, sprint, DAY)
  assert.equal(check.fits, false)
  assert.ok(check.required > check.available)
  assert.ok(feasibility(state, sprint, DAY, { ...state.settings, weekdayMinutes: check.perDay.weekday, weekendMinutes: check.perDay.weekend }).fits, 'more time per day')
  assert.ok(feasibility(state, { ...sprint, days: sprint.days + check.extraDays }, DAY).fits, 'a longer sprint')
  assert.ok(check.lean.required < check.required && check.lean.deferred.some((item) => /orders warehouse/i.test(item.label)), 'a lean scope that says what is deferred')
  assert.ok(check.deferred.some((item) => /Platform/.test(item.label)), 'deferred work is listed, never silently dropped')
})

test('missed days re-plan the rest of the sprint and pace shows the gap from evidence', () => {
  const sprint = newSprint(DAY)
  const state = withSprint(sprint)
  const later = addDays(DAY, 10)
  assert.equal(sprintStatus(sprint, later).day, 11)
  const plan = planFor(state, later, { horizon: 50 })
  assert.equal(plan.days.length, 50)
  assert.ok(planned(plan).some((block) => block.kind === 'learn'), 'the remaining days still teach')
  const pace = sprintPace(state, sprint, later)
  assert.equal(pace.tone, 'behind')
  assert.match(pace.label, /^Behind by ~\d+ h$/)
  const before = feasibility(state, sprint, DAY)
  const after = feasibility(state, sprint, later)
  assert.equal(after.required, before.required, 'the same work remains')
  assert.ok(after.available < before.available, 'with less time to do it')
})

test('pause, resume, extend and end move dates but never touch study data', () => {
  const sprint = newSprint(DAY)
  const paused = pauseSprint(sprint, addDays(DAY, 4))
  assert.equal(sprintStatus(paused, addDays(DAY, 9)).day, 5, 'a paused sprint keeps its day')
  assert.equal(sprintStatus(paused, addDays(DAY, 9)).paused, true)
  const resumed = resumeSprint(paused, addDays(DAY, 9))
  assert.equal(resumed.shift, 5)
  assert.equal(sprintStatus(resumed, addDays(DAY, 9)).day, 5)
  assert.equal(sprintStatus(resumed, addDays(DAY, 9)).end, addDays(DAY, 64), 'the end moves by the paused days')
  assert.equal(sprintStatus(extendSprint(sprint, DAY, 7), DAY).end, addDays(DAY, 66))
  const ended = endSprint(sprint, addDays(DAY, 3))
  assert.equal(sprintStatus(ended, addDays(DAY, 3)).ended, true)
  assert.equal(sprintStatus(sprint, addDays(DAY, 60)).ended, true, 'a sprint ends after its last day')
  const reopened = extendSprint(ended, addDays(DAY, 70), 14)
  assert.equal(reopened.endedOn, undefined)
  assert.equal(sprintStatus(reopened, addDays(DAY, 70)).end, addDays(DAY, 83))
  assert.equal(sprint.endedOn, undefined, 'the original object is not mutated')
})

test('backups round-trip with and without a sprint; a damaged sprint is rejected and settings sync newer-wins', () => {
  const state = withSprint(newSprint(DAY, { focus: 'company', company: 'visa' }))
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(state))).settings.sprint, state.settings.sprint)
  assert.equal(validateBackup(JSON.parse(JSON.stringify(initialState()))).settings.sprint, undefined)
  assert.throws(() => validateBackup({ ...state, settings: { ...state.settings, sprint: { start: 'soon', days: 60, focus: 'job-ready' } } }), /sprint/)
  assert.throws(() => validateBackup({ ...state, settings: { ...state.settings, sprint: { ...state.settings.sprint, days: 2 } } }), /sprint/)
  const merged = mergeStates(initialState(), state, { localTime: 1, remoteTime: 2 })
  assert.deepEqual(merged.settings.sprint, state.settings.sprint)
  assert.equal(mergeStates(initialState(), state, { localTime: 3, remoteTime: 2 }).settings.sprint, undefined)
})
