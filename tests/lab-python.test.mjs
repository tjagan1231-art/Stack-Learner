import test from 'node:test'
import assert from 'node:assert/strict'
import { loadPyodide } from 'pyodide'
import { pyProblems, COMPLEXITIES } from '../src/data/lab/pyProblems.mjs'
import { conceptById } from '../src/data/lab/concepts.mjs'
import { unitById } from '../src/data/os/units.mjs'
import { gradePython, runPython, normalizeComplexity } from '../src/lab/pyGrade.mjs'

const py = await loadPyodide()

test('extra Python practice preserves the original milestone sequence', () => {
  const core = ['py-f01', 'py-f02', 'py-f03', 'py-f04', 'py-f05', 'py-f06', 'py-f07',
    'py-i01', 'py-i02', 'py-i03', 'py-i04', 'py-i05', 'py-i06', 'py-i07', 'py-a01']
  assert.deepEqual(pyProblems.slice(0, core.length).map(({ id }) => id), core)
  assert.deepEqual(pyProblems.filter(({ extension }) => !extension).map(({ id }) => id), core)
  for (const problem of pyProblems.slice(core.length)) {
    assert.equal(problem.extension, true, problem.id)
    assert.ok(problem.constraints?.length, `${problem.id} needs explicit constraints`)
    assert.equal(new Set(problem.tests.map(({ name }) => name)).size, problem.tests.length, `${problem.id} test names`)
    assert.ok(problem.tests.filter(({ hidden }) => !hidden).length >= 2, `${problem.id} needs worked I/O examples`)
  }
})

test('every Python problem is complete and testable', () => {
  const ids = pyProblems.map((problem) => problem.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const problem of pyProblems) {
    for (const field of ['title', 'context', 'prompt', 'signature', 'starter', 'solution', 'explanation']) assert.ok(problem[field]?.length > 10, `${problem.id} ${field}`)
    assert.ok(problem.concepts.every((id) => conceptById[id]?.skill === 'python'), `${problem.id} concepts`)
    assert.ok(unitById[problem.unit]?.skill === 'python', `${problem.id} links to a Python unit`)
    assert.ok(COMPLEXITIES.includes(problem.complexity.time) && COMPLEXITIES.includes(problem.complexity.space), `${problem.id} complexity options`)
    assert.ok(problem.tests.some((item) => !item.hidden) && problem.tests.some((item) => item.hidden), `${problem.id} needs visible and hidden tests`)
    assert.ok(problem.hints.length >= 3 && problem.followUps.length >= 3 && problem.edgeCases.length >= 2 && problem.rubric.length >= 2, `${problem.id} coaching fields`)
    assert.ok(problem.mistakes.length >= 1, `${problem.id} needs a known mistake`)
    if (problem.level !== 'advanced') assert.ok(problem.primer?.length > 40, `${problem.id} primer`)
    assert.equal(problem.provenance.class, 'simulation')
  }
})

for (const problem of pyProblems)
  test(`${problem.id}: reference passes, alternatives agree, every mistake is caught`, () => {
    const reference = gradePython(py, problem, problem.solution, { complexity: problem.complexity })
    assert.equal(reference.status, 'pass', JSON.stringify(reference.tests.filter((item) => !item.passed)))
    assert.deepEqual(reference.complexity, { time: true, space: true })
    for (const alternative of problem.alternatives) {
      const result = gradePython(py, problem, alternative.code)
      assert.equal(result.status, 'pass', `${alternative.title}: ${JSON.stringify(result.tests.filter((item) => !item.passed))}`)
    }
    for (const mistake of problem.mistakes) {
      const result = gradePython(py, problem, mistake.code)
      assert.notEqual(result.status, 'pass', `mistake ${mistake.id} passes every test; add a test that catches it`)
      assert.ok(result.mistakes.some((item) => item.id === mistake.id), `mistake ${mistake.id} is not recognised from its own output`)
      if (problem.extension) {
        assert.ok(result.passed > 0, `${mistake.id} must be a plausible partial solution`)
        assert.ok(result.tests.some((item) => item.hidden && !item.passed), `${mistake.id} needs a hidden counterexample`)
      }
    }
    const starter = gradePython(py, problem, problem.starter)
    assert.notEqual(starter.status, 'pass', 'the starter code must not already pass')
    if (problem.extension) assert.ok(!starter.compile, 'the starter code must compile')
  })

