// Learning guidance derived from evidence: lesson steps, the day's outline, explainable recommendations,
// the per-skill progress report and "resume where you left off". Pure functions; no React, no storage.
import { addDays } from '../engine.mjs'
import { units, unitById } from '../data/os/units.mjs'
import { sqlDays } from '../data/os/sql.mjs'
import { dsaDays, problemList } from '../data/os/dsa.mjs'
import { projectTasks } from '../data/os/projectTasks.mjs'
import { SKILLS } from '../data/os/resources.mjs'
import { concepts } from '../data/lab/concepts.mjs'
import { labProblems, labProblemById, conceptMastery, problemStats, labMetrics, dueReviews, emptyLab } from '../lab/mastery.mjs'
import { incidentScore, incidents } from '../data/incidents.mjs'
import { UNIT_ORDER, indexEvents, readiness, band, blockDone, coreProblems } from './engine.mjs'
import { describe } from './describe.mjs'
import { revisionSchedule, dueRevisions } from './revision.mjs'

const fmt = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

// ---------------- Lesson steps ----------------
// Share of a lesson's minutes per step, by learner level. Defaults, not rules: the learner moves at their own pace.
export const STEP_SPLIT = {
  beginner: { concept: 0.35, example: 0.15, practice: 0.3, interview: 0.1, check: 0.1 },
  intermediate: { concept: 0.25, example: 0.15, practice: 0.4, interview: 0.1, check: 0.1 },
  advanced: { concept: 0.15, example: 0.1, practice: 0.55, interview: 0.1, check: 0.1 },
  expert: { concept: 0.1, example: 0.05, practice: 0.55, interview: 0.2, check: 0.1 },
}
export const STEP_TITLES = {
  goal: 'What you will learn',
  concept: 'Understand the concept',
  example: 'Example and common mistakes',
  practice: 'Hands-on practice',
  interview: 'Interview practice',
  check: 'Knowledge check',
}
export const hasExample = (unit) => unit.extras.length > 0

// The step-by-step lesson for a unit. Minutes always add up to the unit's minutes.
export function lessonSteps(unit, level = 'intermediate') {
  const split = STEP_SPLIT[level] || STEP_SPLIT.intermediate
  const parts = [
    ['goal', 0],
    ['concept', split.concept],
    ...(hasExample(unit) ? [['example', split.example]] : []),
    ['practice', split.practice + (hasExample(unit) ? 0 : split.example)],
    ['interview', split.interview],
    ['check', split.check],
  ]
  const steps = parts.map(([id, share]) => ({ id, title: STEP_TITLES[id], minutes: Math.round(unit.minutes * share) }))
  // Put any rounding difference on the practice step so the total stays exact.
  const practice = steps.find((step) => step.id === 'practice')
  practice.minutes += unit.minutes - steps.reduce((sum, step) => sum + step.minutes, 0)
  return steps
}

// ---------------- Today's outline ----------------
const PHASES = {
  revise: 'Quick revision',
  learn: 'Learn a concept',
  practice: 'Solve coding problems',
  interview: 'Interview practice',
  build: 'Build your project',
}
export function phaseOf(block) {
  if (block.review) return 'revise'
  if (['revise', 'dsa-resolve', 'sql-resolve'].includes(block.kind) || (block.kind === 'lab' && block.review)) return 'revise'
  if (['learn', 'sprint'].includes(block.kind)) return 'learn'
  if (['lab', 'sql', 'dsa'].includes(block.kind)) return 'practice'
  if (['mock', 'drill'].includes(block.kind)) return 'interview'
  return 'build'
}

// Groups today's blocks into a short list of steps in plan order (what to do, how long, how much is done).
export function dayOutline(blocks) {
  const steps = []
  blocks.forEach((block, index) => {
    if (block.extra) return
    const phase = phaseOf(block)
    let step = steps.find((item) => item.phase === phase)
    if (!step) steps.push((step = { phase, label: PHASES[phase], minutes: 0, done: 0, total: 0, indexes: [] }))
    step.minutes += block.minutes
    step.total += 1
    step.done += block.done ? 1 : 0
    step.indexes.push(index)
  })
  return steps
}

