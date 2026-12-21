// Learning OS engine: pure functions only (no React, no storage).
// state.os = { events: [{k, d}], proofs: {taskId: text}, short: {date: true}, daily: {date: minutes}, interviewMode: bool }.
// There is no deadline. Each day's plan is built from the minutes you have today, your evidence and your weakest skills;
// Path shows a rolling forecast of the next days using your typical weekday and weekend time.
import { addDays, weekday, mondayOf } from '../engine.mjs'
import { units, unitById } from '../data/os/units.mjs'
import { dsaDays, problems, problemList } from '../data/os/dsa.mjs'
import { sqlDays } from '../data/os/sql.mjs'
import { projectTasks, taskById } from '../data/os/projectTasks.mjs'
import { SKILLS } from '../data/os/resources.mjs'
import { sqlProblems } from '../data/lab/sqlProblems.mjs'
import { pyProblems } from '../data/lab/pyProblems.mjs'
import { emptyOs } from './validate.mjs'
import { labProblemById, labReadiness, dueReviews, nextProblems, problemStats, emptyLab } from '../lab/mastery.mjs'
import { revisionSchedule, rateRevision } from './revision.mjs'

export const TIER_WEIGHT = { must: 3, good: 2, optional: 1 }
export const TIERS = [
  { id: 'must', label: 'Must know' },
  { id: 'good', label: 'Good to know' },
  { id: 'optional', label: 'Optional' },
]

// Prerequisite order inside each skill track. The planner takes each track's next item from this order.
export const UNIT_ORDER = [
  'py-01', 'py-02', 'dm-01', 'dm-02', 'py-08', 'py-04', 'dm-03', 'dm-04', 'py-05', 'py-03', 'dm-05', 'py-06', 'py-07', 'py-14', 'dm-06', 'aws-01', 'aws-02',
  'sp-01', 'sp-02', 'sp-03', 'sp-04', 'dm-07', 'db-01', 'db-02', 'db-07', 'sp-06', 'sp-05', 'db-03', 'db-04', 'sp-12', 'dm-08',
  'db-08', 'py-12', 'sp-07', 'sp-08', 'db-05', 'py-11', 'dm-10', 'sp-11', 'db-10', 'sp-14', 'db-09', 'sp-09', 'dm-11',
  'sp-10', 'aws-03', 'aws-04', 'sf-01', 'sf-02', 'sf-03', 'sf-04', 'dbt-01', 'dbt-02', 'sf-10',
  'dbt-03', 'dbt-04', 'af-01', 'af-02', 'af-03', 'af-04', 'af-06', 'af-07', 'sf-05', 'sf-07', 'sf-08',
  'sf-09', 'aws-05', 'aws-13', 'py-10', 'py-09', 'af-05', 'sf-06', 'db-11', 'db-12', 'sp-13', 'dbt-05', 'dbt-06', 'dm-09', 'sf-11',
  'af-08', 'aws-06', 'aws-07', 'aws-08', 'py-13', 'af-09', 'aws-10', 'aws-11', 'af-10', 'aws-12', 'af-11', 'db-06', 'aws-09',
]

export const TIME_OPTIONS = [20, 30, 45, 60, 90, 120, 180]
export const DEFAULT_MINUTES = { weekday: 120, weekend: 360 }
export const HORIZON = 14
// Starting priorities (SQL, Python, data modeling, Spark first). They are re-weighted every day by readiness: weaker skills get more time.
export const TRACK_SHARE = { sql: 0.28, python: 0.18, modeling: 0.1, spark: 0.12, dsa: 0.08, databricks: 0.07, aws: 0.07, snowflake: 0.06, airflow: 0.04 }

// Learner goals. Each multiplies the starting shares of the skills it is about; the planner still respects
// prerequisites, readiness and review due dates. `review` is the share of the day spaced revision may take.
export const GOALS = [
  { id: 'job-ready', label: 'Become job-ready as a Data Engineer', boost: {} },
  { id: 'interview', label: 'Prepare for technical interviews', boost: { sql: 1.4, python: 1.2, modeling: 1.5, dsa: 1.6 }, mockEvery: 4 },
  { id: 'sql', label: 'Strengthen SQL', boost: { sql: 2.2, modeling: 1.3 } },
  { id: 'python-spark', label: 'Master Python and PySpark', boost: { python: 1.8, spark: 1.9, databricks: 1.3 } },
  { id: 'aws', label: 'Learn AWS data engineering', boost: { aws: 3, airflow: 1.5 } },
  { id: 'projects', label: 'Build production projects', boost: {}, projectFrom: 90 },
  { id: 'revise', label: 'Revise what I have learned', boost: {}, review: 0.5, recalls: 6 },
]
export const goalById = Object.fromEntries(GOALS.map((goal) => [goal.id, goal]))
export const LEVELS = [
  { id: 'beginner', label: 'Beginner', note: 'More time on concepts and examples; optional topics are left out.' },
  { id: 'intermediate', label: 'Intermediate', note: 'Balanced concept and practice time.' },
  { id: 'advanced', label: 'Advanced', note: 'Short concept recap, most time on hands-on practice.' },
]
const FOCUS_SHARE = 0.6

