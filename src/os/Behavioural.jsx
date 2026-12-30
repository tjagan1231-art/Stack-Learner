// Behavioural round preparation: company values from official sources, a STAR story bank and timed practice.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ExternalLink, Pause, Play, Plus, RotateCcw, Search, Shuffle, Trash2 } from 'lucide-react'
import { COMPETENCIES, competencyById, coverage, nextQuestion, questionsFor, STAR_CHECKS, storyHints, valueStatus, valuesFor } from '../data/behavioural.mjs'
import { packs, packById } from '../data/behaviouralPacks.mjs'
import { deleteStory, liveStories, markPracticed, saveStory, STORY_COMPETENCIES, STORY_LIMIT, STORY_TEXT } from '../career/stories.mjs'
import { Meter } from './ui.jsx'
import './cases.css'

const VIEWS = [
  ['company', 'Company prep'],
  ['stories', 'Story bank'],
  ['practice', 'Practice'],
]
const STEPS = [
  ['situation', 'Situation', 'Context and scale: team, data volume, users, deadline. Two or three sentences.'],
  ['task', 'Task', 'What you were responsible for.'],
  ['action', 'Action', 'What you did, the options you weighed and why. Say "I".'],
  ['result', 'Result', 'The measurable outcome: time, cost, errors, accuracy or adoption.'],
  ['learned', 'Learned', 'What you would repeat or change next time.'],
]
const AUTOSAVE_MS = 600
const TIMER_SCALE = 240
const newId = () => globalThis.crypto?.randomUUID?.() || `story-${Date.now()}-${Math.random().toString(36).slice(2)}`
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const spoken = (seconds) => (seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60 ? `${seconds % 60} s` : ''}`.trim())
const sortedPacks = [...packs].sort((a, b) => a.name.localeCompare(b.name))
const initials = (name = '') => name.split(/[\s&(]+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join('')
const hue = (name = '') => [...name].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7)
const typing = (target) => target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A', 'SUMMARY'].includes(target.tagName))

function Avatar({ name }) {
  return (
    <span className="company-avatar" style={{ '--hue': hue(name || 'Any') }} aria-hidden="true">
      {name ? initials(name) : '★'}
    </span>
  )
}

export default function Behavioural({ state, setState, date, selectedId }) {
  const [view, setView] = useState('company')
  const [companyId, setCompanyId] = useState(packById[selectedId] ? selectedId : '')
  const [editing, setEditing] = useState(null)
  const [question, setQuestion] = useState(null)
  const pack = packById[companyId] || null
  const stories = liveStories(state.career)
  const targets = Object.entries(state.career.companies || {})
    .filter(([id, entry]) => packById[id] && (entry.bookmarked || (entry.status && entry.status !== 'not-interested')))
    .map(([id]) => id)
  const write = (competencies = []) => {
    setEditing({ id: newId(), competencies })
    setView('stories')
  }
  const practise = (item) => {
    setQuestion(item)
    setView('practice')
  }
  const saveFields = (id, fields) => setState((previous) => saveStory(previous, id, fields, Date.now()))
  return (
    <section className="case-studio behavioural" aria-label="Behavioural rounds">
      <div className="case-row">
        <div>
          <p className="eyebrow">Behavioural rounds</p>
          <h2>Values, stories and practice</h2>
        </div>
      </div>
      <p className="hint">
        Write STAR stories once and reuse them across companies. Company values come from each company’s own published pages. Practice questions are Stack’s
        industry-standard questions mapped to those values, not questions a company is reported to ask.
      </p>
      <CompanyPicker value={companyId} onChange={setCompanyId} stories={stories} targets={targets} />
      <div className="segments" role="group" aria-label="Behavioural view">
        {VIEWS.map(([id, label]) => (
          <button key={id} type="button" className={view === id ? 'selected' : ''} aria-pressed={view === id} onClick={() => setView(id)}>
            {label}
            {id === 'stories' && ` (${stories.length})`}
          </button>
        ))}
      </div>
      {view === 'company' && <CompanyPrep pack={pack} stories={stories} write={write} practise={practise} />}
      {view === 'stories' &&
        (editing ? (
          <StoryEditor
            key={editing.id}
            id={editing.id}
            initial={stories.find((story) => story.id === editing.id) || editing}
            exists={stories.some((story) => story.id === editing.id)}
            full={stories.length >= STORY_LIMIT}
            save={saveFields}
            remove={() => {
              setState((previous) => deleteStory(previous, editing.id, Date.now()))
              setEditing(null)
            }}
            onDone={() => setEditing(null)}
          />
        ) : (
          <StoryBank stories={stories} pack={pack} open={(id) => setEditing({ id })} write={write} />
        ))}
      {view === 'practice' && <Practice key={companyId} pack={pack} stories={stories} question={question} setQuestion={setQuestion} setState={setState} date={date} />}
    </section>
  )
}

function CompanyPicker({ value, onChange, stories, targets }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const panel = useId()
  const trigger = useRef(null)
  const selected = packById[value]
  const counts = useMemo(() => Object.fromEntries(packs.map((item) => [item.id, coverage(item, stories)])), [stories])
  const universal = useMemo(() => coverage(null, stories), [stories])
  const words = query.trim().toLowerCase()
  const match = (item) => !words || item.name.toLowerCase().includes(words) || item.framework.toLowerCase().includes(words)
  const mine = sortedPacks.filter((item) => targets.includes(item.id) && match(item))
  const rest = sortedPacks.filter((item) => !targets.includes(item.id) && match(item))
  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }
  const pick = (id) => {
    onChange(id)
    setQuery('')
    close()
  }
  const option = (item) => (
    <li key={item.id}>
      <button type="button" className="picker-option" aria-pressed={value === item.id} onClick={() => pick(item.id)}>
        <Avatar name={item.name} />
        <span>
          <strong>{item.name}</strong>
          <small>{item.framework}</small>
        </span>
        <span className="picker-count">
          {counts[item.id].covered}/{counts[item.id].total}
        </span>
      </button>
    </li>
  )
  const current = selected ? counts[selected.id] : universal
  return (
    <div className="company-picker" onKeyDown={(event) => event.key === 'Escape' && open && (event.stopPropagation(), close())}>
      <span className="field-label" id={`${panel}-label`}>
        Target company
      </span>
      <button ref={trigger} type="button" className="picker-trigger" aria-expanded={open} aria-controls={panel} aria-labelledby={`${panel}-label ${panel}-value`} onClick={() => setOpen(!open)}>
        <Avatar name={selected?.name} />
        <span id={`${panel}-value`}>
          <strong>{selected ? selected.name : 'Any company'}</strong>
          <small>
            {selected ? selected.framework : 'Universal framework'} · {current.covered} of {current.total} covered
          </small>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && (
        <div className="picker-panel" id={panel}>
          <label className="search-field">
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Search companies" placeholder="Search companies" value={query} onChange={(event) => setQuery(event.target.value)} autoFocus />
          </label>
          <ul className="picker-list" aria-label="Universal">
            <li>
              <button type="button" className="picker-option" aria-pressed={!value} onClick={() => pick('')}>
                <Avatar />
                <span>
                  <strong>Any company</strong>
                  <small>Universal framework · 15 competencies</small>
                </span>
                <span className="picker-count">
                  {universal.covered}/{universal.total}
                </span>
              </button>
            </li>
          </ul>
          {mine.length > 0 && (
            <>
              <p className="eyebrow">Your target companies</p>
              <ul className="picker-list" aria-label="Your target companies">
                {mine.map(option)}
              </ul>
            </>
          )}
          {rest.length > 0 && (
            <>
              <p className="eyebrow">{mine.length ? 'All packs' : `All packs (${rest.length})`}</p>
              <ul className="picker-list" aria-label="All packs">
                {rest.map(option)}
              </ul>
            </>
          )}
          {!mine.length && !rest.length && <p className="hint">No pack matches “{query}”. Other companies use the universal framework.</p>}
          {!targets.length && <p className="hint">Tip: mark companies in Career to list them first here.</p>}
        </div>
      )}
    </div>
  )
}

function Ring({ covered, total }) {
  const radius = 26
  const length = 2 * Math.PI * radius
  const share = total ? covered / total : 0
  return (
    <svg className="coverage-ring" viewBox="0 0 64 64" width="72" height="72" aria-hidden="true">
      <circle className="ring-track" cx="32" cy="32" r={radius} />
      <circle className="ring-fill" cx="32" cy="32" r={radius} strokeDasharray={`${share * length} ${length}`} transform="rotate(-90 32 32)" />
      <text x="32" y="37" textAnchor="middle">
        {Math.round(share * 100)}%
      </text>
    </svg>
  )
}

const CHIP = { gap: 'No story', story: null, practised: 'Practised' }

function CompanyPrep({ pack, stories, write, practise }) {
  const [gapsOnly, setGapsOnly] = useState(false)
  const result = coverage(pack, stories)
  const items = result.items.filter((item) => !gapsOnly || valueStatus(item) === 'gap')
  return (
    <>
      {pack && (
        <div className="callout">
          <p>
            <strong>
              {pack.name}: {pack.framework}
            </strong>{' '}
            · Source:{' '}
            <a href={pack.source.url} target="_blank" rel="noreferrer">
              {pack.source.title} <ExternalLink size={13} aria-hidden="true" />
            </a>{' '}
            (read {pack.source.accessedOn})
          </p>
          {pack.guidance && (
            <p>
              <strong>Official interview guidance:</strong> {pack.guidance.summary}{' '}
              <a href={pack.guidance.url} target="_blank" rel="noreferrer">
                {pack.guidance.title} <ExternalLink size={13} aria-hidden="true" />
              </a>
            </p>
          )}
          {pack.note && (
            <p>
              <strong>Note:</strong> {pack.note}
            </p>
          )}
          <p className="hint">Summaries are Stack’s paraphrase. Read the source before your interview; companies update their values.</p>
        </div>
      )}
      <div className="coverage-head">
        <Ring covered={result.covered} total={result.total} />
        <div>
          <p role="status">
            <strong>
              {result.covered} of {result.total}
            </strong>{' '}
            {pack ? 'values' : 'competencies'} covered by your stories.
          </p>
          <label className="case-check">
            <input type="checkbox" checked={gapsOnly} onChange={(event) => setGapsOnly(event.target.checked)} />
            Show gaps only
          </label>
        </div>
      </div>
      {!items.length && <p className="hint">No gaps: every {pack ? 'value' : 'competency'} has a story. Practise them next.</p>}
      <ol className="value-grid">
        {items.map((item) => {
          const status = valueStatus(item)
          return (
            <li className={`value-card status-${status}`} key={item.id}>
              <details>
                <summary>
                  <span className="item-title">
                    <strong>{item.name}</strong>
                    <small>{item.summary}</small>
                  </span>
                  <span className={`state-badge chip-${status}`}>{CHIP[status] || `${item.stories.length} ${item.stories.length === 1 ? 'story' : 'stories'}`}</span>
                </summary>
                <div className="behavioural-detail">
                  <p className="hint">Stack maps this to: {item.competencies.map((id) => competencyById[id].name).join(', ')}</p>
                  {item.stories.length > 0 && <p>Your stories: {item.stories.map((story) => story.title || 'Untitled').join(', ')}</p>}
                  <button type="button" className="secondary" onClick={() => write(item.competencies.slice(0, 2))}>
                    <Plus size={16} aria-hidden="true" /> Write a story for this
                  </button>
                  <ul className="plain-list">
                    {questionsFor(item.competencies).map((question) => (
                      <li key={question.id}>
                        <button type="button" className="text-button" onClick={() => practise(question)}>
                          {question.prompt}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            </li>
          )
        })}
      </ol>
    </>
  )
}

function StoryBank({ stories, pack, open, write }) {
  const gaps = coverage(pack, stories).items.filter((item) => !item.stories.length)
  return (
    <>
      <div className="case-row">
        <p className="hint">Aim for 8 to 12 strong stories. Each can cover up to {STORY_COMPETENCIES} competencies. Stories save as you type and sync if you sign in.</p>
        <button type="button" className="primary" onClick={() => write()}>
          <Plus size={16} aria-hidden="true" /> New story
        </button>
      </div>
      {gaps.length > 0 && stories.length > 0 && (
        <p className="hint" role="status">
          Not yet covered{pack ? ` for ${pack.name}` : ''}: {gaps.map((item) => item.name).join(', ')}.
        </p>
      )}
      {stories.length ? (
        <ol className="item-list">
          {stories.map((story) => (
            <li className="item" key={story.id}>
              <button type="button" className="item-head" onClick={() => open(story.id)}>
                <BookOpen size={19} aria-hidden="true" />
                <span className="item-title">
                  <strong>{story.title || 'Untitled story'}</strong>
                  <small>{story.competencies.map((id) => competencyById[id]?.name).filter(Boolean).join(' · ') || 'No competencies tagged'}</small>
                </span>
                <span className={`state-badge ${story.practiced ? 'chip-practised' : 'chip-story'}`}>{story.practiced ? `Practised ${story.practiced}` : 'Not practised'}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <div className="empty-guide">
          <h3>Write your first story in 10 minutes</h3>
          <ol>
            <li>Pick a real piece of work: a pipeline you built, a failure you fixed or a disagreement you resolved.</li>
            <li>Keep the situation short, then spend most of the story on what <em>you</em> did and why.</li>
            <li>End with a number and one thing you learned.</li>
          </ol>
          <figure className="callout example-story">
            <figcaption className="eyebrow">Example · not your story</figcaption>
            <p>
              <strong>Situation:</strong> Our daily revenue dashboard showed 4% more than finance’s ledger for a week.
            </p>
            <p>
              <strong>Task:</strong> I owned the orders pipeline and had to find the gap before month-end close.
            </p>
            <p>
              <strong>Action:</strong> I compared row counts by load date, found late events loaded twice, and added a dedupe on order_id and event time.
              I chose a MERGE over a full reload to keep the 30-minute SLA.
            </p>
            <p>
              <strong>Result:</strong> The variance fell to 0, and a new row-count check has caught two duplicate loads since.
            </p>
            <p>
              <strong>Learned:</strong> I now add reconciliation checks before a table is published.
            </p>
          </figure>
          <button type="button" className="primary" onClick={() => write()}>
            <Plus size={16} aria-hidden="true" /> Write my first story
          </button>
        </div>
      )}
    </>
  )
}

function StoryEditor({ id, initial, exists, full, save, remove, onDone }) {
  const [fields, setFields] = useState(() => ({
    title: initial.title || '',
    competencies: initial.competencies || [],
    ...Object.fromEntries(STEPS.map(([field]) => [field, initial[field] || ''])),
  }))
  const [step, setStep] = useState(0)
  const [saved, setSaved] = useState(exists ? 'Saved' : '')
  const latest = useRef(fields)
  const dirty = useRef(false)
  const persist = useRef(null)
  const blocked = full && !exists
  useEffect(() => {
    persist.current = () => {
      if (!dirty.current || blocked) return
      const value = latest.current
      if (!value.title.trim() && !STEPS.some(([field]) => value[field].trim())) return
      save(id, value)
      dirty.current = false
    }
  })
  useEffect(() => {
    if (!dirty.current) return
    const timer = setTimeout(() => {
      persist.current()
      setSaved('Saved')
    }, AUTOSAVE_MS)
    return () => clearTimeout(timer)
  }, [fields])
  useEffect(() => () => persist.current?.(), [])
  const change = (patch) => {
    const next = { ...latest.current, ...patch }
    latest.current = next
    dirty.current = true
    setSaved('Saving…')
    setFields(next)
  }
  const toggle = (competency) =>
    change({ competencies: fields.competencies.includes(competency) ? fields.competencies.filter((item) => item !== competency) : [...fields.competencies, competency] })
  const { hints, seconds } = storyHints(fields)
  const [field, label, hint] = STEPS[step]
  const fieldHints = hints.filter((item) => item.field === field)
  return (
    <form className="behavioural-form" aria-label="STAR story" onSubmit={(event) => event.preventDefault()}>
      <div className="case-row">
        <button
          type="button"
          className="text-button back"
          onClick={() => {
            persist.current()
            onDone()
          }}
        >
          <ArrowLeft size={16} aria-hidden="true" /> All stories
        </button>
        <span className="hint" role="status" aria-live="polite">
          {blocked ? `The story bank holds up to ${STORY_LIMIT} stories. Delete one to add another.` : saved}
        </span>
      </div>
      <label className="field-label">
        Title
        <input value={fields.title} maxLength={STORY_TEXT.title} onChange={(event) => change({ title: event.target.value })} placeholder="Late orders broke the finance dashboard" />
      </label>
      <details className="details-block" open={!fields.competencies.length || undefined}>
        <summary>
          Competencies ({fields.competencies.length} of {STORY_COMPETENCIES})
          {fields.competencies.length > 0 && `: ${fields.competencies.map((item) => competencyById[item]?.name).filter(Boolean).join(', ')}`}
        </summary>
        <fieldset className="competency-grid">
          <legend className="sr-only">Competencies</legend>
          {COMPETENCIES.map((item) => (
            <label className="case-check" key={item.id}>
              <input type="checkbox" checked={fields.competencies.includes(item.id)} disabled={!fields.competencies.includes(item.id) && fields.competencies.length >= STORY_COMPETENCIES} onChange={() => toggle(item.id)} />
              {item.name}
            </label>
          ))}
        </fieldset>
      </details>
      <ol className="stepper" aria-label="STAR steps">
        {STEPS.map(([key, name], index) => (
          <li key={key}>
            <button type="button" className={fields[key].trim() ? 'filled' : ''} aria-current={index === step ? 'step' : undefined} onClick={() => setStep(index)}>
              <span aria-hidden="true">{fields[key].trim() ? <Check size={13} /> : index + 1}</span>
              {name}
            </button>
          </li>
        ))}
      </ol>
      <div className="field-label">
        <label htmlFor={`story-${field}`}>{label}</label>
        <small className="hint" id={`story-${field}-hint`}>
          {hint}
        </small>
        <textarea
          id={`story-${field}`}
          aria-describedby={`story-${field}-hint`}
          rows={field === 'action' ? 6 : 4}
          maxLength={STORY_TEXT[field]}
          value={fields[field]}
          onChange={(event) => change({ [field]: event.target.value })}
        />
        {fieldHints.map((item) => (
          <small key={item.text} className="story-hint">
            {item.text}
          </small>
        ))}
      </div>
      <div className="button-row">
        <button type="button" className="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>
          <ArrowLeft size={16} aria-hidden="true" /> Back
        </button>
        {step < STEPS.length - 1 ? (
          <button type="button" className="primary" onClick={() => setStep(step + 1)}>
            Next: {STEPS[step + 1][1]} <ArrowRight size={16} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="primary"
            onClick={() => {
              persist.current()
              onDone()
            }}
          >
            <Check size={16} aria-hidden="true" /> Done
          </button>
        )}
        {exists && (
          <button type="button" className="danger-button" onClick={remove}>
            <Trash2 size={16} aria-hidden="true" /> Delete
          </button>
        )}
      </div>
      <section className="story-quality" aria-label="Story check">
        <p>
          <strong>About {spoken(seconds)} spoken</strong> <span className="hint">· aim for 2 to 3 minutes</span>
        </p>
        {hints.length ? (
          <ul className="plain-list">
            {hints.map((item) => (
              <li key={item.text}>{item.text}</li>
            ))}
          </ul>
        ) : (
          <p className="hint">{seconds ? 'No issues spotted. Hints are suggestions only.' : 'Hints appear as you write. They never block saving.'}</p>
        )}
      </section>
    </form>
  )
}

function Practice({ pack, stories, question, setQuestion, setState, date }) {
  const [seconds, setSeconds] = useState(0)
  const [running, setRunning] = useState(false)
  const [checks, setChecks] = useState([])
  const [storyId, setStoryId] = useState('')
  const [practised, setPractised] = useState('')
  const [weakest, setWeakest] = useState(false)
  const next = useRef(null)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => clearInterval(timer)
  }, [running])
  useEffect(() => {
    next.current = () => {
      setQuestion(nextQuestion(pack, stories, question?.id, Math.random, { weakest }))
      setSeconds(0)
      setRunning(false)
      setChecks([])
      setStoryId('')
      setPractised('')
    }
  })
  useEffect(() => {
    if (!question) return
    const onKey = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || typing(event.target) || document.querySelector('dialog[open]')) return
      if (event.key === ' ') {
        event.preventDefault()
        setRunning((value) => !value)
      } else if (event.key === 'n' || event.key === 'N') {
        event.preventDefault()
        next.current()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [question])
  const mode = (
    <label className="case-check">
      <input type="checkbox" checked={weakest} onChange={(event) => setWeakest(event.target.checked)} />
      Practise my weakest {pack ? 'values' : 'competencies'}
    </label>
  )
  if (!question)
    return (
      <div className="practice-start">
        <p>Get a question{pack ? ` mapped to ${pack.name}’s values` : ''}, answer aloud for 2 to 3 minutes, then check your answer against the STAR list.</p>
        {mode}
        <button type="button" className="primary" onClick={() => next.current()}>
          <Shuffle size={16} aria-hidden="true" /> Get a question
        </button>
      </div>
    )
  const matching = stories.filter((story) => story.competencies.includes(question.competency))
  const values = valuesFor(pack, question)
  return (
    <article className="practice-card">
      <p className="eyebrow">
        {competencyById[question.competency].name}
        {values.length > 0 && ` · ${pack.name}: ${values.join(', ')}`} · Industry-standard practice
      </p>
      <h3 className="lab-prompt">{question.prompt}</h3>
      <div className={`practice-timer ${seconds > 180 ? 'over' : seconds >= 120 ? 'target' : ''}`}>
        <span className="behavioural-clock" role="timer" aria-label="Answer time">
          {clock(seconds)}
        </span>
        <div className="timer-track" aria-hidden="true">
          <span className="timer-fill" style={{ width: `${Math.min(100, (seconds / TIMER_SCALE) * 100)}%` }} />
          <i style={{ left: '50%' }}>2:00</i>
          <i style={{ left: '75%' }}>3:00</i>
        </div>
        <div className="button-row">
          <button type="button" className="primary" onClick={() => setRunning(!running)}>
            {running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {running ? 'Pause' : seconds ? 'Resume' : 'Start answering'}
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setSeconds(0)
              setRunning(false)
            }}
          >
            <RotateCcw size={16} aria-hidden="true" /> Reset
          </button>
        </div>
        <p className="hint">Shortcuts: Space starts or pauses, N gives the next question.</p>
      </div>
      {seconds > 180 && (
        <p className="hint" role="status">
          Over 3 minutes. Tighten the situation and lead with your actions.
        </p>
      )}
      {matching.length ? (
        <label className="field-label">
          Story to use
          <select value={storyId} onChange={(event) => setStoryId(event.target.value)}>
            <option value="">Choose one of your stories</option>
            {matching.map((story) => (
              <option key={story.id} value={story.id}>
                {story.title || 'Untitled story'} · {story.practiced ? `practised ${story.practiced}` : 'not practised yet'}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="hint">No story tagged {competencyById[question.competency].name} yet. Answer from memory, then add it to your story bank.</p>
      )}
      <details className="details-block">
        <summary>What a strong answer shows</summary>
        <p>{question.strong}</p>
      </details>
      <fieldset className="case-rubric">
        <legend>Self-check · what did your answer include?</legend>
        {STAR_CHECKS.map((line) => (
          <label className="case-check" key={line}>
            <input type="checkbox" checked={checks.includes(line)} onChange={() => setChecks(checks.includes(line) ? checks.filter((item) => item !== line) : [...checks, line])} />
            {line}
          </label>
        ))}
        <p role="status">
          {checks.length} of {STAR_CHECKS.length} covered.{checks.length === STAR_CHECKS.length ? ' Strong answer. Try the next question.' : ' Use the unchecked points and answer again.'}
        </p>
        <Meter value={(checks.length / STAR_CHECKS.length) * 100} label="Self-check" />
      </fieldset>
      {mode}
      <div className="button-row">
        {storyId && (
          <button
            type="button"
            className="secondary"
            disabled={practised === storyId}
            onClick={() => {
              setState((previous) => markPracticed(previous, storyId, date, Date.now()))
              setPractised(storyId)
            }}
          >
            {practised === storyId ? 'Marked as practised' : 'Mark story as practised today'}
          </button>
        )}
        <button type="button" className="primary" onClick={() => next.current()}>
          <Shuffle size={16} aria-hidden="true" /> Next question
        </button>
      </div>
    </article>
  )
}
