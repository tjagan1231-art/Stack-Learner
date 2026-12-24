// Python Lab grader. Runs learner code on Pyodide (in a worker in the browser, directly in tests) against visible and
// hidden test cases, matches failures against known mistakes and runs the learner's own test_* functions.
// Engine-agnostic: `py` must expose runPython(code) and globals.get(name) like a Pyodide instance.

export const HARNESS = String.raw`
import json, traceback, io, contextlib, time, math

class _StackOutput(io.StringIO):
    def __init__(self, limit):
        super().__init__()
        self.limit = limit
        self.truncated = False

    def write(self, text):
        room = max(0, self.limit - self.tell())
        if len(text) > room:
            self.truncated = True
        super().write(text[:room])
        return len(text)

    def getvalue(self):
        text = super().getvalue()
        marker = '\n[Output truncated]'
        return text[:self.limit - len(marker)] + marker if self.truncated else text

def _stack_norm(v):
    if isinstance(v, bool) or v is None or isinstance(v, (int, str)):
        return v
    if isinstance(v, float):
        if not math.isfinite(v):
            raise ValueError('The result contains a non-finite number. Check empty inputs and denominators.')
        return round(v, 6)
    if isinstance(v, (list, tuple)):
        return [_stack_norm(x) for x in v]
    if isinstance(v, (set, frozenset)):
        return sorted((_stack_norm(x) for x in v), key=lambda x: json.dumps(x, sort_keys=True, default=str))
    if isinstance(v, dict):
        return {str(k): _stack_norm(x) for k, x in v.items()}
    return repr(v)

def _stack_equal(got, expected, mode='exact'):
    if isinstance(got, bool) or isinstance(expected, bool):
        return got is expected
    if isinstance(got, dict) and isinstance(expected, dict):
        return got.keys() == expected.keys() and all(_stack_equal(got[k], expected[k]) for k in got)
    if isinstance(got, list) and isinstance(expected, list):
        if mode == 'unordered':
            key = lambda x: json.dumps(x, sort_keys=True, default=str)
            got, expected = sorted(got, key=key), sorted(expected, key=key)
        return len(got) == len(expected) and all(_stack_equal(a, b) for a, b in zip(got, expected))
    return got == expected

def _stack_error(exc):
    frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == 'solution.py']
    line = frames[-1].lineno if frames else None
    return {'type': type(exc).__name__, 'message': str(exc)[:500], 'line': line}

def _stack_namespace(code, setup):
    ns = {'__name__': 'solution'}
    if setup:
        exec(compile(setup, 'setup.py', 'exec'), ns)
    exec(compile(code, 'solution.py', 'exec'), ns)
    return ns

def _stack_grade(code, tests_json, setup, user_tests):
    tests = json.loads(tests_json)
    out = {'compile': None, 'tests': [], 'userTests': None}
    try:
        compile(code, 'solution.py', 'exec')
    except SyntaxError as exc:
        out['compile'] = {'type': 'SyntaxError', 'message': exc.msg, 'line': exc.lineno}
        return json.dumps(out)
    for case in tests:
        buf = _StackOutput(2000)
        started = time.perf_counter()
        result = {'name': case['name']}
        try:
            with contextlib.redirect_stdout(buf):
                ns = _stack_namespace(code, setup)
                got = _stack_norm(eval(case['expr'], ns))
            result['got'] = got
            result['passed'] = _stack_equal(got, case['expected'], case.get('compare', 'exact'))
        except BaseException as exc:
            if isinstance(exc, (KeyboardInterrupt, SystemExit)):
                raise
            result['error'] = _stack_error(exc)
            result['passed'] = False
        result['ms'] = round((time.perf_counter() - started) * 1000, 2)
        result['stdout'] = buf.getvalue()
        out['tests'].append(result)
    if user_tests and user_tests.strip():
        summary = {'passed': 0, 'failed': [], 'error': None}
        try:
            ns = _stack_namespace(code, setup)
            exec(compile(user_tests, 'my_tests.py', 'exec'), ns)
            for name, fn in list(ns.items()):
                if name.startswith('test_') and callable(fn):
                    try:
                        fn()
                        summary['passed'] += 1
                    except BaseException as exc:
                        summary['failed'].append({'name': name, 'error': type(exc).__name__ + ': ' + str(exc)[:200]})
        except BaseException as exc:
            summary['error'] = type(exc).__name__ + ': ' + str(exc)[:300]
        out['userTests'] = summary
    return json.dumps(out, default=str)

def _stack_run(code, setup):
    buf = _StackOutput(5000)
    try:
        with contextlib.redirect_stdout(buf):
            _stack_namespace(code, setup)
        return json.dumps({'ok': True, 'stdout': buf.getvalue()})
    except SyntaxError as exc:
        return json.dumps({'ok': False, 'stdout': buf.getvalue(), 'error': {'type': 'SyntaxError', 'message': exc.msg, 'line': exc.lineno}})
    except BaseException as exc:
        return json.dumps({'ok': False, 'stdout': buf.getvalue(), 'error': _stack_error(exc)})
`

