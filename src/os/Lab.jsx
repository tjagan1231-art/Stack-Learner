import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, CircleDot, Clock3, Cpu, Eye, Lightbulb, Play, RotateCcw, Send, XCircle } from 'lucide-react'
import { sqlProblems } from '../data/lab/sqlProblems.mjs'
import { pyProblems, COMPLEXITIES } from '../data/lab/pyProblems.mjs'
import expectedOutput from '../data/lab/sqlExpected.json'
import { concepts, conceptById } from '../data/lab/concepts.mjs'
import { labProblemById, problemStats, conceptMastery, labMetrics, dueReviews, emptyLab, recordAttempt, independentPass, activeHelp, startLabDay, MASTERY_RULES } from '../lab/mastery.mjs'
import { callEngine, warmEngine, engineStatus, onEngineStatus, engineVersion } from '../lab/engines.mjs'

const LEVELS = [
  ['foundation', 'Foundation'],
  ['intermediate', 'Intermediate'],
  ['advanced', 'Advanced'],
]
const ENGINE = {
  sql: { name: 'PostgreSQL engine', size: 'about 16 MB' },
  python: { name: 'Python 3 engine', size: 'about 13 MB' },
}
const fmtDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
const clock = (ms) => {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
const show = (value) => (value === null || value === undefined ? 'NULL' : typeof value === 'object' ? JSON.stringify(value) : String(value))
const useEngine = (kind) => useSyncExternalStore(onEngineStatus, () => engineStatus(kind))

function statusOf(lab, problem, date) {
  const stats = problemStats(lab, problem.id, date)
  if (stats.due && stats.due <= date) return { id: 'due', label: 'Re-solve due', tone: 'yellow' }
  if (stats.timed > 0) return { id: 'timed', label: 'Solved in time', tone: 'green' }
  if (stats.solved) return { id: 'solved', label: 'Solved', tone: 'green' }
  if (stats.passes > 0) return { id: 'assisted', label: 'Solved with help', tone: 'yellow' }
  if (stats.attempts > 0) return { id: 'attempted', label: 'Attempted', tone: 'red' }
  return { id: 'new', label: 'Not started', tone: 'none' }
}

export default function Lab({ state, setState, date, sub, navigate }) {
  const problem = sub && labProblemById[sub]
  if (problem) return <Workspace key={`${problem.id}:${date}`} problem={problem} state={state} setState={setState} date={date} navigate={navigate} />
  return <LabHome skill={sub === 'python' ? 'python' : 'sql'} state={state} date={date} navigate={navigate} />
}

function EngineCard({ kind }) {
  const status = useEngine(kind)
  const [error, setError] = useState('')
  const info = ENGINE[kind]
  return (
    <div className="engine-card">
      <Cpu size={18} aria-hidden="true" />
      <div>
        <strong>{info.name}</strong>
        <small>
          {status === 'ready'
            ? `Ready${engineVersion(kind) ? ` · ${kind === 'sql' ? 'PostgreSQL' : 'Python'} ${engineVersion(kind)}` : ''}. Runs on this device; your code never leaves it.`
            : status === 'loading'
              ? `Downloading (${info.size}, once). It is kept for offline use.`
              : `Not loaded. First use downloads ${info.size} and keeps it for offline practice.`}
        </small>
        {error && <small className="error-text">{error}</small>}
      </div>
      {status !== 'ready' && (
        <button className="secondary" disabled={status === 'loading'} onClick={() => warmEngine(kind).then(() => setError(''), (problem) => setError(problem.message))}>
          {status === 'loading' ? 'Loading…' : 'Load now'}
        </button>
      )}
    </div>
  )
}

function LabHome({ skill, state, date, navigate }) {
  const lab = state.lab || emptyLab()
  const list = skill === 'sql' ? sqlProblems : pyProblems
  const metrics = useMemo(() => labMetrics(lab, date), [lab, date])
  const skillMetrics = metrics[skill]
  const due = useMemo(() => dueReviews(lab, date, skill), [lab, date, skill])
  const conceptStates = useMemo(() => concepts.filter((item) => item.skill === skill).map((item) => conceptMastery(lab, item.id, date)), [lab, date, skill])
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">GRADED ON THIS DEVICE · HIDDEN TESTS · NO ANSWERS BEFORE YOU TRY</p>
          <h1>
            Practice<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Write the query or function yourself. It runs on real {skill === 'sql' ? 'PostgreSQL' : 'Python 3'} against visible and hidden data, and only an unassisted pass counts as evidence.</p>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Practice language">
        {[
          ['sql', `SQL · ${sqlProblems.length}`],
          ['python', `Python · ${pyProblems.length}`],
        ].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={skill === id} onClick={() => navigate('practice', id)}>
            {label}
          </button>
        ))}
      </div>
      <EngineCard kind={skill} />
      <div className="summary-grid">
        <div>
          <small>Attempted</small>
          <b>
            {skillMetrics.attempted}/{skillMetrics.total}
          </b>
        </div>
        <div>
          <small>Solved without help</small>
          <b>{skillMetrics.independent}</b>
        </div>
        <div>
          <small>Solved within time</small>
          <b>{skillMetrics.timed}</b>
        </div>
        <div>
          <small>First-attempt accuracy</small>
          <b>{skillMetrics.firstAccuracy === null ? '–' : `${skillMetrics.firstAccuracy}%`}</b>
        </div>
      </div>
      {due.length > 0 && (
        <section className="panel due-panel" aria-labelledby="due-title">
          <p className="eyebrow">SPACED RE-SOLVES</p>
          <h2 id="due-title">Due today: {due.length}</h2>
          <p className="hint">Re-solving from a blank editor after a gap is what makes a pattern stick under interview pressure.</p>
          <ul className="plain-list">
            {due.map((item) => (
              <li key={item.id}>
                <button className="text-button" onClick={() => navigate('practice', item.id)}>
                  {item.problem.title}
                </button>
                <small> · due {fmtDate(item.due)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      {LEVELS.map(([level, label]) => {
        const items = list.filter((problem) => problem.level === level)
        if (!items.length) return null
        return (
          <section key={level} aria-label={`${label} problems`}>
            <p className="eyebrow lab-level">{label.toUpperCase()}</p>
            <ol className="item-list">
              {items.map((problem) => {
                const status = statusOf(lab, problem, date)
                return (
                  <li key={problem.id} className={`item ${['solved', 'timed'].includes(status.id) ? 'is-done' : ''}`}>
                    <button className="item-head" onClick={() => navigate('practice', problem.id)}>
                      <span className={`dot dot-${status.tone}`} aria-hidden="true" />
                      <span className="item-title">
                        <strong>{problem.title}</strong>
                        <small>
                          {problem.difficulty} · {problem.minutes} min · {problem.concepts.map((id) => conceptById[id]?.name).join(', ')}
                        </small>
                      </span>
                      <span className={`state-badge tone-${status.tone}`}>{status.label}</span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
      <section className="panel" aria-labelledby="concepts-title">
        <p className="eyebrow">EVIDENCE-BASED MASTERY</p>
        <h2 id="concepts-title">Concepts</h2>
        <ul className="concept-list">
          {conceptStates.map((item) => (
            <li key={item.id}>
              <span>{item.name}</span>
              <span className={`state-badge level-${item.level}`}>
                {item.label}
                {item.stale ? ' · re-test due' : ''}
              </span>
            </li>
          ))}
        </ul>
        <details className="details-block">
          <summary>How mastery is decided</summary>
          <ul>
            {MASTERY_RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </details>
      </section>
    </>
  )
}

function DataTable({ columns, rows, caption }) {
  return (
    <div className="data-table-wrap">
      <table className="data-table">
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {columns.map((column, index) => (
              <th key={`${column}-${index}`} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row, index) => (
              <tr key={index}>
                {row.map((value, cell) => (
                  <td key={cell} className={value === null ? 'null' : ''}>
                    {show(value)}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length} className="null">
                (no rows)
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function SqlBrief({ problem, peek }) {
  const expected = expectedOutput[problem.id]
  return (
    <>
      {problem.tables.map((table) => (
        <div key={table.name} className="schema">
          <p className="schema-name">
            <code>{table.name}</code> <small>{table.note}</small>
          </p>
          <DataTable columns={table.columns.map(([name, type]) => `${name} ${type.replace(' primary key', ' PK')}`)} rows={problem.datasets[0].rows[table.name] || []} />
        </div>
      ))}
      <p className="eyebrow">EXPECTED OUTPUT ON THIS SAMPLE · {problem.ordered ? 'ROW ORDER MATTERS' : 'ANY ROW ORDER'}</p>
      {problem.kind === 'dml' && <p className="hint">This is the table after your statements run (they run twice): {problem.check}</p>}
      <DataTable columns={expected.columns.map((column) => column.name)} rows={expected.rows} />
      <p className="hint">
        Plus {problem.datasets.filter((dataset) => dataset.hidden).length} hidden dataset(s) with edge cases. Passing the sample is not enough.
      </p>
      {peek.map((name) => {
        const dataset = problem.datasets.find((item) => item.name === name)
        return (
          <div key={name} className="peek">
            <p className="eyebrow">HIDDEN DATASET: {name.toUpperCase()}</p>
            {problem.tables.map((table) => (
              <DataTable key={table.name} caption={table.name} columns={table.columns.map(([column]) => column)} rows={dataset.rows[table.name] || []} />
            ))}
          </div>
        )
      })}
    </>
  )
}

function PythonBrief({ problem }) {
  return (
    <>
      <pre className="code-block">
        <code>{problem.signature}</code>
      </pre>
      {problem.setup && (
        <details className="details-block">
          <summary>Helpers the tests use (already defined for you)</summary>
          <pre className="code-block">
            <code>{problem.setup}</code>
          </pre>
        </details>
      )}
      <p className="eyebrow">VISIBLE TESTS</p>
      <ul className="test-specs">
        {problem.tests
          .filter((test) => !test.hidden)
          .map((test) => (
            <li key={test.name}>
              <strong>{test.name}</strong>
              <code>{test.expr}</code>
              <span>
                → <code>{JSON.stringify(test.expected)}</code>
              </span>
            </li>
          ))}
      </ul>
      <p className="hint">Plus {problem.tests.filter((test) => test.hidden).length} hidden tests with edge cases.</p>
    </>
  )
}

function Editor({ value, onChange, label, rows = 14 }) {
  const ref = useRef(null)
  const onKeyDown = (event) => {
    if (event.key !== 'Tab' || event.shiftKey) return
    event.preventDefault()
    const { selectionStart, selectionEnd } = event.target
    const next = `${value.slice(0, selectionStart)}    ${value.slice(selectionEnd)}`
    onChange(next)
    requestAnimationFrame(() => {
      if (ref.current) ref.current.selectionStart = ref.current.selectionEnd = selectionStart + 4
    })
  }
  return <textarea ref={ref} className="code-input lab-editor" aria-label={label} rows={rows} spellCheck={false} autoCapitalize="off" autoCorrect="off" value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={onKeyDown} />
}

function SqlRunResult({ result }) {
  if (!result.ok)
    return (
      <div className="result-error" role="alert">
        <XCircle size={16} aria-hidden="true" /> {result.error.message}
        {result.error.where && ` (line ${result.error.where.line}, column ${result.error.where.column})`}
      </div>
    )
  if (!result.columns.length) return <p className="hint">Statement ran ({result.affected ?? 0} rows affected, {result.ms} ms).</p>
  return (
    <>
      <p className="hint">
        {result.total} row(s) · {result.ms} ms{result.total > result.rows.length ? ` · first ${result.rows.length} shown` : ''}
      </p>
      <DataTable columns={result.columns} rows={result.rows} />
    </>
  )
}

function SqlTest({ test, expectedColumns, onPeek }) {
  const icon = test.passed ? <CheckCircle2 size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />
  let detail = null
  if (test.error) detail = <span>{test.error.message}{test.error.where && ` (line ${test.error.where.line}, column ${test.error.where.column})`}</span>
  else if (!test.passed && test.reason === 'columns')
    detail = (
      <span>
        Expected {test.expectedColumns.length} columns ({test.expectedColumns.join(', ')}), got {test.gotColumns.length} ({test.gotColumns.join(', ')}).
      </span>
    )
  else if (!test.passed && test.reason === 'order') detail = <span>Right rows, wrong order from row {test.firstWrong + 1}. Check ORDER BY, including the tie-breaker.</span>
  else if (!test.passed) detail = <span>Expected {test.expectedRows} row(s), got {test.gotRows}.</span>
  return (
    <li className={`test-result ${test.passed ? 'pass' : 'fail'}`}>
      <div className="test-line">
        {icon}
        <strong>{test.hidden ? `Hidden: ${test.name}` : test.name}</strong>
        {test.ranTwice && <small>ran twice</small>}
      </div>
      {test.note && !test.passed && <small>{test.note}</small>}
      {detail && <small>{detail}</small>}
      {!test.passed && !test.hidden && test.missing?.length > 0 && <DataTable caption="Missing from your result" columns={expectedColumns} rows={test.missing} />}
      {!test.passed && !test.hidden && test.extra?.length > 0 && <DataTable caption="Not expected in the result" columns={test.gotColumns} rows={test.extra} />}
      {test.renamed?.length > 0 && test.passed && <small>Column names differ from the requirement ({test.renamed.map((pair) => `${pair.got} → ${pair.expected}`).join(', ')}). Name them as asked in an interview.</small>}
      {!test.passed && test.hidden && onPeek && (
        <button className="text-button" onClick={onPeek}>
          Show this hidden dataset (counts as a hint)
        </button>
      )}
    </li>
  )
}

function PyTest({ test, onPeek, peeked }) {
  const open = !test.hidden || peeked
  return (
    <li className={`test-result ${test.passed ? 'pass' : 'fail'}`}>
      <div className="test-line">
        {test.passed ? <CheckCircle2 size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}
        <strong>{test.hidden ? `Hidden: ${test.name}` : test.name}</strong>
        <small>{test.ms} ms</small>
      </div>
      {test.note && !test.passed && <small>{test.note}</small>}
      {test.error && (
        <small>
          {test.error.type}: {test.error.message}
          {test.error.line ? ` (your line ${test.error.line})` : ''}
        </small>
      )}
      {!test.passed && open && (
        <small className="mono-block">
          {test.expr}
          {'\n'}expected {JSON.stringify(test.expected)}
          {!test.error && `\ngot      ${JSON.stringify(test.got)}`}
        </small>
      )}
      {test.stdout && open && <pre className="stdout">{test.stdout}</pre>}
      {!test.passed && test.hidden && !peeked && (
        <button className="text-button" onClick={onPeek}>
          Show this hidden input (counts as a hint)
        </button>
      )}
    </li>
  )
}

function Report({ problem, report, peek, onPeek, lab, date, navigate }) {
  if (report.engineError)
    return (
      <div className="result-error" role="alert">
        <AlertTriangle size={16} aria-hidden="true" /> {report.engineError}
      </div>
    )
  if (report.compile)
    return (
      <div className="result-error" role="alert">
        <XCircle size={16} aria-hidden="true" /> {report.compile.type}: {report.compile.message}
        {report.compile.line ? ` (line ${report.compile.line})` : ''}
      </div>
    )
  const stats = problemStats(lab, problem.id, date)
  const pass = report.status === 'pass'
  const attempt = lab.attempts.findLast((item) => item.id === problem.id && item.d === date && item.at === report.at)
  const independent = attempt && independentPass(attempt)
  const expectedColumns = problem.skill === 'sql' ? expectedOutput[problem.id].columns.map((column) => column.name) : []
  return (
    <section className={`report ${pass ? 'pass' : 'fail'}`} aria-live="polite">
      <h3>
        {pass ? <CheckCircle2 size={18} aria-hidden="true" /> : <CircleDot size={18} aria-hidden="true" />}
        {pass ? (attempt ? (independent ? 'Passed without help' : 'Passed with help') : 'Passed') : `${report.passed} of ${report.total} tests passed`}
      </h3>
      {pass && independent && (
        <>
          <p className="hint">Your unassisted pass counts toward Today's plan.{stats.due && ` Re-solve from a blank editor on ${fmtDate(stats.due)}.`}</p>
          <button className="text-button" onClick={() => navigate('home')}>View today's plan</button>
        </>
      )}
      {pass && attempt && !independent && <p className="hint">This pass doesn't check off a step in Today's plan because a hint or the solution was used. Try again on another day when help resets.</p>}
      {pass && !attempt && <p className="error-text" role="alert">This pass is not in your saved attempts. Submit again to update your plan.</p>}
      {report.mistakes?.length > 0 && (
        <div className="callout warn">
          {report.mistakes.map((mistake) => (
            <p key={mistake.id}>
              <strong>Known mistake: {mistake.label}.</strong> {mistake.explain}
            </p>
          ))}
        </div>
      )}
      {report.efficiency?.length > 0 && (
        <div className={`callout ${report.efficiencyRequired ? 'warn' : ''}`}>
          <p>
            <strong>{report.efficiencyRequired ? 'Correct rows, but the plan fails this problem:' : 'Correct, but look at the plan:'}</strong>
          </p>
          {report.efficiency.map((note) => (
            <p key={note.id}>{note.text}</p>
          ))}
        </div>
      )}
      {report.complexity && (
        <p className="hint">
          Your complexity: time {report.complexity.time ? 'matches' : 'does not match'}, space {report.complexity.space ? 'matches' : 'does not match'} the expected analysis.
        </p>
      )}
      {report.userTests && (
        <p className="hint">
          Your own tests: {report.userTests.passed} passed{report.userTests.failed.length ? `, ${report.userTests.failed.length} failed (${report.userTests.failed.map((item) => item.name).join(', ')})` : ''}
          {report.userTests.error ? ` · ${report.userTests.error}` : ''}
        </p>
      )}
      <ul className="test-results">
        {report.tests.map((test) =>
          problem.skill === 'sql' ? (
            <SqlTest key={test.name} test={test} expectedColumns={expectedColumns} onPeek={test.hidden && !peek.includes(test.name) ? () => onPeek(test.name) : null} />
          ) : (
            <PyTest key={test.name} test={test} peeked={peek.includes(test.name)} onPeek={() => onPeek(test.name)} />
          ),
        )}
      </ul>
    </section>
  )
}

function Debrief({ problem }) {
  return (
    <section className="debrief" aria-labelledby="debrief-title">
      <p className="eyebrow">AFTER YOUR ATTEMPT</p>
      <h2 id="debrief-title">Reference solution and interview debrief</h2>
      <pre className="code-block">
        <code>{problem.solution}</code>
      </pre>
      <p>{problem.explanation}</p>
      {problem.complexity && (
        <p className="hint">
          Complexity: time {problem.complexity.time}, space {problem.complexity.space}.
        </p>
      )}
      {problem.alternatives.map((alternative) => (
        <details key={alternative.title} className="details-block">
          <summary>Alternative: {alternative.title}</summary>
          <pre className="code-block">
            <code>{alternative.sql || alternative.code}</code>
          </pre>
          <p>{alternative.note}</p>
        </details>
      ))}
      <h3>Mistakes interviewers see on this problem</h3>
      <ul>
        {problem.mistakes.map((mistake) => (
          <li key={mistake.id}>
            <strong>{mistake.label}.</strong> {mistake.explain}
          </li>
        ))}
      </ul>
      <h3>Edge cases</h3>
      <ul>
        {problem.edgeCases.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {problem.performance && (
        <>
          <h3>At scale</h3>
          <p>{problem.performance}</p>
        </>
      )}
      {problem.dialects && Object.keys(problem.dialects).length > 0 && (
        <>
          <h3>Other engines</h3>
          <ul>
            {Object.entries(problem.dialects).map(([engine, note]) => (
              <li key={engine}>
                <strong>{engine === 'mysql' ? 'MySQL' : engine === 'snowflake' ? 'Snowflake' : engine}:</strong> {note}
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>The interviewer now asks</h3>
      <p className="hint">Answer each out loud in under two minutes before moving on. Vague answers get pushed.</p>
      <ol>
        {problem.followUps.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
      <h3>What gets scored</h3>
      <ul>
        {problem.rubric.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  )
}

function Workspace({ problem, state, setState, date, navigate }) {
  const lab = state.lab || emptyLab()
  const kind = problem.skill
  const starter = kind === 'sql' ? `-- ${problem.kind === 'dml' ? 'Write the statements. They run twice, like a retried job.' : 'Write one query.'}\n` : problem.starter
  const [newDay] = useState(() => activeHelp(lab, problem.id, date).stale)
  const [code, setCode] = useState(() => (newDay ? starter : (lab.drafts[problem.id] ?? starter)))
  const [userTests, setUserTests] = useState(() => lab.drafts[`${problem.id}:tests`] ?? '')
  const [complexity, setComplexity] = useState({ time: '', space: '' })
  const [runResult, setRunResult] = useState(null)
  const [report, setReport] = useState(null)
  const [busy, setBusy] = useState('')
  const [peek, setPeek] = useState([])
  const [now, setNow] = useState(Date.now)
  const [submittedElapsed, setSubmittedElapsed] = useState(null)
  const status = useEngine(kind)
  const stats = problemStats(lab, problem.id, date)
  const help = activeHelp(lab, problem.id, date)
  const hints = help.hints
  const revealed = help.revealed
  const opened = lab.opened[problem.id] || null
  const attempted = stats.attempts > 0
  const limit = problem.minutes * 60_000
  const sessionPass = opened && lab.attempts.find((attempt) =>
    attempt.id === problem.id && attempt.d === date && attempt.status === 'pass' && Date.parse(attempt.at) >= opened,
  )
  const finishedElapsed = sessionPass ? (sessionPass.ms ?? Date.parse(sessionPass.at) - opened) : null
  const clockRunning = Boolean(opened && !sessionPass && busy !== 'grade')

  useEffect(() => {
    if (!clockRunning) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [clockRunning])
  useEffect(() => {
    setState((previous) => {
      const current = { ...emptyLab(), ...(previous.lab || {}) }
      const next = startLabDay(current, problem.id, date, starter)
      return next === current ? previous : { ...previous, lab: next }
    })
  }, [problem.id, date, starter, setState])
  useEffect(() => {
    const timer = setTimeout(() => {
      setState((previous) => {
        const current = previous.lab || emptyLab()
        if (current.drafts[problem.id] === code && (current.drafts[`${problem.id}:tests`] ?? '') === userTests) return previous
        const drafts = { ...current.drafts, [problem.id]: code.slice(0, 20_000) }
        if (userTests) drafts[`${problem.id}:tests`] = userTests.slice(0, 20_000)
        return { ...previous, lab: { ...current, drafts } }
      })
    }, 800)
    return () => clearTimeout(timer)
  }, [code, userTests, problem.id, setState])

  const updateLab = (fn) => setState((previous) => ({ ...previous, lab: fn({ ...emptyLab(), ...(previous.lab || {}) }) }))
  const startClock = (at = Date.now()) => {
    if (!opened) {
      setNow(at)
      updateLab((current) => ({ ...current, opened: { ...current.opened, [problem.id]: at } }))
    }
  }
  const edit = (value) => {
    startClock()
    setCode(value)
  }
  const takeHint = () =>
    updateLab((current) => ({
      ...current,
      hints: { ...current.hints, [problem.id]: Math.min(10, (current.hints[problem.id] || 0) + 1) },
      helped: { ...current.helped, [problem.id]: date },
    }))
  const reveal = () => {
    if (!attempted && !window.confirm('Reveal the solution without attempting? This problem will count as assisted today.')) return
    updateLab((current) => ({ ...current, revealed: { ...current.revealed, [problem.id]: true }, helped: { ...current.helped, [problem.id]: date } }))
  }
  const fresh = () => {
    const at = Date.now()
    setNow(at)
    setCode(starter)
    setReport(null)
    setRunResult(null)
    setPeek([])
    updateLab((current) => ({
      ...current,
      drafts: { ...current.drafts, [problem.id]: starter },
      hints: { ...current.hints, [problem.id]: 0 },
      revealed: { ...current.revealed, [problem.id]: false },
      helped: Object.fromEntries(Object.entries(current.helped || {}).filter(([key]) => key !== problem.id)),
      opened: { ...current.opened, [problem.id]: at },
    }))
  }
  const onPeek = (name) => {
    setPeek((list) => [...list, name])
    takeHint()
  }
  async function run() {
    startClock()
    setBusy('run')
    try {
      setRunResult(await callEngine(kind, kind === 'sql' ? { type: 'run', problemId: problem.id, sql: code } : { type: 'run', problemId: problem.id, code }))
    } catch (error) {
      setRunResult({ ok: false, error: { message: error.message } })
    } finally {
      setBusy('')
    }
  }
  async function submit() {
    const submittedAt = Date.now()
    const ms = finishedElapsed ?? Math.max(0, submittedAt - (opened ?? submittedAt))
    startClock(submittedAt)
    setSubmittedElapsed(ms)
    setBusy('grade')
    try {
      const message =
        kind === 'sql'
          ? { type: 'grade', problemId: problem.id, sql: code }
          : { type: 'grade', problemId: problem.id, code, userTests, complexity: complexity.time || complexity.space ? complexity : null }
      const result = await callEngine(kind, message)
      const at = new Date().toISOString()
      setState((previous) => recordAttempt(previous, problem, result, { ms, code }, date, at))
      setReport({ ...result, at })
    } catch (error) {
      setReport({ engineError: error.message, tests: [] })
    } finally {
      setNow(Date.now())
      setBusy('')
    }
  }

  const elapsed = finishedElapsed ?? (busy === 'grade' ? submittedElapsed : null) ?? (opened ? now - opened : 0)
  const lastPass = lab.attempts.filter((attempt) => attempt.id === problem.id && attempt.status === 'pass').at(-1)
  const freshSession = Boolean(opened && lastPass && Date.parse(lastPass.at) < opened)
  const showDebrief = revealed || (stats.passes > 0 && !freshSession)
  return (
    <article className="workspace-lab">
      <button className="text-button back" onClick={() => navigate('practice', kind)}>
        <ArrowLeft size={16} aria-hidden="true" /> All {kind === 'sql' ? 'SQL' : 'Python'} problems
      </button>
      <header className="lab-head">
        <p className="eyebrow">
          {problem.level.toUpperCase()} · {problem.difficulty.toUpperCase()} · {problem.domain.toUpperCase()}
        </p>
        <h1>{problem.title}</h1>
        <div className="tag-row">
          {problem.concepts.map((id) => (
            <span key={id} className="tag">
              {conceptById[id]?.name}
            </span>
          ))}
          <span className="tag">
            <Clock3 size={12} aria-hidden="true" /> {problem.minutes} min target
          </span>
        </div>
        <p className="provenance">Original Stack practice problem. Not presented as a question any company asked.</p>
      </header>
      <div className="lab-grid">
        <section className="lab-brief" aria-label="Problem">
          <p className="lab-context">{problem.context}</p>
          <p className="lab-prompt">
            <strong>Task.</strong> {problem.prompt}
          </p>
          {problem.primer && (
            <details className="details-block">
              <summary>
                <Lightbulb size={14} aria-hidden="true" /> New to this concept? One-minute primer (not a hint)
              </summary>
              <p>{problem.primer}</p>
            </details>
          )}
          {kind === 'sql' ? <SqlBrief problem={problem} peek={peek} /> : <PythonBrief problem={problem} />}
          {problem.constraints?.length > 0 && <p className="hint">Constraints: {problem.constraints.join(' ')}</p>}
        </section>
        <section className="lab-work" aria-label="Your solution">
          <div className="lab-toolbar">
            <span className={`lab-clock ${opened && elapsed > limit ? 'over' : ''}`} role="timer" aria-label="Time spent">
              <Clock3 size={14} aria-hidden="true" /> {opened ? clock(elapsed) : 'starts when you type'} / {problem.minutes}:00
              {sessionPass && ' · finished'}
            </span>
            {stats.solved && (
              <button className="secondary" onClick={fresh} disabled={busy === 'grade'}>
                <RotateCcw size={15} /> Re-solve from blank
              </button>
            )}
          </div>
          {newDay && (
            <p className="callout" role="status">
              Fresh attempt: help you used on an earlier day no longer counts, so the editor and clock start from blank. Pass without hints or the solution to count it as solved and tick your plan.
            </p>
          )}
          {status !== 'ready' && <EngineCard kind={kind} />}
          <Editor value={code} onChange={edit} label={kind === 'sql' ? 'Your SQL' : 'Your Python code'} />
          {kind === 'python' && (
            <>
              <div className="form-grid">
                <label>
                  Time complexity
                  <select value={complexity.time} onChange={(event) => setComplexity({ ...complexity, time: event.target.value })}>
                    <option value="">Choose</option>
                    {COMPLEXITIES.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Space complexity
                  <select value={complexity.space} onChange={(event) => setComplexity({ ...complexity, space: event.target.value })}>
                    <option value="">Choose</option>
                    {COMPLEXITIES.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
              </div>
              <details className="details-block" open={Boolean(userTests)}>
                <summary>My tests (pytest style: def test_...(): assert ...)</summary>
                <Editor value={userTests} onChange={setUserTests} label="Your tests" rows={6} />
              </details>
            </>
          )}
          <div className="button-row">
            <button className="secondary" onClick={run} disabled={Boolean(busy)}>
              <Play size={16} /> {busy === 'run' ? 'Running…' : kind === 'sql' ? 'Run on sample' : 'Run code'}
            </button>
            <button className="primary" onClick={submit} disabled={Boolean(busy) || !code.trim()}>
              <Send size={16} /> {busy === 'grade' ? 'Grading…' : 'Submit for grading'}
            </button>
          </div>
          {runResult && !report && <p className="hint">This run does not update Today's plan. Select Submit for grading to check all tests.</p>}
          {runResult && kind === 'sql' && <SqlRunResult result={runResult} />}
          {runResult && kind === 'python' && (
            <div className={runResult.ok ? '' : 'result-error'}>
              {runResult.stdout && <pre className="stdout">{runResult.stdout}</pre>}
              {runResult.error && (
                <p>
                  {runResult.error.type || 'Error'}: {runResult.error.message}
                  {runResult.error.line ? ` (line ${runResult.error.line})` : ''}
                </p>
              )}
              {runResult.ok && !runResult.stdout && <p className="hint">Code ran without output. Submit to run the tests.</p>}
            </div>
          )}
          {report && <Report problem={problem} report={report} peek={peek} onPeek={onPeek} lab={lab} date={date} navigate={navigate} />}
          <div className="hint-box">
            <p className="eyebrow">HINTS · {hints}/{problem.hints.length} USED</p>
            {problem.hints.slice(0, hints).map((hint, index) => (
              <p key={hint}>
                <strong>Hint {index + 1}.</strong> {hint}
              </p>
            ))}
            {hints < problem.hints.length && (
              <button className="text-button" onClick={takeHint}>
                <Lightbulb size={14} /> Show hint {hints + 1} (this attempt then counts as assisted)
              </button>
            )}
          </div>
          {!showDebrief && (
            <button className="text-button" onClick={reveal}>
              <Eye size={14} /> {attempted ? 'Show the solution and debrief' : 'Reveal the solution without attempting'}
            </button>
          )}
          {showDebrief && <Debrief problem={problem} />}
        </section>
      </div>
    </article>
  )
}
