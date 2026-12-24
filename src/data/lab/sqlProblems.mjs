// Single entry point for SQL Lab problems, in learning order.
import { foundation } from './sqlFoundation.mjs'
import { intermediate } from './sqlIntermediate.mjs'
import { advanced } from './sqlAdvanced.mjs'
import { intake } from './sqlIntake.mjs'
import { pipelinePatterns } from './sqlPipelinePatterns.mjs'
import { reportingPatterns } from './sqlReportingPatterns.mjs'
import { temporalOps } from './sqlTemporalOps.mjs'
import { reliability } from './sqlReliability.mjs'
import { productionMetrics } from './sqlProductionMetrics.mjs'
import { warehouseLoads } from './sqlWarehouseLoads.mjs'

export const sqlProblems = [
  ...foundation, ...intermediate, ...advanced,
  ...intake, ...pipelinePatterns, ...reportingPatterns,
  ...temporalOps, ...reliability, ...productionMetrics, ...warehouseLoads,
]
export const sqlProblemById = Object.fromEntries(sqlProblems.map((problem) => [problem.id, problem]))
