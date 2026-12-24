import { useState } from 'react'
import { AlertTriangle, ArrowRight, ArrowUpRight, CheckCircle2, ChevronDown, CircleDot, Clock3, PlayCircle } from 'lucide-react'
import { unitById } from '../data/os/units.mjs'
import { dsaDays, problemList } from '../data/os/dsa.mjs'
import { sqlDays } from '../data/os/sql.mjs'
import { taskById, projectMeta } from '../data/os/projectTasks.mjs'
import { practiceLinks } from '../data/os/practiceLinks.mjs'
import { resources, watchFor } from '../data/os/resources.mjs'
import { MOCKS, problemIndex, recallTarget } from './engine.mjs'
import { describe, tierLabel } from './describe.mjs'
import { labProblemById, independentPass } from '../lab/mastery.mjs'

const dsaById = Object.fromEntries(dsaDays.map((day) => [day.id, day]))
const sqlById = Object.fromEntries(sqlDays.map((day) => [day.id, day]))

export function BandBadge({ band }) {
  const Icon = band.id === 'green' ? CheckCircle2 : band.id === 'yellow' ? CircleDot : AlertTriangle
  return (
    <span className={`band band-${band.id}`}>
      <Icon size={13} aria-hidden="true" />
      {band.label}
    </span>
  )
}