// The topic the day is about: the first unfinished lesson, else the first unfinished block.
export function dayFocus(blocks, has) {
  const open = blocks.filter((block) => !block.done && !block.extra)
  const lesson = open.find((block) => block.kind === 'learn')
  if (lesson) {
    const unit = unitById[lesson.unitId]
    return { title: unit.subtopic, topic: unit.topic, skill: unit.skill, unitId: unit.id }
  }
  if (open[0]) return { title: describe(open[0], has).title, topic: describe(open[0], has).label, skill: open[0].skill || null }
  return null
}

export function completion(blocks) {
  const planned = blocks.filter((block) => !block.extra)
  const minutes = planned.reduce((sum, block) => sum + block.minutes, 0)
  const done = planned.filter((block) => block.done).reduce((sum, block) => sum + block.minutes, 0)
  return { minutes, done, percent: minutes ? Math.round((done / minutes) * 100) : 0, allDone: planned.length > 0 && planned.every((block) => block.done) }
}

// Recall cards due today, from your own review records (keeps the question bank out of the first page load).
export const dueCardCount = (state, date) =>
  Object.values(state.reviews || {}).filter((review) => review.due <= date).length + (state.recalls || []).filter((recall) => !recall.completed && recall.due <= date).length

// The key used to skip a block today. Matches the planner's item keys (see buildPlan in engine.mjs).
export const skipKey = (block) =>
  block.kind === 'learn' ? block.unitId : block.kind === 'lab' ? block.problemId : block.kind === 'sql' ? block.sqlId : block.kind === 'dsa' ? block.dsaId : block.kind

// Lesson notes with text, for the Notes page, search and export.
export const lessonNotes = (state, editing = null) =>
  Object.entries(state.notes || {})
    .filter(([key, text]) => key.startsWith('lesson:') && unitById[key.slice(7)] && (text.trim() || key === editing))
    .map(([key, text]) => ({ key, unit: unitById[key.slice(7)], text, important: Boolean(state.noteFlags?.[key]) }))

export function notesMarkdown(state) {
  return ['# Stack notes', '', ...lessonNotes(state).flatMap((note) => [`## ${note.important ? '★ ' : ''}${note.unit.subtopic}`, `_${note.unit.topic}_`, '', note.text.trim(), ''])].join('\n')
}

// Consistency counts days with any evidence; it never resets to zero for one missed day.
export function consistency(os, date) {
  const ix = indexEvents(os, date)
  const active = (from, days) => Array.from({ length: days }, (_, i) => addDays(from, -i)).filter((day) => (ix.byDate.get(day) || []).length > 0).length
  return { week: active(date, 7), month: active(date, 28) }
}

// ---------------- Resume ----------------
// Respect an explicit plan override before resuming a saved interview, editor or lesson.
export function resumeTarget(state, now) {
  const ix = indexEvents(state.os)
  const mode = state.os.modes?.[now.date] || 'balanced'
  const resume = mode === 'balanced' && !state.os.focus?.[now.date]
  const skipped = state.os.skip?.[now.date] || []
  if ((resume || mode === 'interview') && !skipped.includes('mock')) {
    if (state.mockDraft) return { kind: 'interview', sub: 'mock', title: 'Timed mock interview' }
    if (state.sim?.draft) return { kind: 'interview', sub: 'simulator', title: 'Mock panel' }
  }
  const open = Object.entries(state.lessons || {})
    .filter(([id, item]) => unitById[id] && item.step > 0 && !ix.has(`u:${id}:check`) && !skipped.includes(id))
    .sort(([, a], [, b]) => b.at.localeCompare(a.at) || (b.edited || 0) - (a.edited || 0))
  const draft = Object.entries(state.lab.draftTimes || {})
    .filter(([id]) => !skipped.includes(id) && state.lab.drafts[id]?.trim() && Object.hasOwn(labProblemById, id))
    .sort(([, a], [, b]) => b - a)
    .find(([id, time]) => !state.lab.attempts.some((attempt) => attempt.id === id && attempt.status === 'pass' && Date.parse(attempt.at) >= time))
  if (resume && draft && (!open.length || draft[1] > (open[0][1].edited || Date.parse(open[0][1].at)))) {
    const problem = labProblemById[draft[0]]
    return { kind: 'draft', problemId: problem.id, title: problem.title, minutes: problem.minutes }
  }
  if (resume && open.length) {
    const [unitId, item] = open[0]
    return { kind: 'lesson', unitId, step: item.step, title: unitById[unitId].subtopic }
  }
  if (now?.next) return { kind: 'block', block: now.next, index: now.blocks.indexOf(now.next) }
  return null
}

