import { useState } from 'react'
import { ArrowLeft, CheckCircle2, Search, Siren } from 'lucide-react'
import { incidents, incidentById, incidentStep, updateIncident, INCIDENT_TEXT_LIMIT, MIN_HYPOTHESIS, MIN_REPAIR } from '../data/incidents.mjs'
import './cases.css'

const stacks = [...new Set(incidents.flatMap((item) => item.stack))].sort()
const focusOnMount = (node) => node?.focus()
const statusOf = (entry) => entry?.completed ? 'Closed' : entry ? 'In progress' : 'Not started'

function Clue({ clue }) {
  if (clue.kind === 'table')
    return (
      <div className="data-table-wrap" role="region" aria-label={clue.title} tabIndex={0}>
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

export default function Incidents({ initialId, navigate, ...props }) {
  return <IncidentLibrary key={navigate ? 'routed' : initialId} initialId={initialId} navigate={navigate} {...props} />
}

function IncidentLibrary({ state, setState, date, initialId, navigate }) {
  const [localId, setLocalId] = useState(initialId)
  const [query, setQuery] = useState('')
  const [stack, setStack] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [status, setStatus] = useState('')
  const progress = state.incidents || {}
  const openId = navigate ? initialId : localId
  const open = (id) => navigate ? navigate('interview', id ? `incidents:${id}` : 'incidents') : setLocalId(id)
  const item = Object.hasOwn(incidentById, openId) && incidentById[openId]
  if (item) return <Investigation key={item.id} item={item} entry={progress[item.id]} setState={setState} date={date} onBack={() => open(null)} />

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = incidents.filter((incident) => {
    const text = [incident.title, ...incident.stack, incident.page, incident.architecture].join(' ').toLowerCase()
    return (!stack || incident.stack.includes(stack)) && (!difficulty || incident.difficulty === difficulty) &&
      (!status || statusOf(progress[incident.id]) === status) && words.every((word) => text.includes(word))
  })
  const closed = incidents.filter((incident) => progress[incident.id]?.completed).length
  const reset = () => {
    setQuery('')
    setStack('')
    setDifficulty('')
    setStatus('')
  }
  return (
    <section className="case-studio" aria-label="Incident labs">
      <div className="case-row">
        <h2>On-call investigations</h2>
        <span className="state-badge">{closed} of {incidents.length} closed</span>
      </div>
      <p>Write a hypothesis to unlock each clue. After the first clue, you can call the cause or keep investigating. Find the cause and propose a repair to see the debrief.</p>
      {openId && <p role="status">That incident is unavailable. Choose another below.</p>}
      <div className="case-filters">
        <label className="search-field">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Search incidents" placeholder="Search incidents" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select aria-label="Incident stack" value={stack} onChange={(event) => setStack(event.target.value)}>
          <option value="">All technologies</option>
          {stacks.map((name) => <option key={name}>{name}</option>)}
        </select>
        <select aria-label="Incident difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
          <option value="">All difficulties</option>
          <option>Easy</option>
          <option>Medium</option>
          <option>Hard</option>
        </select>
        <select aria-label="Incident progress" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All progress</option>
          <option>Not started</option>
          <option>In progress</option>
          <option>Closed</option>
        </select>
      </div>
      <div className="case-row">
        <p className="hint" role="status">{shown.length ? `Showing ${shown.length} of ${incidents.length} incidents` : 'No matching incidents. Try a different stack or clear the filters.'}</p>
        {(query || stack || difficulty || status) && <button className="text-button" onClick={reset}>Clear filters</button>}
      </div>
      <ol className="item-list">
        {shown.map((incident) => {
          const entry = progress[incident.id]
          const first = incident.options.find((option) => option.id === entry?.firstChoice)
          const label = entry?.completed ? (first?.correct ? 'Closed · first call' : 'Closed · revised call') : entry ? `${entry.opened}/${incident.clues.length} clues · resume` : 'Not started'
          return (
            <li key={incident.id} className={`item ${entry?.completed ? 'is-done' : ''}`}>
              <button className="item-head" onClick={() => open(incident.id)}>
                <span className={`dot dot-${entry?.completed ? 'green' : entry ? 'yellow' : 'none'}`} aria-hidden="true" />
                <span className="item-title">
                  <strong>{incident.title}</strong>
                  <small>
                    {incident.stack.join(' · ')} · {incident.difficulty} · {incident.minutes} min
                  </small>
                </span>
                <span className="state-badge">{label}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Investigation({ item, entry, setState, date, onBack }) {
  const { clues, allClues, canReveal, draft, options, solved, feedback, fix, canClose, debrief } = incidentStep(item, entry)
  const save = (action, value) => setState((previous) => ({
    ...previous,
    incidents: { ...previous.incidents, [item.id]: updateIncident(item, previous.incidents?.[item.id], action, value) },
  }))
  return (
    <article className="incident case-studio">
      <button className="text-button back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> All incidents
      </button>
      <p className="eyebrow">
        <Siren size={13} aria-hidden="true" /> {item.stack.join(' · ')} · {item.difficulty} · {item.minutes} min
      </p>
      <h2 tabIndex={-1} ref={focusOnMount}>{item.title}</h2>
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
      <p className="hint" role="status">{debrief ? 'Closed' : solved ? 'Cause identified · propose a repair' : 'Investigating'} · {clues.length} of {item.clues.length} clues opened</p>
      <ol className="investigation" aria-label="Evidence">
        {clues.map((clue, index) => (
          <li key={clue.title} tabIndex={-1} ref={focusOnMount}>
            <p className="note-label">{index === 0 ? 'Your first hypothesis' : `Your hypothesis before clue ${index + 1}`}</p>
            <blockquote>{entry.notes[index]}</blockquote>
            <Clue clue={clue} />
          </li>
        ))}
      </ol>
      {!debrief && !allClues && (
        <div className="case-response">
          <label className="field-label" htmlFor="incident-note">
            {clues.length ? 'What does this evidence tell you? What do you check next?' : 'What is your first hypothesis, and what would you check first?'}
          </label>
          <textarea id="incident-note" rows={3} maxLength={INCIDENT_TEXT_LIMIT} aria-describedby="incident-note-hint" value={draft} onChange={(event) => save('note', event.target.value)} />
          <small id="incident-note-hint">At least {MIN_HYPOTHESIS} characters · {draft.trim().length}/{INCIDENT_TEXT_LIMIT}</small>
          <button className="secondary" disabled={!canReveal} onClick={() => save('reveal')}>
            <Search size={15} aria-hidden="true" /> {!clues.length ? 'Write it down, then see the first clue' : `Next clue (${clues.length + 1} of ${item.clues.length})`}
          </button>
        </div>
      )}
      {options.length > 0 && (
        <fieldset className="root-cause">
          <legend>Call the root cause{allClues ? '' : ' (or open more clues first)'}</legend>
          {!entry.firstChoice && <p className="hint">Choosing an option records your first call. You can revise it if the evidence points elsewhere.</p>}
          {options.map((option) => {
            const picked = entry.choice === option.id
            return (
              <label key={option.id} className={`option ${picked && solved ? 'right' : ''}`}>
                <input
                  type="radio"
                  name={`cause-${item.id}`}
                  checked={picked}
                  disabled={solved}
                  onChange={() => save('choose', option.id)}
                />
                <span>{option.text}</span>
              </label>
            )
          })}
          {entry.firstChoice && (
            <p className="callout" role="status">
              {solved ? 'That fits the evidence. Now explain how you would limit the impact, repair the data and verify recovery.' :
                feedback ? `${feedback} Use that distinction to try another cause.` : 'That explanation does not fit all the evidence. Open another clue to test it, or try another cause. Your first call is saved.'}
            </p>
          )}
        </fieldset>
      )}
      {!debrief && solved && (
        <div className="case-response">
          <label className="field-label" htmlFor="incident-fix">Your fix now and your prevention for later</label>
          <textarea id="incident-fix" rows={4} maxLength={INCIDENT_TEXT_LIMIT} aria-describedby="incident-fix-hint" value={fix} onChange={(event) => save('fix', event.target.value)} />
          <small id="incident-fix-hint">At least {MIN_REPAIR} characters · {fix.trim().length}/{INCIDENT_TEXT_LIMIT}</small>
          <button className="primary" disabled={!canClose} onClick={() => save('close', date)}>
            Close the incident and compare
          </button>
        </div>
      )}
      {debrief && <Debrief item={debrief} entry={entry} onBack={onBack} />}
    </article>
  )
}

function Debrief({ item, entry, onBack }) {
  const first = item.options.find((option) => option.id === entry.firstChoice)
  const unopened = item.clues.slice(entry.opened)
  return (
    <section className="debrief">
      <h3 tabIndex={-1} ref={focusOnMount}><CheckCircle2 size={18} aria-hidden="true" /> Root cause</h3>
      <p>{item.rootCause}</p>
      {first?.why && (
        <div className="callout">
          <p><strong>Your first call.</strong> {first.text}</p>
          <p><strong>What ruled it out.</strong> {first.why}</p>
        </div>
      )}
      {unopened.length > 0 && (
        <details>
          <summary>Review the remaining evidence ({unopened.length})</summary>
          {unopened.map((clue) => <Clue key={clue.title} clue={clue} />)}
        </details>
      )}
      <h3>Your fix</h3>
      <blockquote>{entry.fix}</blockquote>
      <h3>Reference fix</h3>
      <p>{item.fix}</p>
      <h3>Prevention</h3>
      <ul>{item.prevention.map((line) => <li key={line}>{line}</li>)}</ul>
      <h3>How to tell it in an interview</h3>
      <p>{item.interviewAnswer}</p>
      <h3>Follow-ups to answer out loud</h3>
      <ol>{item.followUps.map((line) => <li key={line}>{line}</li>)}</ol>
      <button className="secondary" onClick={onBack}>Back to incidents</button>
    </section>
  )
}
