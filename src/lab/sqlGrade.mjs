// SQL Lab grader. Runs learner SQL on PostgreSQL (PGlite in the browser and in tests) against every dataset of a
// problem and compares the result with the reference solution's result on the same data.
// Engine-agnostic: `db.exec(sql, options)` must return PGlite-style results [{ fields, rows, affectedRows }].

// Every common type is returned as PostgreSQL's own text so dates and timestamps are never shifted by a JS timezone.
const TEXT_OIDS = [
  16, 17, 18, 19, 20, 21, 23, 25, 26, 114, 142, 199, 700, 701, 790, 1000, 1005, 1007, 1009, 1014, 1015, 1016, 1021,
  1022, 1042, 1043, 1082, 1083, 1114, 1115, 1182, 1184, 1185, 1186, 1187, 1231, 1266, 1700, 2950, 2951, 3802, 3807,
]
export const RAW = { rowMode: 'array', parsers: Object.fromEntries(TEXT_OIDS.map((oid) => [oid, (value) => value])) }
const NUMERIC = new Set([20, 21, 23, 26, 700, 701, 790, 1700])
const TOLERANCE = 0.006
const MAX_ROWS = 5000
const SHOW_ROWS = 200

export function normalize(value, oid) {
  if (value === null || value === undefined) return null
  if (NUMERIC.has(oid)) {
    const text = String(value).replace(/[$,]/g, '')
    const number = Number(text)
    // At this magnitude a JS double can lose more than the grading tolerance.
    if (Math.abs(number) >= 2 ** 45) return text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
    return Number.isFinite(number) ? number : text
  }
  if (oid === 16) return value === true || value === 't' || value === 'true'
  if (oid === 1114 || oid === 1184) {
    // The session runs in UTC, so the offset carries no information; a midnight timestamp compares equal to a date.
    let text = String(value).replace(/\+00(:00)?$/, '')
    if (text.endsWith(' 00:00:00')) text = text.slice(0, 10)
    return text
  }
  return String(value)
}

// Stored expected values are plain JSON (numbers, strings, booleans, null).
export const normalizeStored = (value) => (typeof value === 'string' && / 00:00:00$/.test(value) ? value.slice(0, 10) : value)

export function valuesEqual(a, b) {
  if (a === null || b === null) return a === b
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= TOLERANCE
  return a === b
}
const rowsEqual = (a, b) => a.length === b.length && a.every((value, index) => valuesEqual(value, b[index]))

// Compares two normalized result sets. Unordered comparison is a multiset match that tolerates rounding.
export function compareResults(expected, got, { ordered = false } = {}) {
  const names = expected.columns.map((column, index) => ({ expected: column.name, got: got.columns[index]?.name }))
  const renamed = names.filter((pair) => pair.got !== undefined && pair.expected.toLowerCase() !== String(pair.got).toLowerCase())
  if (expected.columns.length !== got.columns.length)
    return { passed: false, reason: 'columns', missing: [], extra: [], renamed }
  if (expected.rows.length === got.rows.length && expected.rows.every((row, i) => rowsEqual(row, got.rows[i])))
    return { passed: true, reason: null, missing: [], extra: [], renamed }
  const used = new Map()
  // Two rounded values can both fit one row. Reassign an earlier match before declaring a row missing.
  const match = (row, seen) => {
    const free = got.rows.findIndex((candidate, i) => !used.has(i) && rowsEqual(row, candidate))
    if (free >= 0) {
      used.set(free, row)
      return true
    }
    for (const [i, previous] of used) {
      if (seen.has(i) || !rowsEqual(row, got.rows[i])) continue
      seen.add(i)
      if (match(previous, seen)) {
        used.set(i, row)
        return true
      }
    }
    return false
  }
  const missing = []
  for (const row of expected.rows) if (!match(row, new Set())) missing.push(row)
  const extra = got.rows.filter((_, i) => !used.has(i))
  if (missing.length || extra.length) return { passed: false, reason: 'rows', missing, extra, renamed }
  if (ordered) {
    const firstWrong = expected.rows.findIndex((row, index) => !rowsEqual(row, got.rows[index]))
    if (firstWrong >= 0) return { passed: false, reason: 'order', firstWrong, missing: [], extra: [], renamed }
  }
  return { passed: true, reason: null, missing: [], extra: [], renamed }
}

