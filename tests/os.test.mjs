import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { addDays, initialState, validateBackup } from '../src/engine.mjs'
import { units, unitById } from '../src/data/os/units.mjs'
import { dsaDays, problems, problemList, PREMIUM } from '../src/data/os/dsa.mjs'
import { sqlDays } from '../src/data/os/sql.mjs'
import { projectTasks, taskById } from '../src/data/os/projectTasks.mjs'
import { incidents } from '../src/data/incidents.mjs'
import { resources, kits, SKILLS } from '../src/data/os/resources.mjs'
import { sqlProblems } from '../src/data/lab/sqlProblems.mjs'
import {
  UNIT_ORDER,
  HORIZON,
  buildPlan,
  credit,
  toggleEvent,
  indexEvents,
  readiness,
  band,
  today,
  streak,
  level,
  xpTotal,
  blockDone,
  emptyOs,
  milestones,
  badges,
  trackWeights,
  budgetFor,
  itemsForSkill,
  tierLists,
  itemScore,
  planFor,
} from '../src/os/engine.mjs'
import { describe as describeBlock } from '../src/os/describe.mjs'
import { squadNews, squadStats } from '../src/os/squad.mjs'
import { recordAttempt, emptyLab, labProblemById } from '../src/lab/mastery.mjs'
import { acknowledge, baselineBadges, trackAchievements } from '../src/os/achievements.mjs'
import { awardFor, stories } from '../src/os/awardContent.mjs'

const DAY = '2026-12-07'
const withEvents = (events) => ({ ...emptyOs(), events })
const learnAll = (ids, date) => ids.flatMap((id) => ['learn', 'practice', 'check'].map((part) => ({ k: `u:${id}:${part}`, d: date })))
const stateWith = (os, extra = {}) => ({ ...initialState(), os, ...extra })
const planned = (plan) => plan.days.flatMap((day) => day.blocks)
const skillOf = (block) => block.skill || unitById[block.unitId]?.skill || (block.sqlId ? 'sql' : block.dsaId ? 'dsa' : null)
const minutesBy = (blocks, skill) => blocks.filter((block) => skillOf(block) === skill).reduce((sum, block) => sum + block.minutes, 0)
const pass = (state, problem, date, extra = {}) =>
  recordAttempt(state, problem, { status: 'pass', passed: 3, total: 3, mistakes: [], efficiency: [] }, { ms: 60_000, code: problem.solution, ...extra }, date, `${date}T10:00:00.000Z`)

test('a local unlock queues once; undo, re-earn, preference changes and old backups do not replay it', () => {
  const edit = (state) => trackAchievements(state, { ...state, os: toggleEvent(state.os, 'u:py-01:learn', DAY) }, DAY)
  const earned = edit(initialState())
  assert.deepEqual(earned.pendingBadges, ['first'])
  assert.deepEqual(edit(earned).pendingBadges, [], 'an undone award is not presented')
  const shown = acknowledge(earned, ['first'], awardFor(earned, DAY, 'first').wisdom.source)
  assert.deepEqual(edit(edit(shown)).pendingBadges, [])
  const old = initialState()
  delete old.acknowledgedBadges
  delete old.pendingBadges
  old.os = earned.os
  const restored = baselineBadges(validateBackup(old), DAY)
  assert.deepEqual(restored.acknowledgedBadges, ['first'])
  assert.deepEqual(edit(edit(restored)).pendingBadges, [])
  const muted = initialState()
  muted.settings.celebrations = false
  const silent = edit(muted)
  assert.deepEqual(silent.pendingBadges, [])
  assert.deepEqual(silent.acknowledgedBadges, ['first'])
  assert.throws(() => validateBackup({ ...shown, pendingBadges: [17] }), /badge history/)
  assert.throws(() => validateBackup({ ...shown, settings: { ...shown.settings, badgeSound: 'on' } }), /celebration preferences/)
})

test('deferred awards survive a device restore in order and use current evidence for the next goal', () => {
  const state = stateWith(withEvents(Array.from({ length: 6 }, (_, n) => ({ k: 'dr:cards', d: addDays(DAY, n - 6) }))))
  const previous = baselineBadges(state, DAY)
  const next = trackAchievements(previous, { ...previous, os: toggleEvent(previous.os, 'mk:today', DAY), mocks: [{ date: DAY, scores: [2, 2, 2, 2], average: 2 }] }, DAY)
  const restored = baselineBadges(validateBackup(JSON.parse(JSON.stringify(next))), DAY)
  assert.deepEqual(restored.pendingBadges, ['streak-7', 'mock-1'])
  const award = awardFor(restored, DAY, restored.pendingBadges[0])
  assert.equal(award.goal.label, '7/30')
  const after = acknowledge(restored, [award.id], award.wisdom.source)
  assert.deepEqual(after.pendingBadges, ['mock-1'])
  assert.equal(awardFor(after, DAY, 'mock-1').goal.label, '1/3')
  assert.notEqual(awardFor(after, DAY, 'streak-7').wisdom.source, award.wisdom.source)
  assert.equal(awardFor(after, DAY, 'streak-30'), null)
})