// ---------------- Recommendations ----------------
// Deterministic and explainable: every item says why it is suggested and where to act.
export function recommendations(state, date, now) {
  const lab = state.lab || emptyLab()
  const ix = indexEvents(state.os, addDays(date, -1))
  const metrics = labMetrics(lab, date)
  const list = []
  const repeated = metrics.repeated[0]
  if (repeated)
    list.push({
      id: `mistake:${repeated.problemId}`,
      title: `Fix a repeated mistake: ${repeated.label}`,
      reason: `Your output matched this pattern ${repeated.count} times in "${repeated.title}". Check the cause against your code.`,
      action: { tab: 'practice', sub: repeated.problemId, label: 'Retry the problem' },
    })
  for (const concept of metrics.weak.slice(0, 2)) {
    const next = labProblems.find((problem) => problem.concepts.includes(concept.id) && !problemStats(lab, problem.id, date).solved)
    if (!next) continue
    list.push({
      id: `concept:${concept.id}`,
      title: `Strengthen ${concept.name}`,
      reason: `You attempted ${concept.attempted} problem${concept.attempted === 1 ? '' : 's'} on this concept but have not solved one without help yet.`,
      action: { tab: 'practice', sub: next.id, label: `Solve "${next.title}"` },
    })
  }
  const weak = dueRevisions(ix, date).filter((item) => item.weak)
  for (const item of weak.slice(0, 2))
    list.push({
      id: `revise:${item.unitId}`,
      title: `Revise ${unitById[item.unitId].subtopic}`,
      reason: `You rated it ${item.rating} on ${fmt(item.last)}, so it is back before longer-gap topics.`,
      action: { tab: 'revise', sub: null, label: 'Start revision' },
    })
  const resolves = dueReviews(lab, date)
  if (resolves.length)
    list.push({
      id: 'resolves',
      title: `Re-solve ${resolves.length} graded problem${resolves.length === 1 ? '' : 's'} from memory`,
      reason: 'Solving again after a gap is what makes a pattern available under interview pressure.',
      action: { tab: 'practice', sub: resolves[0].problem.id, label: `Start with "${resolves[0].problem.title}"` },
    })
  const lesson = now?.blocks.find((block) => block.kind === 'learn' && !block.done)
  if (lesson) {
    const unit = unitById[lesson.unitId]
    const order = UNIT_ORDER.filter((id) => unitById[id].skill === unit.skill)
    const previous = order[order.indexOf(unit.id) - 1]
    list.push({
      id: `lesson:${unit.id}`,
      title: `Next lesson: ${unit.subtopic}`,
      reason: previous && ix.has(`u:${previous}:learn`) ? `It builds on "${unitById[previous].subtopic}", which you have studied.` : `It is the first lesson in its track that you have not studied yet.`,
      action: { tab: 'learn', sub: unit.id, label: 'Open the lesson' },
    })
  }
  return list.slice(0, 4)
}