// Removes comments so statement counting and EXPLAIN only see real SQL.
export function stripComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
}
export function singleStatement(sql) {
  const body = stripComments(sql).trim().replace(/;\s*$/, '').trim()
  return body && !body.includes(';') ? body : null
}

// Converts an error position (1-based character offset) to line and column in the learner's text.
export function locate(sql, position) {
  if (!position) return null
  const lines = sql.slice(0, Number(position) - 1).split('\n')
  return { line: lines.length, column: lines.at(-1).length + 1 }
}

async function prepare(db, problem, dataset) {
  if (typeof db.isInTransaction === 'function') {
    if (db.isInTransaction()) await db.exec('ROLLBACK')
  } else {
    try {
      await db.exec('ROLLBACK')
    } catch {
      // No open transaction.
    }
  }
  await db.exec(
    "SET TimeZone = 'UTC'; SET DateStyle = 'ISO, YMD'; SET IntervalStyle = 'postgres'; DROP SCHEMA IF EXISTS lab CASCADE; CREATE SCHEMA lab; SET search_path TO lab;",
  )
  if (problem.setup) await db.exec(problem.setup)
  if (dataset.sql) await db.exec(dataset.sql)
}

async function capture(db, sql) {
  const results = await db.exec(sql, RAW)
  const last = [...results].reverse().find((result) => result.fields?.length)
  if (!last) return { columns: [], rows: [], raw: [], total: 0, affected: results.reduce((sum, result) => sum + (result.affectedRows || 0), 0) }
  if (last.rows.length > MAX_ROWS)
    throw Object.assign(new Error(`Your query returned ${last.rows.length} rows (limit ${MAX_ROWS}). Look for a missing join condition.`), { code: 'too-many-rows' })
  const columns = last.fields.map((field) => ({ name: field.name, oid: field.dataTypeID }))
  return {
    columns,
    rows: last.rows.map((row) => row.map((value, index) => normalize(value, columns[index].oid))),
    raw: last.rows.slice(0, SHOW_ROWS),
    total: last.rows.length,
  }
}

// Output of `sql` on one dataset. DML problems run the learner's statements, then the problem's check query.
async function outputFor(db, problem, dataset, sql, { twice = false } = {}) {
  await prepare(db, problem, dataset)
  if (problem.kind === 'dml') {
    await db.exec(sql)
    if (twice) {
      const first = await capture(db, problem.check)
      await db.exec(sql)
      return { ...await capture(db, problem.check), first }
    }
    return capture(db, problem.check)
  }
  return capture(db, sql)
}

const describeError = (error, sql) => ({ message: error?.message || String(error), code: error?.code || null, where: locate(sql, error?.position) })

// Scan counts per table and correlated subplans from EXPLAIN (FORMAT JSON) on the visible dataset.
export async function planStats(db, problem, sql) {
  const body = problem.kind === 'dml' ? null : singleStatement(sql)
  if (!body) return null
  await prepare(db, problem, problem.datasets[0])
  const results = await db.exec(`EXPLAIN (FORMAT JSON) ${body}`, RAW)
  const plan = JSON.parse(results.at(-1).rows[0][0])[0].Plan
  const scans = {}
  let subplans = 0
  const walk = (node) => {
    if (node['Relation Name'] && /Scan/.test(node['Node Type'])) scans[node['Relation Name']] = (scans[node['Relation Name']] || 0) + 1
    if (node['Parent Relationship'] === 'SubPlan') subplans += 1
    for (const child of node.Plans || []) walk(child)
  }
  walk(plan)
  return { scans, subplans }
}

export function efficiencyNotes(user, reference) {
  if (!user || !reference) return []
  const notes = []
  for (const [table, count] of Object.entries(user.scans)) {
    const target = reference.scans[table] || 0
    if (count > target)
      notes.push({
        id: `scans:${table}`,
        text: `The plan has ${count} scan nodes for ${table}; the reference has ${target}. Compare actual rows and buffers before assuming each scan reads the whole table.`,
      })
  }
  if (user.subplans > reference.subplans)
    notes.push({
      id: 'subplan',
      text: 'Your plan has additional SubPlan nodes. Check whether work repeats per outer row and compare a join, window or pre-aggregated CTE.',
    })
  return notes
}

// One PGlite connection has one lab schema. A navigation can start another request mid-grade.
const queues = new WeakMap()
function exclusive(db, operation) {
  const prior = queues.get(db) || Promise.resolve()
  const result = prior.then(operation, operation)
  queues.set(db, result)
  return result.finally(() => {
    if (queues.get(db) === result) queues.delete(db)
  })
}

