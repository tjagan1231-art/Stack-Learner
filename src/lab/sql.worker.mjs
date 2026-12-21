// Runs PostgreSQL (PGlite, WebAssembly) off the main thread so a runaway query can be stopped by terminating the worker.
import { sqlProblemById } from '../data/lab/sqlProblems.mjs'
import { gradeSql, runSql } from './sqlGrade.mjs'

let database = null
const cache = new Map()
const open = () => (database ??= import('@electric-sql/pglite').then(({ PGlite }) => PGlite.create()))

self.onmessage = async ({ data }) => {
  const { id, type, problemId, sql } = data
  try {
    const db = await open()
    if (type === 'warm') {
      const version = await db.query('SHOW server_version')
      self.postMessage({ id, ok: true, result: { ready: true, version: version.rows[0]?.server_version || '' } })
      return
    }
    const problem = sqlProblemById[problemId]
    if (!problem) throw new Error(`Unknown problem ${problemId}`)
    const result = type === 'grade' ? await gradeSql(db, problem, sql, { cache }) : await runSql(db, problem, sql)
    self.postMessage({ id, ok: true, result })
  } catch (error) {
    self.postMessage({ id, ok: false, error: error?.message || String(error) })
  }
}
