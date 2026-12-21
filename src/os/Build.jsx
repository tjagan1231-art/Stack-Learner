import { useMemo, useState } from 'react'
import { ChevronDown, GitBranch, Lock } from 'lucide-react'
import { projectMeta, projectTasks, taskById } from '../data/os/projectTasks.mjs'
import { unitById } from '../data/os/units.mjs'
import { planFor, indexEvents, projectProgress, band } from './engine.mjs'
import { actionsFor } from './actions.mjs'
import { Meter, TaskBody } from './ui.jsx'

const fmt = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export default function Build({ state, setState, date }) {
  const os = state.os
  const [openTask, setOpenTask] = useState(null)
  const ix = useMemo(() => indexEvents(os), [os])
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
          <p className="eyebrow">2 PORTFOLIO PROJECTS · {projectTasks.length} TASKS</p>
          <h1>
            Build<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Project sessions are planned on days with 3 hours or more. Each task has a deliverable, a proof and expected commits.</p>
        </div>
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
              <h2>{meta.name}</h2>
              <p>{meta.outcome}</p>
              <div className="micro-row">
                <span>
                  {progress.done}/{progress.tasks} tasks · {progress.doneHours}/{progress.hours} h · {progress.proofs} proofs
                </span>
                <span>{ix.has(`t:${last.id}`) ? 'Shipped' : planned[last.id]?.end ? `Ships ${fmt(planned[last.id].end)}` : 'Queued'}</span>
              </div>
              <Meter value={progress.percent} band={band(progress.percent)} label={`${meta.name} progress`} />
              <p className="micro">
                <GitBranch size={13} aria-hidden="true" /> Repo name: <code>{meta.repo}</code>
              </p>
            </header>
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
                    <button className="item-head" aria-expanded={isOpen} onClick={() => setOpenTask(isOpen ? null : task.id)}>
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
                        {blockedBy.length > 0 && <p className="hint">Finish first: {blockedBy.map((dep) => taskById[dep].title).join(', ')}</p>}
                        {learnFirst.length > 0 && <p className="hint">Learn first: {learnFirst.map((unit) => unitById[unit].subtopic).join(', ')}</p>}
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
