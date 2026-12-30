// Progressive sign-in: guests try the app first, are invited to sign in after their first completed task or ten
// minutes of active use, and must sign in after three completed tasks (only while online and an account is
// possible). Pure helpers, so the rules run under node --test. The gate lives in localStorage, not the study
// state, so it never changes saved progress, backups or what syncs.
import { credit, indexEvents, streak, xpTotal } from '../os/engine.mjs'

export const PROMPT_KEY = 'stack-signin-prompt'
export const REQUIRED_AFTER = 3
export const ACTIVE_PROMPT_MS = 10 * 60_000
export const SNOOZE_MS = 24 * 60 * 60_000
// When the account service cannot be reached, the required prompt steps aside for this long.
export const OUTAGE_GRACE_MS = 60 * 60_000

export const emptyGate = () => ({ completed: [], activeMs: 0, snoozedUntil: 0, graceUntil: 0 })

const time = (value) => (Number.isFinite(value) && value > 0 ? value : 0)

export function readGate(raw) {
  if (!raw || typeof raw !== 'object') return emptyGate()
  const completed = Array.isArray(raw.completed) ? [...new Set(raw.completed.filter((id) => typeof id === 'string'))].slice(0, REQUIRED_AFTER) : []
  return { completed, activeMs: Math.min(ACTIVE_PROMPT_MS, time(raw.activeMs)), snoozedUntil: time(raw.snoozedUntil), graceUntil: time(raw.graceUntil) }
}

// Two tabs on one device each keep a copy; neither may undo the other's progress or snooze.
export function mergeGates(a, b) {
  return readGate({
    completed: [...a.completed, ...b.completed],
    activeMs: Math.max(a.activeMs, b.activeMs),
    snoozedUntil: Math.max(a.snoozedUntil, b.snoozedUntil),
    graceUntil: Math.max(a.graceUntil, b.graceUntil),
  })
}

// Newly completed tasks between two event lists: events that earn XP. Attempts, ratings and removals do not count,
// and ticking the same item off and on again on one day counts once.
export function completedTasks(before = [], after = []) {
  const id = (event) => `${event.k}|${event.d}`
  const known = new Set(before.map(id))
  return after.filter((event) => !known.has(id(event)) && credit(event.k).x > 0).map(id)
}

export const recordCompletions = (gate, ids) => (ids.length ? readGate({ ...gate, completed: [...gate.completed, ...ids] }) : gate)

export const addActiveTime = (gate, ms) => (gate.activeMs >= ACTIVE_PROMPT_MS ? gate : { ...gate, activeMs: Math.min(ACTIVE_PROMPT_MS, gate.activeMs + ms) })

export const snooze = (gate, now) => ({ ...gate, snoozedUntil: now + SNOOZE_MS })

export const grace = (gate, now) => ({ ...gate, graceUntil: now + OUTAGE_GRACE_MS, snoozedUntil: Math.max(gate.snoozedUntil, now + OUTAGE_GRACE_MS) })

// 'required' (no way to dismiss), 'suggested' (can be put off for a day) or null. Signing in needs a network and a
// configured project, so offline learners and builds without Supabase are never interrupted.
export function promptFor(gate, { now, online, signedIn, configured }) {
  if (signedIn || !configured || !online) return null
  if (gate.completed.length >= REQUIRED_AFTER && now >= gate.graceUntil) return 'required'
  if ((gate.completed.length > 0 || gate.activeMs >= ACTIVE_PROMPT_MS) && now >= gate.snoozedUntil) return 'suggested'
  return null
}

const joined = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`)

// "You’ve earned 120 XP, solved 3 labs and kept a 2-day streak." from real evidence, or null for a brand-new guest.
export function progressLine(os, date) {
  const xp = xpTotal(os)
  const labs = [...indexEvents(os).first.keys()].filter((key) => key.startsWith('lp:')).length
  const days = streak(os, date).current
  const parts = [xp > 0 && `earned ${xp} XP`, labs > 0 && `solved ${labs} lab${labs === 1 ? '' : 's'}`, days >= 2 && `kept a ${days}-day streak`].filter(Boolean)
  return parts.length ? `You’ve ${joined(parts)}.` : null
}