export const MOCKS = [
  { id: 'mock-sql', title: 'SQL live-coding mock', focus: 'Three timed problems: dedupe with ROW_NUMBER, a rolling window and an SCD2 MERGE. Talk before typing.', skill: 'sql' },
  { id: 'mock-modeling', title: 'Data modeling round', focus: 'Pick a case study (UPI payments, food delivery or e-commerce returns). 5 min questions, declare the grain, draw facts and dimensions, choose SCD types, write 2 queries, then defend late data and backfills.', skill: 'modeling' },
  { id: 'mock-spark', title: 'PySpark and Spark internals mock', focus: 'Explain a shuffle, a skewed join fix and read a Spark UI stage. Write one DataFrame transformation.', skill: 'spark' },
  { id: 'mock-design', title: 'System design: batch lakehouse', focus: 'Use the "lakehouse" design brief. 10 min requirements, 20 min design, 10 min failure modes, 5 min trade-offs.', skill: 'databricks', design: 'design-lakehouse' },
  { id: 'mock-databricks', title: 'Databricks and Delta mock', focus: 'MERGE idempotency, OPTIMIZE vs liquid clustering, time travel restore, Auto Loader checkpoints.', skill: 'databricks' },
  { id: 'mock-snowflake', title: 'Snowflake and dbt mock', focus: 'Warehouse sizing, pruning, streams and tasks, incremental models and snapshots.', skill: 'snowflake' },
  { id: 'mock-airflow', title: 'Airflow and AWS mock', focus: 'Idempotent DAG design, backfills, sensors, IAM least privilege, S3 layout.', skill: 'airflow' },
  { id: 'mock-behavioral', title: 'Behavioral and project deep-dive', focus: 'Five STAR stories (failure, conflict, ownership, impact, learning) and a 3-minute walkthrough of P1 and P2.', skill: 'interview' },
  { id: 'mock-dsa', title: 'DSA timed round', focus: 'Two Medium problems in 45 minutes from your solved list, explained out loud.', skill: 'dsa' },
  { id: 'mock-full', title: 'Full loop', focus: 'SQL 30 + Python 30 + design 45 + behavioral 15. Score each with the rubric.', skill: 'interview', design: 'design-cdc' },
  { id: 'mock-troubleshooting', title: 'Production troubleshooting round', focus: 'Open an incident lab you have not done. 5 min clarify impact, 15 min hypotheses and evidence out loud, 10 min fix and safe reprocessing, 5 min prevention. Then tell it as a STAR story with numbers.', skill: 'interview' },
  { id: 'mock-final', title: 'Weakest-skill mock', focus: 'Pick the lowest readiness skill on Home and run a 45-minute mock on it.', skill: 'interview' },
]

const DIFF = { E: 'Easy', M: 'Medium', H: 'Hard' }
export const problemIndex = {}
for (const item of Object.values(problems)) problemIndex[item.id] = { ...item, level: DIFF[item.diff], skill: 'dsa' }
for (const day of sqlDays) for (const item of day.problems) problemIndex[item.id] = { ...item, skill: 'sql' }
const dsaById = Object.fromEntries(dsaDays.map((day) => [day.id, day]))
const sqlById = Object.fromEntries(sqlDays.map((day) => [day.id, day]))
export const itemById = { ...unitById, ...dsaById, ...sqlById }

export { emptyOs }
export const isWeekend = (date) => [0, 6].includes(weekday(date))
export const daysBetween = (from, to) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)

export const typicalMinutes = (settings, date) =>
  isWeekend(date) ? (settings?.weekendMinutes ?? DEFAULT_MINUTES.weekend) : (settings?.weekdayMinutes ?? DEFAULT_MINUTES.weekday)

// Minutes available on a date: what you chose that day, the legacy 30-minute toggle, or your typical time.
export function budgetFor(os, settings, date) {
  const chosen = os?.daily?.[date]
  if (Number.isFinite(chosen)) return chosen
  if (os?.short?.[date]) return 30
  return typicalMinutes(settings, date)
}

// ---------------- Events ----------------
const REPEATABLE = new Set(['r', 'rv', 'rq', 'lr', 'la'])
const PROBLEM_CREDIT = { Easy: [10, 10], Medium: [20, 20], Hard: [35, 40], Interview: [15, 20] }
const LAB_XP = { Easy: 15, Medium: 25, Hard: 40 }
const ZERO = { m: 0, x: 0 }

// Minutes (m) and XP (x) for one event key. Values are fixed so XP cannot be inflated by editing minutes.
export function credit(key) {
  const [kind, id, part] = key.split(':')
  if (kind === 'u') {
    const unit = unitById[id]
    const share = { learn: 0.4, practice: 0.4, check: 0.2 }[part]
    const xp = { learn: 10, practice: 20, check: 30 }[part]
    return unit && share ? { m: Math.round(unit.minutes * share), x: xp } : ZERO
  }
  if (kind === 'p') {
    const problem = problemIndex[id]
    const [m, x] = PROBLEM_CREDIT[problem?.level] || [0, 0]
    return { m, x }
  }
  if (kind === 'c') {
    const task = taskById[id]
    return task ? { m: Math.round((task.hours * 60) / task.checklist.length), x: 5 } : ZERO
  }
  if (kind === 'lp' || kind === 'lr' || kind === 'la') {
    const problem = labProblemById[id]
    if (!problem) return ZERO
    if (kind === 'lp') return { m: problem.minutes, x: LAB_XP[problem.difficulty] || 15 }
    if (kind === 'lr') return { m: Math.max(5, Math.round(problem.minutes / 2)), x: 10 }
    return { m: 5, x: 0 }
  }
  return (
    {
      r: { m: 8, x: 10 },
      rv: { m: 5, x: 5 },
      w: { m: 10, x: 5 },
      s: { m: 15, x: 20 },
      t: { m: 0, x: 50 },
      mk: { m: 45, x: 60 },
      dr: { m: 15, x: 10 },
      pb: { m: 60, x: 10 },
    }[kind] || ZERO
  )
}

export function toggleEvent(os, key, date) {
  const repeatable = REPEATABLE.has(key.split(':')[0])
  const match = (event) => event.k === key && (!repeatable || event.d === date)
  const events = os.events.some(match)
    ? os.events.filter((event) => !match(event))
    : [...os.events, { k: key, d: date }]
  return { ...os, events }
}

export function setEvent(os, key, date, on) {
  const has = os.events.some((event) => event.k === key && (!REPEATABLE.has(key.split(':')[0]) || event.d === date))
  return has === on ? os : toggleEvent(os, key, date)
}