test('syntax errors, runtime errors, prints and learner tests are reported', () => {
  const problem = pyProblems.find((item) => item.id === 'py-i01')
  const syntax = gradePython(py, problem, 'def merge_intervals(x):\n    return [\n')
  assert.equal(syntax.status, 'error')
  assert.equal(syntax.compile.type, 'SyntaxError')
  const runtime = gradePython(py, problem, 'def merge_intervals(x):\n    print("debug", len(x))\n    return x[0]\n')
  assert.equal(runtime.status, 'fail')
  const empty = runtime.tests.find((item) => item.name === 'No intervals')
  assert.equal(empty.error.type, 'IndexError')
  assert.equal(empty.error.line, 3)
  assert.match(empty.stdout, /debug 0/)
  const own = gradePython(py, problem, problem.solution, { userTests: 'def test_ok():\n    assert merge_intervals([(1, 2)]) == [[1, 2]]\n\ndef test_wrong():\n    assert merge_intervals([]) == [[0, 0]]\n' })
  assert.equal(own.userTests.passed, 1)
  assert.equal(own.userTests.failed[0].name, 'test_wrong')
  const run = runPython(py, problem, 'print("hello")\nx = 1 / 0\n')
  assert.equal(run.ok, false)
  assert.equal(run.stdout, 'hello\n')
  assert.equal(run.error.type, 'ZeroDivisionError')
})

test('learner code cannot leak state between tests', () => {
  const problem = pyProblems.find((item) => item.id === 'py-f01')
  const leaky = 'SEEN = []\ndef daily_active_users(events):\n    SEEN.extend(events)\n    out = {}\n    for user, ts in SEEN:\n        out.setdefault(ts[:10], set()).add(user)\n    return {d: len(u) for d, u in out.items()}\n'
  const result = gradePython(py, problem, leaky)
  assert.equal(result.tests.find((item) => item.name === 'No events').passed, true, 'each test runs in a fresh namespace')
})

test('boolean values are not counts, and non-finite results give a useful Python error', () => {
  const problem = { tests: [{ name: 'one event', expr: 'counts()', expected: { a: [1] } }] }
  const result = (value) => gradePython(py, problem, `def counts():\n    return {'a': [${value}]}\n`)
  assert.equal(result('True').status, 'fail')
  assert.equal(result('1').status, 'pass')
  for (const value of ["float('nan')", "float('inf')"]) {
    const failure = result(value)
    assert.equal(failure.status, 'error')
    assert.match(failure.tests[0].error.message, /non-finite/)
  }
})

test('long debug output is bounded and marked without changing a correct answer', () => {
  const problem = pyProblems[0]
  const code = `print("a" * 20000)\n${problem.solution}`
  const sample = runPython(py, problem, code)
  assert.equal(sample.stdout.length, 5000)
  assert.match(sample.stdout, /Output truncated/)
  const grade = gradePython(py, problem, code)
  assert.equal(grade.status, 'pass')
  assert.ok(grade.tests.every((item) => item.stdout.length === 2000 && item.stdout.endsWith('[Output truncated]')))
})

test('complexity answers are compared after normalising notation', () => {
  assert.equal(normalizeComplexity('O(N LOG N)'), normalizeComplexity('O(n log n)'))
  assert.equal(normalizeComplexity('O(n**2)'), normalizeComplexity('O(n^2)'))
  const problem = pyProblems.find((item) => item.id === 'py-i01')
  const result = gradePython(py, problem, problem.solution, { complexity: { time: 'O(n)', space: 'O(n)' } })
  assert.deepEqual(result.complexity, { time: false, space: true })
})