const installed = new WeakSet()
function install(py) {
  if (installed.has(py)) return
  py.runPython(HARNESS)
  installed.add(py)
}

const callHarness = (py, name, ...args) => {
  install(py)
  const fn = py.globals.get(name)
  try {
    return JSON.parse(fn(...args))
  } finally {
    fn.destroy?.()
  }
}

const caseJson = (tests) => JSON.stringify(tests.map(({ name, expr, expected, compare }) => ({ name, expr, expected, compare })))

// Executes the learner's module (top-level code and prints) without grading.
export function runPython(py, problem, code) {
  return callHarness(py, '_stack_run', code, problem.setup || '')
}

const sameOutput = (a, b) => JSON.stringify(a.error ? { error: a.error.type } : a.got) === JSON.stringify(b.error ? { error: b.error.type } : b.got)

export function normalizeComplexity(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\*\*|\^/g, '^')
    .replace(/·|×/g, '*')
}

export function gradePython(py, problem, code, { userTests = '', complexity = null } = {}) {
  const started = Date.now()
  const report = callHarness(py, '_stack_grade', code, caseJson(problem.tests), problem.setup || '', userTests)
  if (report.compile)
    return { status: 'error', compile: report.compile, passed: 0, total: problem.tests.length, tests: [], mistakes: [], userTests: null, complexity: null, ms: Date.now() - started }
  const tests = report.tests.map((result, index) => {
    const spec = problem.tests[index]
    return { ...result, hidden: Boolean(spec.hidden), note: spec.note || null, expected: spec.expected, expr: spec.expr }
  })
  const failed = tests.map((test, index) => (test.passed ? -1 : index)).filter((index) => index >= 0)
  const mistakes = []
  if (failed.length)
    for (const mistake of problem.mistakes || []) {
      const theirs = callHarness(py, '_stack_grade', mistake.code, caseJson(problem.tests), problem.setup || '', '')
      if (!theirs.compile && failed.every((index) => !theirs.tests[index].passed && sameOutput(theirs.tests[index], tests[index])))
        mistakes.push({ id: mistake.id, label: mistake.label, explain: mistake.explain })
    }
  const complexityCheck = complexity
    ? {
        time: normalizeComplexity(complexity.time) === normalizeComplexity(problem.complexity.time),
        space: normalizeComplexity(complexity.space) === normalizeComplexity(problem.complexity.space),
      }
    : null
  const allPassed = failed.length === 0
  return {
    status: tests.length && tests.every((test) => test.error) ? 'error' : allPassed ? 'pass' : 'fail',
    passed: tests.length - failed.length,
    total: tests.length,
    tests,
    mistakes,
    userTests: report.userTests,
    complexity: complexityCheck,
    ms: Date.now() - started,
  }
}