test('every earned badge has its own evidence, named greeting and sourced wisdom', () => {
  const events = [
    ...learnAll(units.map((unit) => unit.id), DAY),
    ...projectTasks.map(({ id }) => ({ k: `t:${id}`, d: DAY })),
    ...[...Object.values(problems), ...sqlDays.flatMap((day) => day.problems)].map(({ id }) => ({ k: `p:${id}`, d: DAY })),
    ...Array.from({ length: 29 }, (_, i) => ({ k: 'dr:cards', d: addDays(DAY, -i - 1) })),
    ...Array.from({ length: 3 }, (_, i) => ({ k: 'rq:py-01:Good', d: addDays(DAY, -i) })),
    { k: 'dr:cards', d: addDays(DAY, -40) },
  ]
  let state = stateWith(withEvents(events), { mocks: Array.from({ length: 3 }, () => ({ average: 2 })) })
  state.settings.name = 'Jagan'
  state.os.proofs = Object.fromEntries(projectTasks.map((task) => [task.id, 'Recorded test result']))
  const incident = incidents[0]
  const correct = incident.options.find((option) => option.correct).id
  state.incidents[incident.id] = { firstChoice: correct, choice: correct, completed: DAY, fix: 'Repair the batch and compare totals.' }
  const first = sqlProblems[0]
  for (const hour of ['08', '09']) {
    state = recordAttempt(state, first, { status: 'fail', passed: 0, total: 2, mistakes: [first.mistakes[0]] }, {}, DAY, `${DAY}T${hour}:00:00.000Z`)
  }
  state = pass(state, sqlProblems[1], addDays(DAY, -7))
  for (const id of ['sql-i03', 'sql-i04', 'sql-i11']) state = pass(state, labProblemById[id], DAY)
  for (const skill of ['sql', 'python']) {
    for (const problem of Object.values(labProblemById).filter((item) => item.skill === skill).slice(0, 10)) state = pass(state, problem, DAY)
  }
  const evidence = new Set()
  const portraits = new Map()
  for (const badge of badges(state, DAY)) {
    const award = awardFor(state, DAY, badge.id)
    assert.ok(award && stories[badge.id], badge.title)
    assert.match(award.greeting, /Jagan/)
    assert.ok(award.wisdom.author && award.wisdom.source && award.wisdom.text)
    const { portrait, author, source } = award.wisdom
    assert.ok(source.endsWith(` ${stories[badge.id].passage}`), `${badge.id} has a matching passage`)
    assert.ok(existsSync(new URL(`../public/mentors/${portrait}.png`, import.meta.url)), author)
    portraits.set(author, portrait)
    assert.ok(!evidence.has(award.evidence), badge.title)
    evidence.add(award.evidence)
  }
  assert.equal(new Set(portraits.values()).size, 7)
})

test('the personal SQL award names the independent solve, not the earlier assisted pass', () => {
  const state = initialState()
  state.settings.name = '   '
  const [assisted, independent] = sqlProblems
  state.lab.hints[assisted.id] = 1
  state.lab.helped[assisted.id] = DAY
  const earned = pass(pass(state, assisted, DAY), independent, DAY)
  const award = awardFor(earned, DAY, 'query')
  assert.ok(award.evidence.includes(independent.title))
  assert.ok(!award.evidence.includes(assisted.title))
  assert.doesNotMatch(award.greeting, /,/)
  const replay = awardFor(acknowledge(earned, ['query'], award.wisdom.source), DAY, 'query')
  assert.equal(replay.wisdom.author, award.wisdom.author)
  assert.notEqual(replay.wisdom.source, award.wisdom.source)
  assert.equal(replay.evidence, award.evidence)
})

test('ids are unique and every reference resolves', () => {
  const ids = [...units.map((u) => u.id), ...dsaDays.map((d) => d.id), ...sqlDays.map((d) => d.id), ...projectTasks.map((t) => t.id)]
  assert.equal(new Set(ids).size, ids.length)
  const problemIds = [...Object.values(problems).map((p) => p.id), ...sqlDays.flatMap((d) => d.problems.map((p) => p.id))]
  assert.equal(new Set(problemIds).size, problemIds.length, 'DSA and SQL problem ids must not collide')
  for (const unit of units) for (const id of unit.read) assert.ok(resources[id], `${unit.id} reads unknown ${id}`)
  for (const day of sqlDays) assert.ok(resources[day.read], `${day.id} reads unknown ${day.read}`)
  for (const skill of SKILLS)
    for (const key of ['docs', 'tutorial', 'github', 'interview']) assert.ok(resources[kits[skill.id][key]], `${skill.id} kit ${key}`)
  for (const task of projectTasks) {
    for (const dep of task.depends) assert.ok(taskById[dep], `${task.id} depends on ${dep}`)
    for (const id of task.after) assert.ok(unitById[id], `${task.id} after ${id}`)
  }
})

