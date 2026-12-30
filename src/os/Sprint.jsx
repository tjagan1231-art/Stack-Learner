// Opt-in learning sprint: setup with a feasibility check, status with evidence-based pace, controls and the
// end-of-sprint summary. Used on Plan forecast and in Settings → Learning plan.
import { useMemo, useState } from 'react'
import { CalendarCheck, CircleCheck, CircleDashed, Flag, Pause, Play, Plus } from 'lucide-react'
import { addDays } from '../engine.mjs'
import { packs } from '../data/behaviouralPacks.mjs'
import { SPRINT_FOCUS, SPRINT_LENGTHS, endSprint, extendSprint, feasibility, fmtDay, newSprint, pauseSprint, resumeSprint, sprintPace, sprintStatus, sprintSummary } from './sprint.mjs'
import { Meter } from './ui.jsx'

const hours = (minutes) => `${Math.round(minutes / 60)} h`
const focusOnMount = (node) => node?.focus()
const companies = [...packs].sort((a, b) => a.name.localeCompare(b.name))

const setSprint = (setState, sprint, extra = {}) => setState((previous) => ({ ...previous, settings: { ...previous.settings, ...extra, sprint } }))

export function SprintChip({ state, date, navigate }) {
  const status = sprintStatus(state.settings.sprint, date)
  if (!status) return null
  const text = status.ended ? 'Sprint ended' : status.paused ? 'Sprint paused' : status.upcoming ? `Sprint starts ${fmtDay(state.settings.sprint.start)}` : `Day ${status.day} of ${status.days}`
  const short = status.ended ? 'Ended' : status.paused ? 'Paused' : status.upcoming ? 'Soon' : `${status.day}/${status.days}`
  return (
    <button type="button" className={`sprint-chip ${status.paused || status.ended ? 'muted' : ''}`} onClick={() => navigate('path')} aria-label={`${text}. Open the sprint plan`} title={text}>
      <Flag size={15} aria-hidden="true" />
      <span className="long" aria-hidden="true">{text}</span>
      <span className="short" aria-hidden="true">{short}</span>
    </button>
  )
}

