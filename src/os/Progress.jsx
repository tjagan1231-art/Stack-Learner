import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Award, Lock, TrendingUp } from 'lucide-react'
import { addDays, mondayOf } from '../engine.mjs'
import { readiness, milestones, nextCheckpoint, badges, xpTotal, level, band, weeklyWins, indexEvents } from './engine.mjs'
import { skillReport, practiceAreas, consistency, MIN_EVIDENCE } from './learn.mjs'
import { BandBadge, Meter } from './ui.jsx'
import { awardFor, medalDetails } from './awardContent.mjs'
import { AwardDialog } from './Celebrations.jsx'
import { labMetrics, mistakeNotebook, independentPass, problemStats, labProblems } from '../lab/mastery.mjs'

const reflection = [
  ['learned', 'What did you learn?'],
  ['independent', 'What can you now do without help?'],
  ['fragile', 'What still feels unclear?'],
  ['fixed', 'Which mistake did you overcome?'],
  ['practice', 'What will you practise next?'],
]

function openCollection(list) {
  list.closest('details').open = true
  list.focus({ preventScroll: true })
  list.scrollIntoView({ block: 'start' })
}

function WeeklyReflection({ state, setState, date }) {
  const monday = mondayOf(date)
  const entry = state.weekly[monday] || { carry: [] }
  const update = (key, text) => setState((previous) => ({
    ...previous,
    weekly: { ...previous.weekly, [monday]: { carry: [], ...previous.weekly[monday], date, [key]: text } },
  }))
  return (
    <details className="details-block">
      <summary>Weekly reflection · week of {monday}</summary>
      <p className="hint">Optional, saved as you type. Your next practice intention will appear on Today.</p>
      {reflection.map(([key, question]) => (
        <label className="field-label" key={key}>{question}
          <textarea rows={2} maxLength={1500} value={entry[key] || ''} onChange={(event) => update(key, event.target.value)} />
        </label>
      ))}
      {Object.keys(state.weekly).filter((week) => week < monday).sort().reverse().map((week) => (
        <details key={week}><summary>{week}</summary>
          {reflection.map(([key, question]) => state.weekly[week][key] && <p key={key}><b>{question}</b> {state.weekly[week][key]}</p>)}
        </details>
      ))}
    </details>
  )
}

function PracticeHistory({ state, date, navigate }) {
  const ix = indexEvents(state.os, date)
  const cells = Array.from({ length: 28 }, (_, i) => addDays(date, i - 27))
  const issues = mistakeNotebook(state.lab, date)
  const metrics = labMetrics(state.lab, date)
  const retained = labProblems.filter((problem) => problemStats(state.lab, problem.id, date).resolved).length
  const solved = (from, to) => new Set(state.lab.attempts.filter((attempt) => attempt.d >= from && attempt.d <= to && independentPass(attempt)).map((attempt) => attempt.id)).size
  const open = issues.filter((issue) => !issue.resolved)
  const predictions = state.lab.attempts.filter((attempt) => attempt.confidence === 'certain' && attempt.d <= date)
  return (
    <section className="panel practice-history">
      <h2>Four weeks of practice</h2>
      <div className="activity-map" role="list" aria-label="Daily study events, oldest first">
        {cells.map((day) => {
          const count = ix.byDate.get(day)?.length || 0
          const label = `${day}: ${count} study events`
          return <span key={day} role="listitem" title={label} aria-label={label} className={count >= 4 ? 'many' : count ? 'some' : ''}>{count || '–'}</span>
        })}
      </div>
      <small>{cells[0]} to {date} · Events per day, not hours or mastery</small>
      <p><b>{solved(cells[21], date)} different problems solved independently</b> in the past seven days, compared with {solved(cells[14], cells[20])} in the seven before. {retained} solved again after a gap of at least a week.</p>
      <p>{issues.length - open.length} mistakes resolved · {open.length} to revisit · {metrics.overdue} re-solves due</p>
      {predictions.length > 0 && <p>Of {predictions.length} attempts you marked certain, {predictions.filter(independentPass).length} passed without help.</p>}
      <div className="button-row">
        <button className="secondary" onClick={() => navigate('practice', open.length ? 'mistakes' : 'check')}>{open.length ? 'Open mistake notebook' : 'Check my skills'} <ArrowRight size={16} /></button>
        {metrics.overdue > 0 && <button className="text-button" onClick={() => navigate('revise')}>Start a re-solve</button>}
      </div>
    </section>
  )
}

