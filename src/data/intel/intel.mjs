// Interview intelligence: every question carries an evidence class, sources and a freshness label.
// Rules (enforced by validateIntel and tests): a question is only attributed to a company when a source URL and a
// report date exist; AI-written practice is never presented as something a company asked.
import { sqlProblems } from '../lab/sqlProblems.mjs'
import { pyProblems } from '../lab/pyProblems.mjs'
import { QUESTIONS, ROUND_NAMES } from '../simulator.mjs'
import { reported } from './reported.mjs'

export const EVIDENCE = {
  verified: { label: 'Verified actual question', note: 'Supported by a credible, specific public report you can open.' },
  reported: { label: 'Candidate-reported', note: 'A candidate wrote that they were asked this. One source.' },
  pattern: { label: 'Repeated pattern', note: 'Reported by two or more independent candidates.' },
  'company-practice': { label: 'Company-inspired practice', note: "Built from a company's published role requirements; not a reported question." },
  industry: { label: 'Industry standard', note: 'Common across data engineering interviews; not attributed to a company.' },
  simulation: { label: 'AI-written practice', note: "Written to test a skill. Never presented as a company's question." },
}
export const TOPICS = {
  sql: 'SQL', python: 'Python', dsa: 'DSA', spark: 'PySpark and Spark', databricks: 'Databricks', snowflake: 'Snowflake', 'data-modelling': 'Data modelling', etl: 'ETL / ELT',
  'cloud-aws': 'AWS and cloud', 'cloud-azure': 'Azure', 'cloud-gcp': 'GCP', airflow: 'Airflow and orchestration', 'kafka-streaming': 'Kafka and streaming', warehousing: 'Data warehousing',
  'system-design': 'System design', troubleshooting: 'Production troubleshooting', behavioural: 'Behavioural', project: 'Project discussion', other: 'Other',
}
const ROUND_TOPIC = { intro: 'project', project: 'project', sql: 'sql', 'sql-coding': 'sql', python: 'python', 'python-coding': 'python', spark: 'spark', pipeline: 'etl', troubleshooting: 'troubleshooting', design: 'system-design', behavioral: 'behavioural' }

const MONTH = 30.44
const ageMonths = (date, today) => (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${date.length === 7 ? `${date}-15` : date}T12:00:00Z`)) / 86_400_000 / MONTH

// Freshness labels from the spec: Recently reported, Repeatedly reported, Historical, Industry standard, AI simulation.
export function freshness(item, today) {
  if (item.evidence === 'simulation') return 'AI simulation'
  if (item.evidence === 'industry' || item.evidence === 'company-practice') return 'Industry standard'
  const dates = item.sources.map((source) => source.reportedDate).filter(Boolean).sort()
  if (new Set(item.sources.map((source) => source.url)).size >= 2) return 'Repeatedly reported'
  if (dates.length && ageMonths(dates.at(-1), today) <= 12) return 'Recently reported'
  return 'Historical'
}

const practiceItems = () => [
  ...sqlProblems.map((problem) => ({ id: problem.id, prompt: problem.title, detail: problem.prompt, topic: 'sql', difficulty: problem.difficulty, evidence: 'simulation', sources: [], companies: [], practice: problem.id })),
  ...pyProblems.map((problem) => ({ id: problem.id, prompt: problem.title, detail: problem.prompt, topic: 'python', difficulty: problem.difficulty, evidence: 'simulation', sources: [], companies: [], practice: problem.id })),
  ...QUESTIONS.filter((question) => !question.lab).map((question) => ({ id: question.id, prompt: question.prompt, detail: ROUND_NAMES[question.round], topic: ROUND_TOPIC[question.round], difficulty: 'Medium', evidence: 'simulation', sources: [], companies: [], panel: question.id })),
]

// Reports you add yourself become 'reported' items carrying your source.
export const fromUserReport = (entry) => ({
  id: entry.id,
  prompt: entry.prompt,
  detail: entry.round || '',
  topic: entry.topic,
  difficulty: 'Unknown',
  evidence: 'reported',
  addedByYou: true,
  companies: [entry.company],
  sources: [{ url: entry.url, title: entry.sourceTitle || 'Your source', reportedDate: entry.reportedDate, accessedOn: entry.accessedOn }],
})

export function intelFor(company, userReports = []) {
  const reports = [...reported, ...userReports.map(fromUserReport)].filter((item) => !company || item.companies.includes(company))
  return [...reports, ...practiceItems()]
}

export function validateIntel(items) {
  const url = (value) => typeof value === 'string' && /^https:\/\//.test(value)
  const day = (value) => typeof value === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(value)
  for (const item of items) {
    if (!EVIDENCE[item.evidence]) throw new Error(`${item.id}: unknown evidence class`)
    if (!TOPICS[item.topic]) throw new Error(`${item.id}: unknown topic ${item.topic}`)
    if (['verified', 'reported', 'pattern'].includes(item.evidence)) {
      if (!item.sources.length || !item.sources.every((source) => url(source.url) && day(source.reportedDate) && day(source.accessedOn))) throw new Error(`${item.id}: reported questions need a source URL, report date and access date`)
      if (!item.companies.length) throw new Error(`${item.id}: reported questions name the company that asked them`)
    }
    if (item.evidence === 'pattern' && new Set(item.sources.map((source) => source.url)).size < 2) throw new Error(`${item.id}: a repeated pattern needs two independent sources`)
    if (['simulation', 'industry'].includes(item.evidence) && item.companies.length) throw new Error(`${item.id}: practice questions must not be attributed to a company`)
  }
  return items
}
