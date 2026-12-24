import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, CircleDot, Clock3, Cpu, Eye, Lightbulb, Play, RotateCcw, Send, XCircle } from 'lucide-react'
import { sqlProblems, sqlProblemById } from '../data/lab/sqlProblems.mjs'
import { pyProblems, pyProblemById, COMPLEXITIES } from '../data/lab/pyProblems.mjs'
import expectedOutput from '../data/lab/sqlExpected.json'
import { concepts, conceptById } from '../data/lab/concepts.mjs'
import { problemStats, conceptMastery, labMetrics, dueReviews, emptyLab, recordAttempt, independentPass, activeHelp, assistedPrefix, startLabDay, practiceCode, MASTERY_RULES, ATTEMPT_CAP, mistakeNotebook, transferProblem } from '../lab/mastery.mjs'
import { callEngine, warmEngine, engineStatus, onEngineStatus, engineVersion } from '../lab/engines.mjs'
import { Foundation, Notebook, SkillCheck } from './PracticeTools.jsx'
import { diagnostic } from '../lab/coaching.mjs'
import './practice.css'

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
  if (stats.resolved) return { id: 'retained', label: 'Re-solved after a week', tone: 'green' }
  if (stats.timed > 0) return { id: 'timed', label: 'Solved in time', tone: 'green' }
  if (stats.solved) return { id: 'solved', label: 'Solved', tone: 'green' }
  if (stats.passes > 0) return { id: 'assisted', label: 'Solved with help', tone: 'yellow' }
  if (stats.attempts > 0) return { id: 'attempted', label: 'Attempted', tone: 'red' }
  return { id: 'new', label: 'Not started', tone: 'none' }
}

