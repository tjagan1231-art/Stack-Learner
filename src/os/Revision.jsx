import { useMemo, useState } from 'react'
import { fieldNotes } from '../data/os/fieldNotes.mjs'
import { ArrowLeft, ArrowRight, CheckCircle2, Eye } from 'lucide-react'
import { addDays } from '../engine.mjs'
import { unitById } from '../data/os/units.mjs'
import { dueReviews } from '../lab/mastery.mjs'
import { indexEvents } from './engine.mjs'
import { skillName } from './describe.mjs'
import { actionsFor } from './actions.mjs'
import { dueCardCount } from './learn.mjs'
import { RATINGS, RATING_HELP, dueRevisions, ratingsFor, revisionSchedule } from './revision.mjs'

const fmt = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export default function Revision({ state, setState, date, navigate }) {
  // The list is fixed from the start of the day, so rating a card does not reshuffle the session.
  const due = useMemo(() => dueRevisions(indexEvents(state.os, addDays(date, -1)), date), [state.os, date])
  const ix = useMemo(() => indexEvents(state.os), [state.os])
  const ratedToday = (id) => ix.on(`rv:${id}`, date) ? (ratingsFor(ix, id)[date] || 'Good') : null
  const pending = due.filter((item) => !ratedToday(item.unitId))
  const [revealed, setRevealed] = useState(false)
  const [prediction, setPrediction] = useState('')
  const actions = actionsFor(setState, date)
  const current = pending[0]
  const resolves = dueReviews(state.lab, date)
  const cards = dueCardCount(state, date)
  const upcoming = Object.keys(unitById)
    .map((id) => revisionSchedule(ix, id))
    .filter((item) => item && item.due > date)
    .sort((a, b) => (a.due < b.due ? -1 : 1))[0]

  const rate = (rating) => {
    actions.revise(current.unitId, rating)
    setRevealed(false)
    setPrediction('')
  }

  return (
    <div className="revision">
      <div className="page-heading">
        <div>
          <button className="text-button" onClick={() => navigate('home')}>
            <ArrowLeft size={16} /> Today
          </button>
          <p className="eyebrow">SPACED REVISION · {due.length - pending.length}/{due.length} DONE</p>
          <h1>
            Revision for today<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Recall first, then check. Good answers push a topic further out (1, 3, 7, 14, 30, 60 days); a miss brings it back tomorrow.</p>
        </div>
      </div>

      {current ? (
        <section className="revise-card" aria-labelledby="revise-title">
          <p className="eyebrow">
            {pending.length} LEFT · {skillName(unitById[current.unitId].skill).toUpperCase()}
            {current.weak ? ' · RATED HARD LAST TIME' : ''}
          </p>
          <h2 id="revise-title">{unitById[current.unitId].subtopic}</h2>
          <ol className="question-list">
            <li>{unitById[current.unitId].check}</li>
            <li>{fieldNotes[current.unitId].predict}</li>
            <li>{unitById[current.unitId].interview[current.attempts % unitById[current.unitId].interview.length]}</li>
          </ol>
          <label className="field-label">Recall in your own words (optional, not saved)
            <textarea rows={3} value={prediction} onChange={(event) => setPrediction(event.target.value)} maxLength={2000} />
          </label>
          {!revealed ? (
            <button className="primary" onClick={() => setRevealed(true)}>
              <Eye size={17} /> I have answered from memory: show key points
            </button>
          ) : (
            <>
              <div className="callout">
                <b>Key points:</b> {unitById[current.unitId].learn}
                <p><b>Compare your decision:</b> {fieldNotes[current.unitId].decision}</p>
                <p>
                  <b>You should be able to:</b> {unitById[current.unitId].outcome}
                </p>
              </div>
              <fieldset className="rating">
                <legend>How well did you recall it?</legend>
                <div className="rating-buttons">
                  {RATINGS.map((rating) => (
                    <button key={rating} className={`secondary rate-${rating.toLowerCase()}`} onClick={() => rate(rating)}>
                      <b>{rating}</b>
                      <small>{RATING_HELP[rating]}</small>
                    </button>
                  ))}
                </div>
              </fieldset>
              <button className="text-button" onClick={() => navigate('learn', current.unitId)}>
                Reopen the lesson <ArrowRight size={14} />
              </button>
            </>
          )}
        </section>
      ) : (
        <section className="revise-card done" aria-live="polite">
          <CheckCircle2 size={28} aria-hidden="true" />
          <h2>{resolves.length || cards ? 'No lesson reviews left. Other reviews are below.' : due.length ? 'Revision done for today.' : 'Nothing to revise today.'}</h2>
          <p>{upcoming ? `Next revision: ${unitById[upcoming.unitId].subtopic} on ${fmt(upcoming.due)}.` : 'Lessons appear here one day after you study them.'}</p>
          {due.length > 0 && (
            <ul className="compact-list">
              {due.map((item) => (
                <li key={item.unitId}>
                  {unitById[item.unitId].subtopic} <span className={`tag-${ratedToday(item.unitId)?.toLowerCase()}`}>{ratedToday(item.unitId)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="two-col">
        <section className="panel">
          <p className="eyebrow">GRADED RE-SOLVES</p>
          <h2>{resolves.length ? `${resolves.length} due` : 'None due'}</h2>
          <p className="hint">Problems you solved come back after 3, 7, 21 and 60 days. Solve them from a blank editor.</p>
          {resolves[0] && (
            <button className="secondary" onClick={() => navigate('practice', resolves[0].problem.id)}>
              Start with {resolves[0].problem.title} <ArrowRight size={15} />
            </button>
          )}
        </section>
        <section className="panel">
          <p className="eyebrow">INTERVIEW RECALL CARDS</p>
          <h2>{cards ? `${cards} due` : 'None due'}</h2>
          <p className="hint">Short spoken answers to common interview questions, on their own spaced schedule.</p>
          <button className="secondary" onClick={() => navigate('interview', 'recall')}>
            Open recall cards <ArrowRight size={15} />
          </button>
        </section>
      </div>
    </div>
  )
}
