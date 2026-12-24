// Cloud copy of the study state for signed-in accounts. Pure: decisions and merges are plain functions, and the two
// network calls take the Supabase client as an argument, so all of it runs under node --test.
import { checkBackupSize, validateBackup } from '../engine.mjs'
import { baselineBadges, withBadgeHistory } from '../os/achievements.mjs'

export const PUSH_DELAY = 2000
const ROW_FIELDS = 'state, version, updated_at'

// Timers and deferred pop-ups belong to this device only.
export function uploadable(state) {
  const rest = { ...state }
  delete rest.active
  delete rest.pendingBadges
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
  const lists = [state.os?.events, state.lab?.attempts, state.history, state.recalls, state.mocks, state.sim?.sessions, state.career?.applications, state.career?.reports, state.career?.resumes]
  const maps = [state.checkins, state.tasks, state.mastery, state.reviews, state.notes, state.milestones, state.bullets, state.weekly, state.lessons, state.incidents, state.os?.proofs, state.lab?.drafts, state.career?.jobs, state.career?.companies]
  return Boolean(state.sim?.draft || state.mockDraft) || [...lists, ...maps].some((item) => size(item) > 0)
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
    const state = validateBackup(row.state)
    state.pendingBadges = []
    return { state: row.state.acknowledgedBadges ? state : baselineBadges(state), version: row.version, updatedAt: row.updated_at }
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
  const merged = withBadgeHistory(newer, a, b)
  for (const key of ['checkins', 'tasks', 'mastery', 'reviews', 'notes', 'milestones', 'bullets', 'weekly', 'lessons', 'noteFlags', 'incidents']) merged[key] = records(older[key], newer[key])
  merged.history = stableSort(unionBy([older.history, newer.history], canonical), 'date')
  merged.mocks = stableSort(unionBy([older.mocks, newer.mocks], canonical), 'date')
  merged.recalls = unionBy([newer.recalls, older.recalls], (item) => item.id)
  for (const [week, entry] of Object.entries(older.weekly)) {
    if (newer.weekly[week]) merged.weekly[week] = records(entry, newer.weekly[week])
  }
  merged.career = {
    ...newer.career,
    companies: records(older.career.companies, newer.career.companies),
    jobs: records(older.career.jobs, newer.career.jobs),
  }
  for (const key of ['applications', 'reports', 'resumes']) {
    merged.career[key] = unionBy([newer.career[key], older.career[key]], (item) => item.id || canonical(item))
  }
  merged.os = {
    ...newer.os,
    events: stableSort(unionBy([older.os.events, newer.os.events], (event) => `${event.k}|${event.d}`), 'd'),
    proofs: records(older.os.proofs, newer.os.proofs),
    short: records(older.os.short, newer.os.short),
    daily: records(older.os.daily, newer.os.daily),
    modes: records(older.os.modes, newer.os.modes),
    skip: records(older.os.skip, newer.os.skip),
    focus: records(older.os.focus, newer.os.focus),
  }
  merged.lab = {
    ...newer.lab,
    attempts: stableSort(unionBy([older.lab.attempts, newer.lab.attempts], canonical), 'at'),
    drafts: records(older.lab.drafts, newer.lab.drafts),
    draftTimes: records(older.lab.draftTimes, newer.lab.draftTimes),
    helped: { ...newer.lab.helped },
    hints: { ...newer.lab.hints },
    revealed: { ...newer.lab.revealed },
  }
  // A settings edit on one device must not roll back a more recent lesson or editor on another.
  for (const [id, lesson] of Object.entries(older.lessons)) {
    const other = newer.lessons[id]
    if (other && (lesson.at > other.at || (lesson.at === other.at && lesson.edited > (other.edited || 0)))) merged.lessons[id] = lesson
  }
  for (const [id, time] of Object.entries(older.lab.draftTimes)) {
    if (time <= (newer.lab.draftTimes[id] || 0)) continue
    merged.lab.draftTimes[id] = time
    if (Object.hasOwn(older.lab.drafts, id)) merged.lab.drafts[id] = older.lab.drafts[id]
  }
  for (const [id, day] of Object.entries(older.lab.helped)) {
    const other = newer.lab.helped[id]
    if (other && other > day) continue
    merged.lab.helped[id] = day
    merged.lab.hints[id] = Math.max(older.lab.hints[id] || 0, other === day ? newer.lab.hints[id] || 0 : 0)
    merged.lab.revealed[id] = Boolean(older.lab.revealed[id] || (other === day && newer.lab.revealed[id]))
  }
  const sessions = stableSort(unionBy([older.sim.sessions, newer.sim.sessions], (item) => item.id), 'startedAt')
  // A preference change on the other device is not evidence that an assessment was finished.
  const panels = [newer.sim.draft, older.sim.draft].filter((draft) => draft && !sessions.some((item) => item.id === draft.id))
  const mocks = [newer.mockDraft, older.mockDraft].filter((draft) => draft && !merged.mocks.some((item) => item.startedAt === draft.startedAt))
  if (new Set(panels.map((draft) => draft.id)).size > 1 || new Set(mocks.map((draft) => draft.startedAt)).size > 1)
    throw new Error('Different interviews are in progress. Export both workspaces and finish one interview before merging.')
  merged.sim = { ...newer.sim, sessions, draft: panels[0] || null }
  if (a.mockDraft || b.mockDraft) merged.mockDraft = mocks[0] || null
  // Reject an over-limit merge before applying it rather than truncating either device's history.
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
  checkBackupSize(body)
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
  const code = problem?.code || ''
  if (['42P01', 'PGRST202', 'PGRST205'].includes(code) || /relation .* does not exist|could not find the (function|table)|schema cache/i.test(text))
    return 'Cloud sync tables are missing. Run supabase/accounts.sql in the Supabase SQL editor.'
  if (code === '42501' || /row-level security|permission denied/i.test(text))
    return 'Supabase blocked cloud sync with its security policy. Confirm your email and sign in again; anonymous Squad sessions cannot sync account data.'
  if (/JWT|not authenticated|permission denied|row-level security/i.test(text)) return 'Your session expired. Sign in again to keep syncing.'
  return text
}
