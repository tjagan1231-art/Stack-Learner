import { useState } from 'react'
import { ArrowRight, CheckCircle2, MessageSquare, UserRound } from 'lucide-react'
import { PERSONAS, FORMATS, QUESTIONS, questionById, ROUND_NAMES, DIMENSIONS, PANEL_CAP, pickQuestions, pushBacks, codingScore, finishPanel, scoreSession, legacyMock, emptySim } from '../data/simulator.mjs'
import { labProblemById, emptyLab } from '../lab/mastery.mjs'
import { Meter } from './ui.jsx'
import { band, setEvent } from './engine.mjs'

const STRUCTURE = {
  intro: 'STAR: one line of situation, your task, what you did (say "I"), and a result with a number.',
  project: 'Draw the data flow left to right, give volumes and SLAs, then one decision you made and the alternative you rejected.',
  behavioral: 'STAR: situation, task, action (yours), result (measured). End with what you changed afterwards.',
  sql: 'One-sentence definition, a tiny example, when it breaks, and what changes at scale.',
  python: 'One-sentence definition, a tiny example, its cost (time and memory), and how you would test it.',
  'sql-coding': 'Clarify the requirement and grain, work an example, state the approach, write it, then test edge cases out loud.',
  'python-coding': 'Clarify inputs and outputs, work an example, state the approach and complexity, write it, then test edge cases.',
  spark: 'What Spark does internally, the evidence you would look at in the Spark UI, and two or three fixes with trade-offs.',
  pipeline: 'The guarantee you need, the mechanism that provides it, a failure scenario, and how you verify it held.',
  troubleshooting: 'Contain, scope the impact, gather evidence (counts, logs, plans), root cause, fix, prevent, communicate.',
  design: 'Requirements and non-functional requirements, scale estimate, architecture, data model, failure handling, trade-offs and cost.',
}
const REVISE = {
  sql: ['Practice → SQL (intermediate)', 'practice', 'sql'],
  'sql-coding': ['Practice → SQL', 'practice', 'sql'],
  python: ['Practice → Python', 'practice', 'python'],
  'python-coding': ['Practice → Python', 'practice', 'python'],
  spark: ['Skills → Spark (joins, shuffles, skew)', 'skills', 'spark'],
  pipeline: ['Skills → Airflow (idempotency and backfills)', 'skills', 'airflow'],
  troubleshooting: ['Interview → Incident labs', 'interview', 'incidents'],
  design: ['Interview → Drills → System design briefs', 'interview', 'practice'],
  behavioral: ['Write two STAR stories in Build, then rerun the Engineering Manager panel', 'build', null],
  intro: ['Rehearse a 90-second introduction with numbers', 'interview', 'simulator'],
  project: ['Build → finish a project with proof you can defend', 'build', null],
}
const newId = () => `sim-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
const words = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0)

export default function Simulator({ state, setState, date, navigate, questionId }) {
  const sim = state.sim || emptySim()
  const [viewing, setViewing] = useState(null)
  const update = (fn) => setState((previous) => ({ ...previous, sim: fn(previous.sim || emptySim()) }))
  if (viewing) {
    const session = sim.sessions.find((item) => item.id === viewing)
    if (session) return <SessionReport session={session} lab={state.lab || emptyLab()} navigate={navigate} onBack={() => setViewing(null)} />
  }
  if (sim.draft) return <Panel draft={sim.draft} state={state} setState={setState} update={update} date={date} navigate={navigate} onFinished={setViewing} />
  const requested = QUESTIONS.find((question) => question.id === questionId)
  return <Setup key={questionId} sim={sim} update={update} onOpen={setViewing} lab={state.lab || emptyLab()} requested={requested} />
}

function Setup({ sim, update, onOpen, lab, requested }) {
  const [persona, setPersona] = useState(() => PERSONAS.find((p) => p.rounds.includes(requested?.round))?.id || 'senior')
  const [format, setFormat] = useState(requested ? 'full' : 'short')
  const ids = pickQuestions(persona, format, sim.sessions)
  const slot = ids.findIndex((id) => questionById[id].round === requested?.round)
  if (slot >= 0 && !ids.includes(requested.id)) ids[slot] = requested.id
  const full = sim.sessions.length >= PANEL_CAP
  const start = () => {
    update((current) => ({
      ...current,
      draft: { id: newId(), persona, format, startedAt: new Date().toISOString(), phase: 'interview', cursor: { item: 0, stage: -1 }, items: ids.map((qid) => ({ qid, answer: '', followUps: [], covered: [], flags: [], struggled: [] })) },
    }))
  }
  return (
    <>
      <p className="hint">
        A strict panel, one question at a time. Follow-ups appear only after you answer. Afterwards you mark which key points you actually covered; scores come from that checklist and from graded coding, never from how confident you felt. Questions are original practice questions in the style of data engineering loops, not questions reported from a specific company.
      </p>
      <fieldset className="persona-grid">
        <legend>Interviewer</legend>
        {PERSONAS.map((item) => (
          <label key={item.id} className={`persona ${persona === item.id ? 'selected' : ''}`}>
            <input type="radio" name="persona" checked={persona === item.id} onChange={() => setPersona(item.id)} />
            <UserRound size={18} aria-hidden="true" />
            <span>
              <strong>{item.name}</strong>
              <small>{item.style}</small>
              <small className="rounds">{item.rounds.map((round) => ROUND_NAMES[round]).join(' → ')}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="segments" role="radiogroup" aria-label="Format">
        {FORMATS.map((item) => (
          <button key={item.id} role="radio" aria-checked={format === item.id} className={format === item.id ? 'selected' : ''} onClick={() => setFormat(item.id)}>
            {item.name}
          </button>
        ))}
      </div>
      <p className="hint">{FORMATS.find((item) => item.id === format).note}</p>
      {requested && <p className="callout">{slot >= 0 ? 'Included in this panel' : 'Not in this round selection'}: {requested.prompt}</p>}
      {full && <p role="alert">Your {PANEL_CAP} panel reports are saved. Export a backup before starting a new workspace.</p>}
      <button className="primary" disabled={full} onClick={start}>
        Start the panel <ArrowRight size={16} />
      </button>
      {sim.sessions.length > 0 && (
        <section className="panel">
          <p className="eyebrow">PAST PANELS</p>
          <ul className="plain-list">
            {sim.sessions
              .slice()
              .reverse()
              .map((session) => {
                const result = scoreSession(session, lab)
                return (
                  <li key={session.id}>
                    <button className="text-button" onClick={() => onOpen(session.id)}>
                      {session.startedAt.slice(0, 10)} · {PERSONAS.find((item) => item.id === session.persona).name}
                    </button>
                    <small>
                      {' '}
                      · {result.overall.toFixed(2)}/4 · {result.signal}
                    </small>
                  </li>
                )
              })}
          </ul>
        </section>
      )}
      <p className="micro">{QUESTIONS.length} questions in the bank across {Object.keys(ROUND_NAMES).length} round types.</p>
    </>
  )
}

function Panel({ draft, state, setState, update, date, navigate, onFinished }) {
  const persona = PERSONAS.find((item) => item.id === draft.persona)
  const setDraft = (fn) => update((current) => ({ ...current, draft: fn(current.draft) }))
  const abandon = () => {
    if (window.confirm('Abandon this panel? Nothing is saved.')) update((current) => ({ ...current, draft: null }))
  }
  if (draft.phase === 'assess') return <Assess draft={draft} setDraft={setDraft} state={state} setState={setState} date={date} onFinished={onFinished} abandon={abandon} />
  const { item: index, stage } = draft.cursor
  const entry = draft.items[index]
  const question = questionById[entry.qid]
  return (
    <section className="panel-run" aria-live="polite">
      <p className="eyebrow">
        {persona.name.toUpperCase()} · QUESTION {index + 1} OF {draft.items.length} · {ROUND_NAMES[question.round].toUpperCase()}
      </p>
      <Turn key={`${entry.qid}-${stage}`} question={question} entry={entry} stage={stage} setDraft={setDraft} index={index} draft={draft} navigate={navigate} lab={state.lab} />
      <button className="text-button" onClick={abandon}>
        Abandon panel
      </button>
    </section>
  )
}

function Turn({ question, entry, stage, setDraft, index, draft, navigate, lab }) {
  const text = draft.workingAnswer || ''
  const [aloud, setAloud] = useState(false)
  const asking = stage === -1 ? question.prompt : question.followUps[stage]
  const previous = stage === -1 ? null : stage === 0 ? entry.answer : entry.followUps[stage - 1]
  const reactions = previous ? pushBacks(previous, question.round) : []
  const minimum = aloud ? 5 : 12
  const submit = () => {
    setDraft((current) => {
      const items = current.items.map((item, i) => {
        if (i !== index) return item
        return stage === -1 ? { ...item, answer: text.trim() } : { ...item, followUps: [...item.followUps, text.trim()] }
      })
      const lastStage = question.followUps.length - 1
      const nextCursor = stage < lastStage ? { item: index, stage: stage + 1 } : { item: index + 1, stage: -1 }
      const done = nextCursor.item >= current.items.length
      return { ...current, workingAnswer: '', items, cursor: done ? current.cursor : nextCursor, phase: done ? 'assess' : 'interview' }
    })
  }
  const problem = question.lab && labProblemById[question.lab]
  const needsCode = problem && stage === -1 && codingScore(lab, problem.id, draft.startedAt) === 0
  return (
    <>
      {reactions.length > 0 && (
        <div className="callout">
          {reactions.map((line) => (
            <p key={line}>
              <MessageSquare size={14} aria-hidden="true" /> <strong>Interviewer:</strong> {line}
            </p>
          ))}
        </div>
      )}
      <blockquote className="ask">
        <strong>{stage === -1 ? 'Interviewer' : 'Follow-up'}:</strong> {asking}
      </blockquote>
      {problem && stage === -1 && (
        <div className="callout">
          <p>
            Coding round: solve <strong>{problem.title}</strong> in Practice within {problem.minutes} minutes, without hints. Your graded attempt made after this panel started is scored automatically. Come back here when done; the panel is saved.
          </p>
          <button className="secondary" onClick={() => navigate('practice', problem.id)}>
            Open {problem.title} in Practice
          </button>
        </div>
      )}
      <label className="field-label">
        {problem && stage === -1 ? 'Your approach, as you explained it before typing' : 'Your answer'}
        <textarea rows={6} value={text} maxLength={6000} onChange={(event) => {
          const workingAnswer = event.target.value
          setDraft((current) => ({ ...current, workingAnswer }))
        }} placeholder={stage === -1 ? 'Answer as you would out loud. Structure first, then detail.' : 'Answer the follow-up.'} />
      </label>
      <label className="checkbox-label">
        <input type="checkbox" checked={aloud} onChange={(event) => setAloud(event.target.checked)} />I answered out loud; this is a short summary.
      </label>
      <button className="primary" disabled={needsCode || words(text) < minimum} onClick={submit}>
        {stage < question.followUps.length - 1 ? 'Answer' : index + 1 < draft.items.length ? 'Answer and move to the next question' : 'Answer and finish the panel'}
      </button>
      {words(text) < minimum && <p className="hint">Write at least {minimum} words. Include the reason behind your choice.</p>}
      {needsCode && <p className="hint">Submit a graded attempt in Practice before continuing. A sample run does not count.</p>}
    </>
  )
}

function Assess({ draft, setDraft, state, setState, date, onFinished, abandon }) {
  const toggle = (index, key, value) =>
    setDraft((current) => ({
      ...current,
      items: current.items.map((item, i) => (i === index ? { ...item, [key]: item[key].includes(value) ? item[key].filter((x) => x !== value) : [...item[key], value] } : item)),
    }))
  const finish = () => {
    const lab = state.lab || emptyLab()
    const session = finishPanel(draft, lab, new Date().toISOString())
    const result = scoreSession(session, lab)
    setState((previous) => ({
      ...previous,
      sim: { sessions: [...previous.sim.sessions, session], draft: null },
      mocks: [...previous.mocks, legacyMock(session, result, date)],
      history: [...previous.history, { type: 'mock', date, note: `Mock panel ${session.persona}` }],
      os: setEvent(previous.os, `mk:${date}`, date, true),
    }))
    onFinished(session.id)
  }
  return (
    <section>
      <p className="eyebrow">SELF-ASSESSMENT · BE STRICT</p>
      <h2>Which key points did you actually cover?</h2>
      <p className="hint">Tick a point only if your written answer shows it. When in doubt, leave it unticked: an interviewer would.</p>
      {draft.items.map((item, index) => {
        const question = questionById[item.qid]
        return (
          <article key={item.qid} className="assess-item">
            <p className="eyebrow">{ROUND_NAMES[question.round].toUpperCase()}</p>
            <h3>{question.prompt}</h3>
            <details className="details-block">
              <summary>Your answers</summary>
              <p>{item.answer}</p>
              {question.followUps.map((followUp, i) => (
                <p key={followUp}>
                  <strong>{followUp}</strong> {item.followUps[i]}
                </p>
              ))}
            </details>
            <fieldset>
              <legend>Key points covered</legend>
              {question.points.map(([text], i) => (
                <label key={text} className="checkbox-label">
                  <input type="checkbox" checked={item.covered.includes(i)} onChange={() => toggle(index, 'covered', i)} />
                  {text}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Red flags I showed</legend>
              {question.redFlags.map((text, i) => (
                <label key={text} className="checkbox-label">
                  <input type="checkbox" checked={item.flags.includes(i)} onChange={() => toggle(index, 'flags', i)} />
                  {text}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Follow-ups I struggled with</legend>
              {question.followUps.map((text, i) => (
                <label key={text} className="checkbox-label">
                  <input type="checkbox" checked={item.struggled.includes(i)} onChange={() => toggle(index, 'struggled', i)} />
                  {text}
                </label>
              ))}
            </fieldset>
          </article>
        )
      })}
      <div className="button-row">
        <button className="primary" onClick={finish}>
          <CheckCircle2 size={16} /> Score the panel
        </button>
        <button className="text-button" onClick={abandon}>
          Abandon
        </button>
      </div>
    </section>
  )
}

function SessionReport({ session, lab, navigate, onBack }) {
  const result = scoreSession(session, lab)
  const persona = PERSONAS.find((item) => item.id === session.persona)
  const measured = DIMENSIONS.filter(([id]) => result.scores[id] !== null)
  const strong = measured.filter(([id]) => result.scores[id] >= 3)
  const weak = measured.filter(([id]) => result.scores[id] <= 1.5)
  const missed = session.items.flatMap((item) => questionById[item.qid].points.filter((_, i) => !item.covered?.includes(i)).map(([text]) => ({ text, round: questionById[item.qid].round })))
  const struggled = session.items.flatMap((item) => (item.struggled || []).map((i) => questionById[item.qid].followUps[i]))
  const rounds = [...new Set(session.items.map((item) => questionById[item.qid].round))]
  return (
    <section className="report-card">
      <button className="text-button back" onClick={onBack}>
        ← All panels
      </button>
      <p className="eyebrow">
        {persona.name.toUpperCase()} · {session.startedAt.slice(0, 10)} · SELF-ASSESSED AGAINST KEY POINTS
      </p>
      <h2>
        {result.overall.toFixed(2)}/4 · {result.signal}
      </h2>
      <p className="hint">Average of the measured dimensions, minus a penalty for red flags. Coding is scored from graded Lab attempts made during the panel. This is not a prediction of a real interview outcome.</p>
      <ul className="split-list">
        {DIMENSIONS.map(([id, label]) => {
          const value = result.scores[id]
          return (
            <li key={id}>
              <span>{label}</span>
              {value === null ? <small>Not tested</small> : <Meter value={(value / 4) * 100} band={band((value / 4) * 100)} label={label} />}
              <small>{value === null ? '' : `${value.toFixed(1)}/4`}</small>
            </li>
          )
        })}
      </ul>
      <div className="two-col">
        <div className="panel">
          <h3>Strong areas</h3>
          <p>{strong.length ? strong.map(([, label]) => label).join(', ') : 'None at 3/4 or above yet.'}</p>
          <h3>Weak areas</h3>
          <p>{weak.length ? weak.map(([, label]) => label).join(', ') : 'None at 1.5/4 or below.'}</p>
          {result.flags.length > 0 && (
            <>
              <h3>Red flags you showed</h3>
              <ul>
                {result.flags.map((flag) => (
                  <li key={flag}>{flag}</li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="panel">
          <h3>Follow-ups you struggled with</h3>
          {struggled.length ? (
            <ul>
              {struggled.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="hint">None marked.</p>
          )}
          <h3>Missed concepts</h3>
          <ul>
            {missed.slice(0, 12).map((item) => (
              <li key={item.text}>{item.text}</li>
            ))}
          </ul>
        </div>
      </div>
      <h3>Better answer structure</h3>
      <ul>
        {rounds.map((round) => (
          <li key={round}>
            <strong>{ROUND_NAMES[round]}:</strong> {STRUCTURE[round]}
          </li>
        ))}
      </ul>
      <h3>Recommended revision</h3>
      <p>{missed.length || struggled.length
        ? 'Rework one missed point without notes. Rehearse it again tomorrow with a different input or failure condition.'
        : 'For your next round, change an assumption: multiply traffic by ten and explain what breaks first.'}</p>
      {session.items.some((item) => questionById[item.qid].lab) && (
        <button className="secondary" onClick={() => navigate('practice', 'mistakes')}>Review coding mistakes</button>
      )}
      <ul className="plain-list">
        {rounds.map((round) => {
          const [label, tab, sub] = REVISE[round]
          return (
            <li key={round}>
              <button className="text-button" onClick={() => navigate(tab, sub)}>
                {label}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
