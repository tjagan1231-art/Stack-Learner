import { useState } from 'react'
import { ArrowRight, CheckCircle2, CircleDashed, CornerDownRight } from 'lucide-react'
import { diagnostic, coachingCue } from '../lab/coaching.mjs'
import { transferProblem } from '../lab/mastery.mjs'
import { LEVELS } from './engine.mjs'

export function SkillCheck({ state, date, navigate, openSettings }) {
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Practice · {LEVELS.find((item) => item.id === state.settings.level).label}</p>
          <h1>Skill check</h1>
          <p className="page-subtitle">Pick a track and submit a solution without hints. Prior independent passes already count. These are small samples, not a rating of your whole skill set.</p>
          <button className="text-button" onClick={openSettings}>Change starting level</button>
        </div>
      </div>
      <div className="two-col">
        {['sql', 'python'].map((skill) => {
          const { steps, next, transfer, bridge } = diagnostic(state, skill, date)
          return (
            <section key={skill} className="panel skill-check">
              <p className="eyebrow">{steps.filter((item) => item.solved).length} of {steps.length} independent</p>
              <h2>{skill === 'sql' ? 'SQL' : 'Python'}</h2>
              {steps.map(({ problem, attempts, solved, passes }) => (
                <button key={problem.id} className="diagnostic-step" onClick={() => navigate('practice', problem.id)}>
                  {solved ? <CheckCircle2 size={20} /> : <CircleDashed size={20} />}
                  <span>
                    <strong>{problem.title}</strong>
                    <small>{solved ? 'Independent pass' : passes ? 'Passed with help' : attempts ? 'Attempted' : 'Not attempted'} · {problem.minutes} min</small>
                  </span>
                  <ArrowRight size={16} />
                </button>
              ))}
              {next ? (
                <>
                  <p>{next.attempts ? `No independent pass yet. Revisit ${coachingCue(next.problem).concepts}.` : `Test ${coachingCue(next.problem).concepts} against hidden cases.`}</p>
                  <button className="primary" onClick={() => navigate('practice', next.id)}>{next.attempts ? 'Retry' : 'Start'} {skill === 'sql' ? 'SQL' : 'Python'} check <ArrowRight size={16} /></button>
                  {bridge && <button className="text-button" onClick={() => navigate('practice', bridge.id)}>Related practice: {bridge.title}</button>}
                </>
              ) : (
                <>
                  <p>Both problems solved independently. Now test transfer on a different dataset or defend a trade-off.</p>
                  <button className="primary" onClick={() => transfer ? navigate('practice', transfer.id) : navigate('interview', 'simulator')}>
                    {transfer ? transfer.title : 'Take a mock panel'} <ArrowRight size={16} />
                  </button>
                </>
              )}
            </section>
          )
        })}
      </div>
      <button className="text-button" onClick={() => navigate('practice', 'foundation')}>Prefer a guided introduction?</button>
    </>
  )
}

const basics = [
  ['Data and tables', 'Data is a record of something that happened. One row here is a payment. Each column tells us one thing about it. A database stores related tables and lets you ask questions across them.'],
  ['Files and programs', 'A folder groups files, such as a list of payments in payments.csv. A program is a set of instructions. Python can read the file, validate each row and flag missing amounts.'],
  ['A server and an API', 'A server is a program or machine that answers requests. A shop might ask a payments API for a page of transactions. An API is the agreement about what you can ask and what comes back.'],
  ['Cloud and pipelines', 'Cloud providers rent storage and computing on demand. A pipeline moves data through steps: fetch a page, check types, store rows, then build a report. A data engineer makes sure a retry cannot count a payment twice.'],
  ['Think like an engineer', 'Write the rule in words before writing code: for each payment, keep it only if it meets the threshold. Check the smallest input that could reveal a mistake: a payment exactly at the boundary.'],
  ['Variables and conditions', 'A variable gives a value a name: amount = 50. The comparison amount >= 50 is True in Python. A loop repeats the same decision for each payment. A function packages that rule so another pipeline can use it.'],
  ['Networking and HTTP', 'A client looks up the server address, connects and sends an HTTP request such as GET /payments. Check the status before parsing JSON. A 429 means slow down. A timeout does not tell you whether a write succeeded.'],
  ['Summaries and outliers', 'For 25, 50, 70 and 100, the mean is 245 / 4 = 61.25. The median is (50 + 70) / 2 = 60. Replacing 100 with 1,000 moves the mean sharply but leaves the median at 60. Which would you use for a typical payment?'],
  ['Databases and isolation', 'A transaction groups changes so that a failed transfer does not debit one side alone. PostgreSQL Read Committed can see a new committed state on the next statement. Repeatable Read uses one transaction snapshot for ordinary reads. Retry a serialization failure as a whole transaction.'],
]

