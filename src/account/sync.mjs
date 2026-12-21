// Cloud copy of the study state for signed-in accounts. Pure: decisions and merges are plain functions, and the two
// network calls take the Supabase client as an argument, so all of it runs under node --test.
import { validateBackup } from '../engine.mjs'

export const PUSH_DELAY = 2000
const MAX_BYTES = 10_000_000
const EVENT_CAP = 20_000
const ATTEMPT_CAP = 3000
const ROW_FIELDS = 'state, version, updated_at'

// The running timer belongs to this device only; it is never uploaded.
export function uploadable(state) {
  const rest = { ...state }
  delete rest.active
  return rest
}

// Postgres jsonb does not keep key order, so equality compares a key-sorted form.
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(',')}}`
  return JSON.stringify(value) ?? 'null'
}

const core = (state) => canonical(uploadable(validateBackup(state)))
export const sameData = (a, b) => core(a) === core(b)

const size = (item) => (Array.isArray(item) ? item.length : item && typeof item === 'object' ? Object.keys(item).length : 0)

// True when a state holds study work worth protecting (settings alone do not count).
export function hasProgress(state) {
  if (!state) return false
  const lists = [state.os?.events, state.lab?.attempts, state.history, state.recalls, state.mocks, state.sim?.sessions, state.career?.applications]
  const maps = [state.checkins, state.tasks, state.mastery, state.reviews, state.notes, state.milestones, state.bullets, state.weekly, state.lessons, state.incidents, state.os?.proofs, state.lab?.drafts]
  return [...lists, ...maps].some((item) => size(item) > 0)
}

export function summary(state) {
  return {
    events: state.os?.events?.length || 0,
    attempts: state.lab?.attempts?.length || 0,
    notes: Object.values(state.notes || {}).filter((text) => text.trim()).length,
    lastDay: (state.os?.events || []).reduce((last, event) => (event.d > last ? event.d : last), ''),
  }
}

// Validates a row read from the server before anything on the device uses it.
export function parseRemote(row) {
  if (!row) return null
  if (!Number.isInteger(row.version) || typeof row.updated_at !== 'string' || !Number.isFinite(Date.parse(row.updated_at))) throw new Error('The cloud copy is damaged. Nothing on this device changed.')
  try {
    return { state: validateBackup(row.state), version: row.version, updatedAt: row.updated_at }
  } catch (problem) {
    throw new Error(`The cloud copy was rejected (${problem.message}). Nothing on this device changed.`, { cause: problem })
  }
}

const unionBy = (lists, key) => {
  const seen = new Map()
  for (const list of lists) for (const item of list || []) if (!seen.has(key(item))) seen.set(key(item), item)
  return [...seen.values()]
}
const stableSort = (list, field) => list.map((item, index) => [item, index]).sort(([a, i], [b, j]) => (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : i - j)).map(([item]) => item)
const records = (older, newer) => ({ ...(older || {}), ...(newer || {}) })

// Combines two copies without losing work. Append-only records (study events, lab attempts, history, mocks,
// recalls) are unioned by their unique key. Keyed records (notes, drafts, check-ins...) keep every key and take the
// newer side's value where both have one. Settings and whole-object sections come from the newer side.
export function mergeStates(local, remote, { localTime = 0, remoteTime = 0 } = {}) {
  const a = validateBackup(local)
  const b = validateBackup(remote)
  const localNewer = localTime > remoteTime
  const [newer, older] = localNewer ? [a, b] : [b, a]
  const merged = { ...newer }
  for (const key of ['checkins', 'tasks', 'mastery', 'reviews', 'notes', 'milestones', 'bullets', 'weekly', 'lessons', 'noteFlags', 'incidents']) merged[key] = records(older[key], newer[key])
  merged.history = stableSort(unionBy([older.history, newer.history], canonical), 'date')
  merged.mocks = stableSort(unionBy([older.mocks, newer.mocks], canonical), 'date')
  merged.recalls = unionBy([newer.recalls, older.recalls], (item) => item.id)
  merged.os = {
    ...newer.os,
    events: stableSort(unionBy([older.os.events, newer.os.events], (event) => `${event.k}|${event.d}`), 'd').slice(-EVENT_CAP),
    proofs: records(older.os.proofs, newer.os.proofs),
    short: records(older.os.short, newer.os.short),
    daily: records(older.os.daily, newer.os.daily),
  }
  merged.lab = {
    // Hints and reveals stay with the newer side, so a merge never turns a clean solve into an assisted one or back.
    ...newer.lab,
    attempts: stableSort(unionBy([older.lab.attempts, newer.lab.attempts], (attempt) => `${attempt.id}|${attempt.at}`), 'at').slice(-ATTEMPT_CAP),
    drafts: records(older.lab.drafts, newer.lab.drafts),
  }
  return { ...validateBackup(merged), active: local.active || null }
}

// What a pull should do. `meta` is what this device last agreed with the cloud ({ user, version }), `dirty` says
// whether this device changed since. Returns one of:
//   none   - already in step
//   adopt  - identical copies; just remember the cloud version
//   take   - replace this device with the cloud copy (this device has nothing newer to lose)
//   upload - send this device's copy (the cloud has nothing to lose)
//   merge  - both changed since the last sync: merge automatically
//   ask    - first time this account meets a device with different data: let the learner choose
export function planPull({ userId, meta, local, remote, dirty }) {
  const known = meta?.user === userId && Number.isInteger(meta.version) ? meta : null
  if (!remote) return 'upload'
  if (!known) {
    if (sameData(local, remote.state)) return 'adopt'
    if (!hasProgress(local)) return 'take'
    if (!hasProgress(remote.state)) return 'upload'
    return 'ask'
  }
  if (remote.version === known.version) return dirty ? 'upload' : 'none'
  return dirty ? 'merge' : 'take'
}

// Applies the learner's answer to the first-meeting question.
export function resolveChoice(choice, local, remote, times) {
  if (choice === 'device') return { state: local, upload: true }
  if (choice === 'account') return { state: { ...remote.state, active: local.active || null }, upload: false }
  if (choice === 'merge') return { state: mergeStates(local, remote.state, times), upload: true }
  throw new Error(`Unknown choice: ${choice}`)
}

export async function fetchRemote(client, userId) {
  const { data, error } = await client.from('user_state').select(ROW_FIELDS).eq('user_id', userId).maybeSingle()
  if (error) throw error
  return parseRemote(data)
}

// Writes only if the cloud still has `expected` (null means "no row yet"); otherwise reports a conflict so the
// caller pulls and merges first. Another device's write is never overwritten blindly.
export async function saveRemote(client, userId, state, expected) {
  const body = uploadable(state)
  if (JSON.stringify(body).length > MAX_BYTES) throw new Error('Your study data is over 10 MB, too large to sync. Export a backup instead.')
  const fields = 'version, updated_at'
  if (expected == null) {
    const { data, error } = await client.from('user_state').insert({ user_id: userId, state: body }).select(fields).single()
    if (error?.code === '23505') return { conflict: true }
    if (error) throw error
    return { version: data.version, updatedAt: data.updated_at }
  }
  const { data, error } = await client.from('user_state').update({ state: body }).eq('user_id', userId).eq('version', expected).select(fields)
  if (error) throw error
  if (!data?.length) return { conflict: true }
  return { version: data[0].version, updatedAt: data[0].updated_at }
}

export function syncMessage(problem) {
  const text = problem?.message || String(problem)
  if (/user_state|does not exist|could not find the (function|table)/i.test(text) && /relation|table|function|schema/i.test(text)) return 'Cloud sync tables are missing. Run supabase/accounts.sql in the Supabase SQL editor.'
  if (/JWT|not authenticated|permission denied|row-level security/i.test(text)) return 'Your session expired. Sign in again to keep syncing.'
  return text
}
