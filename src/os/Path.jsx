import { useMemo, useState } from 'react'
import { CalendarDays, ChevronDown, CircleCheck, CircleDashed } from 'lucide-react'
import { mondayOf } from '../engine.mjs'
import { planFor, indexEvents, blockDone, minutesOn, daysBetween, HORIZON, TRACK_SHARE, SESSION_SHARE } from './engine.mjs'
import { fmtDay, sprintMilestones, sprintStatus } from './sprint.mjs'
import { SprintSetup, SprintStatus } from './Sprint.jsx'
import { phaseOf } from './learn.mjs'
import { describe, skillName } from './describe.mjs'
import { unitById } from '../data/os/units.mjs'
import { actionsFor } from './actions.mjs'
import { BlockCard, Meter } from './ui.jsx'

const fmt = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const skillOf = (block) => block.skill || unitById[block.unitId]?.skill || (block.sqlId || block.kind === 'sql-resolve' ? 'sql' : block.dsaId || block.kind === 'dsa-resolve' ? 'dsa' : null)

export default function Path({ state, setState, date, navigate }) {
  const os = state.os
  const sprint = state.settings.sprint
  const status = sprintStatus(sprint, date)
  const running = status && !status.ended && !status.paused
  // An active sprint forecasts to its end date; otherwise the rolling window.
  const horizon = running ? Math.min(120, Math.max(HORIZON, daysBetween(date, status.end) + 1)) : HORIZON
  const [openDay, setOpenDay] = useState(null)
  const ix = useMemo(() => indexEvents(os), [os])
  const plan = useMemo(() => planFor(state, date, { horizon }), [state, date, horizon])
  const actions = actionsFor(setState, date)
  const weeks = []
  if (running) {
    const milestones = sprintMilestones(state, sprint, date)
    const early = plan.days.filter((day) => day.date < milestones[0].from)
    if (early.length) weeks.push({ key: 'before-sprint', title: 'Before your sprint', criteria: [], current: true, days: early })
    for (const week of milestones) {
      const days = plan.days.filter((day) => day.date >= week.from && day.date <= week.to)
      if (days.length || week.to >= date) weeks.push({ key: `sprint-${week.week}`, title: `Week ${week.week} · ${week.phase}`, range: `${fmtDay(week.from)} – ${fmtDay(week.to)}`, criteria: week.criteria, current: week.current, days })
    }
  } else
    for (const day of plan.days) {
      const monday = mondayOf(day.date)
      if (weeks.at(-1)?.key !== monday) weeks.push({ key: monday, title: `Week of ${fmt(monday)}`, criteria: [], days: [] })
      weeks.at(-1).days.push(day)
    }
  const totals = {}
  const sessions = {}
  for (const day of plan.days)
    for (const block of day.blocks) {
      if (block.extra) continue
      const phase = phaseOf(block)
      sessions[phase] = (sessions[phase] || 0) + block.minutes
      const key = skillOf(block) || (block.kind === 'project' ? 'project' : phase === 'interview' ? 'mock' : 'review')
      totals[key] = (totals[key] || 0) + block.minutes
    }
  const all = Object.values(totals).reduce((sum, value) => sum + value, 0)
  const past = [...ix.byDate.keys()].filter((day) => day < date).sort()
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{running ? `${sprint.days}-DAY SPRINT · DAY ${status.day} OF ${status.days} · ENDS ${fmtDay(status.end).toUpperCase()}` : `ROLLING FORECAST · NEXT ${HORIZON} DAYS · NO END DATE`}</p>
          <h1>
            Path<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Re-planned every day from your evidence, your weakest skills and the time you have. Future days assume your usual time (Settings); today uses what you chose.</p>
        </div>
      </div>
      {status ? <SprintStatus state={state} setState={setState} date={date} /> : <SprintSetup state={state} setState={setState} date={date} compact />}
      {running && plan.tasksUnscheduled.length > 0 && (
        <p className="callout warn" role="status">
          {plan.tasksUnscheduled.length} project task{plan.tasksUnscheduled.length === 1 ? ' does' : 's do'} not fit before the sprint ends at your current times. Add time in Settings or extend the sprint.
        </p>
      )}
      <section className="panel" aria-labelledby="split-title">
        <h2>Practice mix</h2>
        <p className="hint">Planned minutes, not time tracked. The advanced tracks start from a suggested mix, then adjust for available time, prerequisites and review needs. Each block counts once.</p>
        <ul className="split-list">
          {Object.entries(SESSION_SHARE).map(([key, share]) => (
            <li key={key}>
              <span>{{ practice: 'Coding', build: 'Projects', learn: 'Concepts', interview: 'Interview', revise: 'Revision' }[key]}</span>
              <Meter value={all ? ((sessions[key] || 0) / all) * 100 : 0} label={`${key} session share`} />
              <small>{sessions[key] || 0} min · guide {Math.round(share * 100)}%</small>
            </li>
          ))}
        </ul>
        <p className="eyebrow">WHERE THE NEXT {plan.days.length} DAYS GO</p>
        <h2 id="split-title">Time by skill</h2>
        <ul className="split-list">
          {Object.entries(totals)
            .sort((a, b) => b[1] - a[1])
            .map(([key, minutes]) => (
              <li key={key}>
                <span>{key in TRACK_SHARE ? skillName(key) : key === 'project' ? 'Projects' : key === 'mock' ? 'Mock interviews' : 'Spaced review'}</span>
                <Meter value={(minutes / all) * 100} band={{ id: 'xp' }} label={`${key} share`} />
                <small>
                  {Math.round(minutes / 60)} h · {Math.round((minutes / all) * 100)}%
                </small>
              </li>
            ))}
        </ul>
        <p className="hint">Weights start from your priorities (SQL, Python, Spark first) and shift toward skills with lower readiness and skills you skipped this week.</p>
      </section>
      {os.interviewMode && <p className="hint">Interview mode is on: only Must-know topics and problems are scheduled.</p>}
      {past.length > 0 && (
        <details className="week">
          <summary>
            <span>Done so far</span>
            <small>{past.length} active days</small>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <ul className="history">
            {past.map((day) => (
              <li key={day}>
                <span className="mono">{fmt(day)}</span> {minutesOn(ix, day)} min · {ix.byDate.get(day).length} items
              </li>
            ))}
          </ul>
        </details>
      )}
      {weeks.map((week) => (
        <details key={week.key} className="week" open={(week.current ?? week.days.some((day) => day.date === date)) || undefined}>
          <summary>
            <span>
              {week.title}
              {week.range && <small className="week-range"> · {week.range}</small>}
            </span>
            <small>{Math.round(week.days.reduce((sum, day) => sum + day.budget, 0) / 60)} h</small>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          {week.criteria.length > 0 && (
            <div className="milestone">
              <p className="eyebrow">Done when</p>
              <ul className="plain-list">
                {week.criteria.map((item) => (
                  <li key={item.label} className={item.met ? 'met' : ''}>
                    {item.met ? <CircleCheck size={15} aria-hidden="true" /> : <CircleDashed size={15} aria-hidden="true" />}
                    {item.label} <small>({Math.min(item.have, item.need)} of {item.need})</small>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {week.days.map((day) => {
            const isOpen = openDay === day.date
            return (
              <div key={day.date} className={`day-row ${day.date === date ? 'is-today' : ''}`}>
                <button className="day-head" aria-expanded={isOpen} onClick={() => setOpenDay(isOpen ? null : day.date)}>
                  <span className="day-date">
                    <CalendarDays size={14} aria-hidden="true" />
                    <b>{fmt(day.date)}</b>
                    {day.date === date && <span className="today-pill">Today</span>}
                  </span>
                  <span className="day-chips">
                    {day.blocks.map((block, index) => {
                      const info = describe(block, ix.has)
                      const done = day.date === date && blockDone(block, ix, date, state)
                      return (
                        <span key={index} className={`day-chip kind-${block.kind} ${done ? 'done' : ''}`}>
                          {info.label}: {info.title.replace(/^(DSA|SQL): /, '')}
                        </span>
                      )
                    })}
                  </span>
                  <small>
                    {day.budget} min{day.date === date && day.chosen ? ' (chosen)' : ''}
                  </small>
                </button>
                {isOpen && (
                  <div className="day-body">
                    {day.blocks.map((block, index) => (
                      <BlockCard key={index} block={block} ix={ix} date={date} actions={actions} navigate={navigate} done={day.date === date && blockDone(block, ix, date, state)} proofs={os.proofs} lab={state.lab} />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </details>
      ))}
    </>
  )
}
