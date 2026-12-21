import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { SKILLS, kits, resources } from '../data/os/resources.mjs'
import { planFor, indexEvents, readiness, itemsForSkill, itemScore, band, blockDone } from './engine.mjs'
import { actionsFor } from './actions.mjs'
import { BandBadge, DsaBody, Ext, Meter, SqlBody, TierTag, UnitBody } from './ui.jsx'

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
  const skillId = SKILLS.some((skill) => skill.id === sub) ? sub : 'sql'
  const [openItem, setOpenItem] = useState(null)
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
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">SKILL TRACKS · {SKILLS.length}</p>
          <h1>
            Skills<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Docs, lab, practice, interview questions and production failures per topic.</p>
        </div>
      </div>
      <div className="tabs scroll-tabs" role="tablist" aria-label="Skill">
        {ready.skills.map((item) => (
          <button key={item.id} role="tab" aria-selected={item.id === skillId} onClick={() => navigate('skills', item.id)}>
            <span className={`dot dot-${item.band.id}`} aria-hidden="true" />
            {item.name} <small>{item.value}%</small>
          </button>
        ))}
      </div>
      <section className={`skill-head tile-${skill.band.id}`}>
        <div>
          <h2>{skill.name}{skill.note ? <small> ({skill.note})</small> : null}</h2>
          <p>
            <b>{skill.value}%</b> <BandBadge band={skill.band} /> {skill.evidence === 'graded' ? `Graded ${skill.graded}% · ticked ${skill.ticked}%` : `Self-reported · Must-know ${skill.must}%`}
          </p>
          <Meter value={skill.value} band={skill.band} label={`${skill.name} readiness`} />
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
      <ol className="item-list">
        {items.map((item) => {
          const score = Math.round(itemScore(item, ix, date) * 100)
          const itemBand = band(score)
          const isOpen = openItem === item.id
          const plannedOn = planned[item.id]
          const done = item.skill === 'dsa' ? blockDone({ kind: 'dsa', dsaId: item.id }, ix, date) : item.skill === 'sql' ? blockDone({ kind: 'sql', sqlId: item.id }, ix, date) : ix.has(`u:${item.id}:check`)
          return (
            <li key={item.id} className={`item ${done ? 'is-done' : ''}`}>
              <button className="item-head" aria-expanded={isOpen} onClick={() => setOpenItem(isOpen ? null : item.id)}>
                <span className={`dot dot-${score ? itemBand.id : 'none'}`} aria-hidden="true" />
                <span className="item-title">
                  <strong>{item.subtopic || item.topic}</strong>
                  <small>
                    {item.subtopic ? `${item.topic} · ` : ''}
                    {score}% · {done ? 'Done' : plannedOn ? `Planned ${fmt(plannedOn)}` : 'Queued'}
                  </small>
                </span>
                <TierTag tier={item.tier} />
                <ChevronDown size={16} className="chev" aria-hidden="true" />
              </button>
              {isOpen && (
                <div className="block-body">
                  {item.skill === 'dsa' ? <DsaBody day={item} ix={ix} actions={actions} /> : item.skill === 'sql' ? <SqlBody day={item} ix={ix} actions={actions} /> : <UnitBody unit={item} ix={ix} actions={actions} navigate={navigate} />}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </>
  )
}
