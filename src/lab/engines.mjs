// Main-thread client for the SQL and Python workers. Each engine starts on first use; the first request waits for the
// runtime download, later requests have a strict time limit. A timed-out or crashed worker is replaced on the next call.
const BOOT_LIMIT = 180_000
const RUN_LIMIT = 15_000
const engines = {}
const listeners = new Set()

const spawn = (kind) =>
  kind === 'sql'
    ? new Worker(new URL('./sql.worker.mjs', import.meta.url), { type: 'module' })
    : new Worker(new URL('./py.worker.mjs', import.meta.url), { type: 'module' })

const pyodideIndex = () => new URL(__PYODIDE_PATH__, document.baseURI).href

export const engineStatus = (kind) => engines[kind]?.status || 'idle'
export function onEngineStatus(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const announce = () => listeners.forEach((listener) => listener())

function kill(kind, reason) {
  const engine = engines[kind]
  if (!engine) return
  engine.worker.terminate()
  for (const { reject, timer } of engine.pending.values()) {
    clearTimeout(timer)
    reject(reason)
  }
  delete engines[kind]
  announce()
}

function engineFor(kind) {
  if (engines[kind]) return engines[kind]
  const engine = { worker: spawn(kind), pending: new Map(), seq: 0, status: 'loading', version: '' }
  engine.worker.onmessage = ({ data }) => {
    const call = engine.pending.get(data.id)
    if (!call) return
    clearTimeout(call.timer)
    engine.pending.delete(data.id)
    if (data.ok) call.resolve(data.result)
    else call.reject(new Error(data.error))
  }
  engine.worker.onerror = (event) => {
    event.preventDefault?.()
    kill(kind, new Error(`The ${kind === 'sql' ? 'SQL' : 'Python'} engine stopped: ${event.message || 'out of memory or failed to load'}. Try again.`))
  }
  engines[kind] = engine
  engine.ready = send(kind, { type: 'warm' }, BOOT_LIMIT).then(
    (result) => {
      engine.status = 'ready'
      engine.version = result.version
      announce()
      return result
    },
    (error) => {
      kill(kind, error)
      throw error
    },
  )
  announce()
  return engine
}

function send(kind, message, limit) {
  const engine = engines[kind]
  return new Promise((resolve, reject) => {
    const id = ++engine.seq
    const timer = setTimeout(() => {
      const error = Object.assign(
        new Error(limit === BOOT_LIMIT ? 'The engine took too long to download. Check your connection and try again.' : `Stopped after ${limit / 1000} seconds. Look for an infinite loop, a recursive CTE without a stop condition, or a join without a condition.`),
        { code: 'timeout' },
      )
      kill(kind, error)
    }, limit)
    engine.pending.set(id, { resolve, reject, timer })
    engine.worker.postMessage({ id, ...message, indexURL: kind === 'python' ? pyodideIndex() : undefined })
  })
}

export async function warmEngine(kind) {
  return engineFor(kind).ready
}

export async function callEngine(kind, message) {
  await engineFor(kind).ready
  return send(kind, message, RUN_LIMIT)
}

export const engineVersion = (kind) => engines[kind]?.version || ''
