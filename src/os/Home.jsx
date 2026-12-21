import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarCheck2, CheckCircle2, Clock3, Focus as FocusIcon, History, Lightbulb, Pause, Play, RotateCcw, SkipForward, Sparkles, Target, Undo2, X } from 'lucide-react'
import { addDays } from '../engine.mjs'
import { today as computeToday, indexEvents, streak, TIME_OPTIONS, typicalMinutes, goalById, GOALS, TRACK_SHARE } from './engine.mjs'
import { describe, skillName } from './describe.mjs'
import { unitById } from '../data/os/units.mjs'
import { dueReviews } from '../lab/mastery.mjs'
import { actionsFor } from './actions.mjs'
import { dayOutline, dayFocus, completion, consistency, recommendations, resumeTarget, skipKey, dueCardCount } from './learn.mjs'
import { dueRevisions } from './revision.mjs'
import { BlockCard, Meter } from './ui.jsx'

const hours = (minutes) => (minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60 ? `${minutes % 60}m` : ''}`.trim() : `${minutes}m`)
const greeting = (hour) => (hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening')
const PHASE_ICON = { revise: History, learn: Lightbulb, practice: Target, interview: Sparkles, build: CalendarCheck2 }

function TimePicker({ now, typical, onPick }) {
  const [custom, setCustom] = useState('')
  const [editing, setEditing] = useState(!now.chosen)
  if (!editing)
    return (
      <div className="time-chosen">
        <Clock3 size={16} aria-hidden="true" />
        <span>
          Today: <b>{hours(now.budget)}</b>. The plan below fits it.
        </span>
        <button className="text-button" onClick={() => setEditing(true)}>
          Change
        </button>
      </div>
    )
  const pick = (minutes) => {
    onPick(minutes)
    setEditing(false)
  }
  const customValue = Number(custom)
  return (
    <section className="time-picker compact" aria-labelledby="time-title">
      <h2 id="time-title">How much time do you realistically have today?</h2>
      <p className="hint">Until you choose, the plan assumes your usual {hours(typical)}. A plan you finish beats a plan you abandon.</p>
      <div className="segments time-options">
        {TIME_OPTIONS.map((minutes) => (
          <button key={minutes} className={now.chosen && now.budget === minutes ? 'selected' : ''} onClick={() => pick(minutes)}>
            {hours(minutes)}
          </button>
        ))}
      </div>
      <form
        className="custom-time"
        onSubmit={(event) => {
          event.preventDefault()
          if (customValue >= 10 && customValue <= 720) pick(Math.round(customValue))
        }}
      >
        <label>
          Custom minutes
          <input type="number" min="10" max="720" step="5" inputMode="numeric" value={custom} onChange={(event) => setCustom(event.target.value)} />
        </label>
        <button className="secondary" disabled={!(customValue >= 10 && customValue <= 720)}>
          Use
        </button>
      </form>
    </section>
  )
}

export default function Home({ state, setState, date, navigate, openSettings }) {
  const os = state.os
  const [pulled, setPulled] = useState(false)
  const [focus, setFocus] = useState(false)
  const now = useMemo(() => computeToday(state, date), [state, date])
  const ix = useMemo(() => indexEvents(os), [os])
  const actions = actionsFor(setState, date)
  const st = streak(os, date)
  const days = consistency(os, date)
  const ready = now.readiness
  const next = now.next
  const info = next && describe(next, ix.has)
  const outline = dayOutline(now.blocks)
  const topic = dayFocus(now.blocks, ix.has)
  const done = completion(now.blocks)
  const resume = resumeTarget(state, now)
  const advice = useMemo(() => recommendations(state, date, now), [state, date, now])
  const goal = goalById[state.settings.goal] || GOALS[0]
  const name = state.settings.name?.trim()
  const nextTopic = now.plan.days.slice(1).flatMap((day) => day.blocks).find((block) => block.kind === 'learn')
  const reviseBlock = now.blocks.find((block) => block.kind === 'revise')
  const dueUnits = dueRevisions(indexEvents(os, addDays(date, -1)), date)
  const resolves = dueReviews(state.lab, date).length
  const cards = dueCardCount(state, date)
  const revisionCount = dueUnits.length + resolves + cards
  const skipped = os.skip?.[date] || []
  const focusSkill = os.focus?.[date] || ''

  // One primary action: resume a half-finished lesson, else open the next block where it is done.
  const start = () => {
    if (resume?.kind === 'lesson') return navigate('learn', resume.unitId)
    if (!next) return
    if (next.kind === 'learn') return navigate('learn', next.unitId)
    if (next.kind === 'lab') return navigate('practice', next.problemId)
    if (next.kind === 'revise') return navigate('revise')
    document.getElementById(`block-${now.blocks.indexOf(next)}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const startLabel = resume?.kind === 'lesson' ? `Resume: ${resume.title}` : done.percent > 0 ? 'Continue learning' : 'Start learning'

  return (
    <div className="home today">
      {focus && (
        <FocusMode onClose={() => setFocus(false)} done={now.blocks.filter((block) => block.done).length} total={now.blocks.length}>
          {next && (
            <FocusBlock key={`${next.kind}-${now.blocks.indexOf(next)}`} minutes={info.minutes}>
              <BlockCard block={next} ix={ix} date={date} actions={actions} navigate={(...args) => { setFocus(false); navigate(...args) }} done={false} defaultOpen proofs={os.proofs} lab={state.lab} />
            </FocusBlock>
          )}
        </FocusMode>
      )}

      <header className="today-hero">
        <p className="eyebrow">{new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1>
          {greeting(new Date().getHours())}
          {name ? `, ${name}` : ''}
          <span className="mint">.</span>
        </h1>
        <p className="page-subtitle">
          Your learning plan for today. Goal: <b>{goal.label}</b>{' '}
          <button className="text-button inline" onClick={openSettings}>
            Change goal
          </button>
        </p>
      </header>

      {now.comeback && (
        <div className="alert banner-warm" role="status">
          <div>
            <strong>Welcome back.</strong> You were away {now.missed} days. Nothing was dropped and there is no deadline to catch up with. Start with the first step only, then decide.
          </div>
        </div>
      )}

      <section className="plan-card" aria-labelledby="plan-title">
        <div className="plan-top">
          <div>
            <p className="eyebrow" id="plan-title">
              TODAY'S FOCUS
            </p>
            <h2 className="plan-focus">{topic ? topic.title : 'Everything for today is done'}</h2>
            <p className="plan-meta">
              {topic?.topic && <span>{topic.topic}</span>}
              <span>
                <Clock3 size={14} aria-hidden="true" /> Estimated {hours(done.minutes)}
              </span>
              {now.plan.focus && <span>Focus: {skillName(now.plan.focus)}</span>}
            </p>
          </div>
          <div className="ring" role="img" aria-label={`Today ${done.percent}% complete`} style={{ '--p': done.percent }}>
            <span>{done.percent}%</span>
          </div>
        </div>

        <ol className="plan-steps" aria-label="Your plan">
          {outline.map((step, index) => {
            const Icon = PHASE_ICON[step.phase]
            const complete = step.done === step.total
            return (
              <li key={step.phase} className={complete ? 'is-done' : ''}>
                <span className="step-no" aria-hidden="true">
                  {complete ? <CheckCircle2 size={18} /> : index + 1}
                </span>
                <Icon size={16} aria-hidden="true" />
                <span className="step-label">
                  {step.label}
                  {step.total > 1 && <small> · {step.total} items</small>}
                </span>
                <span className="step-min">{step.minutes} min</span>
                <span className="sr-only">{complete ? 'done' : `${step.done} of ${step.total} done`}</span>
              </li>
            )
          })}
        </ol>

        {next ? (
          <div className="next-up">
            <p className="eyebrow">{resume?.kind === 'lesson' ? `PICK UP WHERE YOU LEFT OFF · STEP ${resume.step + 1}` : `NEXT · ${info.label.toUpperCase()} · ${info.minutes} MIN`}</p>
            <h3 id="mission-title">{resume?.kind === 'lesson' ? resume.title : info.title}</h3>
            <p className="why">
              {resume?.kind === 'lesson' ? (
                <>
                  <b>Why:</b> you opened this lesson and stopped before the mastery check. Finishing it first keeps the next lessons in its track unblocked. After it: {info.title}.
                </>
              ) : (
                <>
                  <b>Why:</b> {info.why}
                </>
              )}
            </p>
            <div className="mission-actions">
              <button className="primary start" onClick={start}>
                {startLabel} <ArrowRight size={17} />
              </button>
              <button className="secondary" onClick={() => setFocus(true)}>
                <FocusIcon size={17} /> Focus mode
              </button>
            </div>
          </div>
        ) : (
          <div className="next-up done">
            <h3 id="mission-title">All blocks done.</h3>
            <p>Rest is part of the plan. {nextTopic ? `Next up: ${unitById[nextTopic.unitId].subtopic}.` : ''}</p>
            {now.pullNext && !pulled && (
              <button className="secondary" onClick={() => setPulled(true)}>
                Pull the next topic forward <ArrowRight size={17} />
              </button>
            )}
          </div>
        )}

        <TimePicker key={`${date}-${now.chosen}`} now={now} typical={typicalMinutes(state.settings, date)} onPick={actions.daily} />

        <details className="plan-controls">
          <summary>Adjust today's plan</summary>
          <label className="field-label">
            Focus on one skill today
            <select value={focusSkill} onChange={(event) => actions.focus(event.target.value)}>
              <option value="">Balanced (recommended)</option>
              {Object.keys(TRACK_SHARE).map((id) => (
                <option key={id} value={id}>
                  {skillName(id)}
                </option>
              ))}
            </select>
          </label>
          <p className="hint">Prerequisites still apply: a lesson is never planned before the one it builds on. Skips and focus apply to today only and never change your evidence.</p>
          {(skipped.length > 0 || focusSkill) && (
            <button className="secondary" onClick={actions.resetToday}>
              <RotateCcw size={16} /> Undo today's changes
            </button>
          )}
        </details>
      </section>

      <section className="stat-row" aria-label="Progress at a glance">
        <div className="stat">
          <span className="stat-label">Today</span>
          <b>{done.percent}%</b>
          <Meter value={done.percent} band={{ id: done.percent >= 75 ? 'green' : 'yellow' }} label="Today's completion" />
          <small>
            {hours(done.done)} of {hours(done.minutes)}
          </small>
        </div>
        <div className="stat">
          <span className="stat-label">This week</span>
          <b>{days.week}/7 days</b>
          <small>{days.month} active days in the last 4 weeks</small>
        </div>
        <div className="stat status-row">
          <span className="stat-label">Streak</span>
          <b>{st.current}-day streak</b>
          <small>{st.current ? `Best ${st.best}.` : 'A missed day never erases your progress.'}</small>
        </div>
        <button className="stat" onClick={() => navigate('progress')}>
          <span className="stat-label">Overall mastery</span>
          <b>{ready.overall}%</b>
          <small>Evidence-based · see Progress</small>
        </button>
        {nextTopic && (
          <button className="stat" onClick={() => navigate('learn', nextTopic.unitId)}>
            <span className="stat-label">Next topic</span>
            <b className="stat-text">{unitById[nextTopic.unitId].subtopic}</b>
            <small>{skillName(unitById[nextTopic.unitId].skill)}</small>
          </button>
        )}
      </section>

      <div className="two-col">
        <section className="panel revision-panel" aria-labelledby="revision-title">
          <p className="eyebrow">SPACED REVISION</p>
          <h2 id="revision-title">Revision for today</h2>
          {revisionCount ? (
            <>
              <p>
                {dueUnits.length} concept{dueUnits.length === 1 ? '' : 's'} to recall
                {resolves ? `, ${resolves} graded re-solve${resolves === 1 ? '' : 's'}` : ''}
                {cards ? `, ${cards} recall card${cards === 1 ? '' : 's'}` : ''}.
              </p>
              <ol className="compact-list">
                {dueUnits.slice(0, 3).map((item) => (
                  <li key={item.unitId}>
                    {unitById[item.unitId].subtopic}
                    {item.weak && <span className="tag-weak">weak</span>}
                  </li>
                ))}
              </ol>
              <button className="primary" onClick={() => navigate('revise')}>
                Start revision <ArrowRight size={17} />
              </button>
            </>
          ) : (
            <p className="hint">Nothing is due. Lessons come back here 1 day after you study them, then after 3, 7, 14, 30 and 60 days while you recall them well.</p>
          )}
          {reviseBlock && !reviseBlock.done && <p className="micro">{reviseBlock.unitIds.length} of them are in today's plan.</p>}
        </section>

        <section className="panel" aria-labelledby="why-title">
          <p className="eyebrow">EXPLAINED, FROM YOUR EVIDENCE</p>
          <h2 id="why-title">Why this plan</h2>
          {advice.length ? (
            <ul className="advice">
              {advice.map((item) => (
                <li key={item.id}>
                  <strong>{item.title}</strong>
                  <small>{item.reason}</small>
                  <button className="text-button" onClick={() => navigate(item.action.tab, item.action.sub)}>
                    {item.action.label} <ArrowRight size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">Lessons follow prerequisite order; weaker skills and skills you skipped this week get more time.</p>
          )}
        </section>
      </div>

      <section aria-labelledby="today-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">
              PLAN DETAILS · {now.blocks.filter((block) => block.done).length}/{now.blocks.length} DONE
            </p>
            <h2 id="today-title">Step by step</h2>
          </div>
        </div>
        {now.day.free >= 10 && <p className="hint">{now.day.free} minutes are unplanned: nothing small enough fits. Use them for recall cards or rest.</p>}
        <div className="blocks">
          {now.blocks.map((block, index) => (
            <div id={`block-${index}`} key={`${block.kind}-${index}-${block === next}`} className="block-wrap">
              <BlockCard block={block} ix={ix} date={date} actions={actions} navigate={navigate} done={block.done} defaultOpen={false} proofs={os.proofs} lab={state.lab} />
              {!block.done && !block.extra && (
                <button className="text-button skip" onClick={() => actions.skip(skipKey(block), true)} aria-label={`Skip today: ${describe(block, ix.has).title}`}>
                  <SkipForward size={14} /> Skip today
                </button>
              )}
            </div>
          ))}
          {pulled && now.pullNext && (
            <BlockCard block={{ kind: 'learn', unitId: now.pullNext, minutes: unitById[now.pullNext].minutes, stretch: true }} ix={ix} date={date} actions={actions} navigate={navigate} defaultOpen />
          )}
        </div>
        {skipped.length > 0 && (
          <p className="hint skipped-note">
            Skipped today: {skipped.length} item{skipped.length === 1 ? '' : 's'}. They come back in the coming days.{' '}
            <button className="text-button inline" onClick={actions.resetToday}>
              <Undo2 size={14} /> Undo
            </button>
          </p>
        )}
      </section>
    </div>
  )
}

// Full-screen view of one block: no nav, scores or badges, one calm accent colour.
function FocusMode({ onClose, done, total, children }) {
  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.classList.add('no-scroll')
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('no-scroll')
    }
  }, [onClose])
  return (
    <div className="focus-mode" role="dialog" aria-modal="true" aria-label="Focus mode">
      <div className="focus-top">
        <span>
          Block {Math.min(done + 1, total)} of {total}
        </span>
        <button className="secondary" onClick={onClose}>
          <X size={16} /> Exit focus
        </button>
      </div>
      {children || (
        <div className="focus-done">
          <h2>All blocks done.</h2>
          <p>Close the laptop. Sleep is when it sticks.</p>
        </div>
      )}
    </div>
  )
}

function FocusBlock({ minutes, children }) {
  const [left, setLeft] = useState(minutes * 60)
  const [running, setRunning] = useState(false)
  useEffect(() => {
    if (!running) return undefined
    const end = Date.now() + left * 1000
    const id = setInterval(() => {
      const rest = Math.max(0, Math.round((end - Date.now()) / 1000))
      setLeft(rest)
      if (!rest) setRunning(false)
    }, 1000)
    return () => clearInterval(id)
    // `left` is read once when the timer starts; including it would restart the interval every second.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running])
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return (
    <>
      <div className="focus-timer">
        <span className="mono" role="timer" aria-label="Time left in this block">
          {mm}:{ss}
        </span>
        <button className="primary" onClick={() => setRunning(!running)} disabled={!left}>
          {running ? <Pause size={17} /> : <Play size={17} />} {running ? 'Pause' : left === minutes * 60 ? 'Start timer' : 'Resume'}
        </button>
      </div>
      {!left && <p className="hint">Time is up. Finish the current step, tick what you did, and move on.</p>}
      {children}
    </>
  )
}
