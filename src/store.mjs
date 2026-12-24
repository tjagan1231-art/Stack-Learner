import { useEffect, useReducer, useRef, useState } from 'react'
import { openDB } from 'idb'
import { initialState, validateBackup } from './engine.mjs'
import { baselineBadges } from './os/achievements.mjs'

const database = () =>
  openDB('stack-study', 1, {
    upgrade(db) {
      db.createObjectStore('state')
    },
  })

function changeWorkspace(current, change) {
  const next = typeof change === 'function' ? change(current.state) : change
  if (next === current.state) return current
  if (current.state) {
    try {
      // Never replace the last usable snapshot with a state the next launch would reject.
      validateBackup(next)
    } catch (problem) {
      return { ...current, rejected: `Change not saved: ${problem.message} Your previous records are unchanged.` }
    }
  }
  return { state: next, rejected: '' }
}

export function useStudyStore() {
  const [{ state, rejected }, setState] = useReducer(changeWorkspace, { state: null, rejected: '' })
  const [committed, setCommitted] = useState(null)
  const [recovery, setRecovery] = useState(null)
  const [error, setError] = useState('')
  const writes = useRef(Promise.resolve())
  const revision = useRef(0)
  useEffect(() => {
    let mounted = true
    database()
      .then(async (db) => {
        try {
          const tx = db.transaction('state')
          const [saved, version] = await Promise.all([tx.store.get('current'), tx.store.get('revision')])
          if (!mounted) return
          revision.current = version ?? 0
          let restored
          try {
            restored = saved ? baselineBadges(validateBackup(saved, { stored: true })) : initialState()
          } catch (problem) {
            setRecovery(saved)
            throw problem
          }
          const initial = { ...restored, active: saved?.active || null }
          setState(initial)
          setCommitted(initial)
        } finally {
          db.close()
        }
      })
      .catch((problem) => {
        if (mounted)
          setError(
            `Device storage could not be opened: ${problem.message}. Existing data has not been reset.`,
          )
      })
    return () => {
      mounted = false
    }
  }, [])
  useEffect(() => {
    if (!state || state === committed) return
    let mounted = true
    writes.current = writes.current
      .then(async () => {
        if (!mounted) return
        const db = await database()
        try {
          // The comparison and both writes must share a transaction, including across tabs.
          const tx = db.transaction('state', 'readwrite')
          const version = (await tx.store.get('revision')) ?? 0
          if (version !== revision.current)
            throw new Error('Another tab saved newer records. Export this tab first, then reload to see the saved copy.')
          await Promise.all([tx.store.put(state, 'current'), tx.store.put(version + 1, 'revision'), tx.done])
          revision.current = version + 1
        } finally {
          db.close()
        }
        if (mounted) {
          setCommitted(state)
          setError('')
        }
      })
      .catch((problem) => {
        if (mounted) {
          setError(`Storage failed: ${problem.message}. Export a backup before closing.`)
        }
      })
    return () => {
      mounted = false
    }
  }, [state, committed])
  const status = error || rejected ? 'Not saved' : !state ? 'Loading' : state === committed ? 'Saved on device' : 'Saving'
  return { state, committed, recovery, setState, status, error: error || rejected }
}
export function downloadBackup(state) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(state)], { type: 'application/json' }),
  )
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `stack-study-${new Date().toISOString().slice(0, 10)}.json`
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