test('no LeetCode Premium problem is scheduled and Hard problems are optional', () => {
  for (const day of dsaDays)
    for (const problem of problemList(day)) {
      assert.ok(!PREMIUM.includes(problem.num), `${day.id} has premium ${problem.num}`)
      if (problem.level === 'Hard') assert.ok(problem.optional)
    }
})

test('unit order covers every unit exactly once', () => {
  assert.equal(new Set(UNIT_ORDER).size, UNIT_ORDER.length)
  assert.deepEqual([...UNIT_ORDER].sort(), units.map((u) => u.id).sort())
})

test('unit extras are label and text pairs, not resource ids', () => {
  for (const unit of units)
    for (const extra of unit.extras) assert.ok(Array.isArray(extra) && extra.length === 2 && extra.every((part) => typeof part === 'string'), unit.id)
})

test('every lesson teaches, practises, asks interview questions and has a mastery check', () => {
  const skills = new Set(SKILLS.map((skill) => skill.id))
  for (const unit of units) {
    assert.ok(skills.has(unit.skill), `${unit.id} skill`)
    for (const field of ['learn', 'code', 'lab', 'outcome', 'check']) assert.ok(unit[field]?.length > 20, `${unit.id} ${field}`)
    assert.ok(unit.interview.length >= 2, `${unit.id} needs interview questions`)
    assert.ok(unit.read.length >= 1, `${unit.id} needs a resource`)
  }
})

test('the data modeling track is planned and its mastery checks build readiness', () => {
  const modelingUnits = units.filter((u) => u.skill === 'modeling').map((u) => u.id)
  assert.ok(minutesBy(planned(buildPlan(emptyOs(), DAY)), 'modeling') > 0, 'modeling lessons appear in the 14-day forecast')
  const before = readiness(emptyOs(), [], DAY).skills.find((skill) => skill.id === 'modeling')
  const after = readiness(withEvents(learnAll(modelingUnits, DAY)), [], DAY).skills.find((skill) => skill.id === 'modeling')
  assert.equal(before.value, 0)
  assert.equal(after.value, 100)
})

test('there is no end date: any day, including years ahead, gets a full rolling plan', () => {
  for (const date of ['2026-11-05', '2027-02-01', '2030-06-15']) {
    const plan = buildPlan(emptyOs(), date)
    assert.equal(plan.days.length, HORIZON)
    assert.equal(plan.days[0].date, date)
    assert.equal(plan.days.at(-1).date, addDays(date, HORIZON - 1))
    assert.ok(plan.days.every((day) => day.blocks.length > 0), date)
  }
})

test('every planned day fits its budget and uses most of it', () => {
  const plan = buildPlan(emptyOs(), DAY)
  for (const day of plan.days) {
    const used = day.blocks.reduce((sum, block) => sum + block.minutes, 0)
    assert.ok(used <= day.budget, `${day.date} plans ${used} of ${day.budget}`)
    assert.equal(day.free, day.budget - used)
    assert.ok(day.free < 50, `${day.date} leaves ${day.free} minutes unplanned`)
  }
  assert.equal(plan.days.find((day) => !day.weekend).budget, 120)
  assert.equal(plan.days.find((day) => day.weekend).budget, 360)
})

test("the minutes you choose today drive today's plan, and 30 minutes still includes SQL", () => {
  const os = { ...emptyOs(), daily: { [DAY]: 30 } }
  const now = today(stateWith(os), DAY)
  assert.equal(now.budget, 30)
  assert.equal(now.chosen, true)
  assert.ok(now.blocks.reduce((sum, block) => sum + block.minutes, 0) <= 30)
  assert.ok(now.blocks.some((block) => block.kind === 'lab' && block.skill === 'sql'))
  assert.equal(budgetFor({ ...emptyOs(), short: { [DAY]: true } }, initialState().settings, DAY), 30, 'legacy 30-minute toggle still works')
  const custom = today(stateWith(emptyOs(), { settings: { ...initialState().settings, weekdayMinutes: 60 } }), DAY)
  assert.equal(custom.budget, 60)
})

