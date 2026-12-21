// Evidence-based mastery for SQL and Python Lab work. Pure functions over state.lab (no React, no storage).
// state.lab = { attempts: [...], drafts: {id: code}, hints: {id: count}, revealed: {id: true}, helped: {id: date}, opened: {id: epochMs} }
// An attempt is { id, skill, d, at, status, passed, total, hints, revealed, ms, mistakes, efficient, complexity, review, code? }.
import { sqlProblems, sqlProblemById } from '../data/lab/sqlProblems.mjs'
import { pyProblems, pyProblemById } from '../data/lab/pyProblems.mjs'
import { concepts, conceptById } from '../data/lab/concepts.mjs'

export const labProblems = [...sqlProblems, ...pyProblems]
export const labProblemById = { ...sqlProblemById, ...pyProblemById }
export const emptyLab = () => ({ attempts: [], drafts: {}, hints: {}, revealed: {}, helped: {}, opened: {} })

export const MASTERY = [
  { id: 'not-started', label: 'Not started', score: 0 },
  { id: 'learning', label: 'Learning', score: 10 },
  { id: 'practising', label: 'Practising', score: 30 },
  { id: 'developing', label: 'Developing', score: 50 },
  { id: 'interview', label: 'Interview capable', score: 75 },
  { id: 'production', label: 'Production capable', score: 90 },
  { id: 'strong', label: 'Strong mastery', score: 100 },
]
export const MASTERY_RULES = [
  'Learning: you attempted a problem in this concept.',
  'Practising: you passed one, possibly with hints or after seeing the solution.',
  'Developing: you passed one independently (no hints, no solution).',
  'Interview capable: two independent passes on different problems (one if the concept has only one), one of them inside the time limit, and at least half of your first attempts correct.',
  'Production capable: also an independent pass on an advanced problem in the concept (or, if there is none, a first-attempt pass on a Medium or Hard one).',
  'Strong mastery: also an independent re-solve at least 7 days after you first solved it, and no regression (a failed attempt on a problem you had solved) in the last 30 days.',
  'Stale: no independent pass for 60 days caps the concept at Developing until you re-solve.',
]
const REVIEW_STEPS = [3, 7, 21, 60]
const STALE_DAYS = 60
const ATTEMPT_CAP = 3000

