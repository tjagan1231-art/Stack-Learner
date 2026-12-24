// Spaced revision for lessons. Pure functions over the event index; no new storage.
// A revision is recorded as two events on the day: `rv:<unit>` (it happened) and `rq:<unit>:<rating>` (how it went).
// Older progress only has `rv:` events; each one counts as a "Good" review, so existing learners keep their schedule.
import { addDays } from '../engine.mjs'
import { unitById } from '../data/os/units.mjs'

// Days until the next review after 0, 1, 2 ... successful reviews in a row.
export const LADDER = [1, 3, 7, 14, 30, 60]
export const RATINGS = ['Again', 'Hard', 'Good', 'Easy']
export const RATING_HELP = {
  Again: 'Could not recall it: back tomorrow.',
  Hard: 'Recalled with effort: same gap again.',
  Good: 'Recalled correctly: longer gap.',
  Easy: 'Instant and complete: skip a step.',
}
const WEAK = new Set(['Again', 'Hard'])

// Next schedule after one review. `level` counts consecutive successful steps; the gap grows along LADDER.
export function rateRevision(previous, rating, date) {
  const level = previous?.level ?? 0
  const next = rating === 'Again' ? 0 : rating === 'Hard' ? level : rating === 'Good' ? level + 1 : level + 2
  const capped = Math.min(next, LADDER.length - 1)
  const gap = rating === 'Hard' ? LADDER[Math.max(0, level - 1)] : LADDER[capped]
  return {
    level: capped,
    due: addDays(date, gap),
    last: date,
    rating,
    attempts: (previous?.attempts || 0) + 1,
    successes: (previous?.successes || 0) + (WEAK.has(rating) ? 0 : 1),
    lapses: (previous?.lapses || 0) + (rating === 'Again' ? 1 : 0),
  }
}

// The rating recorded for a unit on each date (latest wins if the learner changed it the same day).
export function ratingsFor(ix, unitId) {
  const byDate = {}
  for (const rating of RATINGS) for (const date of ix.all.get(`rq:${unitId}:${rating}`) || []) byDate[date] = rating
  return byDate
}

// Schedule for one learned unit as of the index's cut-off. Null when the unit has not been studied.
export function revisionSchedule(ix, unitId) {
  const learned = ix.first.get(`u:${unitId}:learn`)
  if (!learned) return null
  const ratings = ratingsFor(ix, unitId)
  let state = { level: 0, due: addDays(learned, LADDER[0]), last: null, rating: null, attempts: 0, successes: 0, lapses: 0 }
  for (const date of ix.all.get(`rv:${unitId}`) || []) if (date >= learned) state = rateRevision(state, ratings[date] || 'Good', date)
  return { ...state, unitId, learned, weak: WEAK.has(state.rating) }
}

// Units due on `date`: weak ones first, then the most overdue. `ids` limits the search (default: every studied unit).
export function dueRevisions(ix, date, ids = null) {
  const list = (ids || [...ix.first.keys()].filter((key) => /^u:.+:learn$/.test(key)).map((key) => key.split(':')[1]))
    .filter((id) => Object.hasOwn(unitById, id))
    .map((id) => revisionSchedule(ix, id))
    .filter((item) => item && item.due <= date)
  return list.sort((a, b) => Number(b.weak) - Number(a.weak) || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
}
