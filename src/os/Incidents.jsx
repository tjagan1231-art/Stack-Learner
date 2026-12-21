import { useState } from 'react'
import { ArrowLeft, CheckCircle2, Search, Siren, XCircle } from 'lucide-react'
import { incidents, incidentById } from '../data/incidents.mjs'

const MIN_NOTE = 15

function Clue({ clue }) {
  if (clue.kind === 'table')
    return (
      <div className="data-table-wrap">
        <table className="data-table">
          <caption>{clue.title}</caption>
          <thead>
            <tr>
              {clue.columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {clue.rows.map((row, index) => (
              <tr key={index}>
                {row.map((value, cell) => (
                  <td key={cell}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  return (
    <figure className="clue-log">
      <figcaption>{clue.title}</figcaption>
      <pre>{clue.body}</pre>
    </figure>
  )
}

export default function Incidents({ state, setState, date }) {
  const [openId, setOpenId] = useState(null)
  const progress = state.incidents || {}
  const item = openId && incidentById[openId]
  if (item) return <Investigation key={item.id} item={item} entry={progress[item.id]} setState={setState} date={date} onBack={() => setOpenId(null)} />
  return (
    <>
      <p className="hint">You are on call. Each incident gives you a page, the architecture and then evidence one clue at a time. Write your hypothesis before each clue, commit to a root cause, then propose the fix. The answer appears only after that.</p>
      <ol className="item-list">
        {incidents.map((incident) => {
          const entry = progress[incident.id]
          const correct = entry?.firstChoice && incident.options.find((option) => option.id === entry.firstChoice)?.correct
          const status = entry?.completed ? (correct ? 'Root cause on first call' : 'Closed after a wrong call') : entry ? `In progress · ${entry.opened}/${incident.clues.length} clues` : 'Not started'
          return (
            <li key={incident.id} className={`item ${entry?.completed ? 'is-done' : ''}`}>
              <button className="item-head" onClick={() => setOpenId(incident.id)}>
                <span className={`dot dot-${entry?.completed ? (correct ? 'green' : 'yellow') : entry ? 'red' : 'none'}`} aria-hidden="true" />
                <span className="item-title">
                  <strong>{incident.title}</strong>
                  <small>
                    {incident.stack.join(' · ')} · {incident.difficulty} · {incident.minutes} min
                  </small>
                </span>
                <span className="state-badge">{status}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </>
  )
}

function Investigation({ item, entry: saved, setState, date, onBack }) {
  const entry = saved || { notes: [''], opened: 0, choice: null, firstChoice: null, fix: '', completed: null }
  const [draft, setDraft] = useState(entry.notes[entry.opened] || '')
  const [fix, setFix] = useState(entry.fix || '')
  const save = (patch) => setState((previous) => ({ ...previous, incidents: { ...(previous.incidents || {}), [item.id]: { ...entry, ...patch } } }))
  const allClues = entry.opened >= item.clues.length
  const readyToCall = entry.opened >= 1
  const choice = item.options.find((option) => option.id === entry.choice)
  const solved = choice?.correct
  const revealNext = () => {
    const notes = [...entry.notes]
    notes[entry.opened] = draft.trim()
    save({ notes, opened: entry.opened + 1 })
    setDraft('')
  }
  return (
    <article className="incident">
      <button className="text-button back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> All incidents
      </button>
      <p className="eyebrow">
        <Siren size={13} aria-hidden="true" /> {item.stack.join(' · ')} · {item.difficulty}
      </p>
      <h2>{item.title}</h2>
      <p className="provenance">{item.provenance}</p>
      <div className="callout warn">
        <p>
          <strong>Page.</strong> {item.page}
        </p>
        <p>
          <strong>Impact.</strong> {item.impact}
        </p>
      </div>
      <p>
        <strong>Architecture.</strong> {item.architecture}
      </p>
      <ol className="investigation">
        {item.clues.slice(0, entry.opened).map((clue, index) => (
          <li key={clue.title}>
            <p className="note-label">{index === 0 ? 'Your first hypothesis' : 'What you concluded'}</p>
            <blockquote>{entry.notes[index]}</blockquote>
            <Clue clue={clue} />
          </li>
        ))}
      </ol>
      {!entry.completed && !allClues && (
        <label className="field-label">
          {entry.opened === 0 ? 'Before any evidence: what is your first hypothesis and what would you check first?' : 'What does this evidence tell you? What do you check next?'}
          <textarea rows={3} value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button className="secondary" disabled={draft.trim().length < MIN_NOTE} onClick={revealNext}>
            <Search size={15} /> {entry.opened === 0 ? 'Write it down, then see the first clue' : `Next clue (${entry.opened + 1} of ${item.clues.length})`}
          </button>
        </label>
      )}
      {!entry.completed && readyToCall && (
        <fieldset className="root-cause">
          <legend>Call the root cause{allClues ? '' : ' (or open more clues first)'}</legend>
          {item.options.map((option) => {
            const picked = entry.choice === option.id
            return (
              <label key={option.id} className={`option ${picked ? (option.correct ? 'right' : 'wrong') : ''}`}>
                <input
                  type="radio"
                  name={`cause-${item.id}`}
                  checked={picked}
                  disabled={solved}
                  onChange={() => save({ choice: option.id, firstChoice: entry.firstChoice || option.id })}
                />
                <span>{option.text}</span>
                {picked && !option.correct && <small>Not it: {option.why}</small>}
              </label>
            )
          })}
          {entry.firstChoice && <p className="hint">Your first call is recorded. Wrong calls are fine here; they are what interviews and on-call rotations punish.</p>}
        </fieldset>
      )}
      {!entry.completed && solved && (
        <label className="field-label">
          Your fix now and your prevention for later
          <textarea rows={4} value={fix} onChange={(event) => setFix(event.target.value)} />
          <button className="primary" disabled={fix.trim().length < 20} onClick={() => save({ fix: fix.trim(), completed: date })}>
            Close the incident and compare
          </button>
        </label>
      )}
      {entry.completed && (
        <section className="debrief">
          <h3>
            {item.options.find((option) => option.id === entry.firstChoice)?.correct ? <CheckCircle2 size={18} aria-hidden="true" /> : <XCircle size={18} aria-hidden="true" />} Root cause
          </h3>
          <p>{item.rootCause}</p>
          <h3>Your fix</h3>
          <blockquote>{entry.fix}</blockquote>
          <h3>Reference fix</h3>
          <p>{item.fix}</p>
          <h3>Prevention</h3>
          <ul>
            {item.prevention.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <h3>How to tell it in an interview</h3>
          <p>{item.interviewAnswer}</p>
          <h3>Follow-ups to answer out loud</h3>
          <ol>
            {item.followUps.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </section>
      )}
    </article>
  )
}
