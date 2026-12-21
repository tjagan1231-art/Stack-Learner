import { useMemo } from 'react'
import { ArrowRight, Award, TrendingUp } from 'lucide-react'
import { readiness, milestones, badges, xpTotal, level, band, weeklyWins } from './engine.mjs'
import { skillReport, practiceAreas, consistency, MIN_EVIDENCE } from './learn.mjs'
import { BandBadge, Meter } from './ui.jsx'

export default function Progress({ state, date, navigate }) {
  const report = useMemo(() => skillReport(state, date), [state, date])
  const areas = practiceAreas(state, date)
  const ready = readiness(state.os, state.mocks, date, state.lab)
  const days = consistency(state.os, date)
  const wins = weeklyWins(state.os, date)
  const marks = milestones(state, date)
  const earned = badges(state, date)
  const xp = xpTotal(state.os)
  const lv = level(xp)
  return (
    <div className="progress-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">EVIDENCE, NOT HOURS</p>
          <h1>
            Progress<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Scores come from what you have shown: graded solves, passed mastery checks, revision results and project proof. Reading alone never raises them.</p>
        </div>
      </div>

      <section className="stat-row" aria-label="Summary">
        <div className="stat">
          <span className="stat-label">Overall mastery</span>
          <b>{ready.overall}%</b>
          <BandBadge band={ready.band} />
          <small>
            Skills {ready.parts.technical}% · projects {ready.parts.proof}% · mocks {ready.parts.mock}%
          </small>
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
                    {skill.lessons.checked}/{skill.lessons.total} {skill.lessons.kind === 'topics' ? 'complete' : 'mastered'} · {skill.lessons.studied} started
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
        <div className="two-col">
          <div className="panel">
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
        </div>
      </details>
      <p className="footnote">
        <TrendingUp size={14} aria-hidden="true" /> SQL and Python mastery is 70% graded Lab evidence and 30% lesson work. Other skills use lesson work: reading 10%, practice 40%, recall 50% (it halves after 21 days without revision). A score appears only after {MIN_EVIDENCE} pieces of real evidence. It is a guide, not a prediction of any hiring outcome.
      </p>
    </div>
  )
}