test('SQL and Python lead, and a weak skill gets more time than a strong one', () => {
  const blocks = planned(buildPlan(emptyOs(), DAY))
  const sql = minutesBy(blocks, 'sql')
  for (const skill of ['spark', 'databricks', 'aws', 'snowflake', 'airflow', 'dsa']) assert.ok(sql > minutesBy(blocks, skill), `SQL beats ${skill}`)
  const strongSql = trackWeights([{ id: 'sql', value: 100 }])
  const weakSql = trackWeights([{ id: 'sql', value: 0 }])
  assert.ok(weakSql.sql > strongSql.sql * 2)
  const ready = SKILLS.map((skill) => ({ id: skill.id, value: skill.id === 'sql' ? 100 : 0 }))
  const shifted = planned(buildPlan(emptyOs(), DAY, { readinessSkills: ready }))
  assert.ok(minutesBy(shifted, 'sql') < sql)
})

test('a skill you skipped this week gets priority today', () => {
  const sqlHeavy = withEvents(sqlProblems.slice(0, 6).map((problem, i) => ({ k: `lp:${problem.id}`, d: addDays(DAY, -1 - (i % 3)) })))
  const balanced = buildPlan(emptyOs(), DAY, { horizon: 1 })
  const afterSql = buildPlan(sqlHeavy, DAY, { horizon: 1 })
  assert.ok(minutesBy(afterSql.days[0].blocks, 'sql') < minutesBy(balanced.days[0].blocks, 'sql'))
})

test('graded lab problems are planned, completed by an independent pass and come back for spaced review', () => {
  const first = sqlProblems[0]
  let state = stateWith(emptyOs())
  const plan = today(state, DAY)
  const block = plan.blocks.find((item) => item.kind === 'lab' && item.problemId === first.id)
  assert.ok(block, 'the first SQL Lab problem is on day one')
  state = pass(state, first, DAY)
  assert.ok(blockDone(block, indexEvents(state.os), DAY))
  assert.ok(today(state, DAY).blocks.find((item) => item.problemId === first.id).done, "stays on today's plan as done")
  assert.ok(!today(state, addDays(DAY, 1)).blocks.some((item) => item.problemId === first.id && !item.review), 'not taught again')
  const review = today(state, addDays(DAY, 3)).blocks.find((item) => item.problemId === first.id)
  assert.equal(review?.review, true, 'due for a re-solve after 3 days')
  const hinted = { ...state, lab: { ...state.lab, hints: { [sqlProblems[1].id]: 1 }, helped: { [sqlProblems[1].id]: DAY } } }
  const assisted = pass(hinted, sqlProblems[1], DAY)
  assert.ok(!assisted.os.events.some((event) => event.k === `lp:${sqlProblems[1].id}`), 'a pass with hints is not an independent solve')
})

test("ticking blocks never reorders or swaps today's plan", () => {
  const strip = (blocks) => blocks.map(({ done, ...block }) => block)
  let state = stateWith(emptyOs())
  const morning = today(state, DAY)
  const learn = morning.blocks.find((block) => block.kind === 'learn')
  const lab = morning.blocks.findLast((block) => block.kind === 'lab')
  assert.ok(morning.blocks.indexOf(learn) > 0, 'the learn block is not first, so a reorder would show')
  state = { ...state, os: { ...state.os, events: learnAll([learn.unitId], DAY) } }
  state = pass(state, labProblemById[lab.problemId], DAY)
  const later = today(state, DAY)
  assert.deepEqual(strip(later.blocks), strip(morning.blocks))
  assert.ok(later.blocks.find((block) => block.unitId === learn.unitId).done)
  assert.ok(later.blocks.find((block) => block.problemId === lab.problemId).done)
})

test('work done today outside the plan is added as unplanned and leaves the forecast', () => {
  const state = stateWith(emptyOs())
  const plan = today(state, DAY)
  const ahead = plan.plan.days.slice(3).flatMap((day) => day.blocks).find((block) => block.kind === 'learn')
  const done = { ...state, os: { ...state.os, events: learnAll([ahead.unitId], DAY) } }
  const now = today(done, DAY)
  assert.deepEqual(now.blocks.slice(0, plan.blocks.length).map((block) => block.unitId || block.problemId), plan.blocks.map((block) => block.unitId || block.problemId))
  const extra = now.blocks.at(-1)
  assert.equal(extra.unitId, ahead.unitId)
  assert.equal(extra.extra, true)
  assert.equal(extra.done, true)
  assert.ok(!now.plan.days.slice(1).some((day) => day.blocks.some((block) => block.unitId === ahead.unitId)), 'not planned again')
})

