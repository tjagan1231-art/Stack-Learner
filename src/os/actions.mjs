import { setEvent, toggleEvent } from './engine.mjs'

export function actionsFor(setState, date) {
  const update = (fn) => setState((previous) => ({ ...previous, os: fn(previous.os) }))
  return {
    toggle: (key) => update((os) => toggleEvent(os, key, date)),
    set: (key, on) => update((os) => setEvent(os, key, date, on)),
    // Practising or passing a check implies the topic was studied.
    unit: (id, part, on) =>
      update((os) => {
        let next = setEvent(os, `u:${id}:${part}`, date, on)
        if (on && part !== 'learn') next = setEvent(next, `u:${id}:learn`, date, true)
        return next
      }),
    proof: (taskId, text) => update((os) => ({ ...os, proofs: { ...os.proofs, [taskId]: text.slice(0, 2000) } })),
    // The minutes you have today. Clearing the legacy 30-minute flag keeps one source of truth for the day.
    daily: (minutes) => update((os) => ({ ...os, daily: { ...(os.daily || {}), [date]: minutes }, short: { ...os.short, [date]: false } })),
    interviewMode: (on) => update((os) => ({ ...os, interviewMode: on })),
  }
}
