// Validation for state.os (kept separate so src/engine.mjs can import it without a circular dependency).
import { taskById } from '../data/os/projectTasks.mjs'

export const emptyOs = () => ({ events: [], proofs: {}, short: {}, daily: {}, interviewMode: false })

export function validateOs(value) {
  const record = (item) => item && typeof item === 'object' && !Array.isArray(item)
  const date = (item) => typeof item === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item)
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
  return { ...value, daily: value.daily || {} }
}
