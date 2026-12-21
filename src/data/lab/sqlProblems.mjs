// Single entry point for SQL Lab problems, in learning order.
import { foundation } from './sqlFoundation.mjs'
import { intermediate } from './sqlIntermediate.mjs'
import { advanced } from './sqlAdvanced.mjs'

export const sqlProblems = [...foundation, ...intermediate, ...advanced]
export const sqlProblemById = Object.fromEntries(sqlProblems.map((problem) => [problem.id, problem]))
