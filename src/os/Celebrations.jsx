import { useEffect, useId, useState } from 'react'
import { ArrowRight, Award, Boxes, Braces, Brain, Bug, Compass, Database, FileCheck2, Flame, GitFork, Hash, Layers3, Mic, Mountain, Quote, RefreshCw, Shuffle, Snowflake, Trophy, Warehouse, Waves, Wrench } from 'lucide-react'
import { Dialog } from '../UI.jsx'
import { chime } from '../chime.mjs'
import { Meter } from './ui.jsx'
import { acknowledge } from './achievements.mjs'
import { awardFor } from './awardContent.mjs'
import './celebrations.css'

const symbols = {
  first: Compass, 'streak-7': Flame, 'streak-30': Flame, 'sql-lab-10': Database, 'py-lab-5': Braces,
  hash: Hash, 'sql-50': Trophy, modeler: Boxes, shuffle: Shuffle, delta: Layers3, snowflake: Snowflake,
  dag: GitFork, p1: Mountain, p2: Warehouse, 'mock-1': Mic, 'mock-3': Mic, comeback: RefreshCw,
  query: Database, function: Braces, repair: Wrench, pattern: Bug, retained: Brain, windows: Layers3,
  reconcile: FileCheck2, reviewer: RefreshCw, responder: Wrench, proof: FileCheck2, stream: Waves,
}
const leaves = [[134, 161, -77], [112, 153, -63], [94, 141, -50], [79, 126, -37], [68, 106, -21], [62, 85, -6], [61, 65, 9]]
const star = 'M0 -9 Q1 -1 7 0 Q1 1 0 9 Q-1 1 -7 0 Q-1 -1 0 -9'