// Index of events up to asOf (inclusive): first date per key, all dates per key, keys per date.
export function indexEvents(os, asOf = '9999-12-31') {
  const first = new Map()
  const all = new Map()
  const byDate = new Map()
  for (const { k, d } of os.events) {
    if (d > asOf) continue
    if (!first.has(k) || d < first.get(k)) first.set(k, d)
    all.set(k, [...(all.get(k) || []), d].sort())
    byDate.set(d, [...(byDate.get(d) || []), k])
  }
  const last = (key) => all.get(key)?.at(-1) || null
  const on = (key, date) => (all.get(key) || []).includes(date)
  return { first, all, byDate, last, on, has: (key) => first.has(key) }
}

export const minutesOn = (ix, date) =>
  (ix.byDate.get(date) || []).reduce((sum, key) => sum + credit(key).m, 0)

export function skillOfKey(key) {
  const [kind, id] = key.split(':')
  if (kind === 'u' || kind === 'rv' || kind === 'rq') return unitById[id]?.skill || null
  if (kind === 'p' || kind === 'r') return problemIndex[id]?.skill || null
  if (kind === 's') return 'sql'
  if (kind === 'lp' || kind === 'lr' || kind === 'la') return labProblemById[id]?.skill || null
  return null
}

// ---------------- Item evidence and readiness ----------------
const later = (...values) => values.filter(Boolean).sort().at(-1) || null
const recallFactor = (lastDate, asOf) => (!lastDate ? 0 : daysBetween(lastDate, asOf) > 21 ? 0.5 : 1)
export const coreProblems = (day) => problemList(day).filter((item) => !item.optional)

// Reading or watching earns at most 10% of an item; practice and closed-book recall earn the rest.
export function itemScore(item, ix, asOf) {
  if (item.skill === 'dsa') {
    const list = coreProblems(item)
    const solved = list.filter((problem) => ix.has(`p:${problem.id}`)).length
    const learned = ix.has(`w:${item.id}`) || solved > 0 ? 1 : 0
    const recall = list.reduce((sum, problem) => sum + recallFactor(ix.last(`r:${problem.id}`), asOf), 0) / list.length
    return 0.1 * learned + 0.4 * (solved / list.length) + 0.5 * recall
  }
  if (item.skill === 'sql') {
    const keys = [...item.problems.map((problem) => `p:${problem.id}`), ...(item.custom ? [`s:${item.id}`] : [])]
    const solved = keys.filter((key) => ix.has(key)).length
    const recall =
      item.problems.reduce((sum, problem) => sum + recallFactor(ix.last(`r:${problem.id}`), asOf), 0) / item.problems.length
    return 0.1 * (solved > 0 ? 1 : 0) + 0.4 * (solved / keys.length) + 0.5 * recall
  }
  const learned = ix.has(`u:${item.id}:learn`) ? 1 : 0
  const practiced = ix.has(`u:${item.id}:practice`) ? 1 : 0
  const checked = ix.last(`u:${item.id}:check`)
  const recall = checked ? recallFactor(later(checked, ix.last(`rv:${item.id}`)), asOf) : 0
  return 0.1 * learned + 0.4 * practiced + 0.5 * recall
}

export const itemsForSkill = (skill) =>
  skill === 'dsa' ? dsaDays : skill === 'sql' ? sqlDays : units.filter((unit) => unit.skill === skill)
export const allItems = () => [...units, ...dsaDays, ...sqlDays]

export function band(value) {
  if (value >= 75) return { id: 'green', label: 'Ready', icon: 'check' }
  if (value >= 45) return { id: 'yellow', label: 'Building', icon: 'progress' }
  return { id: 'red', label: 'Needs focus', icon: 'alert' }
}

export function projectProof(os, ix) {
  const proven = projectTasks.filter((task) => ix.has(`t:${task.id}`) && os.proofs[task.id]?.trim()).length
  return (proven / projectTasks.length) * 100
}

export function mockScore(mocks = []) {
  const recent = mocks.slice(-3)
  return recent.length ? (recent.reduce((sum, mock) => sum + mock.average, 0) / recent.length / 4) * 100 : 0
}

// SQL and Python blend graded lab evidence (70%) with ticked practice (30%); other skills are self-reported ticks.
export const LAB_SHARE = 0.7
export function readiness(os, mocks = [], asOf, lab = emptyLab()) {
  const ix = indexEvents(os, asOf)
  const skills = SKILLS.map((skill) => {
    const items = itemsForSkill(skill.id)
    const total = items.reduce((sum, item) => sum + TIER_WEIGHT[item.tier], 0)
    const ticked = (items.reduce((sum, item) => sum + TIER_WEIGHT[item.tier] * itemScore(item, ix, asOf), 0) / total) * 100
    const must = items.filter((item) => item.tier === 'must')
    const mustValue = (must.reduce((sum, item) => sum + itemScore(item, ix, asOf), 0) / must.length) * 100
    const graded = skill.id === 'sql' || skill.id === 'python' ? labReadiness(lab, skill.id, asOf).value : null
    const value = graded === null ? ticked : LAB_SHARE * graded + (1 - LAB_SHARE) * ticked
    return {
      ...skill,
      value: Math.round(value),
      must: Math.round(mustValue),
      graded,
      ticked: Math.round(ticked),
      evidence: graded === null ? 'self-reported' : 'graded',
      band: band(value),
    }
  })
  const technical = skills.reduce((sum, skill) => sum + skill.weight * skill.value, 0)
  const proof = projectProof(os, ix)
  const mock = mockScore(mocks.filter((item) => !asOf || item.date <= asOf))
  const overall = Math.round(0.75 * technical + 0.15 * proof + 0.1 * mock)
  return { overall, band: band(overall), skills, parts: { technical: Math.round(technical), proof: Math.round(proof), mock: Math.round(mock) } }
}