// ---------------- Progress report ----------------
const itemsOf = (skill) => (skill === 'sql' ? sqlDays : skill === 'dsa' ? dsaDays : units.filter((unit) => unit.skill === skill))
const unitIdsOf = (skill) => units.filter((unit) => unit.skill === skill).map((unit) => unit.id)
// Fewer pieces of real evidence than this and the report says so instead of showing a percentage.
export const MIN_EVIDENCE = 3

export function skillReport(state, date) {
  const os = state.os
  const lab = state.lab || emptyLab()
  const ix = indexEvents(os, date)
  const ready = readiness(os, state.mocks, date, lab)
  return SKILLS.map((skill) => {
    const value = ready.skills.find((item) => item.id === skill.id)
    const ids = unitIdsOf(skill.id)
    // SQL and DSA are taught as topic days of problems; a topic counts as mastered when every core problem is solved.
    const days = skill.id === 'sql' || skill.id === 'dsa' ? itemsOf(skill.id) : null
    const core = (day) => day.problems || coreProblems(day)
    const lessons = days
      ? {
          total: days.length,
          studied: days.filter((day) => core(day).some((problem) => ix.has(`p:${problem.id}`))).length,
          practised: 0,
          checked: days.filter((day) => blockDone({ kind: skill.id, sqlId: day.id, dsaId: day.id }, ix, date)).length,
          kind: 'topics',
        }
      : {
          total: ids.length,
          studied: ids.filter((id) => ix.has(`u:${id}:learn`)).length,
          practised: ids.filter((id) => ix.has(`u:${id}:practice`)).length,
          checked: ids.filter((id) => ix.has(`u:${id}:check`)).length,
          kind: 'lessons',
        }
    const graded = labProblems.filter((problem) => problem.skill === skill.id)
    const solved = graded.filter((problem) => problemStats(lab, problem.id, date).solved).length
    const external = days ? new Set(days.flatMap((day) => day.problems || problemList(day)).filter((problem) => ix.has(`p:${problem.id}`)).map((problem) => problem.id)).size : 0
    const reviews = ids.map((id) => revisionSchedule(ix, id)).filter((item) => item && item.attempts > 0)
    const revision = { attempts: reviews.reduce((sum, item) => sum + item.attempts, 0), successes: reviews.reduce((sum, item) => sum + item.successes, 0) }
    const projects = projectTasks.filter((task) => task.after.some((id) => unitById[id]?.skill === skill.id) && ix.has(`t:${task.id}`) && os.proofs[task.id]?.trim()).length
    const checks = days ? days.filter((day) => day.custom && ix.has(`s:${day.id}`)).length : lessons.checked
    const evidence = checks + lessons.practised + solved + external + revision.successes + projects
    const conceptStates = concepts.filter((concept) => concept.skill === skill.id).map((concept) => conceptMastery(lab, concept.id, date))
    const strengths = [
      ...conceptStates.filter((item) => item.level >= 4).map((item) => item.name),
      ...ids.filter((id) => ix.has(`u:${id}:check`) && !revisionSchedule(ix, id)?.weak).map((id) => unitById[id].subtopic),
    ].slice(0, 4)
    const needs = [
      ...conceptStates.filter((item) => item.attempted > 0 && (item.level <= 2 || item.stale)).map((item) => item.name),
      ...ids.filter((id) => revisionSchedule(ix, id)?.weak).map((id) => unitById[id].subtopic),
      ...ids.filter((id) => ix.has(`u:${id}:learn`) && !ix.has(`u:${id}:check`)).map((id) => `${unitById[id].subtopic} (mastery check not passed)`),
    ].slice(0, 4)
    const enough = evidence >= MIN_EVIDENCE
    const status = !enough ? 'Not enough evidence yet' : value.value >= 75 ? 'Advanced' : value.value >= 45 ? 'Intermediate' : 'Beginner'
    return {
      id: skill.id,
      name: skill.name,
      note: skill.note,
      mastery: enough ? value.value : null,
      band: band(value.value),
      status,
      basis: value.evidence === 'graded' ? 'graded' : 'self-reported',
      lessons,
      solved,
      gradedTotal: graded.length,
      external,
      revision,
      projects,
      evidence,
      strengths,
      needs,
      next: nextStep(skill.id, ix, lab, date, conceptStates),
      howToImprove: enough
        ? null
        : days
          ? `Solve the practice problems in ${skill.name} topics and re-solve them from memory later. ${MIN_EVIDENCE - evidence} more piece${MIN_EVIDENCE - evidence === 1 ? '' : 's'} of evidence unlock a score.`
          : graded.length
          ? `Solve ${skill.name} Lab problems without hints and pass lesson mastery checks. ${MIN_EVIDENCE - evidence} more piece${MIN_EVIDENCE - evidence === 1 ? '' : 's'} of evidence unlock a score.`
          : `Do the hands-on practice and pass the mastery check in ${skill.name} lessons. ${MIN_EVIDENCE - evidence} more piece${MIN_EVIDENCE - evidence === 1 ? '' : 's'} of evidence unlock a score.`,
    }
  })
}

