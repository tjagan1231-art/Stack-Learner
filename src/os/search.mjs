// Universal search over the curriculum and your notes. Plain token matching: every word must appear;
// title matches rank first. Built once per session (about a thousand short entries), so no library is needed.
import { units, unitById } from '../data/os/units.mjs'
import { concepts } from '../data/lab/concepts.mjs'
import { labProblems } from '../lab/mastery.mjs'
import { projectTasks, projectMeta } from '../data/os/projectTasks.mjs'
import { incidents } from '../data/incidents.mjs'
import { cases } from '../data/cases.mjs'
import { questions } from '../data/questions.mjs'
import { QUESTIONS } from '../data/simulator.mjs'
import { skillName } from './describe.mjs'

export const SEARCH_TYPES = [
  ['lesson', 'Lessons'],
  ['problem', 'Coding problems'],
  ['concept', 'Concepts'],
  ['project', 'Projects'],
  ['incident', 'Incidents'],
  ['case', 'Cases'],
  ['question', 'Interview questions'],
  ['note', 'Your notes'],
]

const clean = (text) => String(text || '').toLowerCase()

export function buildIndex(notes = {}) {
  const entries = [
    ...units.map((unit) => ({
      type: 'lesson',
      id: unit.id,
      title: unit.subtopic,
      subtitle: `${skillName(unit.skill)} · ${unit.topic}`,
      text: [unit.learn, unit.code, unit.outcome, ...unit.interview].join(' '),
      route: ['learn', unit.id],
    })),
    ...labProblems.map((problem) => ({
      type: 'problem',
      id: problem.id,
      title: problem.title,
      subtitle: `${problem.skill === 'sql' ? 'SQL' : 'Python'} Lab · ${problem.difficulty}`,
      text: [problem.context, problem.prompt, problem.domain].join(' '),
      route: ['practice', problem.id],
    })),
    ...concepts.map((concept) => {
      const first = labProblems.find((problem) => problem.concepts.includes(concept.id))
      return { type: 'concept', id: concept.id, title: concept.name, subtitle: `${concept.skill === 'sql' ? 'SQL' : 'Python'} concept`, text: concept.id.replace(/-/g, ' '), route: first ? ['practice', first.id] : ['practice', concept.skill] }
    }),
    ...projectTasks.map((task) => ({
      type: 'project',
      id: task.id,
      title: task.title,
      subtitle: `${projectMeta[task.project].code} ${projectMeta[task.project].name}`,
      text: [task.deliverable, task.proof, ...task.checklist].join(' '),
      route: ['build', task.id],
    })),
    ...incidents.map((incident) => ({
      type: 'incident',
      id: incident.id,
      title: incident.title,
      subtitle: `Incident lab · ${incident.stack.join(', ')}`,
      text: [incident.page, incident.architecture].join(' '),
      route: ['interview', `incidents:${incident.id}`],
    })),
    ...cases.map((item) => ({
      type: 'case',
      id: item.id,
      title: item.title,
      subtitle: `${item.kind === 'design' ? 'System design' : 'Data modeling'} · ${item.topic}`,
      text: [item.prompt, ...item.constraints, notes[`case:${item.id}`] || ''].join(' '),
      route: ['interview', `cases:${item.id}`],
    })),
    ...questions.map((question) => ({ type: 'question', id: question.id, title: question.prompt, subtitle: `Recall card · ${question.area}`, text: question.spoken, route: ['interview', `recall:${question.id}`] })),
    ...QUESTIONS.map((question) => ({ type: 'question', id: question.id, title: question.prompt, subtitle: 'Mock panel question', text: (question.followUps || []).join(' '), route: ['interview', `simulator:${question.id}`] })),
    ...Object.entries(notes)
      .filter(([key, text]) => key.startsWith('lesson:') && unitById[key.slice(7)] && text.trim())
      .map(([key, text]) => ({ type: 'note', id: key, title: `Note: ${unitById[key.slice(7)].subtopic}`, subtitle: 'Your note', text, route: ['learn', key.slice(7)] })),
  ]
  return entries.map((entry) => ({ ...entry, haystackTitle: clean(entry.title), haystack: clean(`${entry.title} ${entry.subtitle} ${entry.text}`) }))
}

export function search(index, query, type = null, limit = 30) {
  const words = clean(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return index
    .filter((entry) => (!type || entry.type === type) && words.every((word) => entry.haystack.includes(word)))
    .map((entry) => ({ entry, score: words.reduce((sum, word) => sum + (entry.haystackTitle.includes(word) ? 3 : 1), 0) + (entry.haystackTitle.startsWith(words[0]) ? 2 : 0) }))
    .sort((a, b) => b.score - a.score || a.entry.title.length - b.entry.title.length)
    .slice(0, limit)
    .map(({ entry }) => entry)
}
