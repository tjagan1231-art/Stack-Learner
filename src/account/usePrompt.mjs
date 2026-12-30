// React glue for the progressive sign-in prompt. The gate is kept in a tiny store over localStorage so every tab on
// the device agrees, and counting happens outside React state updates.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { readJson, writeJson } from '../supabaseClient.mjs'
import { PROMPT_KEY, addActiveTime, completedTasks, grace, mergeGates, promptFor, readGate, recordCompletions, snooze } from './prompt.mjs'

const TICK_MS = 15_000
// Time counts as active only while the page is visible and the learner touched it within the last minute.
const IDLE_AFTER_MS = 60_000
const INPUTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']
// A learner edit lands in the next render; a stale stamp (an edit that changed nothing) must not count a later import.
const LEARNER_EDIT_MS = 2_000

const listeners = new Set()
let cache = null
const stored = () => readGate(readJson(PROMPT_KEY))
const snapshot = () => (cache ??= stored())
const notify = () => listeners.forEach((listener) => listener())

function update(change) {
  const base = mergeGates(stored(), snapshot())
  const next = change(base)
  cache = next
  try {
    writeJson(PROMPT_KEY, next)
  } catch {
    // Storage full or blocked: the prompt still works for this session.
  }
  notify()
}

function subscribe(listener) {
  listeners.add(listener)
  const external = (event) => {
    if (event.key !== PROMPT_KEY) return
    cache = null
    listener()
  }
  window.addEventListener('storage', external)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', external)
  }
}

// state: the study state; learnerEdit: a ref stamped (ms) just before a learner edit, so imports, restores and
// account pulls never count as completed tasks.
export function useSignInPrompt({ state, learnerEdit, signedIn, configured, online }) {
  const gate = useSyncExternalStore(subscribe, snapshot)
  const [now, setNow] = useState(Date.now)
  const previous = useRef(state?.os.events)
  const tracking = configured && !signedIn

  useEffect(() => {
    const before = previous.current
    const events = state?.os.events
    previous.current = events
    const edited = Date.now() - learnerEdit.current < LEARNER_EDIT_MS
    learnerEdit.current = 0
    if (!edited || !tracking || !before || !events || before === events) return
    const done = completedTasks(before, events)
    if (done.length) update((current) => recordCompletions(current, done))
  }, [state, tracking, learnerEdit])

  useEffect(() => {
    if (!tracking) return
    let last = Date.now()
    const touch = () => {
      last = Date.now()
    }
    INPUTS.forEach((name) => window.addEventListener(name, touch, { capture: true, passive: true }))
    const timer = setInterval(() => {
      const at = Date.now()
      if (document.visibilityState === 'visible' && at - last <= IDLE_AFTER_MS) update((current) => addActiveTime(current, TICK_MS))
      setNow(at)
    }, TICK_MS)
    return () => {
      clearInterval(timer)
      INPUTS.forEach((name) => window.removeEventListener(name, touch, { capture: true }))
    }
  }, [tracking])

  const later = useCallback(() => update((current) => snooze(current, Date.now())), [])
  const outage = useCallback(() => update((current) => grace(current, Date.now())), [])
  return {
    kind: promptFor(gate, { now, online, signedIn, configured }),
    completed: gate.completed.length,
    later,
    outage,
  }
}
