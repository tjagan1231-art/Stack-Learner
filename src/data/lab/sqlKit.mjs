// Authoring helpers for SQL Lab problems. Tables and datasets are plain data so the app can render sample rows
// without loading the database engine; CREATE and INSERT statements are generated from the same data.

export const literal = (value) => {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  return `'${String(value).replace(/'/g, "''")}'`
}

export function createSql(tables) {
  return tables.map((table) => `CREATE TABLE ${table.name} (\n  ${table.columns.map(([name, type]) => `${name} ${type}`).join(',\n  ')}\n);`).join('\n')
}

export function insertSql(tables, rows) {
  return tables
    .filter((table) => rows[table.name]?.length)
    .map((table) => `INSERT INTO ${table.name} VALUES\n  ${rows[table.name].map((row) => `(${row.map(literal).join(', ')})`).join(',\n  ')};`)
    .join('\n')
}

const LEVELS = ['foundation', 'intermediate', 'advanced']
const DEFAULTS = {
  kind: 'query',
  ordered: false,
  alternatives: [],
  mistakes: [],
  hints: [],
  edgeCases: [],
  followUps: [],
  constraints: [],
  rubric: [],
  dialects: {},
  extraSetup: '',
  requireEfficiency: false,
  idempotent: false,
  provenance: { class: 'simulation', note: 'Original practice problem written for Stack; not attributed to any company.' },
}

export function sqlProblem(spec) {
  const problem = { ...DEFAULTS, ...spec }
  if (!LEVELS.includes(problem.level)) throw new Error(`${problem.id}: unknown level ${problem.level}`)
  problem.setup = [createSql(problem.tables), problem.extraSetup].filter(Boolean).join('\n')
  problem.datasets = problem.datasets.map((dataset) => ({ ...dataset, sql: insertSql(problem.tables, dataset.rows) }))
  problem.skill = 'sql'
  return problem
}