export function SprintSetup({ state, setState, date, onStarted, compact = false }) {
  const settings = state.settings
  const [open, setOpen] = useState(!compact)
  const [draft, setDraft] = useState(() => ({ start: date, days: 60, focus: 'job-ready', company: 'amazon', lean: false, weekday: String(settings.weekdayMinutes ?? 120), weekend: String(settings.weekendMinutes ?? 360) }))
  const sprint = useMemo(() => newSprint(draft.start, { days: draft.days, focus: draft.focus, company: draft.company, lean: draft.lean }), [draft])
  const valid = (text) => Number.isInteger(Number(text)) && Number(text) >= 10 && Number(text) <= 720
  const weekday = valid(draft.weekday) ? Number(draft.weekday) : settings.weekdayMinutes ?? 120
  const weekend = valid(draft.weekend) ? Number(draft.weekend) : settings.weekendMinutes ?? 360
  const check = useMemo(() => feasibility(state, sprint, date, { ...state.settings, weekdayMinutes: weekday, weekendMinutes: weekend }), [state, sprint, date, weekday, weekend])
  const set = (patch) => setDraft((current) => ({ ...current, ...patch }))
  if (!open)
    return (
      <section className="panel sprint-card" aria-labelledby="sprint-teaser">
        <h2 id="sprint-teaser">Want a deadline?</h2>
        <p>Start an optional sprint (60 days by default) for a dated, week-by-week plan to job-ready. Your rolling plan comes back when it ends.</p>
        <button type="button" className="secondary" onClick={() => setOpen(true)}>
          <CalendarCheck size={16} aria-hidden="true" /> Plan a sprint
        </button>
      </section>
    )
  return (
    <section className="panel sprint-card" aria-labelledby="sprint-setup">
      <h2 id="sprint-setup" tabIndex={-1} ref={compact ? focusOnMount : undefined}>
        Plan a learning sprint
      </h2>
      <p className="hint">Optional. Nothing about your progress changes; the sprint only reshapes your plan until its end date.</p>
      <div className="form-grid">
        <label>
          Start date
          <input type="date" value={draft.start} min={addDays(date, -7)} onChange={(event) => event.target.value && set({ start: event.target.value })} />
        </label>
        {[['weekday', 'Weekday minutes'], ['weekend', 'Weekend minutes']].map(([key, label]) => (
          <label key={key}>
            {label}
            <input type="number" inputMode="numeric" min="10" max="720" step="15" value={draft[key]} aria-invalid={!valid(draft[key])} onChange={(event) => set({ [key]: event.target.value })} />
            {!valid(draft[key]) && <small role="alert">Use 10 to 720 whole minutes.</small>}
          </label>
        ))}
      </div>
      <fieldset>
        <legend>Length</legend>
        <div className="segments">
          {SPRINT_LENGTHS.map((days) => (
            <button key={days} type="button" className={draft.days === days ? 'selected' : ''} aria-pressed={draft.days === days} onClick={() => set({ days })}>
              {days} days
            </button>
          ))}
          {!SPRINT_LENGTHS.includes(draft.days) && <button type="button" className="selected" aria-pressed="true">{draft.days} days</button>}
        </div>
      </fieldset>
      <fieldset>
        <legend>Focus</legend>
        <div className="segments">
          {SPRINT_FOCUS.map((item) => (
            <button key={item.id} type="button" className={draft.focus === item.id ? 'selected' : ''} aria-pressed={draft.focus === item.id} onClick={() => set({ focus: item.id })}>
              {item.label}
            </button>
          ))}
        </div>
        <p className="hint">{SPRINT_FOCUS.find((item) => item.id === draft.focus).note}</p>
      </fieldset>
      {draft.focus === 'company' && (
        <label className="field-label">
          Target company
          <select value={draft.company} onChange={(event) => set({ company: event.target.value })}>
            {companies.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          {draft.company === 'amazon' && <small className="hint">Amazon: all AWS lessons (including Redshift) and the Retail lakehouse; the Snowflake-based warehouse project is deferred. All 16 Leadership Principles need a story by the projects phase.</small>}
        </label>
      )}
      <div className={`callout ${check.fits ? '' : 'warn'}`} role="status" aria-live="polite">
        <p>
          <strong>{check.fits ? 'It fits.' : 'It does not fit yet.'}</strong> About {hours(check.required)} of work remain{draft.lean ? ' (lean scope)' : ''}; you have {hours(check.available)} by {fmtDay(addDays(sprint.start, sprint.days - 1))} at your times.
        </p>
        {!check.fits && (
          <>
            <p>Pick one way to make it fit:</p>
            <div className="choice-list">
              {check.perDay?.possible && (
                <button type="button" className="secondary" onClick={() => set({ weekday: String(check.perDay.weekday), weekend: String(check.perDay.weekend) })}>
                  Study more each day
                  <small>
                    {check.perDay.weekday} min on weekdays and {check.perDay.weekend} min at weekends.
                  </small>
                </button>
              )}
              <button type="button" className="secondary" onClick={() => set({ days: draft.days + check.extraDays })}>
                Extend the sprint
                <small>
                  {draft.days + check.extraDays} days, ending {fmtDay(addDays(sprint.start, draft.days + check.extraDays - 1))}.
                </small>
              </button>
              {check.lean && (
                <button type="button" className="secondary" onClick={() => set({ lean: true })}>
                  Reduce the scope
                  <small>
                    About {hours(check.lean.required)}: fewer labs (50 SQL, 30 Python), one project and six mocks. {check.lean.fits ? 'Fits your time.' : 'Still needs more time.'}
                  </small>
                </button>
              )}
            </div>
          </>
        )}
        {draft.lean && (
          <button type="button" className="text-button" onClick={() => set({ lean: false })}>
            Use the full scope again
          </button>
        )}
      </div>
      <details className="details-block">
        <summary>What this sprint leaves for later</summary>
        <p className="hint">Must-know lessons for the chosen projects are always kept. These stay available and return to your plan after the sprint.</p>
        <ul className="plain-list">
          {(draft.lean ? check.lean?.deferred || check.deferred : check.deferred).map((item) => (
            <li key={item.label}>
              {item.label} · about {hours(item.minutes)}
            </li>
          ))}
        </ul>
      </details>
      <div className="button-row">
        <button
          type="button"
          className="primary"
          onClick={() => {
            setSprint(setState, sprint, { weekdayMinutes: weekday, weekendMinutes: weekend })
            onStarted?.()
          }}
        >
          <Flag size={16} aria-hidden="true" /> {check.fits ? `Start ${sprint.days}-day sprint` : 'Start anyway'}
        </button>
        {compact && (
          <button type="button" className="text-button" onClick={() => setOpen(false)}>
            Cancel
          </button>
        )}
      </div>
    </section>
  )
}

export function SprintStatus({ state, setState, date }) {
  const sprint = state.settings.sprint
  const status = sprintStatus(sprint, date)
  const pace = useMemo(() => sprintPace(state, sprint, date), [state, sprint, date])
  const [ending, setEnding] = useState(false)
  if (!status) return null
  const save = (next) => setSprint(setState, next)
  if (status.ended) return <SprintSummary state={state} setState={setState} date={date} />
  return (
    <section className="panel sprint-card" aria-labelledby="sprint-status">
      <p className="eyebrow">
        {sprint.days}-day sprint · ends {fmtDay(status.end)}
      </p>
      <h2 id="sprint-status">
        {status.upcoming ? `Starts ${fmtDay(sprint.start)}` : `Day ${status.day} of ${status.days}`}
        {!status.upcoming && <small> · Week {status.week} of {status.weeks}</small>}
      </h2>
      <p>{status.paused ? 'Paused. Your plan is back to the rolling forecast until you resume; the end date moves by the days you pause.' : `Now: ${status.phase.label}.`}</p>
      {pace && !status.paused && (
        <>
          <p className="sprint-pace" role="status">
            <span className={`state-badge pace-${pace.tone}`}>{pace.label}</span> <span className="hint">{pace.percent}% of the sprint’s work shown by evidence</span>
          </p>
          <Meter value={pace.percent} label="Sprint progress" />
          {pace.tone === 'behind' && <p className="hint">Your plan already re-balanced the remaining days. If it keeps slipping, extend the sprint or add time in Settings.</p>}
        </>
      )}
      <p className="hint">Graded Lab passes, mastery checks, project proofs and scored mocks count in full; self-reported ticks count half.</p>
      <div className="button-row">
        {status.paused ? (
          <button type="button" className="secondary" onClick={() => save(resumeSprint(sprint, date))}>
            <Play size={16} aria-hidden="true" /> Resume sprint
          </button>
        ) : (
          <button type="button" className="secondary" onClick={() => save(pauseSprint(sprint, date))}>
            <Pause size={16} aria-hidden="true" /> Pause sprint
          </button>
        )}
        <button type="button" className="secondary" onClick={() => save(extendSprint(sprint, date, 7))}>
          <Plus size={16} aria-hidden="true" /> Extend 7 days
        </button>
        <button type="button" className="text-button" aria-expanded={ending} onClick={() => setEnding(!ending)}>
          End sprint
        </button>
      </div>
      {ending && (
        <div className="alert" role="group" aria-label="End sprint">
          <span>End the sprint now? Your progress stays; the plan returns to the rolling forecast.</span>
          <div className="button-row">
            <button type="button" className="danger-button" onClick={() => save(endSprint(sprint, date))}>
              End sprint
            </button>
            <button type="button" className="text-button" onClick={() => setEnding(false)}>
              Keep going
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function SprintSummary({ state, setState, date }) {
  const sprint = state.settings.sprint
  const result = sprintSummary(state, sprint)
  const rows = [
    ['SQL labs passed', result.sql],
    ['Python labs passed', result.python],
    ['Lessons learned and practised', result.lessons],
    ['Project tasks with proof', result.projects],
    ['Mock interviews', result.mocks],
    ['Story coverage', { have: result.stories.covered, target: result.stories.total }],
  ]
  return (
    <section className="panel sprint-card" aria-labelledby="sprint-summary">
      <p className="eyebrow">Sprint complete</p>
      <h2 id="sprint-summary">You covered {result.percent}% of the sprint’s work</h2>
      <ul className="plain-list sprint-results">
        {rows.map(([label, item]) => (
          <li key={label}>
            {item.have >= item.target ? <CircleCheck size={16} aria-hidden="true" className="met" /> : <CircleDashed size={16} aria-hidden="true" />}
            {label}: {Math.min(item.have, item.target)} of {item.target}
          </li>
        ))}
      </ul>
      <div className="button-row">
        <button type="button" className="primary" onClick={() => setSprint(setState, undefined)}>
          Continue with the rolling plan
        </button>
        <button type="button" className="secondary" onClick={() => setSprint(setState, extendSprint(sprint, date, 14))}>
          <Plus size={16} aria-hidden="true" /> Extend 14 days
        </button>
      </div>
    </section>
  )
}