test('every block answers what, why, how long, resource or steps, problem and mastery', () => {
  for (const day of buildPlan(emptyOs(), DAY).days)
    for (const block of day.blocks) {
      const info = describeBlock(block)
      assert.ok(info.title, `${day.date} ${block.kind} title`)
      assert.ok(info.why, `${day.date} ${block.kind} why`)
      assert.ok(info.minutes > 0, `${day.date} ${block.kind} minutes`)
      assert.ok(info.problem?.title, `${day.date} ${block.kind} problem`)
      assert.ok(info.mastered, `${day.date} ${block.kind} mastered`)
      if (['learn', 'dsa', 'sql'].includes(block.kind)) assert.ok(info.resource?.url, `${day.date} ${block.kind} resource`)
    }
})

test('project tasks respect dependencies and learning prerequisites', () => {
  const learned = withEvents(learnAll(UNIT_ORDER.slice(0, 20), addDays(DAY, -10)))
  const plan = buildPlan(learned, DAY, { horizon: 28 })
  const seen = {}
  const learnedOn = Object.fromEntries(UNIT_ORDER.slice(0, 20).map((id) => [id, addDays(DAY, -10)]))
  for (const day of plan.days)
    for (const block of day.blocks) {
      if (block.kind === 'learn') learnedOn[block.unitId] ??= day.date
      if (block.kind !== 'project') continue
      for (const chunk of block.chunks) {
        const task = taskById[chunk.taskId]
        for (const dep of task.depends) assert.ok(seen[dep] && seen[dep] <= day.date, `${task.id} before ${dep}`)
        for (const id of task.after) assert.ok(learnedOn[id] && learnedOn[id] <= day.date, `${task.id} before learning ${id}`)
        if (!chunk.partial) seen[task.id] = day.date
      }
    }
  assert.ok(Object.keys(seen).length > 0, 'weekends schedule project work')
})

test('credits are fixed per event and unknown keys earn nothing', () => {
  assert.deepEqual(credit('u:py-01:learn'), { m: 20, x: 10 })
  assert.deepEqual(credit('u:py-01:check'), { m: 10, x: 30 })
  assert.deepEqual(credit('t:p1-00'), { m: 0, x: 50 })
  assert.deepEqual(credit(`lp:${sqlProblems[0].id}`), { m: sqlProblems[0].minutes, x: 15 })
  assert.deepEqual(credit(`la:${sqlProblems[0].id}`), { m: 5, x: 0 })
  assert.deepEqual(credit('zz:nothing'), { m: 0, x: 0 })
  assert.deepEqual(credit('u:missing:learn'), { m: 0, x: 0 })
  assert.deepEqual(credit('lp:missing'), { m: 0, x: 0 })
})

test('toggle is idempotent for one-off keys and per-date for recalls', () => {
  let os = toggleEvent(emptyOs(), 'p:x', DAY)
  os = toggleEvent(os, 'p:x', addDays(DAY, 1))
  assert.equal(os.events.length, 0)
  os = toggleEvent(emptyOs(), 'rv:py-01', DAY)
  os = toggleEvent(os, 'rv:py-01', addDays(DAY, 1))
  assert.equal(os.events.length, 2)
})

test('readiness rewards practice and recall, not reading, and decays without recall', () => {
  assert.equal(band(75).id, 'green')
  assert.equal(band(74).id, 'yellow')
  assert.equal(band(44).id, 'red')
  assert.equal(readiness(emptyOs(), [], DAY).overall, 0)
  const sparkUnits = units.filter((u) => u.skill === 'spark').map((u) => u.id)
  const readOnly = withEvents(sparkUnits.map((id) => ({ k: `u:${id}:learn`, d: DAY })))
  assert.equal(readiness(readOnly, [], DAY).skills.find((s) => s.id === 'spark').value, 10, 'reading everything is worth 10%')
  const os = withEvents(learnAll(sparkUnits, DAY))
  assert.equal(readiness(os, [], addDays(DAY, 5)).skills.find((s) => s.id === 'spark').value, 100)
  assert.equal(readiness(os, [], addDays(DAY, 30)).skills.find((s) => s.id === 'spark').value, 75, 'recall halves after 21 days')
})

test('SQL readiness is mostly graded evidence; ticking external problems alone stays at or below 30%', () => {
  const ticked = withEvents(sqlDays.flatMap((day) => [...day.problems.map((p) => ({ k: `p:${p.id}`, d: DAY })), ...day.problems.map((p) => ({ k: `r:${p.id}`, d: DAY }))]))
  const sql = readiness(ticked, [], DAY).skills.find((s) => s.id === 'sql')
  assert.equal(sql.evidence, 'graded')
  assert.ok(sql.value <= 30, `ticks alone gave ${sql.value}`)
  let state = stateWith(emptyOs())
  for (const problem of sqlProblems.slice(0, 8)) state = pass(state, problem, DAY)
  const graded = readiness(state.os, [], DAY, state.lab).skills.find((s) => s.id === 'sql')
  assert.ok(graded.graded > 0 && graded.value > 0)
  assert.equal(readiness(emptyOs(), [], DAY).skills.find((s) => s.id === 'spark').evidence, 'self-reported')
})

