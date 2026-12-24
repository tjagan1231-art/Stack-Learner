import { setEvent, toggleEvent } from './engine.mjs'
import { RATINGS } from './revision.mjs'

export function actionsFor(setState, date) {
  const update = (fn) => setState((previous) => ({ ...previous, os: fn(previous.os) }))
  const today = (field, fn) => update((os) => ({ ...os, [field]: { ...(os[field] || {}), [date]: fn(os[field]?.[date]) } }))
  return {
    lesson(id, step) {
      const edited = Date.now()
      setState((previous) => ({ ...previous, lessons: { ...previous.lessons, [id]: { step, at: date, edited } } }))
    },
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
    // A spaced revision: records that it happened (rv) and how it went (rq). One rating per unit per day.
    revise: (unitId, rating) =>
      update((os) => {
        let next = setEvent(os, `rv:${unitId}`, date, true)
        for (const option of RATINGS) next = setEvent(next, `rq:${unitId}:${option}`, date, option === rating)
        return next
      }),
    // Today-only plan changes. They never touch evidence, and tomorrow's plan ignores them.
    skip: (key, on) => today('skip', (list = []) => (on ? [...new Set([...list, key])] : list.filter((item) => item !== key))),
    focus: (skill) => today('focus', () => skill || null),
    mode: (mode) => today('modes', () => mode),
    resetToday: () =>
      update((os) => {
        const skip = { ...(os.skip || {}) }
        const focus = { ...(os.focus || {}) }
        const modes = { ...os.modes }
        delete skip[date]
        delete focus[date]
        delete modes[date]
        return { ...os, skip, focus, modes }
      }),
  }
}
