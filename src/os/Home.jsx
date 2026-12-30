import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { mondayOf } from '../engine.mjs'
import { ArrowRight, CalendarCheck2, CheckCircle2, Clock3, Focus as FocusIcon, History, Lightbulb, Pause, Play, RotateCcw, SkipForward, Sparkles, Target, Undo2, X } from 'lucide-react'
import { today as computeToday, indexEvents, streak, TIME_OPTIONS, typicalMinutes, goalById, GOALS, LEVELS, TRACK_SHARE, weeklyWins, milestones, nextCheckpoint } from './engine.mjs'
import { SESSION_MODES } from './validate.mjs'
import { describe, skillName } from './describe.mjs'
import { unitById } from '../data/os/units.mjs'
import { dueReviews, independentPass } from '../lab/mastery.mjs'
import { actionsFor } from './actions.mjs'
import { dayOutline, completion, consistency, recommendations, resumeTarget, skipKey, dueCardCount, lessonSteps } from './learn.mjs'
import { dueRevisions } from './revision.mjs'
import { BlockCard } from './ui.jsx'

const hours = (minutes) => (minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60 ? `${minutes % 60}m` : ''}`.trim() : `${minutes}m`)
const greeting = (hour) => (hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening')
const PHASE_ICON = { revise: History, learn: Lightbulb, practice: Target, interview: Sparkles, build: CalendarCheck2 }

function PipelineArt() {
  return (
    <svg className="pipeline-art" viewBox="0 0 300 204" fill="none" aria-hidden="true">
      <g stroke="#7bdcb3" opacity=".54" strokeDasharray="3 5">
        <path d="M10 101l62 36 87-50 86 49 45-26M47 45l89 51 108-63M100 8v59m148 11v60M58 105v58l55 31M126 175l37 21 82-48" />
      </g>
      {[[37,88],[243,61],[254,149]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M-16 0v13L0 22l16-9V0" fill="#175446" stroke="#6cc9a6" />
          <path d="M0-9L16 0 0 9-16 0Z" fill="#7cddba" />
          <path d="M0 9v13" stroke="#9deaca" />
        </g>
      ))}
      {[['#367b6b', '#124338'], ['#81d8b2', '#2a6757'], ['#d8f5bf', '#559882']].map(([top, side], i) => (
        <g key={top} transform={`translate(144 ${136 - i * 36})`}>
          <path d="M-70 0v12l70 39 70-39V0" fill={side} stroke={top} strokeLinejoin="round" />
          <path d="M0 39v12l70-39V0" fill="#091d1f" opacity=".28" />
          <path d="M0-39L70 0 0 39-70 0Z" fill={top} stroke={top} strokeLinejoin="round" />
          <path d="M-55 14l16 9m5 3 6 3" stroke="#d6f9d9" strokeWidth="2" strokeLinecap="round" />
        </g>
      ))}
      <g stroke="#559882" strokeWidth="1.5">
        <path d="M99 63l45 25 45-25-45-25zM114 55l45 25M129 47l45 25M114 71l45-25M129 79l45-25" />
      </g>
      <path d="M144 38l15 8-15 9-15-9zM144 72l15 8-15 8-15-8z" fill="#357d63" />
      <path d="M208 15v19m-9-10h18M66 63v14m-7-7h14" stroke="#f7d389" strokeWidth="2" strokeLinecap="round" />
      <circle cx="246" cy="32" r="4" fill="#f7d389" /><circle cx="58" cy="163" r="3" fill="#b7c9fa" />
    </svg>
  )
}

function TimePicker({ now, typical, onPick }) {
  const [custom, setCustom] = useState('')
  const [customOpen, setCustomOpen] = useState(false)
  const [editing, setEditing] = useState(!now.chosen)
  if (!editing)
    return (
      <div className="time-chosen">
        <Clock3 size={16} aria-hidden="true" />
        <span>Today: <b>{hours(now.budget)}</b>. The plan below fits it.</span>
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
      <p className="hint">Using your usual {hours(typical)}. Choose a different time for today.</p>
      <div className="segments time-options">
        {TIME_OPTIONS.map((minutes) => (
          <button key={minutes} className={now.chosen && now.budget === minutes ? 'selected' : ''} onClick={() => pick(minutes)}>
            {hours(minutes)}
          </button>
        ))}
        <button aria-expanded={customOpen} onClick={() => setCustomOpen(!customOpen)}>Custom</button>
      </div>
      {customOpen && <form
        className="custom-time"
        onSubmit={(event) => {
          event.preventDefault()
          if (Number.isInteger(customValue) && customValue >= 10 && customValue <= 720) pick(customValue)
        }}
      >
        <label>
          Custom minutes
          <input type="number" min="10" max="720" step="1" inputMode="numeric" value={custom} onChange={(event) => setCustom(event.target.value)} />
        </label>
        <button className="secondary" disabled={!Number.isInteger(customValue) || customValue < 10 || customValue > 720}>
          Use
        </button>
      </form>}
    </section>
  )
}

export default function Home({ state, setState, date, navigate, openSettings, focus, setFocus }) {
  const os = state.os
  const [pulled, setPulled] = useState(null)
  const now = useMemo(() => computeToday(state, date), [state, date])
  const ix = useMemo(() => indexEvents(os), [os])
  const actions = actionsFor(setState, date)
  const st = streak(os, date)
  const days = consistency(os, date)
  const ready = now.readiness
  const checkpoint = useMemo(() => nextCheckpoint(milestones(state, date, ready.overall), state.settings.level), [state, date, ready.overall])
  const next = now.next
  const planned = now.blocks.filter((block) => !block.extra)
  const stretch = pulled && !planned.some((block) => block.unitId === pulled) && unitById[pulled]
  const stretchRef = useRef(null)
  useLayoutEffect(() => {
    if (stretch) stretchRef.current?.querySelector('.block-head')?.focus()
  }, [stretch])
  const info = next && describe(next, ix.has)
  const outline = dayOutline(now.blocks)
  const done = completion(now.blocks)
  const resume = resumeTarget(state, now)
  const mode = os.modes?.[date] || 'balanced'
  const level = LEVELS.find((item) => item.id === state.settings.level)
  const lesson = resume?.kind === 'lesson' && unitById[resume.unitId]
  const draft = resume?.kind === 'draft'
  const interview = resume?.kind === 'interview'
  const resuming = Boolean(lesson || draft || interview)
  const guided = level.id === 'beginner' && !state.lab.attempts.length && !os.events.length && mode === 'balanced' && !resuming
  const title = guided ? 'Read your first data table' : resuming ? resume.title : info?.title
  const remaining = lesson && lessonSteps(lesson, level.id).slice(resume.step)
  const estimate = guided ? 5 : lesson ? remaining.reduce((sum, step) => sum + step.minutes, 0) : draft ? resume.minutes : info?.minutes
  const wins = weeklyWins(os, date)
  const intention = state.weekly[mondayOf(date)]?.practice?.trim()
  const advice = useMemo(() => recommendations(state, date, now), [state, date, now])
  const goal = goalById[state.settings.goal] || GOALS[0]
  const name = state.settings.name?.trim()
  const nextTopic = now.plan.days.slice(1).flatMap((day) => day.blocks).find((block) => block.kind === 'learn')
  const graded = new Set(state.lab.attempts.filter(independentPass).map((item) => item.id))
  const reviseBlock = now.blocks.find((block) => block.kind === 'revise')
  const dueUnits = dueRevisions(ix, date).filter((item) => !ix.on(`rv:${item.unitId}`, date))
  const resolves = dueReviews(state.lab, date).length
  const cards = dueCardCount(state, date)
  const revisionCount = dueUnits.length + resolves + cards
  const skipped = os.skip?.[date] || []
  const focusSkill = os.focus?.[date] || ''

  // One primary action: resume a half-finished lesson, else open the next block where it is done.
  const start = () => {
    if (interview) return navigate('interview', resume.sub)
    if (guided) return navigate('practice', 'foundation')
    if (draft) return navigate('practice', resume.problemId)
    if (resume?.kind === 'lesson') return navigate('learn', resume.unitId)
    if (!next) return
    if (next.kind === 'learn') return navigate('learn', next.unitId)
    if (next.kind === 'lab') return navigate('practice', next.problemId)
    if (next.kind === 'revise') return next.unitIds.length ? navigate('revise') : navigate('interview', 'recall')
    if (next.kind === 'drill') return navigate('interview', 'recall')
    if (next.kind === 'mock') return navigate('interview', `mock:${next.mockId}`)
    if (next.kind === 'project') return navigate('build', next.chunks.find((chunk) => !ix.has(`t:${chunk.taskId}`))?.taskId)
    const button = document.querySelector(`#block-${now.blocks.indexOf(next)} .block-head`)
    if (button?.getAttribute('aria-expanded') === 'false') button.click()
    button?.focus()
    button?.scrollIntoView({ block: 'start' })
  }
  const startLabel = resuming ? 'Resume' : guided ? 'Try the example' : done.percent > 0 ? 'Continue learning' : 'Start learning'

  return (
    <div className="home today">
      {focus && (
        <FocusMode onClose={() => setFocus(false)} done={planned.filter((block) => block.done).length} total={planned.length}>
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
        <div className="profile-actions">
          <button className="secondary" onClick={openSettings}>{state.settings.profileSet ? `Edit · ${level.label}` : 'Personalise plan'}</button>
          <button className="text-button" onClick={() => navigate('practice', 'check')}>Skill check <ArrowRight size={15} /></button>
        </div>
        <p className="page-subtitle">{level.label} · {goal.label}</p>
      </header>

      {intention && <p className="callout"><b>Your intention this week:</b> {intention}</p>}
      {now.comeback && (
        <div className="alert banner-warm" role="status">
          <div>
            <strong>Welcome back.</strong> Your progress is still here. One small challenge is enough to restart.
            {mode !== 'restart' && <button className="text-button" onClick={() => actions.mode('restart')}>Start with one task <ArrowRight size={16} /></button>}
          </div>
        </div>
      )}

      <section className="plan-card" aria-labelledby="plan-title">
        <div className={`next-up${title ? '' : ' done'}`}>
          <div>
            <p className="eyebrow" id="plan-title">
              {title ? <>
                {interview ? 'Interview in progress' : guided ? 'Guided start' : lesson ? `Resume · Step ${resume.step + 1}` : draft ? 'Saved draft' : info.label}
                {!interview && <span><Clock3 size={14} aria-hidden="true" /> {estimate} min</span>}
              </> : 'Today'}
            </p>
            <h2 id="mission-title">{title || (done.allDone ? 'All blocks done.' : 'Choose a different session')}</h2>
            {title ? (
              <>
                <p className="why">
                  <b>Why:</b> {interview ? 'Your interview is still in progress. Finish it to compare your answers against the rubric.' :
                    guided ? 'See how rows become an answer, then try a small query on a real database.' :
                    lesson ? `${remaining[0]?.title || 'Finish your check'}. Return to your saved place and practise before moving on.` :
                    draft ? 'Your unfinished code is saved. Run it against the sample, then submit for independent tests.' : info.why}
                </p>
                <div className="mission-actions">
                  <button className="primary start" onClick={start} aria-label={resuming ? `Resume: ${title}` : undefined}>
                    {startLabel} <ArrowRight size={17} aria-hidden="true" />
                  </button>
                  {!guided && !resuming && <button className="secondary" onClick={() => setFocus(true)}>
                    <FocusIcon size={17} /> Focus mode
                  </button>}
                </div>
              </>
            ) : (
              <>
                <p className="why">{done.allDone ? `You've completed ${outline.reduce((n, step) => n + step.done, 0)} planned tasks. This is a good place to stop.` : 'No remaining task fits these choices. Try a recall card or adjust your time.'}</p>
                {done.allDone && now.pullNext && !pulled && (
                  <button className="secondary" onClick={() => setPulled(now.pullNext)}>
                    Pull the next topic forward <ArrowRight size={17} />
                  </button>
                )}
                {!done.allDone && <button className="primary" onClick={() => navigate('interview', 'recall')}>Try a recall card</button>}
              </>
            )}
          </div>
          <PipelineArt />
        </div>
        <div className="plan-budget">
          <TimePicker key={`${date}-${now.chosen}`} now={now} typical={typicalMinutes(state.settings, date)} onPick={actions.daily} />
          <label className="field-label session-select">
            Session style
            <select value={mode} onChange={(event) => actions.mode(event.target.value)}>
              {Object.entries(SESSION_MODES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
        <div className="plan-top">
          <div>
            <h2 className="plan-focus">Your session</h2>
            <p className="plan-meta">
              <span>{hours(done.done)} of {hours(done.minutes)} planned</span>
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
          {goal.project && <p className="hint">Your goal prioritises {goal.project === 'retrieval' ? 'P4: Governed RAG service' : 'P5: Reliable orders platform'}. Choose 30 minutes for a lesson or 60+ for project work once its prerequisites are met.</p>}
          {(skipped.length > 0 || focusSkill || mode !== 'balanced') && (
            <button className="secondary" onClick={actions.resetToday}>
              <RotateCcw size={16} /> Undo today's changes
            </button>
          )}
        </details>
      </section>

      <section className="stat-row" aria-label="Progress at a glance">
        <button className="stat" onClick={() => navigate('practice', 'mistakes')}>
          <span className="stat-label">Independent solves</span>
          <b>{wins.labSolved} this week</b>
          <small>Review mistakes <ArrowRight size={12} aria-hidden="true" /></small>
        </button>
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
          <span className="stat-label">Next milestone</span>
          <b className="stat-text">{checkpoint?.title || 'All milestones reached'}</b>
          <small>{checkpoint && checkpoint.progress > 0 ? `${Math.round(checkpoint.progress * 100)}% complete` : graded.size ? `${graded.size} independent solves` : 'See requirements'}</small>
        </button>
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
              PLAN DETAILS · {planned.filter((block) => block.done).length}/{planned.length} DONE
            </p>
            <h2 id="today-title">Step by step</h2>
          </div>
        </div>
        {now.day.free >= 10 && <p className="hint">{now.day.free} minutes are unplanned: nothing small enough fits. Use them for recall cards or rest.</p>}
        <div className="blocks">
          {now.blocks.map((block, index) => stretch && block.unitId === pulled ? null : (
            <div id={`block-${index}`} key={`${block.kind}-${index}-${block === next}`} className="block-wrap">
              <BlockCard block={block} ix={ix} date={date} actions={actions} navigate={navigate} done={block.done} defaultOpen={false} proofs={os.proofs} lab={state.lab} />
              {!block.done && !block.extra && (
                <button className="text-button skip" onClick={() => actions.skip(skipKey(block), true)} aria-label={`Skip today: ${describe(block, ix.has).title}`}>
                  <SkipForward size={14} /> Skip today
                </button>
              )}
            </div>
          ))}
          {stretch && (
            <div ref={stretchRef}>
              <BlockCard block={{ kind: 'learn', unitId: pulled, minutes: stretch.minutes, stretch: true, extra: true }}
                ix={ix} date={date} actions={actions} navigate={navigate} defaultOpen
                done={ix.has(`u:${pulled}:learn`) && ix.has(`u:${pulled}:practice`)} />
            </div>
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
        {nextTopic && <button className="text-button" onClick={() => navigate('learn', nextTopic.unitId)}>
          Preview the next lesson: {unitById[nextTopic.unitId].subtopic} <ArrowRight size={16} />
        </button>}
      </section>
    </div>
  )
}

// Full-screen view of one block: no nav, scores or badges, one calm accent colour.
function FocusMode({ onClose, done, total, children }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog className="focus-mode" ref={ref} onCancel={onClose} aria-label="Focus mode">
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
          <p>This is a good place to pause. Your progress is saved automatically.</p>
        </div>
      )}
    </dialog>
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
