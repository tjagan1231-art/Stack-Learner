// Opt-in learning sprint (default 60 days). Pure functions: scope, feasibility, phases, status, pace and milestones,
// plus the planning context that buildPlan reads. Without settings.sprint nothing here runs and the rolling plan is
// unchanged. Progress is measured from evidence: graded Lab passes, mastery checks, project proofs and scored mocks
// count in full; self-reported ticks (lesson steps, external practice) count half.
import { addDays } from '../engine.mjs'
import { units, unitById } from '../data/os/units.mjs'
import { dsaDays } from '../data/os/dsa.mjs'
import { sqlDays } from '../data/os/sql.mjs'
import { projectTasks } from '../data/os/projectTasks.mjs'
import { labProblems } from '../lab/mastery.mjs'
import { packById } from '../data/behaviouralPacks.mjs'
import { coverage } from '../data/behavioural.mjs'
import { liveStories } from '../career/stories.mjs'
import { MOCKS, daysBetween, dsaComplete, indexEvents, sqlComplete, typicalMinutes } from './engine.mjs'
export { SPRINT_FOCUS, SPRINT_LENGTHS, validateSprint } from './sprintSettings.mjs'

export const fmtDay = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

const CORE_SKILLS = ['python', 'modeling', 'spark', 'airflow', 'aws']
const PROJECT_NAMES = { lakehouse: 'Retail lakehouse', warehouse: 'Customer & orders warehouse', stream: 'Replay-safe parcel stream', retrieval: 'Governed RAG service', platform: 'Reliable orders platform' }
const SKILL_NAMES = { python: 'Python', modeling: 'Data modelling', spark: 'Spark', databricks: 'Databricks', snowflake: 'Snowflake and dbt', aws: 'AWS', airflow: 'Airflow', platform: 'Platform', ai: 'AI and RAG' }
const LAB_MINUTES = Object.fromEntries(['sql', 'python'].map((skill) => {
  const list = labProblems.filter((problem) => problem.skill === skill)
  return [skill, list.reduce((sum, problem) => sum + problem.minutes, 0) / list.length]
}))
const REVISION = 1.2
const MOCK_MINUTES = 45
const STORY_MINUTES = 30

export const newSprint = (today, { days = 60, focus = 'job-ready', company, lean = false } = {}) => ({
  start: today,
  days,
  focus,
  ...(focus === 'company' && company ? { company } : {}),
  ...(lean ? { lean: true } : {}),
  shift: 0,
})

const isAmazon = (sprint) => sprint.focus === 'company' && sprint.company === 'amazon'

// What the sprint covers. Lessons a chosen project depends on are always included, so projects never stall.
export function sprintScope(sprint) {
  const amazon = isAmazon(sprint)
  const interview = sprint.focus === 'interview'
  const projects = amazon || interview || sprint.lean ? ['lakehouse'] : ['warehouse', 'lakehouse']
  const needed = new Set(projectTasks.filter((task) => projects.includes(task.project)).flatMap((task) => task.after))
  const unitIds = new Set(units.filter((unit) => (CORE_SKILLS.includes(unit.skill) && (unit.tier === 'must' || (amazon && unit.skill === 'aws'))) || needed.has(unit.id)).map((unit) => unit.id))
  const dsaTiers = interview ? ['must', 'good'] : ['must']
  const excludedMocks = new Set(['mock-platform', 'mock-ai', ...(amazon ? ['mock-snowflake', 'mock-databricks'] : [])])
  const lean = ['mock-sql', 'mock-modeling', 'mock-spark', 'mock-behavioral', 'mock-full', 'mock-final']
  const mocks = MOCKS.map((mock) => mock.id).filter((id) => !excludedMocks.has(id) && (!sprint.lean || lean.includes(id)))
  return {
    units: unitIds,
    dsa: new Set(dsaDays.filter((day) => dsaTiers.includes(day.tier)).map((day) => day.id)),
    sql: new Set(sqlDays.filter((day) => day.tier === 'must').map((day) => day.id)),
    projects,
    labs: { sql: sprint.lean ? 50 : interview ? 80 : 70, python: sprint.lean ? 30 : 45 },
    mocks,
    pack: sprint.focus === 'company' ? packById[sprint.company] || null : null,
  }
}

