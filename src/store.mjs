import { useEffect, useRef, useState } from 'react'
import { openDB } from 'idb'
import { initialState, validateBackup } from './engine.mjs'

const database = () =>
  openDB('stack-study', 1, {
    upgrade(db) {
      db.createObjectStore('state')
    },
  })
export function useStudyStore() {
  const [state, setState] = useState(null)
  const [status, setStatus] = useState('Loading')
  const [error, setError] = useState('')
  const writes = useRef(Promise.resolve())
  useEffect(() => {
    let mounted = true
    database()
      .then(async (db) => {
        const saved = await db.get('state', 'current')
        if (mounted) {
          setState(
            saved ? { ...validateBackup(saved), active: saved.active || null } : initialState(),
          )
          setStatus('Saved on device')
        }
        db.close()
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
    if (!state) return
    let mounted = true
    writes.current = writes.current
      .catch(() => {})
      .then(async () => {
        if (mounted) setStatus('Saving')
        const db = await database()
        await db.put('state', state, 'current')
        db.close()
        if (mounted) {
          setStatus('Saved on device')
          setError('')
        }
      })
      .catch((problem) => {
        if (mounted) {
          setStatus('Not saved')
          setError(`Storage failed: ${problem.message}. Export a backup before closing.`)
        }
      })
    return () => {
      mounted = false
    }
  }, [state])
  return { state, setState, status, error }
}
export function downloadBackup(state) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }),
  )
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `stack-study-${new Date().toISOString().slice(0, 10)}.json`
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
