import { useEffect, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Code2,
  Eye,
  Lightbulb,
  Play,
  Search,
  Timer,
} from 'lucide-react'
import { rateReview } from './engine.mjs'
import { setEvent } from './os/engine.mjs'
import { topics } from './data/curriculum.mjs'
import { questions, comparisons } from './data/questions.mjs'
import { designs, mockRubric } from './data/projects.mjs'
import { Architecture, Dialog, Empty, Resource, SectionTitle, Tag } from './UI.jsx'

function cardsFor(state) {
  return [
    ...questions,
    ...topics
      .filter((topic) => state.notes[topic.id]?.trim())
      .map((topic) => ({
        id: `note:${topic.id}`,
        topicId: topic.id,
        area: topic.area,
        level: 2,
        prompt: `Explain ${topic.title.toLowerCase()} from memory, then compare with your own note.`,
        spoken: state.notes[topic.id],
        deeper: topic.done,
        tradeoff: topic.performance,
        followup: topic.failure,
        avoid: 'Recognizing your notes is not the same as recalling them.',
        resource: topic.resource,
      })),
  ]
}

export function Review({ state, setState, date, manifest, initialCard }) {
  const [view, setView] = useState('Due queue')
  const [search, setSearch] = useState('')
  const [area, setArea] = useState('All areas')
  const [level, setLevel] = useState('All levels')
  const [selected, setSelected] = useState(initialCard || null)
  const cards = cardsFor(state)
  const newToday = state.history.filter(
    (event) => event.type === 'review' && event.date === date && event.first,
  ).length
  const dueRecalls = state.recalls.filter((item) => !item.completed && item.due <= date)
  const due = cards
    .filter(
      (card) =>
        state.reviews[card.id]?.due <= date ||
        dueRecalls.some((recall) => recall.topicId === card.topicId),
    )
    .sort((first, second) =>
      (state.reviews[first.id]?.due || date).localeCompare(state.reviews[second.id]?.due || date),
    )
  // New cards enter in curriculum order (phase A first), up to eight a day, with no end date.
  const phaseRank = (card) => topics.find((topic) => topic.id === card.topicId)?.phase || 'Z'
  const fresh = cards
    .filter((card) => !state.reviews[card.id] && !due.some((item) => item.id === card.id))
    .map((card, index) => ({ card, index }))
    .sort((a, b) => phaseRank(a.card).localeCompare(phaseRank(b.card)) || a.index - b.index)
    .map((item) => item.card)
    .slice(0, Math.max(0, 8 - newToday))
  const queue = [...due, ...fresh]
  const filtered = cards.filter(
    (card) =>
      (area === 'All areas' || card.area === area) &&
      (level === 'All levels' || card.level === Number(level)) &&
      `${card.prompt} ${card.area}`.toLowerCase().includes(search.toLowerCase()),
  )
  const card = cards.find((value) => value.id === selected)
  function rate(item, rating, confident, attempt) {
    setState((previous) => ({
      ...previous,
      os: setEvent(previous.os, `rc:${item.id}`, date, true),
      reviews: {
        ...previous.reviews,
        [item.id]: rateReview(previous.reviews[item.id], rating, date, confident),
      },
      recalls: previous.recalls.map((recall) =>
        recall.topicId === item.topicId && recall.due <= date && !recall.completed
          ? { ...recall, completed: date, rating }
          : recall,
      ),
      history: [
        ...previous.history,
        {
          type: 'review',
          id: item.id,
          topicId: item.topicId,
          date,
          rating,
          confident,
          attempt,
          first: !previous.reviews[item.id],
          at: new Date().toISOString(),
        },
      ],
    }))
    setSelected(null)
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">RETRIEVE. CHECK. REPEAT.</p>
          <h1>
            Make it stick<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">A little friction now. A clearer answer later.</p>
        </div>
      </div>
      <div className="outcome-strip">
        <div>
          <span className="stat-value">{due.length}</span>
          <span>Due cards</span>
        </div>
        <div>
          <span className="stat-value">{fresh.length}</span>
          <span>New in this queue</span>
        </div>
        <div>
          <span className="stat-value">
            {state.history.filter((event) => event.type === 'review' && event.date === date).length}
          </span>
          <span>Attempted today</span>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Review views">
        {['Due queue', 'All cards', 'Comparisons'].map((value) => (
          <button
            role="tab"
            aria-selected={view === value}
            key={value}
            onClick={() => setView(value)}
          >
            {value}
          </button>
        ))}
      </div>
      {view === 'Due queue' && (
        <>
          {queue.length ? (
            <section className="recall-intro">
              <div className="recall-icon">
                <BookOpen size={28} />
              </div>
              <p className="eyebrow">
                {due.length ? 'DUE BEFORE NEW' : 'START WITH THE FOUNDATIONS'}
              </p>
              <h2>{queue[0].prompt}</h2>
              <div className="tag-row">
                <Tag tone="blue">{queue[0].area}</Tag>
                <Tag>L{queue[0].level}</Tag>
                <Tag>{due.length ? 'Due review' : 'New card'}</Tag>
              </div>
              <button className="primary" onClick={() => setSelected(queue[0].id)}>
                <Play size={16} />
                Begin recall
                <ArrowRight size={17} />
              </button>
            </section>
          ) : (
            <Empty
              title="Nothing due right now."
              action={
                <button className="secondary" onClick={() => setView('All cards')}>
                  Browse a known topic
                </button>
              }
            >
              Use a 25-minute block to explain one mastered concept without notes. Your next
              scheduled reviews will appear here.
            </Empty>
          )}
          <details className="details-block">
            <summary>Review intervals and calibration</summary>
            <p>
              SM-2-inspired day-based variant: Again returns tomorrow; Hard grows the interval
              slowly; Good begins at 3 days then scales by ease; Easy begins at 4 days. Ease never
              falls below 1.3. This is not a claim of the exact SM-2 algorithm.
            </p>
            <p>
              Up to eight new cards enter the queue each day, foundations first. There is no end
              date: due cards keep returning on their schedule. “I know this” followed by Again or
              Hard highlights an overconfidence gap, not a judgment.
            </p>
          </details>
        </>
      )}
      {view === 'All cards' && (
        <>
          <div className="search-field">
            <Search size={18} />
            <input
              aria-label="Search interview cards"
              placeholder="Search skew, CDC, cost, backfill..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="filter-row">
            <select
              aria-label="Interview area"
              value={area}
              onChange={(event) => setArea(event.target.value)}
            >
              <option>All areas</option>
              {[...new Set(cards.map((item) => item.area))].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <select
              aria-label="Interview level"
              value={level}
              onChange={(event) => setLevel(event.target.value)}
            >
              <option>All levels</option>
              {[1, 2, 3, 4].map((value) => (
                <option key={value} value={value}>
                  Level {value}:{' '}
                  {
                    ['Fundamentals', 'Implementation', 'Architecture', 'Production failures'][
                      value - 1
                    ]
                  }
                </option>
              ))}
            </select>
          </div>
          <p className="capacity-note">
            {filtered.length} cards · Original interview-style practice, not attributed to specific
            companies.
          </p>
          <div className="question-list">
            {filtered.map((item) => (
              <button className="question-row" key={item.id} onClick={() => setSelected(item.id)}>
                <Tag tone={item.level === 4 ? 'peach' : 'blue'}>L{item.level}</Tag>
                <div>
                  <strong>{item.prompt}</strong>
                  <small>
                    {item.area} · {state.reviews[item.id]?.rating || 'Not attempted'}
                  </small>
                </div>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
          {!filtered.length && (
            <Empty title="No cards match those filters">
              Try another area or a shorter search.
            </Empty>
          )}
        </>
      )}
      {view === 'Comparisons' && (
        <div className="question-list">
          {comparisons.map(([title, id]) => (
            <button className="question-row" key={title} onClick={() => setSelected(id)}>
              <Lightbulb size={19} />
              <div>
                <strong>{title}</strong>
                <small>Decision, trade-off and failure boundary</small>
              </div>
              <ChevronRight size={17} />
            </button>
          ))}
        </div>
      )}
      {card && (
        <RecallCard
          key={card.id}
          card={card}
          onClose={() => setSelected(null)}
          onRate={rate}
          manifest={manifest}
        />
      )}
    </>
  )
}

function Answer({ card, manifest }) {
  return (
    <div className="model-answer">
      <h3>A concise spoken answer</h3>
      <p>{card.spoken}</p>
      <h3>Go deeper</h3>
      <p>{card.deeper}</p>
      {card.code && (
        <pre>
          <code>{card.code}</code>
        </pre>
      )}
      <h3>The trade-off</h3>
      <p>{card.tradeoff}</p>
      <h3>Expect this follow-up</h3>
      <p>{card.followup}</p>
      <div className="misconception">
        <strong>Do not claim</strong>
        <p>{card.avoid}</p>
      </div>
      <Resource id={card.resource} manifest={manifest} />
    </div>
  )
}

function RecallCard({ card, onClose, onRate, manifest }) {
  const [confidence, setConfidence] = useState(null)
  const [attempt, setAttempt] = useState('')
  const [aloud, setAloud] = useState(false)
  const [revealed, setRevealed] = useState(false)
  return (
    <Dialog title="Closed-book recall" onClose={onClose} wide>
      <div className="tag-row">
        <Tag tone="blue">{card.area}</Tag>
        <Tag>L{card.level}</Tag>
      </div>
      <h2 className="question-title">{card.prompt}</h2>
      <fieldset>
        <legend>Before checking: I know this</legend>
        <div className="segments">
          <button
            disabled={revealed}
            aria-pressed={confidence === true}
            className={confidence === true ? 'selected' : ''}
            onClick={() => setConfidence(true)}
          >
            Yes
          </button>
          <button
            disabled={revealed}
            aria-pressed={confidence === false}
            className={confidence === false ? 'selected' : ''}
            onClick={() => setConfidence(false)}
          >
            Not yet
          </button>
        </div>
      </fieldset>
      <label className="field-label">
        Your first answer
        <textarea
          rows={4}
          value={attempt}
          disabled={revealed}
          onChange={(event) => setAttempt(event.target.value)}
          placeholder="State the cause, the check you would run, and the trade-off."
        />
      </label>
      <label className="checkbox-label">
        <input
          type="checkbox"
          disabled={revealed}
          checked={aloud}
          onChange={(event) => setAloud(event.target.checked)}
        />
        I attempted a spoken answer instead.
      </label>
      {!revealed ? (
        <button
          className="primary"
          disabled={confidence === null || (!aloud && !attempt.trim())}
          onClick={() => setRevealed(true)}
        >
          <Eye size={17} />I tried · reveal answer
        </button>
      ) : (
        <>
          <Answer card={card} manifest={manifest} />
          <h3>How did your answer compare?</h3>
          <div className="review-ratings">
            {[
              ['Again', 'Missed the idea'],
              ['Hard', 'Needed a hint'],
              ['Good', 'Correct unaided'],
              ['Easy', 'Clear + trade-off'],
            ].map(([rating, description]) => (
              <button
                key={rating}
                className={rating.toLowerCase()}
                onClick={() => onRate(card, rating, confidence, attempt || 'Attempted aloud')}
              >
                <strong>{rating}</strong>
                <small>{description}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </Dialog>
  )
}

export function Drills({ state, setState, date, manifest, initialView = 'Coding', brief }) {
  const [view, setView] = useState(initialView)
  const [area, setArea] = useState('SQL')
  const [selected, setSelected] = useState(null)
  const [design, setDesign] = useState(null)
  const coding = topics.filter((topic) => topic.area === area && topic.priority === 'Core')
  const exercise = topics.find((topic) => topic.id === selected)
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">THINK OUT LOUD</p>
          <h1>
            Practice under pressure<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Solve, explain, then challenge your assumptions.</p>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Drill views">
        {['Coding', 'System design', 'Mock interview'].map((value) => (
          <button
            role="tab"
            aria-selected={view === value}
            key={value}
            onClick={() => setView(value)}
          >
            {value}
          </button>
        ))}
      </div>
      {view === 'Coding' && (
        <>
          <div className="segments">
            {['SQL', 'Python', 'DSA'].map((value) => (
              <button
                key={value}
                className={area === value ? 'selected' : ''}
                onClick={() => setArea(value)}
              >
                {value}
              </button>
            ))}
          </div>
          <p className="capacity-note">
            Use your local coding environment. Store your solution and evidence here; correctness is
            self-assessed, not automatically graded.
          </p>
          {coding.map((topic) => (
            <button className="question-row" key={topic.id} onClick={() => setSelected(topic.id)}>
              <Code2 size={19} />
              <div>
                <strong>{topic.title}</strong>
                <small>
                  {area === 'DSA'
                    ? '35-minute pattern session'
                    : 'One concrete exercise and edge-case tests'}
                </small>
              </div>
              <ChevronRight size={17} />
            </button>
          ))}
        </>
      )}
      {view === 'System design' && (
        <>
          <p className="capacity-note">
            Ten original design briefs. Each includes assumptions, architecture, data model,
            failures, security, cost and a 20-minute spoken outline.
          </p>
          {designs.map((item, index) => (
            <button className="question-row" key={item.id} onClick={() => setDesign(item)}>
              <span className="mono muted">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <strong>{item.title}</strong>
                <small>
                  {state.notes[item.id] ? 'Your notes saved' : '20-minute whiteboard rehearsal'}
                </small>
              </div>
              <ChevronRight size={17} />
            </button>
          ))}
        </>
      )}
      {view === 'Mock interview' && (
        <Mock state={state} setState={setState} date={date} manifest={manifest} brief={brief} />
      )}
      {exercise && (
        <Dialog title={exercise.title} onClose={() => setSelected(null)}>
          <Tag tone="mint">{exercise.area}</Tag>
          <h3>Build this</h3>
          <p>{exercise.exercise}</p>
          <h3>Acceptance tests</h3>
          <p>{exercise.done}</p>
          <h3>Change the requirement</h3>
          <p>{exercise.failure}</p>
          <label className="field-label">
            Solution, complexity and test evidence
            <textarea
              rows={10}
              className="code-input"
              value={state.notes[`drill:${exercise.id}`] || ''}
              onChange={(event) =>
                setState((previous) => ({
                  ...previous,
                  notes: { ...previous.notes, [`drill:${exercise.id}`]: event.target.value },
                }))
              }
              placeholder="Paste your own solution or the local path and test results."
            />
          </label>
          <Resource id={exercise.resource} manifest={manifest} />
        </Dialog>
      )}
      {design && (
        <Dialog title={design.title} onClose={() => setDesign(null)} wide>
          <h3>Requirements and SLO</h3>
          <p>{design.requirement}</p>
          <h3>Capacity assumptions</h3>
          <p>{design.capacity}</p>
          <Architecture steps={design.flow} />
          <h3>Data model</h3>
          <p>{design.model}</p>
          <h3>Failure and recovery</h3>
          <p>{design.failure}</p>
          <h3>Security</h3>
          <p>{design.security}</p>
          <h3>Cost</h3>
          <p>{design.cost}</p>
          <h3>Your 20-minute outline</h3>
          <ol>
            {design.outline.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
          <label className="field-label">
            Your design and unanswered follow-ups
            <textarea
              rows={6}
              value={state.notes[design.id] || ''}
              onChange={(event) =>
                setState((previous) => ({
                  ...previous,
                  notes: { ...previous.notes, [design.id]: event.target.value },
                }))
              }
            />
          </label>
        </Dialog>
      )}
    </>
  )
}

function Mock({ state, setState, date, manifest, brief }) {
  const [length, setLength] = useState(brief ? 45 : 20)
  const [reviewed, setReviewed] = useState(false)
  const [now, setNow] = useState(Date.now)
  const draft = state.mockDraft
  const scores = draft?.scores || [2, 2, 2, 2]
  const weakness = draft?.weakness || ''
  const updateRubric = (patch) => setState((previous) => ({ ...previous, mockDraft: { ...previous.mockDraft, ...patch } }))
  const timing = Boolean(draft && !draft.submitted)
  useEffect(() => {
    if (!timing) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [timing])
  const items =
    draft?.ids.map((id) => questions.find((question) => question.id === id)).filter(Boolean) || []
  const remaining = draft
    ? Math.max(0, draft.minutes * 60 - Math.floor((now - draft.startedAt) / 1000))
    : 0
  const answered = items.filter((item) => (draft.answers[item.id] || '').trim().split(/\s+/).length >= 5).length
  const complete = draft && items.length === draft.ids.length && answered === items.length
  function start() {
    const startedAt = Date.now()
    setNow(startedAt)
    const weak = questions.filter((question) =>
      ['Again', 'Hard'].includes(state.reviews[question.id]?.rating),
    )
    const candidates = [
      ...weak,
      ...questions.filter((question) => question.level >= 2 && !weak.includes(question)),
    ]
    const area = brief?.design ? 'System design' : brief?.skill === 'interview' ? 'Data engineering' : brief?.skill
    const focusIds = brief?.questionIds || questions.filter((q) => q.area.toLowerCase() === area?.toLowerCase()).map((q) => q.id)
    const selected = focusIds.slice(0, length === 20 ? 2 : 4)
    const areas = new Set()
    for (const question of candidates)
      if (!areas.has(question.area) && !selected.includes(question.id) && selected.length < (length === 20 ? 4 : 8)) {
        selected.push(question.id)
        areas.add(question.area)
      }
    setState((previous) => ({
      ...previous,
      mockDraft: {
        ids: selected,
        answers: {},
        startedAt,
        minutes: length,
        date,
        submitted: false,
      },
    }))
  }
  function finish() {
    setReviewed(false)
    setState((previous) => ({
      ...previous,
      os: setEvent(previous.os, `mk:${date}`, date, true),
      mocks: [
        ...previous.mocks,
        {
          date,
          scores,
          average: scores.reduce((sum, value) => sum + value, 0) / 4,
          weakness,
          startedAt: draft.startedAt,
          ids: draft.ids,
          answers: draft.answers,
          minutes: Math.min(draft.minutes, Math.max(0, (Date.now() - draft.startedAt) / 60000)),
          at: new Date().toISOString(),
        },
      ],
      history: [...previous.history, { type: 'mock', date, scores, weakness }],
      mockDraft: null,
    }))
  }
  return (
    <section>
      {!draft ? (
        <>
          <div className="mock-intro">
            <Timer size={30} />
            <h2>{brief ? `Timed self-mock: ${brief.title}` : 'A deliberate rehearsal'}</h2>
            {brief && <p>Optional focus exercise: {brief.focus} The timer below is for a written, self-assessed rehearsal, not a graded coding round.</p>}
            <p>
              Answer across technologies without notes, then score against the model answers and
              rubric. A peer can use the same rubric.
            </p>
            <div className="segments">
              {[20, 45].map((value) => (
                <button
                  key={value}
                  className={length === value ? 'selected' : ''}
                  onClick={() => setLength(value)}
                >
                  {value} min · {value === 20 ? 4 : 8} questions
                </button>
              ))}
            </div>
            <button className="primary" disabled={Boolean(state.active)} onClick={start}>
              <Play size={17} />
              Start timed mock
            </button>
            {state.active && <p>Finish the open focus session first.</p>}
          </div>
          <SectionTitle title="Past rehearsals" />
          {state.mocks.length ? (
            state.mocks
              .slice()
              .reverse()
              .map((mock, index) => (
                <div className="mock-result" key={`${mock.at}-${index}`}>
                  <strong>{mock.date}</strong>
                  <Tag tone="blue">{mock.average.toFixed(1)} / 4 · self-assessed</Tag>
                  <p>{mock.weakness || 'No follow-up note saved.'}</p>
                  {mock.ids && <details>
                    <summary>How to practise next</summary>
                    <p>Based on your own rubric, not an automated judgement:</p>
                    <ul>
                      {mockRubric.map(([label], i) => <li key={label}>
                        <b>{label} · {mock.scores[i]}/4.</b> {mock.scores[i] >= 3 ? 'Keep this strength under a changed constraint.' :
                          ['Test an empty input, duplicate and late update.', 'Compare two designs and state what rules one out.', 'Restate the requirement first, then explain one decision in plain language.', 'Walk through a partial failure, replay and reconciliation.'][i]}
                      </li>)}
                    </ul>
                    <p>Try the least certain answer again tomorrow without notes. Check which assumptions changed.</p>
                  </details>}
                </div>
              ))
          ) : (
            <Empty title="Your first baseline is still ahead">
              Start a short mock to find the next weak area, not to chase a perfect score.
            </Empty>
          )}
        </>
      ) : (
        <>
          <div className="mock-clock">
            <Tag tone="blue">
              {draft.submitted ? 'Self-assessment' : remaining ? 'No peeking' : 'Time reached'}
            </Tag>
            <span className="mono">
              {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
            </span>
          </div>
          {items.map((item, index) => (
            <section className="mock-question" key={item.id}>
              <p className="eyebrow">
                QUESTION {index + 1} · {item.area} · L{item.level}
              </p>
              <h3>{item.prompt}</h3>
              <label className="field-label">
                Your answer
                <textarea
                  rows={5}
                  value={draft.answers[item.id] || ''}
                  readOnly={draft.submitted || remaining === 0}
                  onChange={(event) =>
                    setState((previous) => ({
                      ...previous,
                      mockDraft: {
                        ...previous.mockDraft,
                        answers: { ...previous.mockDraft.answers, [item.id]: event.target.value },
                      },
                    }))
                  }
                />
              </label>
              {draft.submitted && <Answer card={item} manifest={manifest} />}
            </section>
          ))}
          {!draft.submitted ? (
            <>
              <p className="hint" role="status">{answered} of {draft.ids.length} answered. Write at least five words per answer before comparing.</p>
              <button
                className="primary"
                disabled={!complete}
                onClick={() =>
                  setState((previous) => ({
                    ...previous,
                    mockDraft: { ...previous.mockDraft, submitted: true },
                  }))
                }
              >
                <Check size={17} />
                Finish attempt & reveal
              </button>
            </>
          ) : (
            <section>
              <h3>Score the evidence, 0 to 4</h3>
              {mockRubric.map(([label, description], index) => (
                <label className="rubric" key={label}>
                  <strong>
                    {label}
                    <span>{scores[index]}/4</span>
                  </strong>
                  <input
                    type="range"
                    min="0"
                    max="4"
                    step="1"
                    value={scores[index]}
                    onChange={(event) => updateRubric({ scores: scores.map((value, i) => i === index ? Number(event.target.value) : value) })}
                  />
                  <small>{description}</small>
                </label>
              ))}
              <label className="field-label">
                One weak area to revisit
                <textarea
                  rows={3}
                  value={weakness}
                  onChange={(event) => updateRubric({ weakness: event.target.value })}
                />
              </label>
              <label className="checkbox-label">
                <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} />
                I compared my answers with the examples and checked all four scores.
              </label>
              <button className="primary" disabled={!complete || !reviewed} onClick={finish}>
                <Check size={17} />
                Save mock result
              </button>
            </section>
          )}
          {(!remaining || draft.submitted) && !complete && (
            <p className="hint" role="alert">This incomplete attempt cannot be scored. Export your answers in a backup before discarding it.</p>
          )}
          <button className="text-button" onClick={() => {
            if (!window.confirm('Discard this mock and its answers without scoring?')) return
            setReviewed(false)
            setState((previous) => ({ ...previous, mockDraft: null }))
          }}>Discard unfinished mock</button>
          <p className="quiet-note">
            Answers are saved on this device. Leaving this view does not pause the mock clock.
          </p>
        </>
      )}
    </section>
  )
}
