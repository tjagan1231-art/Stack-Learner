import { localDate } from '../engine.mjs'
import { badges } from './engine.mjs'

const recentWisdom = (...lists) => [...new Set(lists.flat())].slice(0, 4)

const earnedIds = (state, date) => badges(state, date).filter((badge) => badge.earned).map((badge) => badge.id)

// Device restores keep a deferred queue. Imports and pre-celebration saves start quietly.
export function baselineBadges(state, date = localDate()) {
  const earned = earnedIds(state, date)
  const pendingBadges = state.pendingBadges.filter((id) => earned.includes(id) && !state.acknowledgedBadges.includes(id))
  return {
    ...state,
    pendingBadges,
    acknowledgedBadges: [...new Set([...state.acknowledgedBadges, ...earned.filter((id) => !pendingBadges.includes(id))])],
  }
}

export function acknowledge(state, ids, wisdom) {
  return {
    ...state,
    pendingBadges: state.pendingBadges.filter((id) => !ids.includes(id)),
    acknowledgedBadges: [...new Set([...state.acknowledgedBadges, ...ids])],
    recentWisdom: wisdom ? recentWisdom([wisdom], state.recentWisdom) : state.recentWisdom,
  }
}

// Only learner edits go through this transition. Hydration, account pulls and backup replacement never enqueue.
export function trackAchievements(before, next, date) {
  if (before.os.events === next.os.events && before.os.proofs === next.os.proofs && before.lab.attempts === next.lab.attempts && before.mocks === next.mocks && before.incidents === next.incidents) return next
  const earned = earnedIds(next, date)
  const known = new Set([...before.acknowledgedBadges, ...before.pendingBadges, ...earnedIds(before, date)])
  const added = earned.filter((id) => !known.has(id))
  const pendingBadges = before.pendingBadges.filter((id) => earned.includes(id))
  if (!added.length && pendingBadges.length === before.pendingBadges.length) return next
  pendingBadges.push(...added)
  return next.settings.celebrations ? { ...next, pendingBadges } : acknowledge(next, pendingBadges)
}

// Pending awards stay on the device that earned them. Acknowledgments travel in both directions.
export function withBadgeHistory(state, local, remote) {
  const acknowledged = new Set([...local.acknowledgedBadges, ...remote.acknowledgedBadges])
  const pendingBadges = local.pendingBadges.filter((id) => !acknowledged.has(id))
  const other = state === local ? remote : local
  const next = {
    ...state,
    pendingBadges,
    acknowledgedBadges: [...acknowledged].sort(),
    recentWisdom: recentWisdom(state.recentWisdom, other.recentWisdom),
  }
  return state.settings.celebrations ? next : acknowledge(next, pendingBadges)
}