test('missing three days shows the comeback state and nothing is skipped or dropped', () => {
  const start = '2026-11-05'
  const os = withEvents(learnAll(['py-01'], start))
  const date = addDays(start, 4)
  const now = today(stateWith(os), date)
  assert.equal(now.missed, 3)
  assert.equal(now.comeback, true)
  const learnIds = planned(now.plan).filter((b) => b.kind === 'learn').map((b) => b.unitId)
  assert.ok(learnIds.includes('py-02'), 'next Python unit is still planned')
  assert.ok(!learnIds.includes('py-01'), 'learned units are not repeated')
  assert.equal(today(stateWith(emptyOs()), DAY).missed, 0, 'a brand-new user is not "behind"')
})

test('streak freeze covers one missed day after a 7-day run', () => {
  const events = Array.from({ length: 7 }, (_, i) => ({ k: `rv:py-0${(i % 9) + 1}`, d: addDays(DAY, i) }))
  events.push({ k: 'rv:py-01', d: addDays(DAY, 8) })
  const st = streak(withEvents(events), addDays(DAY, 8))
  assert.equal(st.current, 8)
  assert.deepEqual(st.frozen, [addDays(DAY, 7)])
})

test('levels and XP derive from events, with a proof bonus', () => {
  assert.equal(level(0).value, 1)
  assert.equal(level(60).value, 2)
  const os = { ...withEvents([{ k: 't:p1-00', d: DAY }]), proofs: { 'p1-00': 'https://github.com/me/retail-lakehouse/commit/abc' } }
  assert.equal(xpTotal(os), 75)
})

test('interview mode schedules only Must-know topics', () => {
  const plan = buildPlan({ ...emptyOs(), interviewMode: true }, DAY, { horizon: 28 })
  const tiers = planned(plan).filter((b) => b.kind === 'learn').map((b) => unitById[b.unitId].tier)
  assert.ok(tiers.length > 0 && tiers.every((tier) => tier === 'must'))
  assert.ok(plan.filtered.length > 0)
})

test('milestones have no dates and fill only from evidence', () => {
  const marks = milestones(stateWith(emptyOs()), DAY)
  assert.ok(marks.every((mark) => !('date' in mark) && mark.progress === 0))
  let state = stateWith(emptyOs())
  for (const problem of sqlProblems.filter((p) => p.level === 'foundation')) state = pass(state, problem, DAY)
  assert.equal(milestones(state, DAY).find((mark) => mark.id === 'sql-foundation').done, true)
})

test('backups gain os and lab records, validate daily minutes and reject malformed lab data', () => {
  const legacy = { ...initialState() }
  delete legacy.os
  delete legacy.lab
  const restored = validateBackup(legacy)
  assert.deepEqual(restored.os, emptyOs())
  assert.deepEqual(restored.lab, emptyLab())
  assert.throws(() => validateBackup({ ...initialState(), os: { events: 'nope', proofs: {}, short: {}, interviewMode: false } }))
  assert.throws(() => validateBackup({ ...initialState(), os: { ...emptyOs(), proofs: { 'not-a-task': 'x' } } }))
  assert.throws(() => validateBackup({ ...initialState(), os: { ...emptyOs(), daily: { [DAY]: 5 } } }))
  assert.throws(() => validateBackup({ ...initialState(), lab: { attempts: [{ id: 'x' }] } }))
  const oldOs = { events: [{ k: 'p:x', d: DAY }], proofs: {}, short: {}, interviewMode: false }
  assert.deepEqual(validateBackup({ ...initialState(), os: oldOs }).os.daily, {}, 'pre-2.0 os records gain an empty daily map')
  const withAttempt = pass(stateWith(emptyOs()), sqlProblems[0], DAY)
  const roundTrip = validateBackup(JSON.parse(JSON.stringify(withAttempt)))
  assert.equal(roundTrip.lab.attempts.length, 1)
  assert.equal(roundTrip.os.events.length, withAttempt.os.events.length)
})

const tick = (state, key, date) => stateWith(toggleEvent(state.os, key, date), { lab: state.lab })

