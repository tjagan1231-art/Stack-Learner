import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Download, GitBranch, Lock } from 'lucide-react'
import { Architecture } from '../UI.jsx'
import { projectMeta, projectTasks } from '../data/os/projectTasks.mjs'
import { planFor, indexEvents, projectProgress, band } from './engine.mjs'
import { actionsFor } from './actions.mjs'
import { Meter, TaskBody } from './ui.jsx'

const fmt = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export default function Build({ state, setState, date, sub }) {
  const os = state.os
  const [openTask, setOpenTask] = useState(sub)
  useEffect(() => {
    if (sub) document.getElementById(`project-${sub}`)?.focus()
  }, [sub])
  const ix = useMemo(() => indexEvents(os), [os])
  const resume = projectTasks.find((task) => ix.has(`t:${task.id}`)
    ? !os.proofs[task.id]?.trim()
    : os.proofs[task.id]?.trim() || task.checklist.some((_, i) => ix.has(`c:${task.id}:${i}`)))
  const planned = useMemo(() => {
    const map = {}
    for (const day of planFor(state, date, { horizon: 42 }).days)
      for (const block of day.blocks)
        if (block.kind === 'project')
          for (const chunk of block.chunks) {
            map[chunk.taskId] ??= { start: day.date }
            if (!chunk.partial) map[chunk.taskId].end = day.date
          }
    return map
  }, [state, date])
  const actions = actionsFor(setState, date)
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{Object.keys(projectMeta).length} PORTFOLIO PROJECTS · {projectTasks.length} TASKS</p>
          <h1>
            Build<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Pick a brief, run the small dataset first, then prove your pipeline handles change. Checkmarks track work, not independent verification.</p>
        </div>
      </div>
      <div className="button-row portfolio-links">
        {resume && !openTask && (
          <button className="primary" onClick={() => {
            setOpenTask(resume.id)
            document.getElementById(`project-${resume.id}`)?.focus()
          }}>{ix.has(`t:${resume.id}`) ? 'Add proof' : 'Resume'}: {resume.title}</button>
        )}
        {Object.entries(projectMeta).map(([id, meta]) => (
          <button key={id} className="secondary" onClick={() => document.getElementById(`project-${id}`)?.focus()}>{meta.code} · {meta.name}</button>
        ))}
      </div>
      <div className="callout">
        <b>Start locally.</b> Cloud trials can incur charges. Check pricing, set alerts and shut resources down after use. Keep credentials and private data out of proof.
      </div>
      {Object.entries(projectMeta).map(([id, meta]) => {
        const progress = projectProgress(os, id)
        const tasks = projectTasks.filter((task) => task.project === id)
        const last = tasks.at(-1)
        return (
          <section key={id} className="project-panel">
            <header>
              <p className="eyebrow">
                {meta.code} · {meta.stack}
              </p>
              <h2 tabIndex={-1} id={`project-${id}`}>{meta.name}</h2>
              <p>{meta.outcome}</p>
              <div className="micro-row">
                <span>
                  {progress.done}/{progress.tasks} tasks · {progress.doneHours}/{progress.hours} h · {progress.proofs} {progress.proofs === 1 ? 'proof' : 'proofs'}
                </span>
                <span>{progress.proofs === progress.tasks ? 'All evidence attached' : progress.done === progress.tasks ? 'Add missing proof' : planned[last.id]?.end ? `Forecast ${fmt(planned[last.id].end)}` : 'Queued'}</span>
              </div>
              <Meter value={progress.percent} band={band(progress.percent)} label={`${meta.name} progress`} />
              <p className="micro">
                <GitBranch size={13} aria-hidden="true" /> Repo name: <code>{meta.repo}</code>
              </p>
            </header>
            <details className="details-block project-brief">
              <summary>Local setup, sample data and acceptance tests</summary>
              <Architecture steps={meta.stages} />
              <p>{meta.local}</p>
              <p className="hint">For cloud-specific steps you can substitute the local equivalent. Record what you actually ran and the differences you did not verify.</p>
              <pre className="code-block">{meta.sample}</pre>
              <a className="button secondary" download={`${meta.repo}.csv`} href={`data:text/csv;charset=utf-8,${encodeURIComponent(meta.sample)}`}><Download size={16} /> Download synthetic CSV</a>
              <h3>Acceptance test</h3>
              <p>{meta.acceptance}</p>
              <h3>Defend your architecture</h3>
              <p>{meta.defend}</p>
            </details>
            <ol className="item-list">
              {tasks.map((task) => {
                const done = ix.has(`t:${task.id}`)
                const blockedBy = task.depends.filter((dep) => !ix.has(`t:${dep}`))
                const learnFirst = task.after.filter((unit) => !ix.has(`u:${unit}:learn`))
                const steps = task.checklist.filter((_, i) => ix.has(`c:${task.id}:${i}`)).length
                const isOpen = openTask === task.id
                const when = planned[task.id]
                return (
                  <li key={task.id} className={`item ${done ? 'is-done' : ''}`}>
                    <button id={`project-${task.id}`} className="item-head" aria-expanded={isOpen} onClick={() => setOpenTask(isOpen ? null : task.id)}>
                      <span className={`dot dot-${done ? 'green' : steps ? 'yellow' : 'none'}`} aria-hidden="true" />
                      <span className="item-title">
                        <strong>{task.title}</strong>
                        <small>
                          {task.hours} h · {steps}/{task.checklist.length} steps · {done ? 'Done' : when ? `Planned ${fmt(when.start)}` : 'Queued'}
                        </small>
                      </span>
                      {!done && (blockedBy.length > 0 || learnFirst.length > 0) && <Lock size={15} aria-label="Has prerequisites" />}
                      <ChevronDown size={16} className="chev" aria-hidden="true" />
                    </button>
                    {isOpen && (
                      <div className="block-body">
                        <TaskBody task={task} ix={ix} actions={actions} proofs={os.proofs} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
    </>
  )
}