export function Meter({ value, band, label }) {
  return (
    <div className={`meter meter-${band?.id || 'neutral'}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

export function Ext({ item, label }) {
  if (!item?.url) return null
  return (
    <a className="ext" href={item.url} target="_blank" rel="noreferrer">
      {item.kind === 'YouTube' ? <PlayCircle size={15} aria-hidden="true" /> : <ArrowUpRight size={15} aria-hidden="true" />}
      <span>
        {label && <b>{label}: </b>}
        {item.title}
        {item.unverified && <small> (link not fetched)</small>}
      </span>
    </a>
  )
}

export function Check({ checked, onChange, children, sub, href, tag, disabled = false }) {
  return (
    <div className={`check-row ${checked ? 'is-checked' : ''}`}>
      <label>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
        <span>
          {children}
          {sub && <small>{sub}</small>}
        </span>
      </label>
      {tag && <span className={`level level-${tag.toLowerCase()}`}>{tag}</span>}
      {href && (
        <a className="open-link" href={href} target="_blank" rel="noreferrer" aria-label={`Open problem: ${Array.isArray(children) ? children.join('') : children}`}>
          <ArrowUpRight size={16} />
        </a>
      )}
    </div>
  )
}

function Field({ label, children }) {
  if (!children) return null
  return (
    <div className="field">
      <span>{label}</span>
      <div>{children}</div>
    </div>
  )
}

export function TierTag({ tier }) {
  return <span className={`tier tier-${tier}`}>{tierLabel[tier]}</span>
}

// Full interactive card for one plan block. `ix` is the event index; `date` is the day evidence is recorded on.
export function BlockCard({ block, ix, date, actions, navigate, defaultOpen = false, done, proofs, lab }) {
  const [open, setOpen] = useState(defaultOpen)
  const info = describe(block, ix.has)
  const on = (key) => ix.on(key, date)
  const attempted = lab && block.kind === 'lab' && !done && on(`la:${block.problemId}`)
  const assisted = attempted && lab.attempts.some((item) => item.id === block.problemId && item.d === date && item.status === 'pass' && !independentPass(item))
  return (
    <article className={`block-card kind-${block.kind} ${done ? 'is-done' : ''}`}>
      <button type="button" className="block-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="block-state" aria-hidden="true">{done ? <CheckCircle2 size={20} /> : <CircleDot size={20} />}</span>
        <span className="block-title">
          <small>
            {info.label} <Clock3 size={11} aria-hidden="true" /> {info.minutes} min
            {info.tier && info.tier !== 'must' && <> · {tierLabel[info.tier]}</>}
            {block.extra && <> · Unplanned</>}
            {attempted && <span className={`state-badge ${assisted ? 'tone-yellow' : ''}`}>{assisted ? 'Passed with help' : 'Attempted'}</span>}
          </small>
          <strong>{info.title}</strong>
        </span>
        <ChevronDown size={18} className="chev" aria-hidden="true" />
        <span className="sr-only">{done ? 'Done' : 'Not done'}</span>
      </button>
      {open && <div className="block-body">{body(block, ix, on, actions, navigate, date, proofs)}</div>}
    </article>
  )
}

function body(block, ix, on, actions, navigate, date, proofs) {
  switch (block.kind) {
    case 'lab': {
      const problem = labProblemById[block.problemId]
      return (
        <>
          <p>{problem.prompt}</p>
          <p className="hint">
            {problem.difficulty} · {problem.minutes} min target · graded on {problem.skill === 'sql' ? 'PostgreSQL' : 'Python 3'} against hidden tests.{' '}
            {block.review ? 'Re-solve from a blank editor and pass without help to mark this step done.' : 'This step is marked done as soon as you pass all tests without help. Running on the sample does not count.'}
          </p>
          <button className="primary" onClick={() => navigate('practice', problem.id)}>
            Open in Practice
          </button>
        </>
      )
    }
    case 'learn':
      return <UnitBody unit={unitById[block.unitId]} ix={ix} actions={actions} navigate={navigate} />
    case 'sprint':
    case 'revise':
      return block.unitIds.length ? (
        <>
          {block.kind === 'revise' && navigate && (
            <button className="primary" onClick={() => navigate('revise')}>
              Start revision: recall, check, rate <ArrowRight size={16} />
            </button>
          )}
          {block.unitIds.map((id) => (
            <Check key={id} checked={on(`rv:${id}`)} onChange={() => actions.toggle(`rv:${id}`)} sub={unitById[id].subtopic}>
              {unitById[id].check}
            </Check>
          ))}
          <p className="hint">Answer out loud or on paper first. The revision session asks how well you recalled it, which sets the next gap; a plain tick counts as recalled well.</p>
        </>
      ) : (
        <>
          <Check checked={on('rv:cards')} onChange={() => actions.toggle('rv:cards')}>Rate {recallTarget(block)} recall cards</Check>
          <button className="secondary" onClick={() => navigate('interview', 'recall')}>Open recall cards</button>
        </>
      )
    case 'dsa':
      return <DsaBody day={dsaById[block.dsaId]} ix={ix} actions={actions} navigate={navigate} />
    case 'sql':
      return <SqlBody day={sqlById[block.sqlId]} ix={ix} actions={actions} navigate={navigate} />
    case 'dsa-resolve':
    case 'sql-resolve':
      return block.problemIds.length ? (
        <>
          {block.problemIds.map((id) => {
            const problem = problemIndex[id]
            return (
              <Check key={id} checked={on(`r:${id}`)} onChange={() => actions.toggle(`r:${id}`)} href={problem.url} tag={problem.level}>
                {problem.num ? `${problem.num}. ` : ''}
                {problem.title}
              </Check>
            )
          })}
          <p className="hint">Blank editor, timer on, no hints. Tick only if it passed all tests.</p>
        </>
      ) : (
        <p className="hint">Nothing due yet: problems become due three days after you first solve them.</p>
      )
    case 'project':
      return block.chunks.length ? (
        block.chunks.map((chunk) => <TaskBody key={chunk.taskId} task={taskById[chunk.taskId]} minutes={chunk.minutes} partial={chunk.partial} ix={ix} actions={actions} proofs={proofs} />)
      ) : (
        <>
          <p>{describe(block).problem.title}</p>
          <Check checked={ix.has(`pb:${date}`)} onChange={() => actions.toggle(`pb:${date}`)}>Buffer session done</Check>
        </>
      )
    case 'drill':
      return (
        <>
          <Check checked={ix.has(`dr:${date}`)} onChange={() => actions.toggle(`dr:${date}`)}>{recallTarget(block)} cards answered out loud</Check>
          <button className="secondary" onClick={() => navigate('interview', 'recall')}>Open recall cards</button>
        </>
      )
    case 'mock': {
      const mock = MOCKS.find((item) => item.id === block.mockId)
      return (
        <>
          <p>{mock.focus}</p>
          <p className="hint">Save a scored mock or panel to complete this step. A checklist alone does not count.</p>
          <button className="secondary" onClick={() => navigate('interview', `mock:${mock.id}`)}>Open mock and rubric</button>
        </>
      )
    }
    default:
      return null
  }
}

export function UnitBody({ unit, ix, actions, navigate }) {
  return (
    <>
      {navigate && (
        <button className="primary lesson-open" onClick={() => navigate('learn', unit.id)}>
          Open step-by-step lesson <ArrowRight size={16} />
        </button>
      )}
      <Field label="Learn">{unit.learn}</Field>
      <Field label="Read">
        {unit.read.map((id) => (
          <Ext key={id} item={resources[id]} />
        ))}
      </Field>
      <Field label="Watch">
        <Ext item={watchFor(unit.skill, unit.watch)} />
      </Field>
      <Field label="Code">{unit.code}</Field>
      <Field label="Mini project">{unit.lab}</Field>
      {unit.extras.map(([label, text]) => (
        <Field key={label} label={label}>
          {text}
        </Field>
      ))}
      <Field label="Interview">
        <ul>
          {unit.interview.map((question) => (
            <li key={question}>{question}</li>
          ))}
        </ul>
      </Field>
      <Field label="Outcome">{unit.outcome}</Field>
      <div className="checks">
        <Check checked={ix.has(`u:${unit.id}:learn`)} onChange={(on) => actions.unit(unit.id, 'learn', on)} sub="+10 XP">
          Read and watched
        </Check>
        <Check checked={ix.has(`u:${unit.id}:practice`)} onChange={(on) => actions.unit(unit.id, 'practice', on)} sub="+20 XP">
          Code and mini project done
        </Check>
        <Check checked={ix.has(`u:${unit.id}:check`)} onChange={(on) => actions.unit(unit.id, 'check', on)} sub={`Mastered when: ${unit.check} (+30 XP)`}>
          Mastery check passed
        </Check>
      </div>
    </>
  )
}

function RelatedPractice({ day, ix, navigate }) {
  const problem = labProblemById[practiceLinks[day.id]]
  if (!problem || !navigate) return null
  return (
    <div className="callout">
      <b>Related {problem.skill === 'sql' ? 'SQL' : 'Python'} lab · {problem.minutes} min</b>
      <p>{problem.context}</p>
      <button className="secondary" onClick={() => navigate('practice', problem.id)}>
        {ix.has(`lp:${problem.id}`) ? 'Re-solve' : 'Try'}: {problem.title} <ArrowRight size={16} />
      </button>
      <p className="hint">Graded separately from the external practice below.</p>
    </div>
  )
}

export function DsaBody({ day, ix, actions, navigate }) {
  return (
    <>
      <RelatedPractice day={day} ix={ix} navigate={navigate} />
      <Field label="Watch">
        {day.watch && (
          <Check checked={ix.has(`w:${day.id}`)} onChange={() => actions.toggle(`w:${day.id}`)}>
            <Ext item={day.watch} />
          </Check>
        )}
      </Field>
      <div className="checks">
        {problemList(day).map((problem) => (
          <Check key={problem.id} checked={ix.has(`p:${problem.id}`)} onChange={() => actions.toggle(`p:${problem.id}`)} href={problem.url} tag={problem.level} sub={problem.optional ? 'Optional' : problem.pattern}>
            {problem.num}. {problem.title}
          </Check>
        ))}
      </div>
      <Field label="Outcome">{day.outcome}</Field>
      <Field label="Interview importance">
        {day.importance}: {day.why}
      </Field>
    </>
  )
}

export function SqlBody({ day, ix, actions, navigate }) {
  return (
    <>
      <RelatedPractice day={day} ix={ix} navigate={navigate} />
      <Field label="Read">
        <Ext item={resources[day.read]} />
      </Field>
      <div className="checks">
        {day.problems.map((problem) => (
          <Check key={problem.id} checked={ix.has(`p:${problem.id}`)} onChange={() => actions.toggle(`p:${problem.id}`)} href={problem.url} tag={problem.level} sub={problem.note || problem.site}>
            {problem.title}
          </Check>
        ))}
        {day.custom && (
          <Check checked={ix.has(`s:${day.id}`)} onChange={() => actions.toggle(`s:${day.id}`)} sub="Hands-on exercise">
            {day.custom}
          </Check>
        )}
      </div>
      <Field label="Interview">
        <ul>
          {day.interview.map((question) => (
            <li key={question}>{question}</li>
          ))}
        </ul>
      </Field>
      <Field label="Real problem">{day.industry}</Field>
      <Field label="Outcome">{day.outcome}</Field>
    </>
  )
}

export function TaskBody({ task, minutes, partial, ix, actions, proofs = null }) {
  const meta = projectMeta[task.project]
  const tasks = task.depends.filter((id) => !ix.has(`t:${id}`))
  const lessons = task.after.filter((id) => !ix.has(`u:${id}:learn`))
  const blocked = tasks.length > 0 || lessons.length > 0
  return (
    <div className="task-body">
      {tasks.length > 0 && <p className="hint">Finish first: {tasks.map((id) => taskById[id].title).join(', ')}</p>}
      {lessons.length > 0 && <p className="hint">Learn first: {lessons.map((id) => unitById[id].subtopic).join(', ')}</p>}
      <p className="task-meta">
        {meta.code} · {task.hours} h total{minutes ? ` · ${minutes} min today${partial ? ' (continues next session)' : ''}` : ''}
      </p>
      <Field label="Deliverable">{task.deliverable}</Field>
      <div className="checks">
        {task.checklist.map((item, i) => (
          <Check key={item} checked={ix.has(`c:${task.id}:${i}`)} disabled={blocked && !ix.has(`c:${task.id}:${i}`)} onChange={() => actions.toggle(`c:${task.id}:${i}`)}>
            {item}
          </Check>
        ))}
        <Check checked={ix.has(`t:${task.id}`)} disabled={blocked && !ix.has(`t:${task.id}`)} onChange={() => actions.toggle(`t:${task.id}`)} sub="+50 XP, +25 with proof">
          Task done
        </Check>
      </div>
      <Field label="Expected commits">
        <ul className="commits">
          {task.commits.map((commit) => (
            <li key={commit}>
              <code>{commit}</code>
            </li>
          ))}
        </ul>
      </Field>
      {proofs && (
        <label className="proof">
          <span>Proof of completion: {task.proof}</span>
          <textarea rows={2} maxLength={2000} value={proofs[task.id] || ''} placeholder="Paste a commit or screenshot link, or a short note" onChange={(event) => actions.proof(task.id, event.target.value)} />
        </label>
      )}
    </div>
  )
}
