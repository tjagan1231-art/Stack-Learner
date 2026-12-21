// Regenerates src/data/lab/sqlExpected.json: the reference solution's output on each problem's visible dataset.
// The app shows it before the database engine loads; tests/lab-sql.test.mjs fails if it drifts from the reference.
// Run: node scripts/lab-expected.mjs
import { writeFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { sqlProblems } from '../src/data/lab/sqlProblems.mjs'
import { RAW } from '../src/lab/sqlGrade.mjs'

const db = await PGlite.create()
const out = {}
for (const problem of sqlProblems) {
  const dataset = problem.datasets[0]
  await db.exec(
    "SET TimeZone = 'UTC'; SET DateStyle = 'ISO, YMD'; SET IntervalStyle = 'postgres'; DROP SCHEMA IF EXISTS lab CASCADE; CREATE SCHEMA lab; SET search_path TO lab;",
  )
  await db.exec(problem.setup)
  await db.exec(dataset.sql)
  if (problem.kind === 'dml') await db.exec(problem.solution)
  const results = await db.exec(problem.kind === 'dml' ? problem.check : problem.solution, RAW)
  const last = [...results].reverse().find((result) => result.fields?.length)
  out[problem.id] = { columns: last.fields.map((field) => ({ name: field.name, oid: field.dataTypeID })), rows: last.rows }
  if (process.argv.includes('--print')) {
    console.log(`\n== ${problem.id} ${problem.title}`)
    console.log(last.fields.map((field) => field.name).join(' | '))
    for (const row of last.rows) console.log(row.map((value) => (value === null ? 'NULL' : value)).join(' | '))
  }
}
await db.close()
writeFileSync(new URL('../src/data/lab/sqlExpected.json', import.meta.url), `${JSON.stringify(out, null, 1)}\n`)
console.log(`Wrote expected output for ${Object.keys(out).length} problems.`)
