// Shape of the optional 60-day sprint stored in state.settings.sprint. Kept free of planner imports so backup
// validation (src/engine.mjs) can use it without a circular load.
import { validDate } from '../validation.mjs'

export const SPRINT_LENGTHS = [30, 45, 60, 90]
export const SPRINT_FOCUS = [
  { id: 'job-ready', label: 'Job-ready core', note: 'SQL, Python, modelling, Spark, Airflow, AWS, two projects, mocks and behavioural stories.' },
  { id: 'interview', label: 'Interview-focused', note: 'More SQL, DSA and earlier mocks; one project.' },
  { id: 'company', label: 'Company target', note: 'Job-ready core tuned to one company’s stack and values.' },
]
export const MAX_SPRINT_DAYS = 365

export function validateSprint(value) {
  if (value === undefined || value === null) return true
  const record = value && typeof value === 'object' && !Array.isArray(value)
  const optionalDate = (item) => item === undefined || item === null || validDate(item)
  return Boolean(
    record &&
      validDate(value.start) &&
      Number.isInteger(value.days) &&
      value.days >= 7 &&
      value.days <= MAX_SPRINT_DAYS &&
      SPRINT_FOCUS.some((item) => item.id === value.focus) &&
      (value.company === undefined || (typeof value.company === 'string' && value.company.length <= 60)) &&
      (value.lean === undefined || typeof value.lean === 'boolean') &&
      (value.shift === undefined || (Number.isInteger(value.shift) && value.shift >= 0 && value.shift <= MAX_SPRINT_DAYS)) &&
      optionalDate(value.pausedOn) &&
      optionalDate(value.endedOn),
  )
}