// Items the sprint leaves out, grouped for display. Nothing here is must-know for the chosen projects.
export function deferredItems(sprint) {
  const scope = sprintScope(sprint)
  const groups = {}
  for (const unit of units)
    if (!scope.units.has(unit.id)) {
      const name = unit.tier === 'must' ? SKILL_NAMES[unit.skill] : `${SKILL_NAMES[unit.skill]} (good to know)`
      groups[name] ??= { label: name, count: 0, minutes: 0 }
      groups[name].count += 1
      groups[name].minutes += unit.minutes
    }
  const list = Object.values(groups).map((group) => ({ ...group, label: `${group.label}: ${group.count} lesson${group.count === 1 ? '' : 's'}` }))
  for (const id of Object.keys(PROJECT_NAMES))
    if (!scope.projects.includes(id)) list.push({ label: `Project: ${PROJECT_NAMES[id]}`, minutes: projectTasks.filter((task) => task.project === id).reduce((sum, task) => sum + task.hours * 60, 0) })
  const dsa = dsaDays.filter((day) => !scope.dsa.has(day.id))
  if (dsa.length) list.push({ label: `DSA: ${dsa.length} harder practice days`, minutes: dsa.length * 35 })
  return list.sort((a, b) => b.minutes - a.minutes)
}

const passed = (ix, skill) => labProblems.filter((problem) => problem.skill === skill && ix.has(`lp:${problem.id}`)).length

// Remaining work and how much of the scope the evidence already covers, in planner minutes.
export function sprintWork(state, sprint, asOf = '9999-12-31') {
  const scope = sprintScope(sprint)
  const os = state.os
  const ix = indexEvents(os, asOf)
  const has = (key) => ix.has(key)
  let total = 0
  let done = 0
  let remaining = 0
  const add = (minutes, credit) => {
    total += minutes
    done += minutes * credit
    if (credit < 1) remaining += minutes * (1 - Math.min(1, credit * 2))
  }
  for (const id of scope.units) {
    const unit = unitById[id]
    add(unit.minutes, has(`u:${id}:check`) ? 1 : has(`u:${id}:learn`) && has(`u:${id}:practice`) ? 0.5 : 0)
  }
  for (const skill of ['sql', 'python']) {
    const target = scope.labs[skill]
    const count = Math.min(target, passed(ix, skill))
    total += target * LAB_MINUTES[skill]
    done += count * LAB_MINUTES[skill]
    remaining += (target - count) * LAB_MINUTES[skill]
  }
  for (const day of sqlDays) if (scope.sql.has(day.id)) add(25, sqlComplete(day, has) ? 0.5 : 0)
  for (const day of dsaDays) if (scope.dsa.has(day.id)) add(35, dsaComplete(day, has) ? 0.5 : 0)
  for (const task of projectTasks)
    if (scope.projects.includes(task.project)) add(task.hours * 60, has(`t:${task.id}`) ? (os.proofs[task.id]?.trim() ? 1 : 0.5) : 0)
  const scored = (state.mocks || []).filter((mock) => mock.date <= asOf).length
  const ticked = [...ix.all.keys()].filter((key) => key.startsWith('mk:')).length
  const mockCredit = Math.min(scope.mocks.length, scored + Math.max(0, ticked - scored) * 0.5)
  total += scope.mocks.length * MOCK_MINUTES
  done += mockCredit * MOCK_MINUTES
  remaining += Math.max(0, scope.mocks.length - Math.floor(mockCredit)) * MOCK_MINUTES
  const stories = liveStories(state.career).filter((story) => asOf === '9999-12-31' || new Date(story.updatedAt).toISOString().slice(0, 10) <= asOf)
  const values = coverage(scope.pack, stories)
  const storyTarget = scope.pack ? values.total : 8
  const covered = scope.pack ? values.covered : Math.min(8, values.covered)
  total += storyTarget * STORY_MINUTES
  done += covered * STORY_MINUTES
  remaining += (storyTarget - covered) * STORY_MINUTES
  return { total, done, remaining: Math.round(remaining * REVISION), scope, values: { covered, total: storyTarget } }
}

// Minutes available from `from` to `to` inclusive at the learner's typical weekday and weekend times.
export function availableMinutes(settings, from, to, override) {
  let sum = 0
  for (let date = from; date <= to; date = addDays(date, 1)) sum += typicalMinutes(override || settings, date)
  return sum
}

