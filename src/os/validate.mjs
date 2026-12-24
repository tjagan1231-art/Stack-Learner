// Validation for state.os (kept separate so src/engine.mjs can import it without a circular dependency).
import { taskById } from '../data/os/projectTasks.mjs'
import { validDate as date } from '../validation.mjs'

export const SESSION_MODES = {
  balanced: 'Balanced',
  practice: 'Quick practice',
  deep: 'Deep work',
  review: 'Revision only',
  interview: 'Interview rehearsal',
  light: 'Low energy',
  restart: 'Fresh start',
}

export const emptyOs = () => ({ events: [], proofs: {}, short: {}, daily: {}, skip: {}, focus: {}, modes: {}, interviewMode: false })

export function validateOs(value) {
  const record = (item) => item && typeof item === 'object' && !Array.isArray(item)
  if (!record(value) || !Array.isArray(value.events) || !record(value.proofs) || !record(value.short) || typeof value.interviewMode !== 'boolean')
    throw new Error('Invalid learning OS data.')
  if (value.events.length > 20_000) throw new Error('Too many learning OS events.')
  for (const event of value.events)
    if (!record(event) || typeof event.k !== 'string' || event.k.length > 120 || !date(event.d)) throw new Error('Invalid learning OS event.')
  for (const [key, text] of Object.entries(value.proofs))
    if (!taskById[key] || typeof text !== 'string' || text.length > 2000) throw new Error('Invalid project proof.')
  for (const [key, flag] of Object.entries(value.short)) if (!date(key) || typeof flag !== 'boolean') throw new Error('Invalid short day.')
  if (value.daily !== undefined) {
    if (!record(value.daily)) throw new Error('Invalid daily minutes.')
    for (const [key, minutes] of Object.entries(value.daily))
      if (!date(key) || !Number.isInteger(minutes) || minutes < 10 || minutes > 720) throw new Error('Invalid daily minutes.')
  }
  // Today-only plan choices (added later; older backups simply lack them).
  if (value.skip !== undefined && (!record(value.skip) || !Object.entries(value.skip).every(([key, list]) => date(key) && Array.isArray(list) && list.length <= 50 && list.every((item) => typeof item === 'string' && item.length <= 60))))
    throw new Error('Invalid skipped plan items.')
  if (value.focus !== undefined && (!record(value.focus) || !Object.entries(value.focus).every(([key, skill]) => date(key) && (skill === null || (typeof skill === 'string' && skill.length <= 30)))))
    throw new Error('Invalid focus skill.')
  if (value.modes !== undefined && (!record(value.modes) || !Object.entries(value.modes).every(([key, mode]) => date(key) && typeof mode === 'string' && Object.hasOwn(SESSION_MODES, mode))))
    throw new Error('Invalid daily session mode.')
  return { ...value, daily: value.daily || {}, skip: value.skip || {}, focus: value.focus || {}, modes: value.modes || {} }
}