const dayMs = 86_400_000
const toTime = (date) => Date.parse(`${date}T12:00:00Z`)
export const daysBetween = (from, to) => Math.round((toTime(to) - toTime(from)) / dayMs)
export const addDays = (date, count) => new Date(toTime(date) + count * dayMs).toISOString().slice(0, 10)
const byTime = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)
export const independentPass = (attempt) => attempt.status === 'pass' && !attempt.hints && !attempt.revealed
const localDay = (ms) => {
  const value = new Date(ms)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

// Help (hints, peeked hidden data, a revealed solution) belongs to the day it was used. Older saves have no help date,
// so the day the clock started stands in for it.
export function activeHelp(lab, problemId, date) {
  const hints = lab?.hints?.[problemId] || 0
  const revealed = Boolean(lab?.revealed?.[problemId])
  const opened = lab?.opened?.[problemId]
  const day = lab?.helped?.[problemId] || (Number.isFinite(opened) ? localDay(opened) : null)
  const current = Boolean(day && day >= date)
  return { hints: current ? hints : 0, revealed: current && revealed, stale: !current && (hints > 0 || revealed) }
}

// Run when a problem is opened. Help from an earlier day is cleared and the editor starts blank, so a fresh attempt can
// be an unassisted pass; a clock started on an earlier day restarts when you next type.
export function startLabDay(lab, problemId, date, starter) {
  const help = activeHelp(lab, problemId, date)
  const opened = lab.opened?.[problemId]
  const oldClock = Number.isFinite(opened) && localDay(opened) < date
  if (!help.stale && !oldClock) return lab
  const without = (record) => Object.fromEntries(Object.entries(record || {}).filter(([key]) => key !== problemId))
  const next = { ...lab, opened: without(lab.opened) }
  if (!help.stale) return next
  return { ...next, hints: without(lab.hints), revealed: without(lab.revealed), helped: without(lab.helped), drafts: { ...lab.drafts, [problemId]: starter } }
}

export function problemStats(lab, problemId, asOf = '9999-12-31') {
  const problem = labProblemById[problemId]
  const attempts = (lab?.attempts || []).filter((attempt) => attempt.id === problemId && attempt.d <= asOf).sort(byTime)
  const passes = attempts.filter((attempt) => attempt.status === 'pass')
  const independent = attempts.filter(independentPass)
  const limit = (problem?.minutes || 30) * 60_000
  const timed = independent.filter((attempt) => Number.isFinite(attempt.ms) && attempt.ms <= limit)
  const firstIndependent = independent[0]?.d || null
  let solved = false
  let streak = 0
  let lastPassDay = null
  let due = null
  let regression = null
  for (const attempt of attempts) {
    if (independentPass(attempt)) {
      if (attempt.d !== lastPassDay) streak += 1
      lastPassDay = attempt.d
      solved = true
      due = addDays(attempt.d, REVIEW_STEPS[Math.min(streak - 1, REVIEW_STEPS.length - 1)])
    } else if (solved) {
      // A failed or assisted attempt on a problem you had solved: review it again tomorrow.
      streak = 0
      lastPassDay = null
      due = addDays(attempt.d, 1)
      if (attempt.status !== 'pass') regression = attempt.d
    }
  }
  return {
    id: problemId,
    attempts: attempts.length,
    passes: passes.length,
    independent: independent.length,
    timed: timed.length,
    firstPassed: attempts.length > 0 && independentPass(attempts[0]),
    solved: independent.length > 0,
    firstSolved: firstIndependent,
    lastIndependent: independent.at(-1)?.d || null,
    resolved: Boolean(firstIndependent && independent.some((attempt) => daysBetween(firstIndependent, attempt.d) >= 7)),
    due,
    regression,
    mistakes: attempts.flatMap((attempt) => attempt.mistakes || []),
  }
}

export function conceptMastery(lab, conceptId, asOf = '9999-12-31') {
  const concept = conceptById[conceptId]
  const problems = labProblems.filter((problem) => problem.concepts.includes(conceptId))
  const stats = problems.map((problem) => ({ problem, ...problemStats(lab, problem.id, asOf) }))
  const attempted = stats.filter((item) => item.attempts > 0)
  const independent = stats.filter((item) => item.independent > 0)
  const firstAccuracy = attempted.length ? attempted.filter((item) => item.firstPassed).length / attempted.length : 0
  let level = 0
  if (attempted.length) level = 1
  if (stats.some((item) => item.passes > 0)) level = 2
  if (independent.length) level = 3
  if (level === 3 && independent.length >= Math.min(2, problems.length) && stats.some((item) => item.timed > 0) && firstAccuracy >= 0.5) level = 4
  const hasAdvanced = problems.some((problem) => problem.level === 'advanced')
  const deepProof = hasAdvanced
    ? independent.some((item) => item.problem.level === 'advanced')
    : independent.some((item) => item.firstPassed && item.problem.difficulty !== 'Easy')
  if (level === 4 && deepProof) level = 5
  const regressed = stats.some((item) => item.regression && daysBetween(item.regression, asOf) <= 30)
  if (level === 5 && stats.some((item) => item.resolved) && !regressed) level = 6
  const lastIndependent = independent.map((item) => item.lastIndependent).sort().at(-1) || null
  const stale = Boolean(lastIndependent && asOf !== '9999-12-31' && daysBetween(lastIndependent, asOf) > STALE_DAYS)
  if (stale && level > 3) level = 3
  return {
    id: conceptId,
    name: concept?.name || conceptId,
    skill: concept?.skill,
    weight: concept?.weight || 1,
    state: MASTERY[level].id,
    label: MASTERY[level].label,
    score: MASTERY[level].score,
    level,
    stale,
    problems: problems.length,
    attempted: attempted.length,
    independent: independent.length,
    timed: stats.filter((item) => item.timed > 0).length,
    firstAccuracy,
  }
}

export function labReadiness(lab, skill, asOf) {
  const list = concepts.filter((concept) => concept.skill === skill)
  const states = list.map((concept) => conceptMastery(lab, concept.id, asOf))
  const total = states.reduce((sum, item) => sum + item.weight, 0)
  const value = total ? states.reduce((sum, item) => sum + item.weight * item.score, 0) / total : 0
  return { value: Math.round(value), concepts: states }
}

export function dueReviews(lab, asOf, skill = null) {
  return labProblems
    .filter((problem) => !skill || problem.skill === skill)
    .map((problem) => ({ problem, ...problemStats(lab, problem.id, asOf) }))
    .filter((item) => item.due && item.due <= asOf)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
}

// Problems to learn next for a skill: ones you started but have not solved independently, then untouched ones in order.
export function nextProblems(lab, skill, asOf = '9999-12-31') {
  const list = labProblems.filter((problem) => problem.skill === skill).map((problem) => ({ problem, ...problemStats(lab, problem.id, asOf) }))
  const open = list.filter((item) => !item.solved)
  return [...open.filter((item) => item.attempts > 0), ...open.filter((item) => item.attempts === 0)].map((item) => item.problem)
}

export function labMetrics(lab, asOf = '9999-12-31') {
  const stats = labProblems.map((problem) => ({ problem, ...problemStats(lab, problem.id, asOf) }))
  const attempted = stats.filter((item) => item.attempts > 0)
  const mistakeCounts = new Map()
  for (const attempt of lab?.attempts || [])
    for (const id of attempt.mistakes || []) {
      const key = `${attempt.id}:${id}`
      mistakeCounts.set(key, (mistakeCounts.get(key) || 0) + 1)
    }
  const repeated = [...mistakeCounts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([key, count]) => {
      const [problemId, mistakeId] = key.split(':')
      const problem = labProblemById[problemId]
      const mistake = problem?.mistakes.find((item) => item.id === mistakeId)
      return { problemId, mistakeId, count, label: mistake?.label || mistakeId, title: problem?.title || problemId }
    })
    .sort((a, b) => b.count - a.count)
  const bySkill = (skill) => {
    const list = attempted.filter((item) => item.problem.skill === skill)
    return {
      total: labProblems.filter((problem) => problem.skill === skill).length,
      attempted: list.length,
      independent: list.filter((item) => item.solved).length,
      timed: list.filter((item) => item.timed > 0).length,
      firstAccuracy: list.length ? Math.round((list.filter((item) => item.firstPassed).length / list.length) * 100) : null,
    }
  }
  const conceptStates = concepts.map((concept) => conceptMastery(lab, concept.id, asOf))
  return {
    sql: bySkill('sql'),
    python: bySkill('python'),
    attempts: (lab?.attempts || []).length,
    repeated,
    overdue: dueReviews(lab, asOf).length,
    weak: conceptStates.filter((item) => item.attempted > 0 && item.level <= 2).sort((a, b) => a.level - b.level || b.weight - a.weight),
    stale: conceptStates.filter((item) => item.stale),
  }
}

// Records a submission. Returns the next state; also writes study events so streaks, minutes and squad updates work.
export function recordAttempt(state, problem, report, meta, date, at = new Date().toISOString()) {
  const lab = { ...emptyLab(), ...(state.lab || {}) }
  // Help used earlier the same day (hint, peeked hidden data or a revealed solution) still counts for a later pass.
  const sameDay = lab.attempts.filter((attempt) => attempt.id === problem.id && attempt.d === date)
  const help = activeHelp(lab, problem.id, date)
  const hints = Math.max(help.hints, ...sameDay.map((attempt) => attempt.hints || 0))
  const revealed = help.revealed || sameDay.some((attempt) => attempt.revealed)
  const before = problemStats(lab, problem.id)
  const attempt = {
    id: problem.id,
    skill: problem.skill,
    d: date,
    at,
    status: report.status,
    passed: report.passed,
    total: report.total,
    hints,
    revealed,
    ms: Number.isFinite(meta?.ms) ? Math.max(0, Math.round(meta.ms)) : null,
    mistakes: (report.mistakes || []).map((item) => item.id).slice(0, 10),
    efficient: problem.skill === 'sql' ? (report.efficiency || []).length === 0 : null,
    complexity: report.complexity || null,
    review: before.solved,
  }
  if (report.status === 'pass' && typeof meta?.code === 'string') attempt.code = meta.code.slice(0, 6000)
  const attempts = [...lab.attempts, attempt].slice(-ATTEMPT_CAP)
  const os = state.os
  const events = [...os.events]
  const add = (key, repeatable) => {
    if (!events.some((event) => event.k === key && (!repeatable || event.d === date))) events.push({ k: key, d: date })
  }
  add(`la:${problem.id}`, true)
  if (independentPass(attempt)) {
    if (!os.events.some((event) => event.k === `lp:${problem.id}`)) add(`lp:${problem.id}`, false)
    else add(`lr:${problem.id}`, true)
  }
  return { ...state, lab: { ...lab, attempts }, os: { ...os, events } }
}

export function validateLab(value) {
  const record = (item) => item && typeof item === 'object' && !Array.isArray(item)
  const date = (item) => typeof item === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item)
  if (!record(value) || !Array.isArray(value.attempts)) throw new Error('Invalid lab data.')
  if (value.attempts.length > ATTEMPT_CAP) throw new Error('Too many lab attempts.')
  for (const attempt of value.attempts)
    if (
      !record(attempt) ||
      typeof attempt.id !== 'string' ||
      !['sql', 'python'].includes(attempt.skill) ||
      !date(attempt.d) ||
      typeof attempt.at !== 'string' ||
      !['pass', 'fail', 'error'].includes(attempt.status) ||
      !Number.isInteger(attempt.passed) ||
      !Number.isInteger(attempt.total) ||
      !Number.isInteger(attempt.hints) ||
      typeof attempt.revealed !== 'boolean' ||
      !(attempt.ms === null || Number.isFinite(attempt.ms)) ||
      !Array.isArray(attempt.mistakes) ||
      !attempt.mistakes.every((item) => typeof item === 'string') ||
      (attempt.code !== undefined && (typeof attempt.code !== 'string' || attempt.code.length > 6000))
    )
      throw new Error('Invalid lab attempt.')
  for (const key of ['drafts', 'hints', 'revealed', 'helped', 'opened']) if (value[key] !== undefined && !record(value[key])) throw new Error(`Invalid lab ${key}.`)
  for (const day of Object.values(value.helped || {})) if (!date(day)) throw new Error('Invalid help date.')
  for (const text of Object.values(value.drafts || {})) if (typeof text !== 'string' || text.length > 20_000) throw new Error('Invalid lab draft.')
  for (const count of Object.values(value.hints || {})) if (!Number.isInteger(count) || count < 0 || count > 10) throw new Error('Invalid hint count.')
  for (const flag of Object.values(value.revealed || {})) if (typeof flag !== 'boolean') throw new Error('Invalid reveal flag.')
  for (const time of Object.values(value.opened || {})) if (!Number.isFinite(time)) throw new Error('Invalid open time.')
  return { ...emptyLab(), ...value }
}
