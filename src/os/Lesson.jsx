import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, Coffee, Focus as FocusIcon, NotebookPen, Pause, Play, Star, X } from 'lucide-react'
import { unitById } from '../data/os/units.mjs'
import { resources, watchFor } from '../data/os/resources.mjs'
import { pyProblems } from '../data/lab/pyProblems.mjs'
import { indexEvents } from './engine.mjs'
import { tierLabel, skillName } from './describe.mjs'
import { actionsFor } from './actions.mjs'
import { lessonSteps } from './learn.mjs'
import { revisionSchedule } from './revision.mjs'
import { Check, Ext } from './ui.jsx'

const fmt = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export default function Lesson({ state, setState, date, sub, navigate }) {
  const unit = unitById[sub]
  if (!unit)
    return (
      <div className="page-heading">
        <div>
          <h1>Lesson not found</h1>
          <button className="primary" onClick={() => navigate('skills')}>
            Browse learning paths
          </button>
        </div>
      </div>
    )
  return <LessonView key={unit.id} unit={unit} state={state} setState={setState} date={date} navigate={navigate} />
}

function LessonView({ unit, state, setState, date, navigate }) {
  const steps = useMemo(() => lessonSteps(unit, state.settings.level), [unit, state.settings.level])
  const [step, setStep] = useState(Math.min(state.lessons?.[unit.id]?.step || 0, steps.length - 1))
  const [focus, setFocus] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const heading = useRef(null)
  const ix = useMemo(() => indexEvents(state.os), [state.os])
  const actions = actionsFor(setState, date)
  const current = steps[step]
  const has = (part) => ix.has(`u:${unit.id}:${part}`)
  const noteKey = `lesson:${unit.id}`

  // Remember the step so "Resume" returns here. Opening a lesson never counts as evidence.
  const go = (index) => {
    setStep(index)
    setState((previous) => ({ ...previous, lessons: { ...(previous.lessons || {}), [unit.id]: { step: index, at: date } } }))
    heading.current?.focus()
  }
  useEffect(() => {
    document.body.classList.toggle('lesson-focus', focus)
    return () => document.body.classList.remove('lesson-focus')
  }, [focus])

  const graded = pyProblems.filter((problem) => problem.unit === unit.id)
  const example = unit.extras.find(([label]) => label === 'Example')
  const pitfalls = unit.extras.filter(([label]) => label !== 'Example')
  const schedule = revisionSchedule(ix, unit.id)

  return (
    <div className={`lesson ${focus ? 'is-focus' : ''}`}>
      <div className="lesson-bar">
        <button className="text-button" onClick={() => (focus ? setFocus(false) : navigate('home'))}>
          {focus ? <X size={16} /> : <ArrowLeft size={16} />} {focus ? 'Exit focus' : 'Today'}
        </button>
        <span className="lesson-crumb">
          {skillName(unit.skill)} · {unit.topic}
        </span>
        <div className="lesson-tools">
          {focus && <Pomodoro />}
          <button className={`secondary small ${notesOpen ? 'is-on' : ''}`} aria-expanded={notesOpen} onClick={() => setNotesOpen(!notesOpen)}>
            <NotebookPen size={16} /> My notes
          </button>
          {!focus && (
            <button className="secondary small" onClick={() => setFocus(true)}>
              <FocusIcon size={16} /> Focus
            </button>
          )}
        </div>
      </div>

      <header className="lesson-head">
        <p className="eyebrow">
          {tierLabel[unit.tier].toUpperCase()} · ABOUT {unit.minutes} MIN
        </p>
        <h1>{unit.subtopic}</h1>
        <nav className="stepper" aria-label="Lesson steps">
          <ol>
            {steps.map((item, index) => (
              <li key={item.id}>
                <button className={index === step ? 'active' : index < step ? 'seen' : ''} aria-current={index === step ? 'step' : undefined} onClick={() => go(index)}>
                  <span className="dot" aria-hidden="true">{index + 1}</span>
                  <span className="label">{item.title}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="stepper-bar" aria-hidden="true">
            <span style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
          </div>
        </nav>
      </header>

      <div className={`lesson-body ${notesOpen ? 'with-notes' : ''}`}>
        <section className="lesson-step" aria-labelledby="step-title">
          <p className="eyebrow">
            STEP {step + 1} OF {steps.length}
            {current.minutes ? ` · ABOUT ${current.minutes} MIN` : ''}
          </p>
          <h2 id="step-title" tabIndex={-1} ref={heading}>
            {current.title}
          </h2>

          {current.id === 'goal' && (
            <>
              <h3>What will I learn?</h3>
              <p className="lead">{unit.outcome}</p>
              <h3>Why does it matter?</h3>
              <p>
                It is <b>{tierLabel[unit.tier].toLowerCase()}</b> for a Data Engineer at two years of experience. Interviewers ask questions like <q>{unit.interview[0]}</q>
              </p>
              {pitfalls[0] && (
                <div className="callout warn">
                  <b>In production:</b> {pitfalls[0][1]}
                </div>
              )}
              <h3>How do I know I have mastered it?</h3>
              <p>{unit.check}</p>
              <ol className="mini-plan">
                {steps.slice(1).map((item) => (
                  <li key={item.id}>
                    {item.title} <small>{item.minutes} min</small>
                  </li>
                ))}
              </ol>
            </>
          )}

          {current.id === 'concept' && (
            <>
              <p className="lead">{unit.learn}</p>
              <h3>Read or watch (pick one)</h3>
              <div className="resource-list">
                {unit.read.map((id) => (
                  <Ext key={id} item={resources[id]} />
                ))}
                <Ext item={watchFor(unit.skill, unit.watch)} />
              </div>
              <p className="hint">Then close the tab and explain the idea in two sentences in your notes. If you cannot, read the part you missed again.</p>
              <Check checked={has('learn')} onChange={(on) => actions.unit(unit.id, 'learn', on)} sub="Studied, not mastered: mastery comes from practice and the check.">
                I read or watched it and can explain the idea
              </Check>
            </>
          )}

          {current.id === 'example' && (
            <>
              {example && (
                <>
                  <h3>Real-world example</h3>
                  <pre className="code-block">
                    <code>{example[1]}</code>
                  </pre>
                </>
              )}
              {pitfalls.map(([label, text]) => (
                <div key={label} className="callout warn">
                  <b>{label === 'Common production failure' ? 'Common mistake in production' : label}:</b> {text}
                </div>
              ))}
              <p className="hint">Before moving on, predict what would break if you removed one line of the example, then check it in the hands-on step.</p>
            </>
          )}

          {current.id === 'practice' && (
            <>
              <h3>Code it</h3>
              <p>{unit.code}</p>
              <h3>Mini project</h3>
              <p>{unit.lab}</p>
              {graded.length > 0 && (
                <div className="callout">
                  <b>Graded practice:</b> these run in your browser against hidden tests and count as evidence.
                  <div className="button-row">
                    {graded.map((problem) => (
                      <button key={problem.id} className="secondary" onClick={() => navigate('practice', problem.id)}>
                        {problem.title} <ArrowRight size={15} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <Check checked={has('practice')} onChange={(on) => actions.unit(unit.id, 'practice', on)}>
                I wrote the code and finished the mini project
              </Check>
            </>
          )}

          {current.id === 'interview' && (
            <>
              <p>Answer each one out loud in under two minutes, as if the interviewer is waiting. Write the answer you would give in your notes.</p>
              <ol className="question-list">
                {unit.interview.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ol>
              <p className="hint">These are practice questions written for Stack, not reported questions from a specific company.</p>
            </>
          )}

          {current.id === 'check' && (
            <>
              <h3>Quick knowledge check</h3>
              <ol className="question-list">
                <li>{unit.check}</li>
                {unit.interview.slice(1, 3).map((question) => (
                  <li key={question}>Without notes: {question}</li>
                ))}
              </ol>
              <p className="hint">Be strict. Tick it only if you did it from memory, without looking at the lesson. It is your evidence, and the revision schedule depends on it.</p>
              <Check checked={has('check')} onChange={(on) => actions.unit(unit.id, 'check', on)} sub="+30 XP">
                Mastery check passed from memory
              </Check>
              <div className="callout takeaway">
                <b>Key takeaway:</b> {unit.outcome}
              </div>
              {schedule && <p className="micro">Next revision: {fmt(schedule.due)}. It comes back sooner if you rate it hard.</p>}
            </>
          )}

          <div className="step-nav">
            <button className="secondary" disabled={step === 0} onClick={() => go(step - 1)}>
              <ArrowLeft size={16} /> Previous
            </button>
            {step < steps.length - 1 ? (
              <button className="primary" onClick={() => go(step + 1)}>
                Next: {steps[step + 1].title} <ArrowRight size={16} />
              </button>
            ) : (
              <button className="primary" onClick={() => navigate('home')}>
                {has('check') ? <CheckCircle2 size={16} /> : null} Back to today
              </button>
            )}
          </div>
        </section>

        {notesOpen && <NotesPanel state={state} setState={setState} noteKey={noteKey} title={unit.subtopic} />}
      </div>
    </div>
  )
}

// Notes save as you type into the same device storage as your progress, and are included in backups.
export function NotesPanel({ state, setState, noteKey, title }) {
  const text = state.notes[noteKey] || ''
  const important = Boolean(state.noteFlags?.[noteKey])
  return (
    <aside className="notes-panel" aria-label={`Notes for ${title}`}>
      <div className="notes-head">
        <h2>Your notes</h2>
        <button className={`text-button ${important ? 'is-on' : ''}`} aria-pressed={important} onClick={() => setState((previous) => ({ ...previous, noteFlags: { ...(previous.noteFlags || {}), [noteKey]: !important } }))}>
          <Star size={15} fill={important ? 'currentColor' : 'none'} /> Important
        </button>
      </div>
      <textarea
        aria-label="Lesson notes"
        rows={12}
        maxLength={20_000}
        value={text}
        placeholder={'Explain it in your own words.\n- Key idea\n- Example\n- Mistake to avoid'}
        onChange={(event) => setState((previous) => ({ ...previous, notes: { ...previous.notes, [noteKey]: event.target.value } }))}
      />
      <p className="micro">Saved automatically on this device and included in backups. Markdown-style lists are fine.</p>
    </aside>
  )
}

// Optional 25/5 focus timer. It only informs: it never blocks, closes or interrupts your work.
function Pomodoro() {
  const [mode, setMode] = useState('focus')
  const [left, setLeft] = useState(25 * 60)
  const [running, setRunning] = useState(false)
  useEffect(() => {
    if (!running) return undefined
    const end = Date.now() + left * 1000
    const id = setInterval(() => {
      const rest = Math.max(0, Math.round((end - Date.now()) / 1000))
      setLeft(rest)
      if (!rest) {
        setRunning(false)
        setMode((value) => (value === 'focus' ? 'break' : 'focus'))
        setLeft(mode === 'focus' ? 5 * 60 : 25 * 60)
      }
    }, 1000)
    return () => clearInterval(id)
    // `left` and `mode` are read when the timer starts; re-running the effect every second would drift.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running])
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return (
    <span className={`pomodoro ${mode}`}>
      {mode === 'break' ? <Coffee size={15} aria-hidden="true" /> : null}
      <span className="mono" role="timer" aria-label={mode === 'focus' ? 'Focus time left' : 'Break time left'}>
        {mm}:{ss}
      </span>
      <button className="text-button" onClick={() => setRunning(!running)} aria-label={running ? 'Pause timer' : 'Start timer'}>
        {running ? <Pause size={15} /> : <Play size={15} />}
      </button>
    </span>
  )
}
