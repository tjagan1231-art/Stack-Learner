import test from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { sqlProblems } from '../src/data/lab/sqlProblems.mjs'
import { conceptById } from '../src/data/lab/concepts.mjs'
import { unitById } from '../src/data/os/units.mjs'
import { gradeSql, runSql, compareResults, normalize, normalizeStored, singleStatement, locate } from '../src/lab/sqlGrade.mjs'
import expected from '../src/data/lab/sqlExpected.json' with { type: 'json' }

const db = await PGlite.create()
const cache = new Map()
test.after(() => db.close())

test('every SQL problem is complete and teaches before it tests', () => {
  const ids = sqlProblems.map((problem) => problem.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const problem of sqlProblems) {
    for (const field of ['title', 'context', 'prompt', 'solution', 'explanation', 'performance']) assert.ok(problem[field]?.length > 10, `${problem.id} ${field}`)
    assert.ok(problem.concepts.length && problem.concepts.every((id) => conceptById[id]?.skill === 'sql'), `${problem.id} concepts`)
    assert.ok(problem.hints.length >= 3, `${problem.id} needs three hints`)
    assert.ok(problem.followUps.length >= 3, `${problem.id} needs follow-ups`)
    assert.ok(problem.edgeCases.length >= 2, `${problem.id} edge cases`)
    assert.ok(problem.rubric.length >= 2, `${problem.id} rubric`)
    assert.ok(problem.mistakes.length >= 1, `${problem.id} needs at least one known mistake`)
    assert.ok(problem.minutes >= 5 && problem.minutes <= 45, `${problem.id} minutes`)
    assert.ok(problem.dialects.snowflake && problem.dialects.mysql, `${problem.id} dialect notes`)
    assert.ok(!problem.datasets[0].hidden, `${problem.id} first dataset is the visible sample`)
    assert.ok(problem.datasets.slice(1).some((dataset) => dataset.hidden), `${problem.id} needs a hidden dataset`)
    if (problem.level !== 'advanced') assert.ok(problem.primer?.length > 40, `${problem.id} primer`)
    if (problem.kind === 'dml') assert.ok(problem.check, `${problem.id} DML problems need a check query`)
    assert.equal(problem.provenance.class, 'simulation', 'original problems must not claim to be real company questions')
  }
})

for (const problem of sqlProblems)
  test(`${problem.id}: reference passes, alternatives agree, every mistake is caught`, async () => {
    const reference = await gradeSql(db, problem, problem.solution, { cache })
    assert.equal(reference.status, 'pass', JSON.stringify(reference.tests.filter((t) => !t.passed)))
    assert.deepEqual(reference.efficiency, [], 'the reference must not be flagged as inefficient')
    for (const alternative of problem.alternatives) {
      const result = await gradeSql(db, problem, alternative.sql, { cache })
      assert.equal(result.status, 'pass', `${alternative.title}: ${JSON.stringify(result.tests.filter((t) => !t.passed))}`)
    }
    for (const mistake of problem.mistakes) {
      const result = await gradeSql(db, problem, mistake.sql, { cache })
      assert.ok(result.tests.every((sample) => !sample.error), `mistake ${mistake.id} must execute on every dataset`)
      assert.equal(result.status, 'fail', `mistake ${mistake.id} passes every dataset; add a dataset that catches it`)
      if (result.passed < result.total)
        assert.ok(result.mistakes.some((item) => item.id === mistake.id), `mistake ${mistake.id} is not recognised from its own output`)
    }
    assert.ok(expected[problem.id], `${problem.id} missing from sqlExpected.json: run node scripts/lab-expected.mjs`)
  })

test('a SQL starter comment never passes, including on retryable loads', async () => {
  for (const problem of sqlProblems) {
    const starter = problem.kind === 'dml' ? '-- Write the statements. They run twice, like a retried job.\n' : '-- Write one query.\n'
    const result = await gradeSql(db, problem, starter, { cache })
    assert.notEqual(result.status, 'pass', `${problem.id}: the untouched database must not satisfy the task`)
  }
})