export default function Lab({ state, setState, date, sub, navigate, openSettings }) {
  const problem = sub && (Object.hasOwn(sqlProblemById, sub) ? sqlProblemById[sub] : Object.hasOwn(pyProblemById, sub) ? pyProblemById[sub] : null)
  if (problem) return <Workspace key={`${problem.id}:${date}`} problem={problem} state={state} setState={setState} date={date} navigate={navigate} />
  const skill = sub === 'python' ? 'python' : 'sql'
  const back = <button className="text-button back" onClick={() => navigate('practice')}><ArrowLeft size={16} /> Practice library</button>
  if (sub === 'foundation') return <>{back}<Foundation navigate={navigate} /></>
  if (sub === 'check') return <>{back}<SkillCheck state={state} date={date} navigate={navigate} openSettings={openSettings} /></>
  if (sub === 'mistakes') return <>{back}<Notebook lab={state.lab} entries={mistakeNotebook(state.lab, date)} date={date} navigate={navigate} /></>
  return <LabHome key={skill} skill={skill} state={state} date={date} navigate={navigate} />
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
        <small role="status">
          {status === 'ready'
            ? `Ready${engineVersion(kind) ? ` · ${kind === 'sql' ? 'PostgreSQL' : 'Python'} ${engineVersion(kind)}` : ''}. Runs locally. Signed-in drafts sync with your account.`
            : status === 'loading'
              ? `Downloading (${info.size}, once). It is kept for offline use.`
              : `Loads on first run (${info.size}). Cached for offline practice.`}
        </small>
        {status === 'idle' && error && <small className="error-text" role="alert">{error}</small>}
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
  const [query, setQuery] = useState('')
  const [tier, setTier] = useState('all')
  const [difficulty, setDifficulty] = useState('')
  const [concept, setConcept] = useState('')
  const [filter, setFilter] = useState('all')
  const [limit, setLimit] = useState(10)
  const errors = useMemo(() => mistakeNotebook(lab, date).filter((entry) => !entry.resolved), [lab, date])
  const { next, transfer } = diagnostic(state, skill, date)
  const recommended = errors.find((entry) => entry.problem.skill === skill)?.problem || next?.problem || transfer
  const filtered = list.filter((problem) => {
    if (tier !== 'all' && tier !== problem.level) return false
    if (difficulty && problem.difficulty !== difficulty) return false
    if (concept && !problem.concepts.includes(concept)) return false
    if (filter !== 'all') {
      const stats = problemStats(lab, problem.id, date)
      if (filter === 'new' && stats.attempts) return false
      if (filter === 'retry' && (!stats.attempts || stats.solved)) return false
      if (filter === 'solved' && !stats.solved) return false
    }
    const terms = [problem.title, problem.domain, ...problem.concepts.map((id) => conceptById[id].name)].join(' ').toLowerCase()
    return query.trim().toLowerCase().split(/\s+/).every((word) => terms.includes(word))
  })
  const metrics = useMemo(() => labMetrics(lab, date), [lab, date])
  const skillMetrics = metrics[skill]
  const due = useMemo(() => dueReviews(lab, date, skill), [lab, date, skill])
  const conceptStates = useMemo(() => concepts.filter((item) => item.skill === skill).map((item) => conceptMastery(lab, item.id, date)), [lab, date, skill])
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Practice library · Real engines</p>
          <h1>
            Practice<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Try the sample, then submit against hidden cases. Use hints to learn and come back for a clean solve.</p>
        </div>
      </div>
      <div className="button-row practice-tools">
        <button className="secondary" onClick={() => navigate('practice', 'check')}>Skill check</button>
        <button className="secondary" onClick={() => navigate('practice', 'mistakes')}>Mistake notebook {errors.length > 0 && `· ${errors.length}`}</button>
        <button className="text-button" onClick={() => navigate('practice', 'foundation')}>Guided start</button>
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
      {recommended && <button className="recommended-task" onClick={() => navigate('practice', recommended.id)}>
        <span><small>{problemStats(lab, recommended.id, date).attempts ? 'Revisit a gap' : next ? 'Suggested skill check' : 'Try a new variation'} · {recommended.minutes} min</small>
          <strong>{recommended.title}</strong></span>
        <Play size={20} aria-hidden="true" />
      </button>}
      <div className="library-filters">
        <input type="search" aria-label="Find a problem" placeholder="Search topic or problem" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select aria-label="Problem level" value={tier} onChange={(event) => setTier(event.target.value)}>
          <option value="all">All levels</option>
          {LEVELS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select aria-label="Attempt status" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="all">All attempts</option><option value="new">Unseen</option><option value="retry">Try again</option><option value="solved">Independent</option>
        </select>
        <select aria-label="Problem difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
          <option value="">All difficulties</option>
          {['Easy', 'Medium', 'Hard'].map((label) => <option key={label}>{label}</option>)}
        </select>
        <select aria-label="Problem concept" value={concept} onChange={(event) => setConcept(event.target.value)}>
          <option value="">All concepts</option>
          {conceptStates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </div>
      <p className="hint" role="status">{filtered.length} of {list.length} problems · {skillMetrics.independent} solved independently</p>
      {!filtered.length && <button className="secondary" onClick={() => { setQuery(''); setTier('all'); setFilter('all'); setDifficulty(''); setConcept('') }}>No matches · Reset filters</button>}
      <details className="details-block">
        <summary>Practice evidence and offline engine</summary>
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
      </details>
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
        const items = filtered.filter((problem) => problem.level === level)
        if (!items.length) return null
        return (
          <section key={level} aria-label={`${label} problems`}>
            <p className="eyebrow lab-level">{label.toUpperCase()}</p>
            <ol className="item-list">
              {items.slice(0, limit).map((problem) => {
                const status = statusOf(lab, problem, date)
                return (
                  <li key={problem.id} className={`item ${['solved', 'timed', 'retained'].includes(status.id) ? 'is-done' : ''}`}>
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
            {items.length > limit && <button className="text-button" onClick={() => setLimit(limit + 10)}>Show more {label.toLowerCase()} problems ({items.length - limit} more)</button>}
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

function CodeSample({ text }) {
  const terms = text.split(/(--[^\n]*|#[^\n]*|'(?:''|[^'\n])*'|"[^"\n]*"|(?:\b(?:select|from|where|order|group|by|join|left|right|full|inner|outer|case|when|then|else|end|with|as|distinct|union|over|partition|having|limit|on|and|or|not|null|is|merge|into|insert|update|values|delete|return|yield|def|for|in|if|elif|class|import|raise|try|except|while|break|continue|none|true|false|lambda|async|await)\b))/gi)
  return (
    <pre className="code-block" tabIndex={0}>
      <code>{terms.map((term, index) => {
        if (index % 2 === 0) return term
        const token = /^(#|--)/.test(term) ? 'comment' : /^['"]/.test(term) ? 'string' : 'keyword'
        return <span className={`syntax-${token}`} key={index}>{term}</span>
      })}</code>
    </pre>
  )
}

function Editor({ value, onChange, label, busy, rows = 14 }) {
  const ref = useRef(null)
  const [preview, setPreview] = useState(false)
  const indent = () => {
    const { selectionStart, selectionEnd } = ref.current
    const next = `${value.slice(0, selectionStart)}    ${value.slice(selectionEnd)}`
    onChange(next)
    ref.current.focus()
    requestAnimationFrame(() => ref.current?.setSelectionRange(selectionStart + 4, selectionStart + 4))
  }
  return (
    <div className="code-surface">
      <div className="editor-caption">
        <span>{label}</span>
        <button className="text-button" aria-pressed={preview} onClick={() => setPreview(!preview)}>Highlight</button>
        <button className="text-button" onClick={indent} disabled={busy || value.length > 19996}>Indent +4</button>
      </div>
      <textarea ref={ref} className="code-input lab-editor" aria-label={label} rows={rows} maxLength={20000} readOnly={busy} spellCheck={false} autoCapitalize="off" autoCorrect="off" value={value} onChange={(event) => onChange(event.target.value)} />
      {preview && <CodeSample text={value} />}
    </div>
  )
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
        {test.ranTwice && <small>ran twice{!test.passed && (test.firstFailed ? ' · first load failed' : ' · retry failed')}</small>}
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
  const related = transferProblem(lab, problem, date, !pass)
  const expectedColumns = problem.skill === 'sql' ? expectedOutput[problem.id].columns.map((column) => column.name) : []
  return (
    <section className={`report ${pass ? 'pass' : 'fail'}`} aria-live="polite">
      <h3>
        {pass ? <CheckCircle2 size={18} aria-hidden="true" /> : <CircleDot size={18} aria-hidden="true" />}
        {pass ? (attempt ? (independent ? 'Passed without help' : 'Passed with help') : 'Result not saved') : `${report.passed} of ${report.total} tests passed`}
      </h3>
      {pass && independent && (
        <>
          <p className="hint">Your unassisted pass counts toward Today's plan.{stats.due && ` Re-solve from a blank editor on ${fmtDate(stats.due)}.`}</p>
          <button className="text-button" onClick={() => navigate('home')}>View today's plan</button>
        </>
      )}
      {pass && attempt && !independent && <p className="hint">This pass doesn't check off a step in Today's plan because a hint or the solution was used. Try again on another day when help resets.</p>}
      {pass && !attempt && <p className="error-text" role="alert">This pass is not in your saved attempts. Submit again to update your plan.</p>}
      {attempt?.confidence && <p className="hint">Prediction: {attempt.confidence}. {independent ? 'Which assumption did your tests confirm?' : 'What would you test before submitting again?'}</p>}
      {!pass && !report.mistakes?.length && (
        <p className="callout">Start with one failing case. {report.tests.some((item) => item.reason === 'order') ? 'Compare the sort keys and decide how to break ties.' : `Check the expected shape, then trace this edge case: ${problem.edgeCases[0]}`}</p>
      )}
      {report.mistakes?.length > 0 && (
        <div className="callout warn">
          <small>Your results match this pattern. Check the cause against your code.</small>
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
      <div className="button-row">
        {!pass && <button className="text-button" onClick={() => navigate('practice', 'mistakes')}>Open mistake notebook</button>}
        {related && <button className="text-button" onClick={() => navigate('practice', related.id)}>Try a variation: {related.title}</button>}
        <button className="text-button" onClick={() => navigate('practice', 'check')}>Review skill check</button>
      </div>
    </section>
  )
}

function Debrief({ problem }) {
  return (
    <section className="debrief" aria-labelledby="debrief-title">
      <p className="eyebrow">AFTER YOUR ATTEMPT</p>
      <h2 id="debrief-title">Reference solution and interview debrief</h2>
      <CodeSample text={problem.solution} />
      <p>{problem.explanation}</p>
      {problem.complexity && (
        <p className="hint">
          Complexity: time {problem.complexity.time}, space {problem.complexity.space}.
        </p>
      )}
      {problem.alternatives.map((alternative) => (
        <details key={alternative.title} className="details-block">
          <summary>Alternative: {alternative.title}</summary>
          <CodeSample text={alternative.sql || alternative.code} />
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
  const code = practiceCode(lab, problem.id, date, starter)
  const userTests = lab.drafts[`${problem.id}:tests`] ?? ''
  const prefix = assistedPrefix(problem.id)
  const priorDrafts = Object.keys(lab.drafts).filter((key) => key.startsWith(prefix)).sort().reverse()
  const [previewDraft, setPreviewDraft] = useState(null)
  const [confidence, setConfidence] = useState('')
  const [layout, setLayout] = useState('balanced')
  const [dataOpen, setDataOpen] = useState(() => matchMedia('(min-width: 961px)').matches)
  const question = useRef(null)
  const sample = useRef(null)
  const editor = useRef(null)
  const results = useRef(null)
  const jump = (ref) => {
    if (ref === sample) setDataOpen(true)
    const node = ref === editor ? editor.current.querySelector('.lab-editor') : ref.current
    node.focus({ preventScroll: true })
    node.scrollIntoView({ block: ref === editor ? 'center' : 'start' })
  }
  useEffect(() => {
    const fitEditor = () => {
      const active = document.activeElement
      if (active?.matches('.lab-editor') && editor.current?.contains(active))
        active.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
    window.visualViewport?.addEventListener('resize', fitEditor)
    return () => window.visualViewport?.removeEventListener('resize', fitEditor)
  }, [])
  const [complexity, setComplexity] = useState({ time: '', space: '' })
  const [runResult, setRunResult] = useState(null)
  const [report, setReport] = useState(null)
  const [busy, setBusy] = useState('')
  const [peek, setPeek] = useState([])
  const [now, setNow] = useState(Date.now)
  const [submittedElapsed, setSubmittedElapsed] = useState(null)
  const full = lab.attempts.length >= ATTEMPT_CAP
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
    if (!report && !runResult) return
    const frame = requestAnimationFrame(() => {
      if (results.current && !document.querySelector('dialog[open]')) jump(results)
    })
    return () => cancelAnimationFrame(frame)
  }, [report, runResult])

  const updateLab = (fn) => setState((previous) => ({ ...previous, lab: fn({ ...emptyLab(), ...(previous.lab || {}) }) }))
  const startClock = (at = Date.now()) => {
    if (!opened) {
      setNow(at)
      updateLab((current) => ({ ...current, opened: { ...current.opened, [problem.id]: at } }))
    }
  }
  const edit = (value, id = problem.id) => {
    const time = Date.now()
    setNow(time)
    setReport(null)
    setRunResult(null)
    updateLab((current) => ({
      ...current,
      drafts: { ...current.drafts, [id]: value },
      draftTimes: { ...current.draftTimes, [id]: time },
      opened: current.opened[problem.id] ? current.opened : { ...current.opened, [problem.id]: time },
    }))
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
    setReport(null)
    setRunResult(null)
    setPeek([])
    updateLab((current) => ({
      ...current,
      drafts: { ...current.drafts, [problem.id]: starter },
      draftTimes: { ...current.draftTimes, [problem.id]: at },
      opened: { ...current.opened, [problem.id]: at },
    }))
  }
  const onPeek = (name) => {
    setPeek((list) => [...list, name])
    takeHint()
    if (kind === 'sql') jump(sample)
  }
  async function run() {
    startClock()
    setReport(null)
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
    setRunResult(null)
    setBusy('grade')
    try {
      const message =
        kind === 'sql'
          ? { type: 'grade', problemId: problem.id, sql: code }
          : { type: 'grade', problemId: problem.id, code, userTests, complexity: complexity.time || complexity.space ? complexity : null }
      const result = await callEngine(kind, message)
      const at = new Date().toISOString()
      setState((previous) => recordAttempt(previous, problem, result, { ms, code, confidence }, date, at))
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
  const freshSession = Boolean(lastPass && (lastPass.d < date || (opened && Date.parse(lastPass.at) < opened)))
  const showDebrief = revealed || (stats.passes > 0 && !freshSession)
  return (
    <article className={`workspace-lab layout-${layout}`} onKeyDown={(event) => {
      if (event.key !== 'Enter' || (!event.ctrlKey && !event.metaKey) || busy || !code.trim() || event.target.tagName !== 'TEXTAREA') return
      event.preventDefault()
      if (event.shiftKey && full) return
      if (event.shiftKey) submit()
      else run()
    }}>
      <button className="text-button back" onClick={() => navigate('practice', kind)}>
        <ArrowLeft size={16} aria-hidden="true" /> All {kind === 'sql' ? 'SQL' : 'Python'} problems
      </button>
      {state.sim.draft && <button className="secondary" onClick={() => navigate('interview', 'simulator')}>Return to mock panel</button>}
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
        <p className="provenance">Original practice · Local {kind === 'sql' ? 'PostgreSQL' : 'Python'} execution</p>
      </header>
      <div className="lab-jump" role="group" aria-label="Workspace shortcuts">
        {[['Question', question], ['Data', sample], ['Code', editor], ['Results', results]].map(([label, ref]) => (
          <button key={label} onClick={() => jump(ref)}>{label}</button>
        ))}
        <select aria-label="Workspace layout" value={layout} onChange={(event) => setLayout(event.target.value)}>
          <option value="balanced">Side by side</option>
          <option value="wide">Wide editor</option>
          <option value="stacked">Stacked</option>
        </select>
      </div>
      <div className="lab-grid">
        <section className="lab-brief" ref={question} tabIndex={-1} aria-label="Problem">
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
          <details className="sample-panel" ref={sample} open={dataOpen} onToggle={(event) => setDataOpen(event.currentTarget.open)} tabIndex={-1}>
            <summary>{kind === 'sql' ? 'Tables and expected output' : 'Signature and visible tests'}</summary>
            {kind === 'sql' ? <SqlBrief problem={problem} peek={peek} /> : <PythonBrief problem={problem} />}
          </details>
          {problem.constraints?.length > 0 && <p className="hint">Constraints: {problem.constraints.join(' ')}</p>}
        </section>
        <section className="lab-work" ref={editor} tabIndex={-1} aria-label="Your solution">
          <div className="lab-toolbar">
            <span className={`lab-clock ${opened && elapsed > limit ? 'over' : ''}`} role="timer" aria-label="Time spent">
              <Clock3 size={14} aria-hidden="true" /> {opened ? clock(elapsed) : 'starts when you type'} / {problem.minutes}:00
              {sessionPass && ' · finished'}
            </span>
            {stats.solved && (
              <button className="secondary" onClick={fresh} disabled={Boolean(busy)}>
                <RotateCcw size={15} /> Re-solve from blank
              </button>
            )}
          </div>
          {newDay && (
            <p className="callout" role="status">
              Fresh attempt: help you used on an earlier day no longer counts, so the editor and clock start from blank. Pass without hints or the solution to count it as solved and tick your plan.
            </p>
          )}
          <EngineCard kind={kind} />
          {code === starter && lastPass?.d < date && !newDay && <p className="hint">Fresh re-solve. Your earlier pass is saved; write a new solution from memory.</p>}
          {priorDrafts.length > 0 && (
            <details className="details-block">
              <summary>Earlier assisted drafts</summary>
              <p className="hint">Your editor will not change. Viewing earlier code uses a hint and makes today's attempt assisted.</p>
              {priorDrafts.map((key) => (
                <button key={key} className="text-button" onClick={() => {
                  if (!hints) takeHint()
                  setPreviewDraft(key)
                }}>View draft: {key.slice(prefix.length)}</button>
              ))}
              {previewDraft && hints > 0 && <pre className="code-block">{lab.drafts[previewDraft]}</pre>}
            </details>
          )}
          <Editor value={code} onChange={edit} busy={Boolean(busy)} label={kind === 'sql' ? 'Your SQL' : 'Your Python code'} />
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
                <Editor value={userTests} onChange={(value) => edit(value, `${problem.id}:tests`)} busy={Boolean(busy)} label="Your tests" rows={6} />
              </details>
            </>
          )}
          <div className="grade-controls">
            <button className="secondary" onClick={run} disabled={Boolean(busy)}>
              <Play size={16} /> {busy === 'run' ? 'Running…' : kind === 'sql' ? 'Run on sample' : 'Run code'}
            </button>
            <button className="primary" onClick={submit} disabled={Boolean(busy) || full || !code.trim()}>
              <Send size={16} /> {busy === 'grade' ? 'Grading…' : 'Submit for grading'}
            </button>
          </div>
          {full && <p role="alert">Your {ATTEMPT_CAP} attempts are saved. You can still run samples. Export a backup before starting a new workspace to record more submissions.</p>}
          <div className="prediction">
            <select value={confidence} onChange={(event) => setConfidence(event.target.value)} aria-label="Confidence before submitting">
              <option value="">Predict a pass? (optional)</option>
              <option value="unsure">Unsure</option>
              <option value="likely">Likely</option>
              <option value="certain">Certain</option>
            </select>
            <small>Ctrl / Cmd + Enter runs · Add Shift to grade</small>
          </div>
          <div className="lab-results" ref={results} tabIndex={-1} role="region" aria-label="Results">
          {!runResult && !report && <p className="hint" role="status">{busy ? 'Working locally…' : 'Run the sample to inspect output. Submit to check hidden cases.'}</p>}
          {runResult && !report && <p className="hint">This run does not update Today's plan. Select Submit for grading to check all tests.</p>}
          {runResult && kind === 'sql' && <SqlRunResult result={runResult} />}
          {runResult && kind === 'python' && (
            <div className={runResult.ok ? '' : 'result-error'} role={runResult.ok ? 'status' : 'alert'}>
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
          </div>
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
