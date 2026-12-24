// Squad sharing: pure functions that turn local progress into shareable updates and summary stats.
import { unitById } from '../data/os/units.mjs'
import { taskById, projectMeta } from '../data/os/projectTasks.mjs'
import { problemIndex, today, streak, xpTotal, level, indexEvents, minutesOn } from './engine.mjs'
import { labProblemById } from '../lab/mastery.mjs'

export const STREAK_MARKS = [3, 7, 14, 21, 30, 45, 60, 75, 90]
// More new events than this in one change means an import or restore, not live study.
const BULK = 8
const PART_RANK = { learn: 1, practice: 2, check: 3 }
const PART_VERB = { learn: 'studied', practice: 'practised', check: 'passed the mastery check for' }

function describeKey(key) {
  const [kind, id, part] = key.split(':')
  if (kind === 'u') {
    const unit = unitById[id]
    return unit && PART_VERB[part] && { ref: key, kind: 'unit', title: `${PART_VERB[part]} ${unit.topic}: ${unit.subtopic}` }
  }
  if (kind === 'p') {
    const problem = problemIndex[id]
    if (!problem) return null
    const name = `${problem.num ? `${problem.num}. ` : ''}${problem.title}`
    return { ref: key, kind: 'problem', title: `solved ${problem.skill === 'sql' ? 'SQL' : 'DSA'} ${name}${problem.level ? ` (${problem.level})` : ''}` }
  }
  if (kind === 't') {
    const task = taskById[id]
    return task && { ref: key, kind: 'task', title: `completed project task ${projectMeta[task.project].code}: ${task.title}` }
  }
  if (kind === 'lp') {
    const problem = labProblemById[id]
    return problem && { ref: key, kind: 'problem', title: `solved ${problem.skill === 'sql' ? 'SQL Lab' : 'Python Lab'}: ${problem.title} (${problem.difficulty}, graded)` }
  }
  return null
}

// Updates worth telling the squad about when local state changes from `prev` to `next` on `date`.
export function squadNews(prev, next, date) {
  if (!prev?.os || !next?.os || prev.os === next.os) return []
  const seen = new Set(prev.os.events.map((event) => `${event.k}@${event.d}`))
  const added = next.os.events.filter((event) => event.d === date && !seen.has(`${event.k}@${event.d}`))
  if (added.length === 0 || added.length > BULK) return []
  // Ticking "practice" also ticks "learn"; announce only the strongest part per unit.
  const best = new Map()
  const news = []
  for (const { k } of added) {
    const item = describeKey(k)
    if (!item) continue
    if (item.kind === 'unit') {
      const [, id, part] = k.split(':')
      const current = best.get(id)
      if (!current || PART_RANK[part] > PART_RANK[current.ref.split(':')[2]]) best.set(id, item)
    } else news.push(item)
  }
  news.unshift(...best.values())
  const was = today(prev, date)
  const now = today(next, date)
  const allDone = (day) => {
    const planned = day.blocks.filter((block) => !block.extra)
    return planned.length > 0 && planned.every((block) => block.done)
  }
  if (!allDone(was) && allDone(now)) news.push({ ref: `plan:${date}`, kind: 'plan', title: "finished today's full plan" })
  const before = streak(prev.os, date).current
  const after = streak(next.os, date).current
  if (after > before && STREAK_MARKS.includes(after)) news.push({ ref: `streak:${after}:${date}`, kind: 'streak', title: `hit a ${after}-day streak` })
  return news
}

// The numbers a sharing member publishes to the squad board. No notes or proofs leave the device.
export function squadStats(state, date) {
  const now = today(state, date)
  const planned = now.blocks.filter((block) => !block.extra)
  const st = streak(state.os, date)
  const xp = xpTotal(state.os)
  return {
    date,
    done: planned.filter((block) => block.done).length,
    total: planned.length,
    minutes: minutesOn(indexEvents(state.os), date),
    streak: st.current,
    best: st.best,
    xp,
    level: level(xp).value,
    ready: now.readiness.overall,
  }
}
