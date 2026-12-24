import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { SKILLS, kits, resources } from '../data/os/resources.mjs'
import { planFor, indexEvents, readiness, itemsForSkill, itemScore, band, blockDone } from './engine.mjs'
import { actionsFor } from './actions.mjs'
import { BandBadge, DsaBody, Ext, Meter, SqlBody, TierTag, UnitBody } from './ui.jsx'
import Trace from './Trace.jsx'

const fmt = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
const KIT = [
  ['docs', 'Official docs'],
  ['tutorial', 'Official tutorial'],
  ['youtube', 'YouTube'],
  ['github', 'GitHub practice'],
  ['interview', 'Interview'],
]

export default function Skills({ state, setState, date, sub, navigate }) {
  const os = state.os
  const [track, topic] = (sub || '').split(':')
  const skillId = SKILLS.some((skill) => skill.id === track) ? track : 'sql'
  const [openItem, setOpenItem] = useState(topic || null)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('all')
  const ix = useMemo(() => indexEvents(os), [os])
  const ready = useMemo(() => readiness(os, state.mocks, date, state.lab), [os, state.mocks, date, state.lab])
  const planned = useMemo(() => {
    const plan = planFor(state, date)
    const map = {}
    for (const day of plan.days)
      for (const block of day.blocks) {
        const id = block.unitId || block.dsaId || block.sqlId
        if (id && !map[id]) map[id] = day.date
      }
    return map
  }, [state, date])
  const actions = actionsFor(setState, date)
  const skill = ready.skills.find((item) => item.id === skillId)
  const kit = kits[skillId]
  const items = itemsForSkill(skillId)
  const visible = items.filter((item) => `${item.topic} ${item.subtopic || ''} ${item.learn || ''}`.toLowerCase().includes(query.toLowerCase().trim()) &&
    (scope === 'all' || item.tier === scope || (scope === 'fresh' && !itemScore(item, ix, date))))
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">SKILL TRACKS · {SKILLS.length}</p>
          <h1>
            Skills<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Choose a track or step through an example. You can go straight to a problem and return to the explanation later.</p>
        </div>
      </div>
      <div className="tabs scroll-tabs" role="tablist" aria-label="Skill">
        {ready.skills.map((item) => (
          <button key={item.id} role="tab" aria-selected={item.id === skillId} onClick={() => navigate('skills', item.id)}>
            <span className={`dot dot-${item.value ? item.band.id : 'none'}`} aria-hidden="true" />
            {item.name}{item.value > 0 && <small>{item.value}%</small>}
          </button>
        ))}
      </div>
      <details className="details-block walkthroughs">
        <summary>Interactive walkthroughs · joins, skew, retries and more</summary>
        <Trace key={skillId} unit={skillId === 'python' ? 'py-01' : skillId === 'spark' ? 'sp-08' : skillId === 'airflow' ? 'af-02' : skillId === 'aws' ? 'aws-10' : 'dm-02'} navigate={navigate} />
      </details>
      <section className={`skill-head tile-${skill.value ? skill.band.id : 'none'}`}>
        <div>
          <h2>{skill.name}{skill.note ? <small> ({skill.note})</small> : null}</h2>
          {skill.value > 0 ? <p>
            <b>{skill.value}%</b> <BandBadge band={skill.band} /> {skill.evidence === 'graded' ? `Graded ${skill.graded}% · ticked ${skill.ticked}%` : `Self-reported · Must-know ${skill.must}%`}
          </p> : <p>No score yet. Start a challenge to build evidence.</p>}
          {skill.value > 0 && <Meter value={skill.value} band={skill.band} label={`${skill.name} readiness`} />}
          {skill.evidence === 'graded' && (
            <button className="text-button" onClick={() => navigate('practice', skill.id)}>
              Graded practice for {skill.name} is in Practice
            </button>
          )}
        </div>
        <div className="kit">
          {KIT.map(([key, label]) => (
            <Ext key={key} label={label} item={key === 'youtube' ? kit.youtube : resources[kit[key]]} />
          ))}
        </div>
      </section>
      <div className="form-grid">
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search this track" placeholder="Find a topic in this track" />
        <select aria-label="Learning priority" value={scope} onChange={(event) => setScope(event.target.value)}>
          <option value="all">All topics</option><option value="must">Essential / interview priority</option><option value="good">Production depth</option><option value="optional">Optional specialisation</option><option value="fresh">Not started</option>
        </select>
      </div>
      <p className="hint" role="status">{visible.length} of {items.length} topics · {skill.evidence === 'graded' ? 'Lab results and self-reported practice' : 'Self-reported practice'}</p>
      {!visible.length && <button className="secondary" onClick={() => { setQuery(''); setScope('all') }}>Clear filters</button>}
      <ol className="item-list">
        {visible.map((item) => {
          const score = Math.round(itemScore(item, ix, date) * 100)
          const itemBand = band(score)
          const isOpen = openItem === item.id
          const plannedOn = planned[item.id]
          const done = item.skill === 'dsa' ? blockDone({ kind: 'dsa', dsaId: item.id }, ix, date) : item.skill === 'sql' ? blockDone({ kind: 'sql', sqlId: item.id }, ix, date) : ix.has(`u:${item.id}:check`)
          return (
            <li key={item.id} className={`item ${done ? 'is-done' : ''}`}>
              <button className="item-head" aria-expanded={isOpen} autoFocus={item.id === topic} onClick={() => setOpenItem(isOpen ? null : item.id)}>
                <span className={`dot dot-${score ? itemBand.id : 'none'}`} aria-hidden="true" />
                <span className="item-title">
                  <strong>{item.subtopic || item.topic}</strong>
                  <small>
                    {item.subtopic ? `${item.topic} · ` : ''}
                    {score > 0 && `${score}% · `}{done ? 'Done' : plannedOn ? `Planned ${fmt(plannedOn)}` : 'Queued'}
                  </small>
                </span>
                <TierTag tier={item.tier} />
                <ChevronDown size={16} className="chev" aria-hidden="true" />
              </button>
              {isOpen && (
                <div className="block-body">
                  {item.skill === 'dsa' ? <DsaBody day={item} ix={ix} actions={actions} navigate={navigate} /> : item.skill === 'sql' ? <SqlBody day={item} ix={ix} actions={actions} navigate={navigate} /> : <UnitBody unit={item} ix={ix} actions={actions} navigate={navigate} />}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </>
  )
}
