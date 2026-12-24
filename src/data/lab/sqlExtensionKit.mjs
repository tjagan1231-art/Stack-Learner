import { sqlProblem } from './sqlKit.mjs'

export function table(name, schema, note) {
  const columns = schema.split(', ').map((field) => {
    const space = field.indexOf(' ')
    return [field.slice(0, space), field.slice(space + 1)]
  })
  return { name, columns, note }
}

// Keep each diagnostic runnable as the surrounding query evolves. A mistake
// changes exactly one fragment, not every occurrence of a common expression.
function mistakeFor(problem, [id, label, correct, incorrect, explain]) {
  const parts = problem.solution.split(correct)
  if (parts.length !== 2) throw new Error(`${problem.id}: ambiguous or missing SQL fragment for ${id}`)
  return { id, label, explain, sql: parts.join(incorrect) }
}

function exercise(level, difficulty) {
  return ({ sample, hidden, mistake, ...spec }) => sqlProblem({
    level,
    difficulty,
    extension: true,
    ordered: true,
    constraints: ['Inputs are non-NULL unless noted. Repeated rows count separately unless stated otherwise.'],
    ...spec,
    ...(spec.check ? { kind: 'dml', idempotent: true } : {}),
    datasets: [
      { name: 'Sample', rows: sample },
      ...hidden.map(([name, rows]) => ({ name, rows, hidden: true })),
    ],
    edgeCases: hidden.map(([name]) => name),
    mistakes: [mistakeFor(spec, mistake)],
  })
}

export const foundationExercise = exercise('foundation', 'Easy')
export const intermediateExercise = exercise('intermediate', 'Medium')
export const advancedExercise = exercise('advanced', 'Hard')
