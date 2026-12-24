import { useState } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays, Database, ListChecks, Network, Search } from 'lucide-react'
import { cases, caseStudy, saveCaseResponse, CASE_TEXT_LIMIT } from '../data/cases.mjs'
import './cases.css'

const tracks = { modeling: 'Data modeling', design: 'System design' }
const focusOnMount = (node) => node?.focus()

export default function Cases({ state, setState, date, navigate, sub }) {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [drafts, setDrafts] = useState('')
  const current = cases.find((item) => sub === `cases:${item.id}`)
  const hasDraft = (item) => Boolean(state.notes?.[`case:${item.id}`]?.trim())
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = cases.filter((item) => {
    const text = [item.title, tracks[item.kind], item.topic, item.prompt, ...item.constraints, item.failure].join(' ').toLowerCase()
    return (!kind || item.kind === kind) && (!difficulty || item.difficulty === difficulty) &&
      (!drafts || hasDraft(item) === (drafts === 'written')) && words.every((word) => text.includes(word))
  })
  const open = (item) => navigate('interview', item ? `cases:${item.id}` : 'cases')
  if (current) {
    const next = shown[shown.indexOf(current) + 1] || shown[0]
    return (
      <Exercise
        key={current.id}
        item={current}
        response={state.notes?.[`case:${current.id}`] || ''}
        save={(text) => setState((previous) => saveCaseResponse(previous, current.id, text))}
        onBack={() => open(null)}
        onNext={next && next !== current ? () => open(next) : null}
      />
    )
  }
  const day = Math.floor(Date.parse(date) / 86_400_000) || 0
  const reset = () => {
    setQuery('')
    setKind('')
    setDifficulty('')
    setDrafts('')
  }
  return (
    <section className="case-studio" aria-label="Case studio">
      <div className="case-row">
        <div>
          <p className="eyebrow">Self-assessment</p>
          <h2>Case studio</h2>
        </div>
        {shown.length > 1 && (
          <button className="secondary" onClick={() => open(shown[Math.abs(day) % shown.length])}>
            <CalendarDays size={16} aria-hidden="true" /> Today’s pick
          </button>
        )}
      </div>
      <p>Work through a data model or system design, then compare your reasoning with a worked example. Your draft is saved with your notes. This practice does not change your readiness score.</p>
      {sub?.startsWith('cases:') && <p role="status">That case is unavailable. Choose another below.</p>}
      <div className="case-filters">
        <label className="search-field">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Search cases" placeholder="Search cases" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select aria-label="Case type" value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="">All case types</option>
          {Object.entries(tracks).map(([id, label]) => <option key={id} value={id}>{label} ({cases.filter((item) => item.kind === id).length})</option>)}
        </select>
        <select aria-label="Case difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
          <option value="">All difficulties</option>
          <option>Easy</option>
          <option>Medium</option>
          <option>Hard</option>
        </select>
        <select aria-label="Case responses" value={drafts} onChange={(event) => setDrafts(event.target.value)}>
          <option value="">All responses</option>
          <option value="written">With a draft</option>
          <option value="new">Without a draft</option>
        </select>
      </div>
      <div className="case-row">
        <p className="hint" role="status">{shown.length ? `Showing ${shown.length} of ${cases.length} cases` : 'No matching cases. Try a shorter search or clear the filters.'}</p>
        {(query || kind || difficulty || drafts) && <button className="text-button" onClick={reset}>Clear filters</button>}
      </div>
      <ol className="item-list">
        {shown.map((item) => {
          const Icon = item.kind === 'modeling' ? Database : Network
          return (
            <li className="item" key={item.id}>
              <button className="item-head" onClick={() => open(item)}>
                <Icon size={19} aria-hidden="true" />
                <span className="item-title">
                  <strong>{item.title}</strong>
                  <small>{tracks[item.kind]} · {item.topic} · {item.difficulty} · {item.minutes} min</small>
                </span>
                {hasDraft(item) && <span className="state-badge">Draft saved</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Exercise({ item, response, save, onBack, onNext }) {
  const [spoken, setSpoken] = useState(false)
  const [reveal, setReveal] = useState(false)
  const study = caseStudy(item, { response, spoken, reveal })
  const instructions = study.kind === 'modeling'
    ? 'State the grain and keys, sketch the tables and relationships, then work through the numbers and the failure.'
    : 'Estimate capacity, trace the data path, then explain failure recovery, verification and the trade-off you chose.'
  return (
    <article className="case-studio">
      <button className="text-button back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> All cases</button>
      <p className="eyebrow">{tracks[study.kind]} · {study.topic} · {study.difficulty} · {study.minutes} min</p>
      <h2 tabIndex={-1} ref={focusOnMount}>{study.title}</h2>
      <p className="lab-prompt">{study.prompt}</p>
      <h3>Constraints</h3>
      <ul>{study.constraints.map((line) => <li key={line}>{line}</li>)}</ul>
      <div className="callout warn"><p><strong>Failure scenario.</strong> {study.failure}</p></div>
      <div className="case-response">
        <label className="field-label" htmlFor="case-response">Your response · self-assessment</label>
        <p id="case-instructions" className="hint">{instructions}</p>
        <textarea
          id="case-response"
          aria-describedby="case-instructions case-storage"
          rows={7}
          maxLength={CASE_TEXT_LIMIT}
          value={response}
          onChange={(event) => {
            const text = event.target.value
            if (!text.trim() && !spoken) setReveal(false)
            save(text)
          }}
        />
        <small id="case-storage">Draft saves with your notes · {response.length}/{CASE_TEXT_LIMIT} characters</small>
        {!response.trim() && (
          <label className="case-check">
            <input type="checkbox" checked={spoken} onChange={(event) => {
              setSpoken(event.target.checked)
              setReveal(false)
            }} />
            I answered aloud or on paper instead.
          </label>
        )}
        <button className="primary" disabled={!study.ready} aria-expanded={Boolean(study.reference)} onClick={() => setReveal(!reveal)}>
          <ListChecks size={17} aria-hidden="true" /> {study.reference ? 'Hide worked solution' : 'Reveal worked solution'}
        </button>
      </div>
      {study.reference && <Comparison reference={study.reference} />}
      <div className="case-row">
        <button className="text-button" onClick={onBack}>Back to cases</button>
        {onNext && <button className="secondary" onClick={onNext}>Next case <ArrowRight size={16} aria-hidden="true" /></button>}
      </div>
    </article>
  )
}

function Comparison({ reference }) {
  const [covered, setCovered] = useState([])
  const { solution, reasoning, recovery, followUp, tradeoff, rubric } = reference
  const toggle = (line) => setCovered((previous) => previous.includes(line) ? previous.filter((point) => point !== line) : [...previous, line])
  return (
    <section className="debrief">
      <h3 tabIndex={-1} ref={focusOnMount}>Worked solution</h3>
      <ol>{solution.map((step) => <li key={step}>{step}</li>)}</ol>
      <h3>Worked example</h3>
      <p>{reasoning}</p>
      <h3>Failure and recovery</h3>
      <p>{recovery}</p>
      <div className="callout">
        <p><strong>Follow-up.</strong> {followUp}</p>
        <p><strong>Trade-off.</strong> {tradeoff}</p>
      </div>
      <fieldset className="case-rubric">
        <legend>Self-assessment · what did you cover?</legend>
        <p className="hint">Check only what your own response explains. This checklist is for this review only, not a grade.</p>
        {rubric.map((line) => (
          <label className="case-check" key={line}>
            <input type="checkbox" checked={covered.includes(line)} onChange={() => toggle(line)} />
            {line}
          </label>
        ))}
        <p role="status">{covered.length} of {rubric.length} covered. {covered.length === rubric.length ? 'Try defending another approach to the follow-up.' : 'Use the unchecked points to refine your response.'}</p>
      </fieldset>
    </section>
  )
}
