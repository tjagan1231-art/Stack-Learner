// Runs Python 3 (Pyodide, WebAssembly) off the main thread so an infinite loop can be stopped by terminating the worker.
import { pyProblemById } from '../data/lab/pyProblems.mjs'
import { gradePython, runPython } from './pyGrade.mjs'

let runtime = null
const open = (indexURL) => (runtime ??= import('pyodide').then(({ loadPyodide }) => loadPyodide({ indexURL })))

self.onmessage = async ({ data }) => {
  const { id, type, problemId, code, userTests, complexity, indexURL } = data
  try {
    const py = await open(indexURL)
    if (type === 'warm') {
      self.postMessage({ id, ok: true, result: { ready: true, version: py.runPython('import sys; sys.version.split()[0]') } })
      return
    }
    const problem = pyProblemById[problemId]
    if (!problem) throw new Error(`Unknown problem ${problemId}`)
    const result = type === 'grade' ? gradePython(py, problem, code, { userTests, complexity }) : runPython(py, problem, code)
    self.postMessage({ id, ok: true, result })
  } catch (error) {
    self.postMessage({ id, ok: false, error: error?.message || String(error) })
  }
}
