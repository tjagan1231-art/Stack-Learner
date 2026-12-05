import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Award, Clock3, Flame, Focus as FocusIcon, Pause, Play, Snowflake, TrendingUp, X, Zap } from 'lucide-react'
import { addDays, mondayOf } from '../engine.mjs'
import { today as computeToday, indexEvents, goals, streak, xpTotal, level, weeklyWins, badges, milestones, readiness, band, TIME_OPTIONS, typicalMinutes } from './engine.mjs'
import { describe } from './describe.mjs'
import { unitById } from '../data/os/units.mjs'
import { actionsFor } from './actions.mjs'
import { BandBadge, BlockCard, Ext, Meter } from './ui.jsx'

const hours = (minutes) => (minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60 ? `${minutes % 60}m` : ''}`.trim() : `${minutes}m`)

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
    <section className="time-picker" aria-labelledby="time-title">
      <h2 id="time-title">How much time do you realistically have today?</h2>
      <p className="hint">Be honest. A plan you finish beats a plan you abandon. Your usual is {hours(typical)}; until you choose, the plan assumes that.</p>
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

export default function Home({ state, setState, date, navigate }) {
  const os = state.os
  const [pulled, setPulled] = useState(false)
  const [focus, setFocus] = useState(false)
  const now = useMemo(() => computeToday(state, date), [state, date])
  const ix = useMemo(() => indexEvents(os), [os])
  const actions = actionsFor(setState, date)
  const goal = goals(os, date, state.settings)
  const st = streak(os, date)
  const xp = xpTotal(os)
  const lv = level(xp)
  const wins = weeklyWins(os, date)
  const earned = badges(state, date)
  const marks = milestones(state, date)
  const ready = now.readiness
  const before = readiness(os, state.mocks, addDays(mondayOf(date), -1), state.lab).overall
  const next = now.next
  const info = next && describe(next, ix.has)
  const doneCount = now.blocks.filter((block) => block.done).length
  const planned = now.blocks.filter((block) => !block.extra).reduce((sum, block) => sum + block.minutes, 0)

  return (
    <div className="home">
      {focus && (
        <FocusMode onClose={() => setFocus(false)} done={now.blocks.filter((block) => block.done).length} total={now.blocks.length}>
          {next && (
            <FocusBlock key={`${next.kind}-${now.blocks.indexOf(next)}`} minutes={info.minutes}>
              <BlockCard block={next} ix={ix} date={date} actions={actions} navigate={(...args) => { setFocus(false); navigate(...args) }} done={false} defaultOpen proofs={os.proofs} />
            </FocusBlock>
          )}
        </FocusMode>
      )}
      <section className="status-row" aria-label="Status">
        <div className={`chip ${st.activeToday ? 'chip-on' : ''}`}>
          <Flame size={16} aria-hidden="true" />
          <span>
            <b>{st.current}</b>-day streak
          </span>
          {st.freezes > 0 && (
            <span className="freeze" title="Streak freezes: each covers one missed day">
              <Snowflake size={13} aria-hidden="true" /> {st.freezes}
            </span>
          )}
        </div>
        <div className="chip">
          <Clock3 size={16} aria-hidden="true" />
          <span>
            <b>{hours(goal.week.done)}</b> this week
          </span>
        </div>
        <div className="chip">
          <Zap size={16} aria-hidden="true" />
          <span>
            L{lv.value} {lv.title} · <b>{xp}</b> XP
          </span>
        </div>
      </section>

      <TimePicker key={`${date}-${now.chosen}`} now={now} typical={typicalMinutes(state.settings, date)} onPick={actions.daily} />

      {now.comeback && (
        <div className="alert banner-warm" role="status">
          <div>
            <strong>Welcome back.</strong> You were away {now.missed} days. Nothing was dropped and there is no deadline to catch up with: today starts exactly where you left off. Do the first block only, then decide.
          </div>
        </div>
      )}

      <section className={`mission band-edge-${ready.band.id}`} aria-labelledby="mission-title">
        <p className="eyebrow">{next ? `NOW · ${info.label.toUpperCase()}` : 'TODAY IS DONE'}</p>
        {next ? (
          <>
            <h1 id="mission-title">{info.title}</h1>
            <dl className="answers">
              <div>
                <dt>Why it matters</dt>
                <dd>{info.why}</dd>
              </div>
              <div>
                <dt>How long</dt>
                <dd>{info.minutes} minutes</dd>
              </div>
              <div>
                <dt>Resource</dt>
                <dd>{info.resource ? <Ext item={info.resource} /> : next.kind === 'lab' ? 'Built in: open it in Practice.' : 'Steps are in the block below.'}</dd>
              </div>
              <div>
                <dt>Problem</dt>
                <dd>{info.problem?.url ? <Ext item={{ ...info.problem, kind: 'Problem' }} /> : info.problem?.title}</dd>
              </div>
              <div>
                <dt>Mastered when</dt>
                <dd>{info.mastered}</dd>
              </div>
              <div>
                <dt>Interview ready</dt>
                <dd>
                  <b>{ready.overall}%</b> <BandBadge band={ready.band} /> {ready.overall - before >= 0 ? '+' : ''}
                  {ready.overall - before} this week
                </dd>
              </div>
            </dl>
            <div className="mission-actions">
              {next.kind === 'lab' ? (
                <button className="primary start" onClick={() => navigate('practice', next.problemId)}>
                  Open in Practice <ArrowRight size={17} />
                </button>
              ) : (
                <button className="primary start" onClick={() => document.getElementById(`block-${now.blocks.indexOf(next)}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                  Start <ArrowRight size={17} />
                </button>
              )}
              <button className="secondary" onClick={() => setFocus(true)}>
                <FocusIcon size={17} /> Focus mode
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 id="mission-title">All blocks done.</h1>
            <p>Rest is part of the plan. If you have energy left, pull the next topic forward.</p>
          </>
        )}
      </section>

      <section aria-labelledby="today-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">
              TODAY · {doneCount}/{now.blocks.length} BLOCKS · {hours(goal.today)} DONE OF {hours(planned)} PLANNED
            </p>
            <h2 id="today-title">Your plan</h2>
          </div>
        </div>
        {now.day.free >= 10 && <p className="hint">{now.day.free} minutes are unplanned: nothing small enough fits. Use them for recall cards or rest.</p>}
        <div className="blocks">
          {now.blocks.map((block, index) => (
            <div id={`block-${index}`} key={`${block.kind}-${index}-${block === next}`}>
              <BlockCard block={block} ix={ix} date={date} actions={actions} navigate={navigate} done={block.done} defaultOpen={block === next} proofs={os.proofs} />
            </div>
          ))}
          {!next && now.pullNext && !pulled && (
            <button className="primary" onClick={() => setPulled(true)}>
              Pull next topic: {unitById[now.pullNext].subtopic} <ArrowRight size={17} />
            </button>
          )}
          {pulled && now.pullNext && (
            <BlockCard block={{ kind: 'learn', unitId: now.pullNext, minutes: unitById[now.pullNext].minutes, stretch: true }} ix={ix} date={date} actions={actions} navigate={navigate} defaultOpen />
          )}
        </div>
      </section>

      <section aria-labelledby="ready-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">EVIDENCE-BASED · GREEN ≥75 · YELLOW 45–74 · RED &lt;45</p>
            <h2 id="ready-title">Readiness</h2>
          </div>
        </div>
        <div className="ready-grid">
          <div className={`ready-tile overall tile-${ready.band.id}`}>
            <span>Interview</span>
            <b>{ready.overall}%</b>
            <BandBadge band={ready.band} />
            <Meter value={ready.overall} band={ready.band} label="Interview readiness" />
            <small>
              Skills {ready.parts.technical}% · Projects {ready.parts.proof}% · Mocks {ready.parts.mock}%
            </small>
          </div>
          {ready.skills.map((skill) => (
            <button key={skill.id} className={`ready-tile tile-${skill.band.id}`} onClick={() => navigate(skill.evidence === 'graded' ? 'practice' : 'skills', skill.id)}>
              <span>{skill.name}</span>
              <b>{skill.value}%</b>
              <BandBadge band={skill.band} />
              <Meter value={skill.value} band={skill.band} label={`${skill.name} readiness`} />
              <small>{skill.evidence === 'graded' ? `Graded ${skill.graded}% · ticked ${skill.ticked}%` : `Self-reported · Must-know ${skill.must}%`}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="two-col">
        <div className="panel">
          <p className="eyebrow">THIS WEEK</p>
          <h2>Time and evidence</h2>
          <GoalBar label="Study time vs the time you planned" done={goal.week.done} goal={goal.week.goal} unit="min" />
          <p className="micro">
            Today {hours(goal.today)} · All time {hours(goal.total)} · Best streak {st.best} {st.best === 1 ? 'day' : 'days'} · {goal.month.done} pieces of evidence in {goal.month.label}
          </p>
          <ul className="wins">
            <li>
              <b>{wins.labSolved}</b> graded solves
            </li>
            <li>
              <b>{wins.units}</b> topics
            </li>
            <li>
              <b>{wins.problems}</b> problems
            </li>
            <li>
              <b>{wins.resolves}</b> re-solves
            </li>
            <li>
              <b>{wins.activeDays}</b>/7 days
            </li>
          </ul>
        </div>
        <div className="panel">
          <p className="eyebrow">LEVEL {lv.value}</p>
          <h2>{lv.title}</h2>
          <Meter value={lv.progress * 100} label="Progress to next level" band={{ id: 'xp' }} />
          <p className="micro">
            {xp} XP · {lv.next - xp} XP to level {lv.value + 1}. XP is a habit signal only; readiness uses evidence.
          </p>
        </div>
      </section>

      <section className="two-col">
        <div className="panel">
          <p className="eyebrow">MILESTONES · NO DATES, EVIDENCE ONLY</p>
          <ol className="milestones">
            {marks.map((mark) => (
              <li key={mark.id} className={mark.done ? 'done' : ''}>
                <span className="mono">{Math.round(mark.progress * 100)}%</span>
                <div>
                  <strong>{mark.title}</strong>
                  <Meter value={mark.progress * 100} band={band(mark.progress * 100)} label={mark.title} />
                  <small>{mark.done ? 'Done' : 'In progress'}</small>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="panel">
          <p className="eyebrow">BADGES · {earned.filter((item) => item.earned).length}/{earned.length}</p>
          <ul className="badges">
            {earned.map((item) => (
              <li key={item.id} className={item.earned ? 'earned' : ''} title={item.why}>
                <Award size={18} aria-hidden="true" />
                <span>
                  {item.title}
                  <small>{item.earned ? 'Earned' : item.why}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <p className="footnote">
        <TrendingUp size={14} aria-hidden="true" /> SQL and Python readiness is 70% graded Lab evidence (independent passes, timing, first-attempt accuracy, spaced re-solves) and 30% ticked practice. Other skills are self-reported: reading 10%, practice 40%, closed-book recall 50% (halves after 21 days). It is a guide, not a prediction of any hiring outcome.
      </p>
    </div>
  )
}

function GoalBar({ label, done, goal, unit }) {
  const value = goal ? (done / goal) * 100 : 0
  return (
    <div className="goal">
      <div className="micro-row">
        <span>{label}</span>
        <span>
          {done}/{goal} {unit}
        </span>
      </div>
      <Meter value={value} band={band(value)} label={label} />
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