export default function Progress({ state, setState, date, navigate, sub }) {
  const collection = useRef(null)
  const [replay, setReplay] = useState(null)
  const [filter, setFilter] = useState('all')
  useEffect(() => {
    if (sub === 'badges') openCollection(collection.current)
  }, [sub])
  const report = useMemo(() => skillReport(state, date), [state, date])
  const areas = practiceAreas(state, date)
  const ready = readiness(state.os, state.mocks, date, state.lab)
  const days = consistency(state.os, date)
  const wins = weeklyWins(state.os, date)
  const marks = milestones(state, date, ready.overall)
  const earned = badges(state, date)
  const xp = xpTotal(state.os)
  const lv = level(xp)
  const showScore = report.some((skill) => skill.mastery !== null) || state.mocks.length > 0
  const collectionItems = earned.map((badge) => ({ ...badge, ...medalDetails(badge) }))
  const next = nextCheckpoint(marks, state.settings.level)
  return (
    <div className="progress-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">EVIDENCE, NOT HOURS</p>
          <h1>
            Progress<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Separate what you have practised from what you can reproduce independently.</p>
        </div>
        <button className="secondary" onClick={() => openCollection(collection.current)}><Award size={17} /> Badges · {earned.filter((item) => item.earned).length}/{earned.length}</button>
      </div>

      <section className="stat-row" aria-label="Summary">
        <div className="stat">
          <span className="stat-label">Overall mastery</span>
          {showScore ? <>
            <b>{ready.overall}%</b>
            <BandBadge band={ready.band} />
            <small>Skills {ready.parts.technical}% · projects {ready.parts.proof}% · mocks {ready.parts.mock}%</small>
          </> : <><b>Not enough evidence yet</b><small>Start with a graded skill check.</small></>}
        </div>
        <div className="stat">
          <span className="stat-label">Consistency</span>
          <b>{days.week}/7 days</b>
          <small>{days.month} active days in 4 weeks</small>
        </div>
        <div className="stat">
          <span className="stat-label">This week</span>
          <b>{wins.labSolved} graded solves</b>
          <small>
            {wins.mastered} checks passed · {wins.resolves} re-solves
          </small>
        </div>
        <div className="stat">
          <span className="stat-label">Level {lv.value}</span>
          <b>{xp} XP</b>
          <small>A habit signal only; mastery uses evidence.</small>
        </div>
      </section>

      <PracticeHistory state={state} date={date} navigate={navigate} />
      <WeeklyReflection state={state} setState={setState} date={date} />
      {next && <div className="callout">
        <b>Next milestone:</b> {next.title} · {Math.round(next.progress * 100)}% complete
        <button className="text-button" onClick={() => {
          const problem = next.problems?.find((id) => !problemStats(state.lab, id, date).solved)
          const task = next.tasks?.find((id) => !state.os.proofs[id]?.trim() || !state.os.events.some(({ k }) => k === `t:${id}`))
          const unit = next.units?.find((id) => !state.os.events.some(({ k }) => k === `u:${id}:check`))
          if (problem) navigate('practice', problem)
          else if (task) navigate('build', task)
          else if (unit) navigate('learn', unit)
          else navigate('interview', 'simulator')
        }}>Take the next step <ArrowRight size={16} /></button>
      </div>}
      <section aria-labelledby="skills-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">BY SKILL</p>
            <h2 id="skills-title">Skill mastery</h2>
          </div>
        </div>
        <div className="skill-grid">
          {report.map((skill) => (
            <article key={skill.id} className={`skill-card ${skill.mastery === null ? 'no-evidence' : `tile-${skill.band.id}`}`} aria-labelledby={`skill-${skill.id}`}>
              <header>
                <h3 id={`skill-${skill.id}`}>
                  {skill.name}
                  {skill.note && <small> ({skill.note})</small>}
                </h3>
                {skill.mastery === null ? <span className="status muted">Not enough evidence yet</span> : <span className="status">{skill.status}</span>}
              </header>
              {skill.mastery !== null && (
                <div className="skill-score">
                  <b>{skill.mastery}%</b>
                  <Meter value={skill.mastery} band={skill.band} label={`${skill.name} mastery`} />
                  <small>{skill.basis === 'graded' ? '70% graded Lab evidence, 30% lesson work' : 'Self-reported lesson checks and revision'}</small>
                </div>
              )}
              <dl className="skill-evidence">
                <div>
                  <dt>{skill.lessons.kind === 'topics' ? 'Topics' : 'Lessons'}</dt>
                  <dd>
                    {skill.lessons.checked}/{skill.lessons.total} {skill.lessons.kind === 'topics' ? 'complete' : 'self-checked'} · {skill.lessons.studied} started
                  </dd>
                </div>
                {(skill.gradedTotal > 0 || skill.external > 0) && (
                  <div>
                    <dt>Problems</dt>
                    <dd>
                      {skill.gradedTotal > 0 && `${skill.solved}/${skill.gradedTotal} graded solved`}
                      {skill.gradedTotal > 0 && skill.external > 0 && ' · '}
                      {skill.external > 0 && `${skill.external} practice ticks`}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Revision</dt>
                  <dd>{skill.revision.attempts ? `${skill.revision.successes}/${skill.revision.attempts} recalled well` : 'None yet'}</dd>
                </div>
                {skill.projects > 0 && (
                  <div>
                    <dt>Projects</dt>
                    <dd>{skill.projects} task(s) with proof</dd>
                  </div>
                )}
              </dl>
              {skill.strengths.length > 0 && (
                <p className="mini">
                  <b>Strengths:</b> {skill.strengths.join(', ')}
                </p>
              )}
              {skill.needs.length > 0 && (
                <p className="mini">
                  <b>Needs work:</b> {skill.needs.join(', ')}
                </p>
              )}
              {skill.howToImprove && <p className="hint">{skill.howToImprove}</p>}
              <button className="text-button" onClick={() => navigate(skill.next.tab, skill.next.sub)}>
                {skill.next.label} <ArrowRight size={14} />
              </button>
            </article>
          ))}
          {areas.map((area) => (
            <article key={area.id} className={`skill-card ${area.value === null ? 'no-evidence' : `tile-${band(area.value).id}`}`} aria-labelledby={`skill-${area.id}`}>
              <header>
                <h3 id={`skill-${area.id}`}>{area.name}</h3>
                <span className={`status ${area.value === null ? 'muted' : ''}`}>{area.value === null ? 'Not enough evidence yet' : `${area.value}%`}</span>
              </header>
              <p className="hint">{area.detail}</p>
              <button className="text-button" onClick={() => navigate(area.tab, area.sub)}>
                Open <ArrowRight size={14} />
              </button>
            </article>
          ))}
        </div>
      </section>

      <details className="details-block">
        <summary>Milestones and badges</summary>
        <div className="collection">
          <details className="panel">
            <summary>All milestone requirements</summary>
            <p className="eyebrow">MILESTONES · NO DATES, EVIDENCE ONLY</p>
            <ol className="milestones">
              {marks.map((mark) => (
                <li key={mark.id} className={mark.done ? 'done' : ''}>
                  <span className="mono">{Math.round(mark.progress * 100)}%</span>
                  <div>
                    <strong>{mark.title}</strong>
                    <Meter value={mark.progress * 100} band={band(mark.progress * 100)} label={mark.title} />
                  </div>
                </li>
              ))}
            </ol>
          </details>
          <div className="panel">
            <label className="field-label">Medal collection
              <select value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="all">All categories</option>
                {[...new Set(collectionItems.map((item) => item.category))].map((category) => <option key={category}>{category}</option>)}
              </select>
            </label>
            <ul className="badges" aria-label="Badges" ref={collection} tabIndex={-1}>
              {collectionItems.filter((item) => filter === 'all' || item.category === filter).sort((a, b) => Number(b.earned) - Number(a.earned)).map((item) => (
                <li key={item.id} className={item.earned ? 'earned' : ''} data-tier={item.tier}>
                  {item.earned ? <Award size={21} aria-hidden="true" /> : <Lock size={17} aria-hidden="true" />}
                  <span>
                    <small>{item.tier} · {item.category}</small>
                    <strong>{item.title}</strong>
                    <small>{item.requirement}</small>
                    {item.earned && <button className="text-button" onClick={() => setReplay(awardFor(state, date, item.id))}>Earned · Replay {item.title}</button>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </details>
      {replay && <AwardDialog award={replay} close={() => setReplay(null)} />}
      <p className="footnote">
        <TrendingUp size={14} aria-hidden="true" /> SQL and Python mastery is 70% graded Lab evidence and 30% lesson work. Other skills use lesson work: reading 10%, practice 40%, recall 50% (it halves after 21 days without revision). A score appears only after {MIN_EVIDENCE} pieces of real evidence. It is a guide, not a prediction of any hiring outcome.
      </p>
    </div>
  )
}