// ---------------- Plan ----------------
const dsaComplete = (day, done) => coreProblems(day).every((problem) => done(`p:${problem.id}`))
const sqlComplete = (day, done) =>
  day.problems.every((problem) => done(`p:${problem.id}`)) && (!day.custom || done(`s:${day.id}`))

// Consecutive fully-missed days before `today`, counted back to your first recorded day.
export function missedRun(os, today) {
  const ix = indexEvents(os)
  const first = [...ix.byDate.keys()].sort()[0]
  if (!first || first >= today) return 0
  let run = 0
  for (let date = addDays(today, -1); date >= first; date = addDays(date, -1)) {
    if ((ix.byDate.get(date) || []).length) break
    run += 1
  }
  return run
}

export function trackWeights(readinessSkills = [], goal = null, focus = null) {
  const value = Object.fromEntries(readinessSkills.map((skill) => [skill.id, skill.value]))
  const boost = goalById[goal]?.boost || {}
  const raw = Object.entries(TRACK_SHARE).map(([id, share]) => [id, share * (1.5 - (value[id] ?? 0) / 100) * (boost[id] ?? 1)])
  const total = raw.reduce((sum, [, weight]) => sum + weight, 0)
  const weights = Object.fromEntries(raw.map(([id, weight]) => [id, weight / total]))
  // "Focus on one skill today": that skill gets most of the day; the rest keep their relative order.
  if (focus && focus in weights) for (const id of Object.keys(weights)) weights[id] = id === focus ? FOCUS_SHARE + (1 - FOCUS_SHARE) * weights[id] : (1 - FOCUS_SHARE) * weights[id]
  return weights
}

const blockFor = (item) => {
  if (item.type === 'unit') return { kind: 'learn', unitId: item.id, minutes: unitById[item.id].minutes }
  if (item.type === 'lab') return { kind: 'lab', problemId: item.problem.id, skill: item.problem.skill, minutes: item.problem.minutes }
  if (item.type === 'sql') return { kind: 'sql', sqlId: item.day.id, minutes: 25 }
  return { kind: 'dsa', dsaId: item.day.id, minutes: 35 }
}
const itemMinutes = (item) => blockFor(item).minutes
const itemKey = (item) => (item.type === 'unit' ? item.id : item.type === 'lab' ? item.problem.id : item.day.id)