test('squad news announces the strongest unit part, problems, graded solves and tasks done today', () => {
  const start = stateWith(emptyOs())
  const practised = stateWith(toggleEvent(toggleEvent(emptyOs(), 'u:py-01:learn', DAY), 'u:py-01:practice', DAY))
  assert.deepEqual(squadNews(start, practised, DAY).map((item) => item.ref), ['u:py-01:practice'])
  const dsa = Object.values(problems)[0]
  const solved = tick(start, `p:${dsa.id}`, DAY)
  const [news] = squadNews(start, solved, DAY)
  assert.equal(news.kind, 'problem')
  assert.match(news.title, /^solved DSA /)
  const graded = pass(start, sqlProblems[0], DAY)
  assert.ok(squadNews(start, graded, DAY).some((item) => item.ref === `lp:${sqlProblems[0].id}` && /SQL Lab/.test(item.title)))
  assert.equal(squadNews(start, tick(start, 't:p1-00', DAY), DAY)[0].kind, 'task')
  assert.deepEqual(squadNews(solved, start, DAY), [], 'unticking is silent')
  assert.deepEqual(squadNews(start, tick(start, `p:${dsa.id}`, addDays(DAY, -1)), DAY), [], 'other days are silent')
})

function complete(state, block) {
  if (block.kind === 'lab') return pass(state, sqlProblems.find((p) => p.id === block.problemId), DAY)
  if (block.kind === 'learn') return tick(tick(state, `u:${block.unitId}:learn`, DAY), `u:${block.unitId}:practice`, DAY)
  if (block.kind === 'revise') return block.unitIds.reduce((next, id) => tick(next, `rv:${id}`, DAY), state)
  throw new Error(`unexpected block ${block.kind}`)
}

test('squad news skips bulk imports and announces finished days and streak marks', () => {
  const start = stateWith({ ...emptyOs(), daily: { [DAY]: 30 } })
  const imported = stateWith(withEvents(learnAll(['py-01', 'py-02', 'py-03'], DAY)))
  assert.deepEqual(squadNews(start, imported, DAY), [])
  const blocks = today(start, DAY).blocks
  assert.ok(blocks.length >= 2)
  let almost = start
  for (const block of blocks.slice(0, -1)) almost = complete(almost, block)
  assert.ok(!today(almost, DAY).blocks.every((block) => block.done))
  const finished = complete(almost, blocks.at(-1))
  assert.ok(squadNews(almost, finished, DAY).some((item) => item.ref === `plan:${DAY}`))
  const twoDays = stateWith(withEvents([{ k: 'rv:py-01', d: DAY }, { k: 'rv:py-02', d: addDays(DAY, 1) }]))
  const third = tick(twoDays, 'rv:py-03', addDays(DAY, 2))
  assert.deepEqual(squadNews(twoDays, third, addDays(DAY, 2)).map((item) => item.ref), [`streak:3:${addDays(DAY, 2)}`])
})

test('squad stats publish numbers only, never notes, proofs or code', () => {
  const os = { ...withEvents([{ k: 't:p1-00', d: DAY }]), proofs: { 'p1-00': 'private proof text' } }
  const stats = squadStats(pass(stateWith(os), sqlProblems[0], DAY), DAY)
  assert.deepEqual(Object.keys(stats).sort(), ['best', 'date', 'done', 'level', 'minutes', 'ready', 'streak', 'total', 'xp'])
  assert.ok(Object.values(stats).every((value) => typeof value === 'number' || value === DAY))
  assert.equal(stats.streak, 1)
})

test('the forecast carries unfitted and skipped graded reviews without moving the fixed day', () => {
  let state = initialState()
  const ids = ['sql-a01', 'sql-a02', 'sql-a03', 'sql-f01', 'sql-f02']
  for (const id of ids) state = pass(state, labProblemById[id], addDays(DAY, -5))
  state.os.daily[DAY] = 30
  state.os.skip[DAY] = ['sql-f01']
  const plan = planFor(state, DAY)
  const reviews = planned(plan).filter((b) => b.review).map((b) => b.problemId)
  assert.deepEqual(reviews.sort(), [...ids].sort())
  assert.ok(!plan.days[0].blocks.some((b) => b.problemId === 'sql-f01'))
  for (const day of plan.days) assert.ok(day.blocks.reduce((sum, block) => sum + block.minutes, 0) <= day.budget)
  const scheduled = plan.days[0].blocks.find((b) => b.review)
  const retried = pass(state, labProblemById[scheduled.problemId], DAY)
  const updated = planFor(retried, DAY)
  assert.deepEqual(updated.days[0].blocks, plan.days[0].blocks)
  assert.ok(updated.days.slice(7).some((day) => day.blocks.some((b) => b.review && b.problemId === scheduled.problemId)))
  const long = pass(initialState(), labProblemById['sql-a01'], addDays(DAY, -4))
  long.os.daily[DAY] = 30
  assert.equal(today(long, DAY).next.problemId, 'sql-a01')
})