test('stored expected output equals the reference output on the visible dataset', async () => {
  for (const problem of sqlProblems) {
    const stored = expected[problem.id]
    const asResult = (columns, rows) => ({ columns, rows: rows.map((row) => row.map((value, index) => normalize(value, columns[index].oid))) })
    // DML problems show the table state after the reference statements ran once.
    const shown = problem.kind === 'dml' ? { ...problem, solution: `${problem.solution}\n${problem.check}`, kind: 'query' } : problem
    const run = await runSql(db, shown, shown.solution)
    assert.ok(run.ok, `${problem.id}: ${run.error?.message}`)
    assert.deepEqual(run.columns, stored.columns.map((column) => column.name), `${problem.id} columns`)
    assert.ok(compareResults(asResult(stored.columns, stored.rows), asResult(stored.columns, run.rows), { ordered: true }).passed, `${problem.id}: regenerate with node scripts/lab-expected.mjs`)
    for (const row of stored.rows) for (const value of row) assert.ok(value === null || typeof value === 'string', `${problem.id} stores raw text`)
    assert.equal(normalizeStored('2026-01-01 00:00:00'), '2026-01-01')
  }
})

test('grader reports wrong columns, wrong order, extra rows and errors with a location', async () => {
  const problem = sqlProblems.find((item) => item.id === 'sql-f01')
  const columns = await gradeSql(db, problem, 'SELECT payment_id, amount FROM payments', { cache })
  assert.equal(columns.status, 'fail')
  assert.equal(columns.tests[0].reason, 'columns')
  const order = await gradeSql(db, problem, "SELECT payment_id, merchant_id, amount FROM payments WHERE status = 'FAILED' AND amount >= 5000 ORDER BY amount, payment_id", { cache })
  assert.equal(order.tests[0].reason, 'order')
  const syntax = await gradeSql(db, problem, 'SELECT payment_id,\n  merchant_id amount FORM payments', { cache })
  assert.equal(syntax.status, 'error')
  assert.equal(syntax.tests[0].error.where.line, 2)
  const run = await runSql(db, problem, 'SELECT count(*) AS n FROM payments')
  assert.deepEqual(run.rows, [['8']])
})

test('grader is not fooled by DROP, transactions or search_path changes in learner SQL', async () => {
  const problem = sqlProblems.find((item) => item.id === 'sql-f01')
  await gradeSql(db, problem, 'BEGIN; DROP TABLE payments;', { cache })
  await gradeSql(db, problem, 'SET search_path TO public; CREATE TABLE payments (x int);', { cache })
  const ok = await gradeSql(db, problem, problem.solution, { cache })
  assert.equal(ok.status, 'pass')
})

test('efficiency check flags a correlated subquery and extra scans', async () => {
  const problem = sqlProblems.find((item) => item.id === 'sql-f03')
  const slow = `SELECT c.customer_id, c.name,
    COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.customer_id = c.customer_id AND p.status = 'SUCCESS'), 0) AS total_spend
  FROM customers c ORDER BY total_spend DESC, c.customer_id`
  const result = await gradeSql(db, problem, slow, { cache })
  assert.equal(result.passed, result.total)
  assert.ok(result.efficiency.some((note) => note.id === 'subplan'))
})

test('a rewrite problem fails when the rows are right but the plan is not', async () => {
  const problem = sqlProblems.find((item) => item.id === 'sql-a04')
  const original = problem.context.slice(problem.context.indexOf('SELECT'))
  const result = await gradeSql(db, problem, original, { cache })
  assert.equal(result.passed, result.total, 'the original query is correct')
  assert.equal(result.status, 'fail', 'but it reads payments repeatedly')
  assert.ok(result.efficiency.some((note) => note.id === 'scans:payments'))
  assert.ok(result.efficiency.some((note) => note.id === 'subplan'))
  const unmeasured = await gradeSql(db, problem, `SELECT 1; ${original}`, { cache })
  assert.equal(unmeasured.status, 'fail', 'a required plan comparison cannot be skipped')
  assert.ok(unmeasured.efficiency.some((note) => note.id === 'unmeasured'))
})

