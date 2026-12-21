import { useMemo } from 'react'
import { AlertTriangle } from 'lucide-react'
import { questions } from '../data/questions.mjs'
import { incidentScore } from '../data/incidents.mjs'
import { scoreSession, DIMENSIONS } from '../data/simulator.mjs'
import { labMetrics, dueReviews, emptyLab, conceptMastery } from '../lab/mastery.mjs'
import { projectProgress } from './engine.mjs'
import { BandBadge, Meter } from './ui.jsx'
import { band } from './engine.mjs'

const pct = (value) => (value === null || value === undefined ? null : Math.round(value))
const avg = (...values) => {
  const list = values.filter((value) => value !== null && value !== undefined)
  return list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null
}

function Tile({ label, value, note, onClick }) {
  const known = value !== null
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={`ready-tile tile-${known ? band(value).id : 'none'}`} onClick={onClick}>
      <span>{label}</span>
      <b>{known ? `${value}%` : 'No evidence'}</b>
      {known && <BandBadge band={band(value)} />}
      {known && <Meter value={value} band={band(value)} label={label} />}
      <small>{note}</small>
    </Tag>
  )
}

export default function Dashboard({ state, date, ready, navigate }) {
  const lab = state.lab || emptyLab()
  const metrics = useMemo(() => labMetrics(lab, date), [lab, date])
  const skill = Object.fromEntries(ready.skills.map((item) => [item.id, item]))
  const sessions = state.sim?.sessions || []
  const recent = sessions.slice(-3).map((session) => scoreSession(session, lab))
  const dim = (id) => avg(...recent.map((result) => result.scores[id]).filter((value) => value !== null).map((value) => (value / 4) * 100))
  const incidents = incidentScore(state.incidents)
  const p1 = projectProgress(state.os, 'lakehouse')
  const p2 = projectProgress(state.os, 'warehouse')
  const projectQuality = Math.round(((p1.proofs + p2.proofs) / (p1.tasks + p2.tasks)) * 100)
  const recallDue = questions.filter((question) => state.reviews[question.id]?.due <= date).length + state.recalls.filter((recall) => !recall.completed && recall.due <= date).length
  const labDue = dueReviews(lab, date).length
  const mocks = state.mocks || []
  const modelling = ['scd2', 'merge-upsert', 'data-quality', 'grain-fanout', 'dim-lookup'].map((id) => conceptMastery(lab, id, date)).filter((item) => item.attempted > 0)
  const modellingValue = pct(avg(modelling.length ? avg(...modelling.map((item) => item.score)) : null, skill.modeling.value > 0 ? skill.modeling.value : null))
  const rounds = [
    ['SQL round', pct(skill.sql.value), 'Graded SQL Lab evidence plus ticked practice'],
    ['Python coding round', pct(skill.python.value), 'Graded Python Lab evidence plus ticked practice'],
    ['DSA round', pct(skill.dsa.value), 'Self-reported LeetCode solves and re-solves'],
    ['Data modeling round', modellingValue, 'Graded SQL Lab modeling concepts plus Modeling & DE core checks'],
    ['Big data (Spark, Databricks)', pct(avg(skill.spark.value, skill.databricks.value)), 'Self-reported topic checks'],
    ['Cloud and warehouse (AWS, Snowflake, dbt, Airflow)', pct(avg(skill.aws.value, skill.snowflake.value, skill.airflow.value)), 'Self-reported topic checks'],
    ['System design', pct(dim('design')), recent.length ? 'From your last mock panels' : 'Run a Mock panel with the Staff or Principal persona'],
    ['Production troubleshooting', incidents ? incidents.value : null, incidents ? `${incidents.completed}/${incidents.total} incident labs closed` : 'Close an incident lab'],
    ['Behavioural and communication', pct(dim('communication')), recent.length ? 'From your last mock panels' : 'Run a Mock panel with the Engineering Manager persona'],
  ]
  return (
    <>
      <div className="callout">
        <p>
          <AlertTriangle size={15} aria-hidden="true" /> Estimates from your practice evidence only. They are not predictions of any interview or hiring outcome, and self-reported areas are labelled as such.
        </p>
      </div>
      <section aria-labelledby="overall-title">
        <h2 id="overall-title">Overall technical readiness: {ready.overall}%</h2>
        <div className="ready-grid">
          <Tile label="Overall" value={ready.overall} note={`Skills ${ready.parts.technical}% · projects ${ready.parts.proof}% · mocks ${ready.parts.mock}%`} />
          <Tile label="SQL" value={skill.sql.value} note={`Graded ${skill.sql.graded}%`} onClick={() => navigate('practice', 'sql')} />
          <Tile label="Python" value={skill.python.value} note={`Graded ${skill.python.graded}%`} onClick={() => navigate('practice', 'python')} />
          <Tile label="DSA" value={skill.dsa.value} note="Self-reported" onClick={() => navigate('skills', 'dsa')} />
          <Tile label="Spark" value={skill.spark.value} note="Self-reported" onClick={() => navigate('skills', 'spark')} />
          <Tile label="Cloud (AWS)" value={skill.aws.value} note="Self-reported" onClick={() => navigate('skills', 'aws')} />
          <Tile label="Data modelling" value={modellingValue} note="Graded SQL Lab grain, SCD2, fact-load, MERGE and data-quality concepts, plus Modeling & DE core checks" onClick={() => navigate('skills', 'modeling')} />
          <Tile label="System design" value={pct(dim('design'))} note="From mock panels" onClick={() => navigate('interview', 'simulator')} />
          <Tile label="Troubleshooting" value={incidents?.value ?? null} note="From incident labs" onClick={() => navigate('interview', 'incidents')} />
          <Tile label="Project quality" value={projectQuality} note={`${p1.proofs + p2.proofs} tasks with proof of ${p1.tasks + p2.tasks}`} onClick={() => navigate('build')} />
          <Tile label="Communication" value={pct(dim('communication'))} note="From mock panels" />
          <Tile label="Mock performance" value={mocks.length ? ready.parts.mock : null} note={`${mocks.length} scored mock(s), last three averaged`} />
        </div>
      </section>
      <section className="two-col">
        <div className="panel">
          <p className="eyebrow">GRADED PRACTICE</p>
          <h2>Questions</h2>
          <table className="data-table metric-table">
            <thead>
              <tr>
                <th scope="col" />
                <th scope="col">SQL</th>
                <th scope="col">Python</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Attempted', metrics.sql.attempted, metrics.python.attempted],
                ['Solved independently', metrics.sql.independent, metrics.python.independent],
                ['Solved within the time limit', metrics.sql.timed, metrics.python.timed],
                ['First-attempt accuracy', metrics.sql.firstAccuracy === null ? '–' : `${metrics.sql.firstAccuracy}%`, metrics.python.firstAccuracy === null ? '–' : `${metrics.python.firstAccuracy}%`],
              ].map(([label, a, b]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{a}</td>
                  <td>{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="micro">
            Overdue for revision: {labDue} graded re-solve(s), {recallDue} recall card(s). {metrics.stale.length ? `${metrics.stale.length} concept(s) stale for 60+ days.` : ''}
          </p>
        </div>
        <div className="panel">
          <p className="eyebrow">WHAT KEEPS GOING WRONG</p>
          <h2>Repeated mistakes and weak concepts</h2>
          {metrics.repeated.length ? (
            <ul className="plain-list">
              {metrics.repeated.slice(0, 6).map((item) => (
                <li key={`${item.problemId}-${item.mistakeId}`}>
                  <button className="text-button" onClick={() => navigate('practice', item.problemId)}>
                    {item.label}
                  </button>
                  <small> · {item.count}× in {item.title}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">No mistake repeated twice yet.</p>
          )}
          {metrics.weak.length > 0 && (
            <>
              <p className="eyebrow">WEAK CONCEPTS</p>
              <ul className="plain-list">
                {metrics.weak.slice(0, 6).map((item) => (
                  <li key={item.id}>
                    {item.name} <small>· {item.label}</small>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
      <section className="panel" aria-labelledby="rounds-title">
        <p className="eyebrow">ESTIMATES BY ROUND · NOT PREDICTIONS</p>
        <h2 id="rounds-title">Readiness by interview round</h2>
        <ul className="split-list">
          {rounds.map(([label, value, note]) => (
            <li key={label}>
              <span>{label}</span>
              {value === null ? <small>No evidence</small> : <Meter value={value} band={band(value)} label={label} />}
              <small>
                {value === null ? '' : `${value}% · `}
                {note}
              </small>
            </li>
          ))}
        </ul>
      </section>
      {recent.length > 0 && (
        <section className="panel" aria-labelledby="mock-title">
          <p className="eyebrow">LAST {recent.length} MOCK PANEL(S) · SELF-ASSESSED AGAINST KEY POINTS</p>
          <h2 id="mock-title">Mock dimensions</h2>
          <ul className="split-list">
            {DIMENSIONS.map(([id, label]) => {
              const value = dim(id)
              return (
                <li key={id}>
                  <span>{label}</span>
                  {value === null ? <small>Not tested</small> : <Meter value={value} band={band(value)} label={label} />}
                  <small>{value === null ? '' : `${((value / 100) * 4).toFixed(1)}/4`}</small>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}