export const runSql = (db, problem, sql, options) => exclusive(db, () => runSample(db, problem, sql, options))
export const gradeSql = (db, problem, sql, options) => exclusive(db, () => grade(db, problem, sql, options))

async function runSample(db, problem, sql, { datasetIndex = 0 } = {}) {
  const started = Date.now()
  try {
    const out = await outputFor(db, problem, problem.datasets[datasetIndex] || problem.datasets[0], sql)
    return { ok: true, columns: out.columns.map((column) => column.name), rows: out.raw, total: out.total, affected: out.affected ?? null, ms: Date.now() - started }
  } catch (error) {
    return { ok: false, error: describeError(error, sql), ms: Date.now() - started }
  }
}

// Full grading on every dataset, known-mistake matching and an efficiency comparison.
async function grade(db, problem, sql, { cache = new Map() } = {}) {
  const started = Date.now()
  const twice = problem.kind === 'dml' && Boolean(problem.idempotent)
  const reference = async (key, dataset, text, options) => {
    const id = `${problem.id}:${key}:${dataset.name}`
    if (!cache.has(id)) cache.set(id, await outputFor(db, problem, dataset, text, options).catch((error) => ({ error })))
    return cache.get(id)
  }
  const tests = []
  const outputs = []
  for (const dataset of problem.datasets) {
    const expected = await reference('solution', dataset, problem.solution)
    if (expected.error) throw new Error(`Reference failed on ${dataset.name}: ${expected.error.message}`)
    const base = { name: dataset.name, hidden: Boolean(dataset.hidden), note: dataset.note || null }
    let got
    try {
      got = await outputFor(db, problem, dataset, sql, { twice })
    } catch (error) {
      tests.push({ ...base, passed: false, error: describeError(error, sql) })
      outputs.push(null)
      continue
    }
    const order = { ordered: Boolean(problem.ordered) }
    const first = twice && compareResults(expected, got.first, order)
    const firstFailed = twice && !first.passed
    const result = firstFailed ? first : compareResults(expected, got, order)
    outputs.push(got)
    tests.push({
      ...base,
      passed: result.passed,
      reason: result.reason,
      expectedRows: expected.rows.length,
      gotRows: (firstFailed ? got.first : got).rows.length,
      expectedColumns: expected.columns.map((column) => column.name),
      gotColumns: got.columns.map((column) => column.name),
      missing: result.missing.slice(0, 10),
      extra: result.extra.slice(0, 10),
      firstWrong: result.firstWrong ?? null,
      renamed: result.renamed,
      ranTwice: twice,
      firstFailed,
    })
  }
  const failed = tests.map((test, index) => (test.passed ? -1 : index)).filter((index) => index >= 0)
  const mistakes = []
  if (failed.length && failed.every((index) => outputs[index])) {
    for (const mistake of problem.mistakes || []) {
      let same = true
      for (const index of failed) {
        const wrong = await reference(`mistake:${mistake.id}`, problem.datasets[index], mistake.sql, { twice })
        const order = { ordered: Boolean(problem.ordered) }
        if (wrong.error || !compareResults(wrong, outputs[index], order).passed ||
          (twice && !compareResults(wrong.first, outputs[index].first, order).passed)) {
          same = false
          break
        }
      }
      if (same) mistakes.push({ id: mistake.id, label: mistake.label, explain: mistake.explain })
    }
  }
  const allPassed = tests.every((test) => test.passed)
  let efficiency = []
  if (allPassed && problem.kind !== 'dml') {
    try {
      const plan = await planStats(db, problem, sql)
      if (plan) efficiency = efficiencyNotes(plan, await planStats(db, problem, problem.solution))
      else efficiency = [{ id: 'unmeasured', text: 'Use one query so PostgreSQL can compare the execution plan.' }]
    } catch (error) {
      efficiency = [{ id: 'unmeasured', text: `Could not compare the query plan: ${error.message}` }]
    }
  }
  const efficient = !problem.requireEfficiency || efficiency.length === 0
  return {
    status: tests[0]?.error ? 'error' : allPassed && efficient ? 'pass' : 'fail',
    passed: tests.filter((test) => test.passed).length,
    total: tests.length,
    tests,
    mistakes,
    efficiency,
    efficiencyRequired: Boolean(problem.requireEfficiency),
    ms: Date.now() - started,
  }
}