function nextStep(skill, ix, lab, date, conceptStates) {
  const weak = conceptStates.filter((item) => item.attempted > 0 && item.level <= 2)[0]
  if (weak) {
    const problem = labProblems.find((item) => item.concepts.includes(weak.id) && !problemStats(lab, item.id, date).solved)
    if (problem) return { label: `Solve "${problem.title}" to strengthen ${weak.name}.`, tab: 'practice', sub: problem.id }
  }
  const due = dueRevisions(ix, date, unitIdsOf(skill))[0]
  if (due) return { label: `Revise "${unitById[due.unitId].subtopic}": it is due.`, tab: 'revise', sub: null }
  const lesson = UNIT_ORDER.find((id) => unitById[id].skill === skill && !ix.has(`u:${id}:check`))
  if (lesson) return { label: `${ix.has(`u:${lesson}:learn`) ? 'Finish' : 'Start'} the lesson "${unitById[lesson].subtopic}".`, tab: 'learn', sub: lesson }
  const problem = labProblems.find((item) => item.skill === skill && !problemStats(lab, item.id, date).solved)
  if (problem) return { label: `Solve "${problem.title}".`, tab: 'practice', sub: problem.id }
  if (skill === 'dsa' || skill === 'sql') {
    const topic = itemsOf(skill).find((day) => !blockDone({ kind: skill, sqlId: day.id, dsaId: day.id }, ix, date))
    if (topic) return { label: `Work through the topic "${topic.topic}".`, tab: 'skills', sub: `${skill}:${topic.id}` }
  }
  return { label: 'Keep revising on schedule and run a mock interview on this skill.', tab: 'interview', sub: null }
}

// Cross-skill areas that are not lesson tracks.
export function practiceAreas(state, date) {
  const inc = incidentScore(state.incidents)
  const mocks = (state.mocks || []).filter((mock) => mock.date <= date)
  const sessions = state.sim?.sessions || []
  return [
    {
      id: 'troubleshooting',
      name: 'Production troubleshooting',
      value: inc ? inc.value : null,
      detail: inc ? `${inc.completed} of ${inc.total} incident labs closed; a correct first root-cause call scores highest.` : `Not enough evidence yet. Close one of the ${incidents.length} incident labs.`,
      tab: 'interview',
      sub: 'incidents',
    },
    {
      id: 'interview',
      name: 'Interview readiness',
      value: mocks.length ? Math.round(readiness(state.os, state.mocks, date, state.lab).parts.mock) : null,
      detail: mocks.length || sessions.length ? `${mocks.length} scored interview${mocks.length === 1 ? '' : 's'} in total. ${sessions.length} saved panel report${sessions.length === 1 ? '' : 's'} (self-assessed against key points).` : 'Not enough evidence yet. Run a mock panel or a self-mock.',
      tab: 'interview',
      sub: 'simulator',
    },
  ]
}