function Medal({ award }) {
  const key = useId()
  const Symbol = symbols[award.id] || Award
  const metal = `url(#${key}-metal)`
  return (
    <svg className="award-medal" viewBox="22 0 276 176" aria-hidden="true">
      <defs>
        <linearGradient id={`${key}-metal`} x1=".25" x2=".75" y2="1">
          <stop stopColor="var(--medal-light)" />
          <stop offset=".52" stopColor="var(--medal-metal)" />
          <stop offset="1" stopColor="var(--medal-edge)" />
        </linearGradient>
        <linearGradient id={`${key}-enamel`} x2=".35" y2="1">
          <stop stopColor="#216856" />
          <stop offset="1" stopColor="#0d3731" />
        </linearGradient>
      </defs>
      {[false, true].map((mirror) => (
        <g key={String(mirror)} transform={mirror ? 'translate(320 0) scale(-1 1)' : undefined} fill="var(--mint)">
          <path d="M154 166 Q58 147 61 60" fill="none" stroke="var(--mint)" strokeWidth="1.8" opacity=".5" />
          {leaves.map(([x, y, angle], index) => (
            <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`} opacity={0.78 - index * 0.06}>
              <path d="M0 0Q-1 -13 -15 -22Q-17 -7 0 0Z" />
              <path d="M0 0Q0 -12 10 -18Q13 -6 0 0Z" opacity=".72" />
            </g>
          ))}
          <path d={star} transform="translate(88 32)" fill={metal} />
          <path d={star} transform="translate(35 79) scale(.55)" opacity=".65" />
          <circle cx="68" cy="21" r="2" opacity=".4" />
          <circle cx="79" cy="62" r="2.5" fill={metal} />
        </g>
      ))}
      <g transform="translate(160 80)">
        <circle cy="3" r="68" fill="var(--medal-edge)" />
        <circle r="68" fill={metal} stroke="var(--medal-edge)" />
        <circle r="63" stroke="var(--medal-light)" fill="none" strokeWidth="1.5" />
        <circle r="56" fill={`url(#${key}-enamel)`} stroke="var(--medal-edge)" strokeWidth="2" />
        <circle r="51" fill="none" stroke="var(--medal-light)" opacity=".45" />
        <Symbol x="-28" y="-31" width="56" height="56" stroke="var(--medal-light)" strokeWidth={1.65} />
        {(award.exceptional ? [-11, 0, 11] : [0]).map((x) => (
          <path key={x} d={star} transform={`translate(${x} ${x ? 34 : 35}) scale(${x ? 0.32 : 0.55})`} fill="var(--medal-light)" />
        ))}
      </g>
      <path d={star} transform="translate(160 166) scale(.7)" fill="var(--mint)" />
    </svg>
  )
}

function Reflection({ wisdom }) {
  const { author, source, portrait, text } = wisdom
  const [missing, setMissing] = useState(false)
  return (
    <figure className="award-reflection" aria-label="Philosopher's wisdom">
      <figcaption>
        <span className="award-portrait" aria-hidden="true">
          {missing || !portrait ? author.split(' ').map((part) => part[0]).join('') : (
            <img src={`${import.meta.env.BASE_URL}mentors/${portrait}.png`} width="48" height="48" alt="" onError={() => setMissing(true)} />
          )}
        </span>
        <span>
          <strong>{author}</strong>{' '}
          <small>{source} · paraphrase</small>
        </span>
        <Quote size={19} aria-hidden="true" />
      </figcaption>
      <blockquote>{text}</blockquote>
    </figure>
  )
}

function cycleFocus(event) {
  if (event.key !== 'Tab') return
  const buttons = event.currentTarget.querySelectorAll('button')
  const first = buttons[0]
  const last = buttons[buttons.length - 1]
  if (event.target === (event.shiftKey ? first : last)) {
    event.preventDefault()
    const destination = event.shiftKey ? last : first
    destination.focus()
  }
}

export default function Celebrations({ state, setState, date, paused, viewBadges }) {
  const [award, setAward] = useState(null)
  const description = useId()
  const id = state.pendingBadges[0]
  useEffect(() => {
    if (!id || award || paused || !state.settings.celebrations) return
    // Wait for the route and focus surface to settle. A background tab waits for its first visible frame.
    let frame
    const present = () => {
      if (document.activeElement?.matches('textarea, [contenteditable="true"]')) {
        document.addEventListener('focusout', resume, { once: true })
        return
      }
      const next = awardFor(state, date, id)
      if (next) setAward(next)
      setState((current) => current.pendingBadges[0] === id ? acknowledge(current, [id], next?.wisdom.source) : current)
    }
    function resume() {
      frame = requestAnimationFrame(present)
    }
    resume()
    return () => {
      document.removeEventListener('focusout', resume)
      cancelAnimationFrame(frame)
    }
  }, [id, award, paused, state, date, setState])
  useEffect(() => {
    if (!award || !state.settings.badgeSound) return
    const timer = setTimeout(() => chime(award.exceptional, 0.065), 800)
    return () => clearTimeout(timer)
  }, [award, state.settings.badgeSound])

  if (!award) return null
  return <AwardDialog award={award} description={description} close={() => setAward(null)} viewBadges={viewBadges} />
}

export function AwardDialog({ award, close, viewBadges, description = 'replay-description' }) {
  const { goal, wisdom } = award
  return (
    <Dialog
      className={`award-dialog award-${award.tier.toLowerCase()}`}
      title={<>{viewBadges ? 'Achievement Unlocked' : 'Medal replay'}<span className="sr-only">: {award.title}, {award.tier} medal</span></>}
      describedBy={description}
      onKeyDown={cycleFocus}
      onClose={close}
    >
      <div className="award-details">
        <Medal award={award} />
        <div className="award-copy">
          <h3>{award.title}</h3>
          <p id={description}><strong>{award.greeting}</strong> {award.evidence}</p>
        </div>
        <Reflection key={wisdom.author} wisdom={wisdom} />
        <section className="award-goal">
          <span className="eyebrow">{goal ? 'Next milestone' : 'Next practice'}</span>
          {goal ? (
            <>
              <div><strong>{goal.title}</strong><b>{goal.label}</b></div>
              <Meter label={goal.title} value={goal.percent} />
            </>
          ) : <div>Revisit a solution from memory and explain one trade-off.</div>}
        </section>
      </div>
      <div className="award-actions">
        <button className="primary" onClick={close}>{viewBadges ? 'Continue Learning' : 'Back to collection'} <ArrowRight size={17} aria-hidden="true" /></button>
        {viewBadges && <button className="secondary" onClick={() => { close(); viewBadges() }}><Award size={17} aria-hidden="true" /> View Badges</button>}
      </div>
    </Dialog>
  )
}