const payments = [25, 50, 70, 100]
export function Foundation({ navigate }) {
  const [limit, setLimit] = useState(50)
  const [guess, setGuess] = useState(null)
  const [operator, setOperator] = useState('')
  const matched = payments.filter((value) => value >= limit)
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Foundation · Worked example</p>
          <h1>From payments to a report</h1>
          <p className="page-subtitle">A shop needs a list of larger payments. Your first job is deciding which rows belong. No installation needed.</p>
        </div>
      </div>
      <div className="two-col">
        <section className="panel">
          <h2>Read the table</h2>
          <p>SQL is a language for asking a database a question. SELECT picks the columns, FROM names the table and WHERE decides which rows to keep.</p>
          <table className="data-table">
            <caption>payments · amounts in whole units</caption>
            <thead><tr><th>id</th><th>amount</th><th>Result</th></tr></thead>
            <tbody>{payments.map((value, i) => <tr key={value}><td>{i + 1}</td><td>{value}</td><td>{guess === null ? 'Predict' : value >= limit ? 'Keep' : 'Skip'}</td></tr>)}</tbody>
          </table>
          <pre className="code-block">{`SELECT id, amount\nFROM payments\nWHERE amount >= ${limit};`}</pre>
          <p>The symbol <code>&gt;=</code> means at least. For example, when the minimum is 30, the payment of 25 is excluded.</p>
          <label className="field-label">Minimum amount
            <select value={limit} onChange={(event) => { setLimit(Number(event.target.value)); setGuess(null) }}>
              {[25, 50, 70, 100, 101].map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <fieldset>
            <legend>Predict: how many rows remain?</legend>
            <div className="segments">{[0, 1, 2, 3, 4].map((value) => <button key={value} aria-pressed={guess === value} className={guess === value ? 'selected' : ''} onClick={() => setGuess(value)}>{value}</button>)}</div>
          </fieldset>
          {guess !== null && <p className="callout" role="status">{guess === matched.length ? 'Exactly.' : 'Compare the boundary row.'} {matched.length} of 4 rows qualify. An amount equal to {limit} would count. Now change the minimum and try again.</p>}
          {guess === matched.length && <fieldset>
            <legend>Now change the rule: keep only payments strictly below 70. Fill in the missing operator.</legend>
            <pre className="code-block">WHERE amount ___ 70</pre>
            <div className="segments">
              {['<=', '<', '>'].map((symbol) => <button key={symbol} className={operator === symbol ? 'selected' : ''} aria-pressed={operator === symbol} onClick={() => setOperator(symbol)}>{symbol}</button>)}
            </div>
            {operator && <p role="status">{operator === '<' ? 'Correct. Only 25 and 50 remain.' : operator === '<=' ? 'This also includes 70. Which operator excludes the boundary?' : 'That keeps larger payments. Compare 25 with 70 again.'}</p>}
          </fieldset>}
          <button className="primary" onClick={() => navigate('practice', 'sql-f01')}>Try real SQL <ArrowRight size={16} /></button>
        </section>
        <section>
          <h2>How the pieces fit</h2>
          {basics.map(([title, text]) => <details key={title} className="details-block"><summary>{title}</summary><p>{text}</p></details>)}
          <button className="text-button" onClick={() => navigate('learn', 'py-01')}>Start learning Python</button>
        </section>
      </div>
    </>
  )
}

export function Notebook({ entries, lab, date, navigate }) {
  const [filter, setFilter] = useState('open')
  const list = entries.filter((item) => filter === 'all' || (filter === 'open' ? !item.resolved : item.resolved))
  return (
    <section aria-labelledby="mistake-title">
      <p className="eyebrow">Personal practice</p>
      <h1 id="mistake-title">Mistake notebook</h1>
      <p>A matching output suggests a cause, not a certainty. Reproduce the failure, change one assumption and pass without help to resolve it.</p>
      <div className="segments notebook-toggle">
        {[['open', 'To retry'], ['fixed', 'Resolved'], ['all', 'All']].map(([value, label]) => (
          <button key={value} aria-pressed={filter === value} className={value === filter ? 'selected' : ''} onClick={() => setFilter(value)}>{label}</button>
        ))}
      </div>
      {!list.length && <div className="panel">
        <h2>{filter === 'fixed' ? 'No resolved issues yet' : 'Nothing waiting here'}</h2>
        <p>Graded attempts capture test failures here automatically. Running the sample is just for exploring.</p>
        <button className="secondary" onClick={() => navigate('practice', 'check')}>Choose a challenge</button>
      </div>}
      {list.map((entry) => {
        const { problem, kind, due, history, count, last, resolved } = entry
        const cue = coachingCue(problem, entry)
        const related = transferProblem(lab, problem, date, !resolved)
        return (
          <article className="panel notebook-entry" key={`${problem.id}:${kind}`}>
            <p className="eyebrow">{problem.skill} · Seen {count} {count > 1 ? 'times' : 'time'} · Last {last}</p>
            <h2>{entry.label}</h2>
            <small>{problem.title} · {cue.concepts}</small>
            <p>{entry.reason}</p>
            <p className="callout"><b>{cue.prompt}</b> {cue.prevent}</p>
            <p>{history.length > 0 && <>Independent corrections: {history.join(', ')}. </>}{resolved ? 'Next review' : 'Retry'}{due <= date ? ' due' : ''}: {due}</p>
            <div className="button-row">
              <button className="secondary" onClick={() => navigate('practice', problem.id)}>{resolved ? 'Revisit' : 'Retry problem'} <ArrowRight size={16} /></button>
              {related && <button className="text-button" onClick={() => navigate('practice', related.id)}><CornerDownRight size={16} /> Try a variation: {related.title}</button>}
            </div>
          </article>
        )
      })}
    </section>
  )
}