// Builds `horizon` days starting at `from`. Day 0 uses the minutes you chose today; later days use your typical time.
// The plan is built from evidence recorded before `from`, so ticking blocks during the day never reorders or
// swaps today's blocks. Work done today outside the plan is appended to today as `extra` blocks.
export function buildPlan(os = emptyOs(), from, { readinessSkills = [], lab = emptyLab(), settings, horizon = HORIZON } = {}) {
  const yesterday = addDays(from, -1)
  const ix = indexEvents(os, yesterday)
  const full = indexEvents(os)
  const labBefore = { ...lab, attempts: (lab.attempts || []).filter((attempt) => attempt.d < from) }
  const before = (key) => ix.has(key)
  const doneOn = (key) => full.first.get(key) === from
  const goal = goalById[settings?.goal] || GOALS[0]
  const beginner = settings?.level === 'beginner'
  const allow = (item) => (!os.interviewMode || !item.tier || item.tier === 'must') && (!beginner || item.tier !== 'optional')
  const weights = trackWeights(readinessSkills, goal.id)
  // Today-only choices: a skill to focus on and blocks the learner skipped. Later days use the normal plan.
  const focusSkill = os.focus?.[from] in TRACK_SHARE ? os.focus[from] : null
  const todayWeights = focusSkill ? trackWeights(readinessSkills, goal.id, focusSkill) : weights
  const skipped = new Set(os.skip?.[from] || [])
  const filtered = UNIT_ORDER.filter((id) => !allow(unitById[id]))

  const unitsFor = (skill) => UNIT_ORDER.filter((id) => unitById[id].skill === skill && allow(unitById[id]) && !before(`u:${id}:learn`))
  const sqlQueue = () => {
    const labs = nextProblems(lab, 'sql', yesterday).map((problem) => ({ type: 'lab', problem }))
    const external = sqlDays.filter((day) => allow(day) && !sqlComplete(day, before)).map((day) => ({ type: 'sql', day }))
    const queue = []
    while (labs.length || external.length) {
      queue.push(...labs.splice(0, 2))
      queue.push(...external.splice(0, 1))
    }
    return queue
  }
  const pythonQueue = () => {
    const labs = nextProblems(lab, 'python', yesterday)
    const left = unitsFor('python')
    const placed = new Set()
    const queue = []
    for (const problem of labs)
      if (!left.includes(problem.unit)) {
        queue.push({ type: 'lab', problem })
        placed.add(problem.id)
      }
    for (const id of left) {
      queue.push({ type: 'unit', id })
      for (const problem of labs)
        if (problem.unit === id && !placed.has(problem.id)) {
          queue.push({ type: 'lab', problem })
          placed.add(problem.id)
        }
    }
    return queue
  }
  const queues = {
    sql: sqlQueue(),
    python: pythonQueue(),
    dsa: dsaDays.filter((day) => allow(day) && !dsaComplete(day, before)).map((day) => ({ type: 'dsa', day })),
  }
  for (const skill of ['modeling', 'spark', 'databricks', 'aws', 'snowflake', 'airflow']) queues[skill] = unitsFor(skill).map((id) => ({ type: 'unit', id }))

  // Work you did today that the plan did not hold is appended to today, so every tick stays visible.
  const touchedToday = (item) => {
    if (item.type === 'unit') return doneOn(`u:${item.id}:learn`)
    if (item.type === 'lab') return full.on(`la:${item.problem.id}`, from)
    if (item.type === 'sql') return item.day.problems.some((problem) => doneOn(`p:${problem.id}`)) || doneOn(`s:${item.day.id}`)
    return problemList(item.day).some((problem) => doneOn(`p:${problem.id}`))
  }

  // Seed the balance with the last 7 days, so a skill you skipped this week gets priority.
  const spent = Object.fromEntries(Object.keys(TRACK_SHARE).map((id) => [id, 0]))
  spent.total = 0
  for (const { k, d } of os.events)
    if (d >= addDays(from, -7) && d < from) {
      const skill = skillOfKey(k)
      if (skill && skill in TRACK_SHARE) {
        spent[skill] += credit(k).m
        spent.total += credit(k).m
      }
    }

  const taskQueue = projectTasks.filter((task) => !before(`t:${task.id}`))
  const remaining = Object.fromEntries(
    taskQueue.map((task) => [
      task.id,
      Math.max(30, task.hours * 60 - task.checklist.reduce((sum, _, i) => sum + (before(`c:${task.id}:${i}`) ? credit(`c:${task.id}:${i}`).m : 0), 0)),
    ]),
  )
  const finishedOn = {}
  const learnedOn = {}
  for (const id of UNIT_ORDER) if (ix.has(`u:${id}:learn`)) learnedOn[id] = ix.first.get(`u:${id}:learn`)
  const taskReady = (task, date) =>
    task.depends.every((dep) => before(`t:${dep}`) || (finishedOn[dep] && finishedOn[dep] <= date)) &&
    task.after.every((id) => learnedOn[id] && learnedOn[id] <= date)
  const fillProject = (date, capacity) => {
    const chunks = []
    while (capacity >= 30) {
      const task = taskQueue.find((item) => !finishedOn[item.id] && taskReady(item, date))
      if (!task) break
      const take = Math.min(remaining[task.id], capacity)
      chunks.push({ taskId: task.id, minutes: take, partial: take < remaining[task.id] })
      remaining[task.id] -= take
      capacity -= take
      if (remaining[task.id] <= 0) finishedOn[task.id] = date
    }
    return chunks
  }

  const resolvePick = (skill, count) =>
    [...ix.first.entries()]
      .filter(([key]) => key.startsWith('p:') && problemIndex[key.slice(2)]?.skill === skill)
      .map(([key, day]) => ({ id: key.slice(2), last: later(day, ix.last(`r:${key.slice(2)}`)) }))
      .filter((item) => daysBetween(item.last, from) >= 3)
      .sort((a, b) => (a.last < b.last ? -1 : 1))
      .slice(0, count)
      .map((item) => item.id)

  const mockDates = [...ix.all.entries()].filter(([key]) => key.startsWith('mk:')).map(([key]) => key.slice(3))
  let lastMock = mockDates.sort().at(-1) || null
  let mockCount = mockDates.length
  const evidence = Object.keys(labProblemById).filter((id) => problemStats(lab, id, yesterday).solved).length + Object.keys(learnedOn).length
  const reviewMinutes = (id) => Math.max(8, Math.round(labProblemById[id].minutes / 2))
  // Lesson revision follows each unit's spaced schedule (see revision.mjs). Revisions placed in the forecast are
  // assumed to go well, so a unit is not planned again the next day.
  const forecastRevision = {}
  const scheduleOf = (id) => forecastRevision[id] || revisionSchedule(ix, id) || { level: 0, due: addDays(learnedOn[id], 1), weak: false }

  const days = []
  for (let offset = 0; offset < horizon; offset += 1) {
    const date = addDays(from, offset)
    const isToday = offset === 0
    const skip = (key) => isToday && skipped.has(key)
    const w = isToday ? todayWeights : weights
    const budget = isToday ? budgetFor(os, settings, date) : typicalMinutes(settings, date)
    let left = budget
    const blocks = []
    const add = (block) => {
      blocks.push(block)
      left -= block.minutes
    }

    // 1. Spaced review: graded re-solves, unit recalls and older ticked problems, within a fifth of the day
    //    (half of it when the goal is revision).
    const reviewCap = Math.max(10, Math.round(budget * (goal.review || 0.2)))
    let review = 0
    const reviewDue = dueReviews(isToday ? labBefore : lab, date).filter((item) => (isToday ? true : item.due === date))
    for (const { id } of reviewDue.slice(0, 3)) {
      if (review + reviewMinutes(id) > reviewCap || skip(id)) continue
      add({ kind: 'lab', problemId: id, skill: labProblemById[id].skill, minutes: reviewMinutes(id), review: true })
      review += reviewMinutes(id)
    }
    const recalls = Object.keys(learnedOn)
      .map((id) => [id, scheduleOf(id)])
      .filter(([, schedule]) => schedule.due <= date)
      .sort(([, a], [, b]) => Number(b.weak) - Number(a.weak) || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
      .slice(0, goal.recalls || 3)
      .map(([id]) => id)
    if (recalls.length && !skip('revise')) {
      const minutes = recalls.length > 3 ? 20 : 10
      add({ kind: 'revise', unitIds: recalls, minutes })
      review += minutes
      for (const id of recalls) forecastRevision[id] = rateRevision(scheduleOf(id), 'Good', date)
    }
    if (isToday) {
      for (const skill of ['dsa', 'sql']) {
        const ids = resolvePick(skill, 2)
        if (ids.length && review + 15 <= reviewCap && !skip(`${skill}-resolve`)) {
          add({ kind: skill === 'dsa' ? 'dsa-resolve' : 'sql-resolve', problemIds: ids, minutes: 15 })
          review += 15
        }
      }
    }

    // 2. Long days: a project session and, once a week, a mock interview.
    if (budget >= (goal.projectFrom || 180) && !skip('project')) {
      const projectMinutes = Math.min(150, Math.floor((budget * (goal.projectFrom ? 0.5 : 0.35)) / 30) * 30)
      const chunks = fillProject(date, projectMinutes)
      if (chunks.length) add({ kind: 'project', chunks, minutes: chunks.reduce((sum, chunk) => sum + chunk.minutes, 0) })
    }
    if (budget >= (goal.mockEvery ? 60 : 120) && evidence >= 5 && (!lastMock || daysBetween(lastMock, date) >= (goal.mockEvery || 7)) && left >= 45 && !skip('mock')) {
      add({ kind: 'mock', mockId: MOCKS[Math.min(mockCount, MOCKS.length - 1)].id, minutes: 45 })
      mockCount += 1
      lastMock = date
    }

    // 3. Fill the rest from the skill tracks. SQL and Python first get their share of the day (your top priorities,
    //    adjusted by readiness); then each pick serves the skill furthest below its share across the forecast.
    const capacity = left
    const takeFrom = (track) => {
      const queue = queues[track] || []
      for (let i = 0; i < queue.length; i += 1) {
        // A skipped lesson holds back the rest of its track today (they build on it); other skipped items just step aside.
        if (skip(itemKey(queue[i]))) {
          if (queue[i].type === 'unit') return null
          continue
        }
        const minutes = itemMinutes(queue[i])
        if (minutes <= left) return { index: i, item: queue[i], minutes }
        // A lesson is a prerequisite for what follows it in the track, so never skip past one.
        if (queue[i].type === 'unit') return null
      }
      return null
    }
    const take = (track, pick) => {
      queues[track].splice(pick.index, 1)
      add(blockFor(pick.item))
      spent[track] += pick.minutes
      if (pick.item.type === 'unit') learnedOn[pick.item.id] ??= date
      return pick.minutes
    }
    for (const track of ['sql', 'python']) {
      const floor = w[track] * capacity
      let used = 0
      for (;;) {
        const pick = takeFrom(track)
        if (!pick || used + pick.minutes > floor + 10) break
        used += take(track, pick)
      }
    }
    for (;;) {
      if (left < 8) break
      let best = null
      for (const track of Object.keys(TRACK_SHARE)) {
        const pick = takeFrom(track)
        if (!pick) continue
        const deficit = w[track] * (spent.total + capacity) - spent[track]
        if (!best || deficit > best.deficit) best = { track, pick, deficit }
      }
      if (!best) break
      take(best.track, best.pick)
    }
    if (isToday) {
      for (const track of Object.keys(queues))
        queues[track] = queues[track].filter((item) => {
          if (!touchedToday(item)) return true
          add({ ...blockFor(item), extra: true })
          spent[track] += itemMinutes(item)
          if (item.type === 'unit') learnedOn[item.id] ??= date
          return false
        })
      for (const id of Object.keys(labProblemById))
        if (full.on(`lr:${id}`, from) && !blocks.some((block) => block.review && block.problemId === id))
          add({ kind: 'lab', problemId: id, skill: labProblemById[id].skill, minutes: reviewMinutes(id), review: true, extra: true })
      if (full.has(`mk:${from}`) && !blocks.some((block) => block.kind === 'mock')) {
        add({ kind: 'mock', mockId: MOCKS[Math.min(mockCount, MOCKS.length - 1)].id, minutes: 45, extra: true })
        mockCount += 1
        lastMock = from
      }
    }
    spent.total += capacity - left
    days.push({ date, weekend: isWeekend(date), budget, chosen: isToday && Number.isFinite(os.daily?.[date]), free: Math.max(0, left), blocks })
  }
  return {
    from,
    days,
    weights,
    focus: focusSkill,
    skipped: [...skipped],
    goal: goal.id,
    filtered,
    queued: Object.fromEntries(Object.entries(queues).map(([track, items]) => [track, items.map(itemKey)])),
    tasksUnscheduled: taskQueue.filter((task) => !finishedOn[task.id]).map((task) => task.id),
  }
}

// ---------------- Today ----------------
export function blockDone(block, ix, date) {
  switch (block.kind) {
    case 'learn':
      return ix.has(`u:${block.unitId}:learn`) && ix.has(`u:${block.unitId}:practice`)
    case 'lab':
      return block.review ? ix.on(`lr:${block.problemId}`, date) : ix.has(`lp:${block.problemId}`)
    case 'dsa':
      return coreProblems(dsaById[block.dsaId]).every((problem) => ix.has(`p:${problem.id}`))
    case 'sql':
      return sqlComplete(sqlById[block.sqlId], (key) => ix.has(key))
    case 'dsa-resolve':
    case 'sql-resolve':
      return block.problemIds.length === 0 || block.problemIds.every((id) => ix.on(`r:${id}`, date))
    case 'revise':
    case 'sprint':
      return block.unitIds.length === 0 ? ix.on('rv:cards', date) : block.unitIds.every((id) => ix.on(`rv:${id}`, date))
    case 'project':
      if (!block.chunks.length) return ix.has(`pb:${date}`)
      return block.chunks.every((chunk) => ix.has(`t:${chunk.taskId}`) || (chunk.partial && (ix.byDate.get(date) || []).some((key) => key.startsWith(`c:${chunk.taskId}:`))))
    case 'drill':
      return ix.has(`dr:${date}`)
    case 'mock':
      return ix.has(`mk:${date}`)
    default:
      return false
  }
}

// Plans weigh skills by your readiness at the start of the day, so today's plan holds still while you work.
const planningSkills = (state, date) => readiness(state.os || emptyOs(), state.mocks, addDays(date, -1), state.lab || emptyLab()).skills

export const planFor = (state, date, options = {}) =>
  buildPlan(state.os, date, {
    readinessSkills: options.readinessSkills || planningSkills(state, date),
    lab: state.lab || emptyLab(),
    settings: state.settings,
    horizon: options.horizon,
  })

export function today(state, date) {
  const os = state.os || emptyOs()
  const lab = state.lab || emptyLab()
  const ready = readiness(os, state.mocks, date, lab)
  const plan = buildPlan(os, date, { readinessSkills: planningSkills(state, date), lab, settings: state.settings })
  const ix = indexEvents(os)
  const day = plan.days[0]
  const blocks = day.blocks.map((block) => ({ ...block, done: blockDone(block, ix, date) }))
  const next = blocks.find((block) => !block.done) || null
  const missed = missedRun(os, date)
  const nextUnit = plan.days[1]?.blocks.find((block) => block.kind === 'learn')?.unitId
  return { date, day, blocks, next, budget: day.budget, chosen: day.chosen, missed, comeback: missed >= 3, plan, readiness: ready, pullNext: nextUnit || null }
}

// ---------------- Motivation ----------------
export const xpTotal = (os) =>
  os.events.reduce((sum, event) => sum + credit(event.k).x, 0) +
  projectTasks.filter((task) => os.events.some((event) => event.k === `t:${task.id}`) && os.proofs[task.id]?.trim()).length * 25

const TITLES = [
  [1, 'Trainee'],
  [3, 'Pipeline Builder'],
  [5, 'Data Engineer'],
  [8, 'Senior Data Engineer'],
  [11, 'Staff Track'],
]
export function level(xp) {
  const value = Math.floor(Math.sqrt(xp / 60)) + 1
  const floor = 60 * (value - 1) ** 2
  const next = 60 * value ** 2
  return { value, title: TITLES.filter(([min]) => value >= min).at(-1)[1], floor, next, progress: (xp - floor) / (next - floor) }
}

// A day counts when it has any evidence. Every 7 active days in a row earns a freeze (max 2) that covers one missed day.
export function streak(os, date) {
  const ix = indexEvents(os)
  const first = [...ix.byDate.keys()].sort()[0] || date
  let current = 0
  let best = 0
  let freezes = 0
  const frozen = []
  for (let day = first < date ? first : date; day <= date; day = addDays(day, 1)) {
    const active = (ix.byDate.get(day) || []).length > 0
    if (active) {
      current += 1
      if (current % 7 === 0 && freezes < 2) freezes += 1
    } else if (day === date) {
      // Today is still open.
    } else if (current > 0 && freezes > 0) {
      freezes -= 1
      frozen.push(day)
    } else current = 0
    best = Math.max(best, current)
  }
  return { current, best, freezes, frozen, activeToday: (ix.byDate.get(date) || []).length > 0 }
}

export function minutesBetween(os, from, to) {
  return os.events.filter((event) => event.d >= from && event.d <= to).reduce((sum, event) => sum + credit(event.k).m, 0)
}

export function goals(os, date, settings) {
  const monday = mondayOf(date)
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const month = date.slice(0, 7)
  const proofs = os.events.filter((event) => event.d.startsWith(month) && /^(u:.*:learn|lp:|p:|t:)/.test(event.k)).length
  return {
    week: { goal: week.reduce((sum, day) => sum + budgetFor(os, settings, day), 0), done: minutesBetween(os, monday, week[6]) },
    month: { done: proofs, label: month },
    today: minutesBetween(os, date, date),
    total: minutesBetween(os, '0000-01-01', '9999-12-31'),
  }
}

export function weeklyWins(os, date) {
  const monday = mondayOf(date)
  const events = os.events.filter((event) => event.d >= monday && event.d <= date)
  const count = (pattern) => events.filter((event) => pattern.test(event.k)).length
  return {
    units: count(/^u:.*:learn$/),
    mastered: count(/^u:.*:check$/),
    problems: count(/^p:/),
    labSolved: count(/^lp:/),
    resolves: count(/^(r|lr):/),
    tasks: count(/^t:/),
    minutes: events.reduce((sum, event) => sum + credit(event.k).m, 0),
    activeDays: new Set(events.map((event) => event.d)).size,
  }
}

const allLearned = (ix, ids, part = 'learn') => ids.every((id) => ix.has(`u:${id}:${part}`))
const labSolved = (lab, skill) => Object.keys(labProblemById).filter((id) => labProblemById[id].skill === skill && problemStats(lab, id).solved).length
export const BADGES = [
  { id: 'first', title: 'First step', why: 'Starting is the hardest part; a first win lowers the barrier to the next session.', test: ({ os }) => os.events.length > 0 },
  { id: 'streak-7', title: '7-day streak', why: 'A week of showing up makes studying a habit cue rather than a decision.', test: ({ st }) => st.best >= 7 },
  { id: 'streak-30', title: '30-day streak', why: 'Habits take weeks to automate; this marks the switch.', test: ({ st }) => st.best >= 30 },
  { id: 'sql-lab-10', title: '10 graded SQL solves', why: 'Ten problems passed against hidden tests without hints is evidence, not a claim.', test: ({ lab }) => labSolved(lab, 'sql') >= 10 },
  { id: 'py-lab-5', title: '5 graded Python solves', why: 'Independent passes on hidden tests show you can code, not just read code.', test: ({ lab }) => labSolved(lab, 'python') >= 5 },
  { id: 'hash', title: 'Hash map fluent', why: 'Hash maps unlock most DE coding questions.', test: ({ ix }) => dsaDays.slice(0, 6).every((day) => dsaComplete(day, (key) => ix.has(key))) },
  { id: 'sql-50', title: 'SQL 50 finisher', why: 'Completion of a known public set is a clear, comparable proof.', test: ({ ix }) => sqlDays.slice(0, 19).every((day) => day.problems.filter((p) => p.site === 'LeetCode').every((p) => ix.has(`p:${p.id}`))) },
  { id: 'modeler', title: 'Data modeler', why: 'Grain, star schemas and SCD2 come up in almost every DE loop, often as a dedicated round.', test: ({ ix }) => allLearned(ix, ['dm-02', 'dm-03', 'dm-04', 'dm-10'], 'check') },
  { id: 'shuffle', title: 'Shuffle master', why: 'Shuffles and skew are the most asked Spark topics.', test: ({ ix }) => allLearned(ix, ['sp-07', 'sp-08'], 'check') },
  { id: 'delta', title: 'Delta Lake', why: 'Delta MERGE/time travel/OPTIMIZE are Databricks interview staples.', test: ({ ix }) => allLearned(ix, ['db-02', 'db-03', 'db-04', 'db-05'], 'check') },
  { id: 'snowflake', title: 'Snowflake ready', why: 'Core Snowflake architecture plus loading and cost.', test: ({ ix }) => allLearned(ix, ['sf-01', 'sf-02', 'sf-03', 'sf-04', 'sf-10'], 'check') },
  { id: 'dag', title: 'DAG author', why: 'Idempotent DAGs are what interviewers probe in Airflow rounds.', test: ({ ix }) => allLearned(ix, ['af-01', 'af-02', 'af-04'], 'check') },
  { id: 'p1', title: 'P1 shipped', why: 'A shipped project is proof, not a claim.', test: ({ ix }) => projectTasks.filter((t) => t.project === 'lakehouse').every((t) => ix.has(`t:${t.id}`)) },
  { id: 'p2', title: 'P2 shipped', why: 'Second project covers the Snowflake/dbt/Airflow stack.', test: ({ ix }) => projectTasks.filter((t) => t.project === 'warehouse').every((t) => ix.has(`t:${t.id}`)) },
  { id: 'mock-1', title: 'First mock', why: 'Practice under pressure reduces interview anxiety.', test: ({ mocks }) => mocks.length >= 1 },
  { id: 'mock-3', title: 'Three mocks', why: 'Repeated mocks show a trend you can act on.', test: ({ mocks }) => mocks.length >= 3 },
  { id: 'comeback', title: 'Comeback', why: 'Returning after a gap matters more than never missing; this rewards recovery, not perfection.', test: ({ ix }) => {
    const active = [...ix.byDate.keys()].sort()
    return active.some((day, i) => i > 0 && daysBetween(active[i - 1], day) >= 4)
  } },
]

export function badges(state, date) {
  const os = state.os || emptyOs()
  const ix = indexEvents(os, date)
  const st = streak(os, date)
  const context = { os, ix, st, mocks: state.mocks || [], lab: state.lab || emptyLab() }
  return BADGES.map((badge) => ({ id: badge.id, title: badge.title, why: badge.why, earned: badge.test(context) }))
}

// Evidence milestones. They have no dates: each fills only from graded solves, mastery checks, shipped tasks or mocks.
const levelIds = (list, level) => list.filter((problem) => problem.level === level).map((problem) => problem.id)
export const MILESTONES = [
  { id: 'sql-foundation', title: 'SQL foundations solved without help', problems: levelIds(sqlProblems, 'foundation') },
  { id: 'python-foundation', title: 'Python foundations solved without help', problems: levelIds(pyProblems, 'foundation') },
  { id: 'sql-patterns', title: 'SQL interview patterns solved without help', problems: levelIds(sqlProblems, 'intermediate') },
  { id: 'modeling-core', title: 'Data modeling and DE core: mastery checks passed', units: units.filter((u) => u.skill === 'modeling' && u.tier === 'must').map((u) => u.id) },
  { id: 'spark-core', title: 'Spark and Databricks core: mastery checks passed', units: units.filter((u) => ['spark', 'databricks'].includes(u.skill) && u.tier === 'must').map((u) => u.id) },
  { id: 'p1', title: 'P1 lakehouse shipped with proof', tasks: projectTasks.filter((t) => t.project === 'lakehouse').map((t) => t.id) },
  { id: 'sql-advanced', title: 'Advanced SQL (SCD2, MERGE, rewrites) solved without help', problems: levelIds(sqlProblems, 'advanced') },
  { id: 'p2', title: 'P2 warehouse shipped with proof', tasks: projectTasks.filter((t) => t.project === 'warehouse').map((t) => t.id) },
  { id: 'interview-ready', title: 'Self-check: 75% readiness and 3 scored mocks', readiness: 75, mocks: 3 },
]

export function milestones(state, date) {
  const os = state.os || emptyOs()
  const lab = state.lab || emptyLab()
  const ix = indexEvents(os)
  return MILESTONES.map((item) => {
    let progress
    if (item.readiness) {
      const ready = readiness(os, state.mocks, date, lab).overall / item.readiness
      progress = Math.min(1, (Math.min(1, ready) + Math.min(1, (state.mocks || []).length / item.mocks)) / 2)
    } else {
      const parts = [
        ...(item.problems || []).map((id) => problemStats(lab, id, date).solved),
        ...(item.units || []).map((id) => ix.has(`u:${id}:check`)),
        ...(item.tasks || []).map((id) => ix.has(`t:${id}`) && Boolean(os.proofs[id]?.trim())),
      ]
      progress = parts.filter(Boolean).length / parts.length
    }
    return { ...item, progress, done: progress >= 1 }
  })
}

export function tierLists(os) {
  const ix = indexEvents(os)
  return TIERS.map((tier) => ({
    ...tier,
    items: allItems()
      .filter((item) => item.tier === tier.id)
      .map((item) => ({ id: item.id, skill: item.skill, title: item.subtopic || item.topic, score: itemScore(item, ix, '9999-12-31') })),
  }))
}

export function projectProgress(os, project) {
  const ix = indexEvents(os)
  const tasks = projectTasks.filter((task) => task.project === project)
  const hours = tasks.reduce((sum, task) => sum + task.hours, 0)
  const doneHours = tasks.filter((task) => ix.has(`t:${task.id}`)).reduce((sum, task) => sum + task.hours, 0)
  return {
    tasks: tasks.length,
    done: tasks.filter((task) => ix.has(`t:${task.id}`)).length,
    hours,
    doneHours,
    percent: Math.round((doneHours / hours) * 100),
    proofs: tasks.filter((task) => os.proofs[task.id]?.trim()).length,
  }
}
