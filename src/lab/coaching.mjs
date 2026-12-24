import { conceptById } from '../data/lab/concepts.mjs'
import { labProblemById, problemStats, transferProblem } from './mastery.mjs'

// Each pair tests a different part of the same workflow. These are ordinary, independently graded Lab jobs.
const checks = {
  sql: [
    ['sql-f01', 'sql-f03'],
    ['sql-i01', 'sql-i15'],
    ['sql-i11', 'sql-a07'],
    ['sql-a02', 'sql-a04'],
  ],
  python: [
    ['py-f01', 'py-f02'],
    ['py-f03', 'py-i01'],
    ['py-i03', 'py-i05'],
    ['py-i07', 'py-a01'],
  ],
}

export function diagnostic(state, skill, date) {
  const { lab, settings } = state
  const experience = skill === 'sql' ? settings.databases : settings.coding
  const level = ['beginner', 'intermediate', 'advanced', 'expert'].indexOf(settings.level)
  const start = experience === 'new' ? 0 : experience === 'familiar' ? 1 : experience === 'fluent' ? Math.max(2, level) : level
  const steps = checks[skill][start].map((id) => ({ problem: labProblemById[id], ...problemStats(lab, id, date) }))
  const gap = steps.find((step) => !step.solved && step.attempts)
  const next = gap || steps.find((step) => !step.solved)
  const stretch = !next && (checks[skill][start + 1] || []).find((id) => !problemStats(lab, id, date).attempts)
  const transfer = next ? null : labProblemById[stretch] || transferProblem(lab, steps[1].problem, date)
  return { steps, next, transfer, bridge: gap && transferProblem(lab, gap.problem, date, true) }
}

export function coachingCue(problem, entry) {
  const concepts = problem.concepts.map((id) => conceptById[id]?.name).filter(Boolean)
  const test = problem.edgeCases[0]
  return {
    concepts: concepts.join(' · '),
    prevent: `Check this case before submitting: ${test}`,
    prompt: entry?.count > 1 ? 'Try a different input. What assumption keeps breaking?' : 'What should one output record represent?',
  }
}
