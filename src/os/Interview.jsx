import { useMemo } from 'react'
import { ChevronDown, Crosshair } from 'lucide-react'
import { SKILLS } from '../data/os/resources.mjs'
import { tierLists, readiness, band, MOCKS } from './engine.mjs'
import { Review, Drills } from '../Review.jsx'
import { actionsFor } from './actions.mjs'
import { BandBadge, Meter } from './ui.jsx'
import Dashboard from './Dashboard.jsx'
import Simulator from './Simulator.jsx'
import Incidents from './Incidents.jsx'
import Cases from './Cases.jsx'
import Behavioural from './Behavioural.jsx'

const VIEWS = [
  ['dashboard', 'Readiness'],
  ['simulator', 'Mock panel'],
  ['behavioural', 'Behavioural'],
  ['incidents', 'Incident labs'],
  ['cases', 'Case studio'],
  ['priorities', 'Priorities'],
  ['recall', 'Recall'],
  ['practice', 'Drills and self-mocks'],
]
const skillName = Object.fromEntries(SKILLS.map((skill) => [skill.id, skill.name]))

export default function Interview({ state, setState, date, sub, navigate, manifest }) {
  const os = state.os
  const [section, selectedId] = (sub || '').split(':')
  const view = section === 'mock' ? 'practice' : VIEWS.some(([id]) => id === section) ? section : 'dashboard'
  const tiers = useMemo(() => tierLists(os, date), [os, date])
  const ready = useMemo(() => readiness(os, state.mocks, date, state.lab), [os, state.mocks, date, state.lab])
  const actions = actionsFor(setState, date)
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Interview studio</p>
          <h1>
            Interview<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Explain a decision, investigate a failure or defend a design under changing constraints.</p>
        </div>
      </div>
      <label className={`mode-switch ${os.interviewMode ? 'on' : ''}`}>
        <input type="checkbox" checked={os.interviewMode} onChange={(event) => actions.interviewMode(event.target.checked)} />
        <Crosshair size={18} aria-hidden="true" />
        <span>
          <strong>Interview mode {os.interviewMode ? 'on' : 'off'}</strong>
          <small>Prioritise essential topics in your plan. You can switch back at any time.</small>
        </span>
      </label>
      <div className="tabs scroll-tabs" role="tablist" aria-label="Interview views">
        {VIEWS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={view === id} onClick={() => navigate('interview', id)}>
            {label}
          </button>
        ))}
      </div>
      {view === 'dashboard' && <Dashboard state={state} date={date} ready={ready} navigate={navigate} />}
      {view === 'simulator' && <Simulator state={state} setState={setState} date={date} navigate={navigate} questionId={selectedId} />}
      {view === 'incidents' && <Incidents state={state} setState={setState} date={date} initialId={selectedId} navigate={navigate} />}
      {view === 'cases' && <Cases state={state} setState={setState} date={date} navigate={navigate} sub={sub} />}
      {view === 'behavioural' && <Behavioural key={selectedId || 'any'} state={state} setState={setState} date={date} selectedId={selectedId} />}
      {view === 'priorities' && (
        <>
          <div className="summary-grid">
            <div>
              <small>Overall</small>
              <b>{ready.overall}%</b>
              <BandBadge band={ready.band} />
            </div>
            <div>
              <small>Skills (75%)</small>
              <b>{ready.parts.technical}%</b>
            </div>
            <div>
              <small>Project proof (15%)</small>
              <b>{ready.parts.proof}%</b>
            </div>
            <div>
              <small>Mocks (10%)</small>
              <b>{ready.parts.mock}%</b>
              <small>{state.mocks.length} done · {MOCKS.length} planned</small>
            </div>
          </div>
          {tiers.map((tier) => {
            const value = tier.items.length ? (tier.items.reduce((sum, item) => sum + item.score, 0) / tier.items.length) * 100 : 0
            return (
              <details key={tier.id} className="week" open={tier.id === 'must' || undefined}>
                <summary>
                  <span>
                    {tier.label} · {tier.items.length}
                  </span>
                  <small>{Math.round(value)}%</small>
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <Meter value={value} band={band(value)} label={`${tier.label} progress`} />
                <ul className="tier-list">
                  {tier.items.map((item) => {
                    const score = Math.round(item.score * 100)
                    return (
                      <li key={item.id}>
                        <button onClick={() => ['sql', 'dsa'].includes(item.skill) ? navigate('skills', `${item.skill}:${item.id}`) : navigate('learn', item.id)}>
                          <span className={`dot dot-${score ? band(score).id : 'none'}`} aria-hidden="true" />
                          <span>{item.title}</span>
                          <small>
                            {skillName[item.skill]} · {score}%
                          </small>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </details>
            )
          })}
        </>
      )}
      {view === 'recall' && (
        <div className="embedded">
          <Review key={sub} state={state} setState={setState} date={date} manifest={manifest} initialCard={selectedId} />
        </div>
      )}
      {view === 'practice' && (
        <div className="embedded">
          <Drills key={sub} state={state} setState={setState} date={date} manifest={manifest}
            brief={MOCKS.find((mock) => mock.id === selectedId)} initialView={section === 'mock' ? 'Mock interview' : 'Coding'} />
        </div>
      )}
    </>
  )
}