export function sprintEnd(sprint) {
  return addDays(sprint.start, sprint.days - 1 + (sprint.shift || 0))
}

// Fits the remaining work into the remaining days? If not, the three ways to make it fit.
export function feasibility(state, sprint, today, settings = state.settings) {
  const from = today > sprint.start ? today : sprint.start
  const end = sprintEnd(sprint)
  const work = sprintWork(state, sprint)
  const available = from <= end ? availableMinutes(settings, from, end) : 0
  const fits = available >= work.remaining
  let extraDays = 0
  if (!fits) {
    let gap = work.remaining - available
    for (let date = addDays(end, 1); gap > 0 && extraDays < 365; date = addDays(date, 1)) {
      gap -= typicalMinutes(settings, date)
      extraDays += 1
    }
  }
  const factor = available ? work.remaining / available : Infinity
  const scale = (value) => Math.min(720, Math.ceil((value * factor) / 15) * 15)
  const weekday = settings?.weekdayMinutes ?? 120
  const weekend = settings?.weekendMinutes ?? 360
  const lean = sprint.lean ? null : sprintWork(state, { ...sprint, lean: true })
  return {
    required: work.remaining,
    available,
    fits,
    perDay: fits ? null : { weekday: scale(weekday), weekend: scale(weekend), possible: factor * Math.max(weekday, weekend) <= 720 },
    extraDays: fits ? 0 : extraDays,
    lean: lean ? { required: lean.remaining, fits: available >= lean.remaining, deferred: deferredItems({ ...sprint, lean: true }) } : null,
    deferred: deferredItems(sprint),
  }
}

// Status on a date. A paused sprint freezes its day count; resuming adds the paused days to the end.
export function sprintStatus(sprint, today) {
  if (!sprint) return null
  const at = sprint.pausedOn || today
  const elapsed = daysBetween(sprint.start, at) + 1 - (sprint.shift || 0)
  const end = addDays(sprintEnd(sprint), sprint.pausedOn ? Math.max(0, daysBetween(sprint.pausedOn, today)) : 0)
  const ended = Boolean(sprint.endedOn) || (!sprint.pausedOn && today > end)
  const day = Math.max(0, Math.min(sprint.days, elapsed))
  return {
    day,
    days: sprint.days,
    week: Math.max(1, Math.ceil(day / 7)),
    weeks: Math.ceil(sprint.days / 7),
    end,
    upcoming: today < sprint.start,
    paused: Boolean(sprint.pausedOn) && !sprint.endedOn,
    ended,
    active: !ended && !sprint.pausedOn && today >= sprint.start,
    phase: phaseAt(sprint, Math.max(0, day - 1)),
  }
}

// Phases as fractions of the sprint, so 30-, 45- and 90-day sprints keep the same shape as 60 days.
const PHASES = [
  { id: 'foundations', until: 0.25, label: 'SQL and Python foundations', boost: { sql: 3, python: 2.2, modeling: 0.8, dsa: 0.8, spark: 0.3, databricks: 0.2, snowflake: 0.2, aws: 0.3, airflow: 0.2 } },
  { id: 'modelling', until: 0.4, label: 'Python depth and data modelling', boost: { python: 1.8, modeling: 2.6, sql: 1.4, databricks: 0.4, snowflake: 0.3, airflow: 0.4 } },
  { id: 'spark', until: 0.55, label: 'Spark and the lakehouse', boost: { spark: 2.6, databricks: 1.8, sql: 1.1 }, projects: 0.2 },
  { id: 'cloud', until: 0.7, label: 'Airflow, AWS and the warehouse', boost: { airflow: 2.4, aws: 2.6, snowflake: 1.6 }, projects: 0.35 },
  { id: 'projects', until: 0.87, label: 'Projects', boost: { sql: 1.2 }, projects: 0.7, mocks: 3 },
  { id: 'interview', until: 1.01, label: 'Mock interviews and behavioural practice', boost: { sql: 1.5, dsa: 1.5 }, mocks: 1, projects: 0.5 },
]
const AMAZON_BOOST = { spark: { aws: 1.6 }, cloud: { aws: 3.6, snowflake: 0.4, databricks: 0.4 } }