test('unfinished lessons, real recall ratings and unplanned work affect future days only', () => {
  const state = stateWith(withEvents([{ k: 'u:py-01:learn', d: addDays(DAY, -1) }]))
  const initial = planFor(state, DAY)
  assert.ok(planned(initial).some((b) => b.unitId === 'py-01'), 'a read-only lesson still needs practice')
  state.os.events.push({ k: 'rv:py-01', d: DAY }, { k: 'rq:py-01:Again', d: DAY }, { k: 't:p1-00', d: DAY })
  const after = planFor(state, DAY)
  assert.deepEqual(after.days[0].blocks.filter((b) => !b.extra), initial.days[0].blocks)
  assert.ok(after.days[0].blocks.some((b) => b.extra && b.chunks?.[0].taskId === 'p1-00'))
  assert.ok(!after.days.slice(1).some((day) => day.blocks.some((b) => b.chunks?.some((c) => c.taskId === 'p1-00'))))
  assert.ok(after.days[1].blocks.some((b) => b.unitIds?.includes('py-01')))
  assert.equal(squadStats(state, DAY).total, initial.days[0].blocks.length)
  const short = initialState()
  short.settings.weekdayMinutes = short.settings.weekendMinutes = 30
  const next = today(short, DAY).pullNext
  assert.ok(unitById[next].minutes <= 30, 'pull forward a lesson that fits the short forecast')
  assert.equal(itemsForSkill(unitById[next].skill)[0].id, next)
  for (const { id } of SKILLS.filter((skill) => !['sql', 'dsa'].includes(skill.id)))
    assert.deepEqual(itemsForSkill(id).map((unit) => unit.id), UNIT_ORDER.filter((key) => unitById[key].skill === id))
})

test('weighted readiness, visible bands, priorities and failed recall agree with the dated evidence', () => {
  const graded = pass(initialState(), labProblemById['sql-f01'], DAY)
  const sql = readiness(graded.os, [], DAY, graded.lab).skills.find((s) => s.id === 'sql')
  // (2 * 75 + 3 * 50) / 76 = 3.95; 70% of rounded 4 is 2.8.
  assert.deepEqual([sql.graded, sql.value], [4, 3])
  const aws = withEvents([...learnAll(['aws-01', 'aws-02', 'aws-03', 'aws-04', 'aws-05'], DAY), { k: 'u:aws-06:learn', d: DAY }])
  const scored = readiness(aws, [], DAY).skills.find((s) => s.id === 'aws')
  assert.deepEqual([scored.value, scored.band.label], [45, 'Building'])
  const os = withEvents([...learnAll(units.filter((u) => u.skill === 'modeling').map((u) => u.id), DAY), { k: 't:p1-00', d: DAY }])
  os.proofs['p1-00'] = 'Tested locally'
  const result = readiness(os, [4, 1, 2, 3].map((average) => ({ date: DAY, average })), DAY)
  assert.deepEqual(result.parts, { technical: 12, proof: 3, mock: 50 })
  assert.equal(result.overall, Math.round(0.75 * 12 + 15 / projectTasks.length + 0.1 * 50))
  const score = (date) => tierLists(os, date).flatMap((tier) => tier.items).find((item) => item.id === 'dm-01').score
  assert.equal(score(DAY), 1)
  const later = addDays(DAY, 22)
  assert.equal(score(later), 0.75)
  os.events.push({ k: 'rv:dm-01', d: later }, { k: 'rq:dm-01:Again', d: later })
  assert.equal(score(later), 0.5)
  assert.equal(itemScore(unitById['dm-01'], indexEvents(os, DAY), DAY), 1)
})

test('completion, proof readiness and shipped medals remain distinct for each project', () => {
  for (const [project, badge] of [['lakehouse', 'p1'], ['warehouse', 'p2'], ['stream', 'stream']]) {
    const tasks = projectTasks.filter((task) => task.project === project)
    const state = stateWith(withEvents(tasks.map(({ id }) => ({ k: `t:${id}`, d: DAY }))))
    const earned = () => badges(state, DAY).find((item) => item.id === badge).earned
    state.os.proofs[tasks[0].id] = '  '
    assert.equal(earned(), false)
    assert.equal(readiness(state.os, [], DAY).parts.proof, 0)
    for (const task of tasks) state.os.proofs[task.id] = 'Local acceptance evidence'
    assert.equal(earned(), true)
    assert.equal(readiness(state.os, [], DAY).parts.proof, Math.round(100 * tasks.length / projectTasks.length))
  }
})

test('merged duplicate one-off evidence does not pay twice, while distinct review dates do', () => {
  const later = addDays(DAY, 1)
  const os = withEvents(['u:py-01:learn', 'rv:py-01'].flatMap((k) => [DAY, later].map((d) => ({ k, d }))))
  assert.equal(xpTotal(os), 20)
  assert.deepEqual(indexEvents(os).all.get('rv:py-01'), [DAY, later])
  const shuffled = withEvents([...os.events].reverse())
  assert.equal(indexEvents(shuffled).last('rv:py-01'), later)
})