test('DML problems are graded after running the learner statements twice', async () => {
  const problem = sqlProblems.find((item) => item.id === 'sql-a01')
  const onceOnly = problem.mistakes.find((item) => item.id === 'rerun-duplicates')
  const result = await gradeSql(db, problem, onceOnly.sql, { cache })
  assert.equal(result.status, 'fail')
  assert.ok(result.tests.every((test) => test.ranTwice))
  assert.ok(result.tests[0].extra.length > 0, 'the rerun inserted duplicate versions')
})

test('a retry cannot repair an incorrect first load and earn a pass', async () => {
  const load = {
    id: 'load', kind: 'dml', idempotent: true, datasets: [{ name: 'new counter' }],
    setup: 'CREATE TABLE counts(n int); INSERT INTO counts VALUES (0);',
    solution: 'UPDATE counts SET n = 2;', check: 'SELECT n FROM counts',
  }
  const result = await gradeSql(db, load, 'UPDATE counts SET n = n + 1;')
  assert.equal(result.status, 'fail')
  assert.deepEqual(result.tests[0].extra, [[1]])
  assert.equal((await gradeSql(db, load, load.solution)).status, 'pass')
})

test('overlapping submissions and a sample use their own fixtures on the same connection', async () => {
  const [a, b] = sqlProblems
  const [first, sample, second] = await Promise.all([
    gradeSql(db, a, a.solution), runSql(db, b, b.solution), gradeSql(db, b, b.solution),
  ])
  assert.equal(first.status, 'pass')
  assert.equal(sample.ok, true)
  assert.equal(second.status, 'pass')
})

test('large identifiers are exact and rounded duplicates are matched one-to-one', async () => {
  for (const [expected, actual] of [['2000000000', '2000000001'], ['9007199254740992', '9007199254740993']]) {
    const result = await gradeSql(db, { id: 'counter', solution: `SELECT ${expected}`, datasets: [{ name: 'large' }] }, `SELECT ${actual}`)
    assert.equal(result.status, 'fail')
  }
  const column = (...numbers) => ({ columns: [{ name: 'n' }], rows: numbers.map((n) => [n]) })
  const expected = column(0.005, 0)
  assert.ok(compareResults(expected, column(0.0001, 0.01)).passed)
  assert.equal(compareResults(expected, column(0.0001, 0.01), { ordered: true }).reason, 'order')
  assert.equal(compareResults(expected, column(0.01, 0.01)).passed, false)
  const tooMany = await runSql(db, sqlProblems[0], 'SELECT generate_series(1, 5001)')
  assert.equal(tooMany.error.code, 'too-many-rows')
})

test('helpers: single statements, error locations and value normalisation', () => {
  assert.equal(singleStatement('-- a; comment\nSELECT 1;'), 'SELECT 1')
  assert.equal(singleStatement('SELECT 1; SELECT 2'), null)
  assert.deepEqual(locate('SELECT\n  x FROM', 10), { line: 2, column: 3 })
  assert.equal(normalize('2026-01-01 00:00:00', 1114), '2026-01-01')
  assert.equal(normalize('2026-01-01 04:30:00+00', 1184), '2026-01-01 04:30:00')
  assert.equal(normalize('66.67', 1700), 66.67)
  assert.equal(normalize('t', 16), true)
})

test('the dbt lesson as-of example picks exactly one version at a snapshot boundary', async () => {
  const query = unitById['dbt-04'].extras.find(([label]) => label === 'SQL practice')[1]
  await db.exec(`CREATE SCHEMA snapshots;
    CREATE TABLE snapshots.customers_snapshot (city text, dbt_valid_from timestamp, dbt_valid_to timestamp);
    INSERT INTO snapshots.customers_snapshot VALUES ('old','2026-11-01','2026-12-01'), ('new','2026-12-01',NULL)`)
  assert.deepEqual((await db.query(query)).rows.map((row) => row.city), ['new'])
})