// Index of the last sprint day in each phase.
const phaseEnds = (sprint) => PHASES.map((phase) => ({ id: phase.id, last: Math.min(sprint.days, Math.ceil(phase.until * sprint.days)) - 1 }))

// projects: share of a day's time projects may take (0 = none). mocks: minimum days between mocks (0 = none).
export function phaseAt(sprint, index) {
  const fraction = Math.min(0.999, Math.max(0, index) / sprint.days)
  const phase = PHASES.find((item) => fraction < item.until)
  const extra = isAmazon(sprint) ? AMAZON_BOOST[phase.id] || {} : {}
  const earlyMocks = sprint.focus === 'interview' && ['spark', 'cloud'].includes(phase.id) ? 5 : 0
  return {
    ...phase,
    boost: { ...phase.boost, ...extra, ...(sprint.focus === 'interview' ? { dsa: (phase.boost.dsa || 1) * 1.6 } : {}) },
    projects: phase.projects || 0,
    mocks: phase.mocks || earlyMocks,
  }
}

// The planner's view of a date: null outside an active sprint (paused, ended, before the start or after the end).
export function sprintContext(settings, date) {
  const sprint = settings?.sprint
  if (!sprint || sprint.endedOn || sprint.pausedOn || date < sprint.start || date > sprintEnd(sprint)) return null
  const index = daysBetween(sprint.start, date) - (sprint.shift || 0)
  return { sprint, scope: sprintScope(sprint), phase: phaseAt(sprint, index), index }
}

// Evidence-based pace: compares what is done with where an even pace through the sprint would be by today.
export function sprintPace(state, sprint, today) {
  const status = sprintStatus(sprint, today)
  if (!status || status.upcoming) return null
  const before = sprintWork(state, sprint, addDays(sprint.start, -1))
  const now = sprintWork(state, sprint)
  const end = sprintEnd(sprint)
  const yesterday = addDays(status.paused ? sprint.pausedOn : today, -1)
  const all = availableMinutes(state.settings, sprint.start, end)
  const spent = yesterday < sprint.start ? 0 : availableMinutes(state.settings, sprint.start, yesterday < end ? yesterday : end) - (sprint.shift || 0) * typicalMinutes(state.settings, today)
  const expected = before.done + (now.total - before.done) * Math.min(1, Math.max(0, spent) / (all || 1))
  const gap = Math.round(expected - now.done)
  const hours = Math.round(Math.abs(gap) / 60)
  return {
    gap,
    label: gap > 60 ? `Behind by ~${hours} h` : gap < -60 ? `Ahead by ~${hours} h` : 'On track',
    tone: gap > 60 ? 'behind' : gap < -60 ? 'ahead' : 'on-track',
    percent: Math.round((now.done / (now.total || 1)) * 100),
  }
}

