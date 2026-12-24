import { sqlProblems } from '../data/lab/sqlProblems.mjs'
import { pyProblems } from '../data/lab/pyProblems.mjs'

// The planner, search and evidence views don't need graders, solutions or hidden data.
export const catalog = [...sqlProblems, ...pyProblems].map((problem) => ({
  id: problem.id, title: problem.title, skill: problem.skill, level: problem.level,
  minutes: problem.minutes, difficulty: problem.difficulty, domain: problem.domain,
  unit: problem.unit, extension: problem.extension, concepts: problem.concepts,
  context: problem.context, prompt: problem.prompt, edgeCases: problem.edgeCases,
  mistakes: problem.mistakes.map(({ id, label, explain }) => ({ id, label, explain })),
}))