// Week-by-week milestones with "done when" criteria checked against evidence.
export function sprintMilestones(state, sprint, today) {
  const scope = sprintScope(sprint)
  const ix = indexEvents(state.os)
  const unitsDone = (skills) => [...scope.units].filter((id) => skills.includes(unitById[id].skill))
  const checked = (ids) => ids.filter((id) => ix.has(`u:${id}:learn`) && ix.has(`u:${id}:practice`)).length
  const tasks = projectTasks.filter((task) => scope.projects.includes(task.project))
  const proven = tasks.filter((task) => ix.has(`t:${task.id}`) && state.os.proofs[task.id]?.trim()).length
  const values = coverage(scope.pack, liveStories(state.career))
  const storyTarget = scope.pack ? values.total : 8
  const mocks = Math.max((state.mocks || []).length, [...ix.all.keys()].filter((key) => key.startsWith('mk:')).length)
  const share = (fraction, target) => Math.max(1, Math.round(target * fraction))
  const criteria = {
    foundations: [
      { label: `Pass ${share(0.45, scope.labs.sql)} SQL labs`, have: passed(ix, 'sql'), need: share(0.45, scope.labs.sql) },
      { label: `Pass ${share(0.3, scope.labs.python)} Python labs`, have: passed(ix, 'python'), need: share(0.3, scope.labs.python) },
    ],
    modelling: [
      { label: `Pass ${share(0.65, scope.labs.python)} Python labs`, have: passed(ix, 'python'), need: share(0.65, scope.labs.python) },
      { label: 'Learn and practise the data modelling lessons', have: checked(unitsDone(['modeling'])), need: unitsDone(['modeling']).length },
    ],
    spark: [
      { label: 'Learn and practise the Spark lessons', have: checked(unitsDone(['spark', 'databricks'])), need: unitsDone(['spark', 'databricks']).length },
      { label: `Pass ${share(0.8, scope.labs.sql)} SQL labs`, have: passed(ix, 'sql'), need: share(0.8, scope.labs.sql) },
    ],
    cloud: [
      { label: 'Learn and practise the Airflow and AWS lessons', have: checked(unitsDone(['airflow', 'aws', 'snowflake'])), need: unitsDone(['airflow', 'aws', 'snowflake']).length },
    ],
    projects: [
      { label: `Finish ${tasks.length} project tasks with proof`, have: proven, need: tasks.length },
      ...(scope.pack?.id === 'amazon' ? [{ label: 'Cover all 16 Amazon Leadership Principles with stories', have: values.covered, need: values.total }] : []),
    ],
    interview: [
      { label: `Complete ${scope.mocks.length} mock interviews`, have: mocks, need: scope.mocks.length },
      { label: scope.pack ? `Cover all ${values.total} ${scope.pack.name} values with stories` : 'Write 8 STAR stories covering different competencies', have: Math.min(values.covered, storyTarget), need: storyTarget },
    ],
  }
  const status = sprintStatus(sprint, today)
  const ends = phaseEnds(sprint)
  const weeks = []
  for (let week = 1; week <= Math.ceil(sprint.days / 7); week += 1) {
    const first = (week - 1) * 7
    const last = Math.min(sprint.days, week * 7) - 1
    const closing = ends.filter((item) => item.last >= first && item.last <= last)
    weeks.push({
      week,
      from: addDays(sprint.start, first + (sprint.shift || 0)),
      to: addDays(sprint.start, last + (sprint.shift || 0)),
      phase: phaseAt(sprint, first).label,
      current: status.week === week && !status.ended,
      criteria: closing.flatMap((item) => criteria[item.id]).map((item) => ({ ...item, met: item.have >= item.need })),
    })
  }
  return weeks
}

// Learner controls. Each returns a new sprint; none touches study evidence.
export const pauseSprint = (sprint, today) => (sprint.pausedOn ? sprint : { ...sprint, pausedOn: today })
export function resumeSprint(sprint, today) {
  if (!sprint.pausedOn) return sprint
  const rest = { ...sprint, shift: (sprint.shift || 0) + Math.max(0, daysBetween(sprint.pausedOn, today)) }
  delete rest.pausedOn
  return rest
}
export const endSprint = (sprint, today) => ({ ...sprint, endedOn: today })
// Adds days after the later of the planned end and yesterday, so an ended sprint resumes from today.
export function extendSprint(sprint, today, extra) {
  const base = { ...resumeSprint(sprint, today) }
  delete base.endedOn
  const end = sprintEnd(base)
  const from = end >= today ? end : addDays(today, -1)
  return { ...base, days: Math.min(365, daysBetween(base.start, addDays(from, extra)) + 1 - (base.shift || 0)) }
}

// What the learner achieved, for the end-of-sprint summary.
export function sprintSummary(state, sprint) {
  const ix = indexEvents(state.os)
  const scope = sprintScope(sprint)
  const work = sprintWork(state, sprint)
  const tasks = projectTasks.filter((task) => scope.projects.includes(task.project))
  return {
    percent: Math.round((work.done / (work.total || 1)) * 100),
    sql: { have: passed(ix, 'sql'), target: scope.labs.sql },
    python: { have: passed(ix, 'python'), target: scope.labs.python },
    lessons: { have: [...scope.units].filter((id) => ix.has(`u:${id}:learn`) && ix.has(`u:${id}:practice`)).length, target: scope.units.size },
    projects: { have: tasks.filter((task) => ix.has(`t:${task.id}`) && state.os.proofs[task.id]?.trim()).length, target: tasks.length },
    mocks: { have: Math.max((state.mocks || []).length, [...ix.all.keys()].filter((key) => key.startsWith('mk:')).length), target: scope.mocks.length },
    stories: work.values,
  }
}
