// Interview simulator: personas, a question bank with interviewer follow-ups, and checklist-based scoring.
// Questions are original practice questions written for Stack in the style of data engineering loops; they are
// not reported questions from any company. Scores are self-assessed against explicit key points, never generated.
import { labProblemById } from '../lab/mastery.mjs'

export const DIMENSIONS = [
  ['correctness', 'Technical correctness'],
  ['concepts', 'Conceptual understanding'],
  ['coding', 'Coding ability'],
  ['problem', 'Problem-solving'],
  ['optimization', 'Optimization'],
  ['production', 'Production awareness'],
  ['design', 'System-design ability'],
  ['communication', 'Communication'],
  ['tradeoffs', 'Trade-off reasoning'],
]
export const ROUND_NAMES = {
  intro: 'Introduction and experience',
  project: 'Project deep-dive',
  sql: 'SQL concepts',
  'sql-coding': 'SQL live coding',
  python: 'Python concepts',
  'python-coding': 'Python live coding',
  spark: 'Spark and PySpark',
  pipeline: 'Pipeline architecture',
  troubleshooting: 'Production troubleshooting',
  design: 'System design',
  behavioral: 'Behavioural',
}

export const PERSONAS = [
  { id: 'senior', name: 'Senior Data Engineer', style: 'Hands-on and fast. Wants working SQL and Python, then pokes at edge cases.', rounds: ['intro', 'sql', 'sql-coding', 'python-coding', 'spark', 'pipeline', 'troubleshooting', 'behavioral'] },
  { id: 'staff', name: 'Staff Data Engineer', style: 'Pushes on trade-offs and scale. Every answer gets "and at 100 times the data?"', rounds: ['intro', 'project', 'design', 'pipeline', 'spark', 'troubleshooting', 'behavioral'] },
  { id: 'principal', name: 'Principal Data Engineer', style: 'Architecture and judgment. Asks why, then why not the alternative.', rounds: ['project', 'design', 'design', 'pipeline', 'behavioral'] },
  { id: 'manager', name: 'Engineering Manager', style: 'Ownership, impact and how you work with people. Listens for "I" versus "we".', rounds: ['intro', 'project', 'behavioral', 'behavioral', 'troubleshooting', 'behavioral'] },
  { id: 'architect', name: 'Data Platform Architect', style: 'Lakehouse, cloud and cost. Expects numbers and failure modes.', rounds: ['design', 'pipeline', 'spark', 'troubleshooting', 'pipeline'] },
  { id: 'sql', name: 'SQL Specialist', style: 'Window functions, NULLs and plans. Will make you explain every clause.', rounds: ['sql', 'sql-coding', 'sql', 'sql-coding', 'sql'] },
  { id: 'python', name: 'Python Specialist', style: 'Clean, testable code and complexity. Asks how you would test it.', rounds: ['python', 'python-coding', 'python', 'python-coding'] },
]
export const FORMATS = [
  { id: 'full', name: 'Full round', note: 'Every round for this interviewer, about 45 to 75 minutes.' },
  { id: 'short', name: 'Short drill', note: 'First three rounds, about 20 to 30 minutes.' },
]

const q = (id, round, prompt, followUps, points, redFlags, lab = null) => ({ id, round, prompt, followUps, points, redFlags, lab })

export const QUESTIONS = [
  q('intro-role', 'intro', 'Walk me through your current role and the most complex pipeline you personally own.', ['What volume does it handle per day, and how do you know?', 'What is one decision in it that you made, and what did you reject?'], [
    ['Gave concrete scale: rows or GB per day, number of sources, SLA', 'communication'],
    ['Separated what I did from what the team did', 'communication'],
    ['Explained the architecture in data-flow order', 'design'],
    ['Named a real decision and its alternative', 'tradeoffs'],
    ['Mentioned how failures are detected and handled', 'production'],
  ], ['Only listed tools', 'Said "we" for everything', 'No numbers at all']),
  q('intro-why', 'intro', 'Why do you want to move from a services company to a product company, and why data engineering?', ['What would your current manager say is your biggest gap?'], [
    ['Gave a specific reason tied to the work, not only salary', 'communication'],
    ['Showed evidence of learning beyond the job (projects, practice)', 'communication'],
    ['Named a real gap and what I am doing about it', 'communication'],
  ], ['Criticised the current employer', 'Generic answer that fits any company']),
  q('proj-arch', 'project', 'Pick a pipeline you built end to end. Draw the architecture and walk me from source to consumer.', ['The source sends the same file twice. What happens?', 'You must backfill six months. How, and how long does it take?', 'How do you know the numbers are right?'], [
    ['Clear stages: ingest, raw, cleaned, modelled, serving', 'design'],
    ['Idempotency: replays and duplicates do not double-count', 'production'],
    ['Backfill plan: partition by partition, parallelism, cost', 'production'],
    ['Data quality checks and reconciliation against the source', 'production'],
    ['Stated volumes and SLAs with numbers', 'communication'],
    ['Explained one trade-off made in the design', 'tradeoffs'],
  ], ['Could not explain own pipeline\'s failure handling', 'Backfill = "just rerun everything"']),
  q('proj-dq', 'project', 'Tell me about a data quality problem that reached users. How was it found and what changed afterwards?', ['Why did your checks not catch it?', 'What check would have caught it, and where would it run?'], [
    ['Concrete incident with impact', 'communication'],
    ['Root cause, not just the symptom', 'problem'],
    ['A specific preventive check (test, threshold, reconciliation)', 'production'],
    ['Where the check runs (before publish, not after)', 'design'],
  ], ['Blamed another team without owning anything', 'No prevention step']),
  q('sql-rank', 'sql', 'Explain ROW_NUMBER, RANK and DENSE_RANK with ties. When is each one the wrong choice?', ['Top 3 salaries per department, ties included. Which one and why?', 'How does QUALIFY change how you write this?'], [
    ['Correct numbering for 50, 50, 30 under all three', 'correctness'],
    ['ROW_NUMBER is wrong when ties must be kept; non-deterministic without a tie-breaker', 'concepts'],
    ['RANK skips numbers after ties; DENSE_RANK does not', 'concepts'],
    ['Mentioned PARTITION BY for per-group ranking', 'correctness'],
    ['Mentioned QUALIFY (Snowflake/Databricks) or an outer filter', 'concepts'],
  ], ['Confused RANK and DENSE_RANK', 'Did not mention determinism']),
  q('sql-slow', 'sql', 'A daily report query that took 2 minutes now takes 40. Walk me through how you diagnose and fix it.', ['The plan shows a nested loop over two large tables. What do you suspect?', 'What if the table is in Snowflake, where there are no indexes?'], [
    ['Start from the execution plan (EXPLAIN ANALYZE / query profile)', 'optimization'],
    ['Compare estimated vs actual rows; stale statistics', 'optimization'],
    ['Check for non-sargable predicates (functions on columns)', 'optimization'],
    ['Check data growth, skew or join fan-out', 'problem'],
    ['Snowflake: pruning, partitions scanned, clustering', 'optimization'],
    ['Verify the fix with before/after timings', 'production'],
  ], ['Jumped straight to "add an index" without evidence', 'No mention of the plan']),
  q('sql-scd2', 'sql', 'How do you load an SCD Type 2 dimension, and how do you make the load safe to rerun?', ['A NULL attribute becomes a value. Does your change detection see it?', 'Two days of loads arrive out of order. What breaks?'], [
    ['valid_from, valid_to, is_current and how they change', 'correctness'],
    ['Close changed current rows, then insert new versions', 'correctness'],
    ['NULL-safe comparison (IS DISTINCT FROM or hashes)', 'concepts'],
    ['Idempotency: a rerun changes nothing', 'production'],
    ['Out-of-order loads: process in order or rebuild from history', 'production'],
  ], ['Used <> for change detection without considering NULL', 'Rerun creates duplicate versions']),
  q('sql-live-dedupe', 'sql-coding', 'Live coding: write the current state per payment from a CDC log. Explain your approach before you type.', ['What is the complexity on 5 TB and how would you make it incremental?', 'What if two events share the same timestamp?'], [
    ['Explained the approach before coding', 'communication'],
    ['Handled ties with a deterministic tie-breaker', 'correctness'],
    ['Discussed incremental processing with MERGE', 'optimization'],
  ], ['Started typing without clarifying the requirement'], 'sql-i01'),
  q('sql-live-streak', 'sql-coding', 'Live coding: find each customer\'s longest daily streak. Talk through the pattern first.', ['How would you find the current streak instead of the longest?', 'Do it with LAG instead.'], [
    ['Named gaps-and-islands and why day − row_number works', 'concepts'],
    ['De-duplicated days first', 'correctness'],
    ['Handled ties between equal streaks', 'correctness'],
  ], ['Could not explain why the island key works'], 'sql-i06'),
  q('sql-live-scd2', 'sql-coding', 'Live coding: write the SCD Type 2 load. It will be run twice.', ['Write it as one MERGE. What gets awkward?', 'How do you test it before production?'], [
    ['NULL-safe change detection', 'correctness'],
    ['Idempotent under rerun', 'production'],
    ['Explained the order of the two statements', 'communication'],
  ], ['Rerun duplicates versions'], 'sql-a01'),
  q('py-bigfile', 'python', 'How would you process a 50 GB CSV in Python on a machine with 4 GB of RAM?', ['Now it is 2 TB. What changes?', 'How do you make the job resumable after a crash at 60%?'], [
    ['Stream with generators or chunked reads, constant memory', 'concepts'],
    ['Aggregate incrementally (dicts or Counter), not whole lists', 'optimization'],
    ['Mentioned the csv module or pandas chunksize and their costs', 'correctness'],
    ['Checkpointing progress for resumability', 'production'],
    ['Knows when to switch to Spark or a warehouse', 'tradeoffs'],
  ], ['Loads the whole file into a list or DataFrame', 'No idea about checkpoints']),
  q('py-api', 'python', 'Design a Python job that pulls data from a paginated REST API every hour. Make it production-ready.', ['The API returns HTTP 429. What do you do?', 'The job ran twice by mistake. What happens to your data?'], [
    ['Pagination with cursor handling and loop protection', 'correctness'],
    ['Retries with exponential backoff and jitter, only for transient errors', 'production'],
    ['Incremental high-watermark with a safety overlap', 'production'],
    ['Idempotent writes (upsert/MERGE on a key)', 'production'],
    ['Structured logging, metrics and alerting', 'production'],
    ['Secrets not in code (environment or secrets manager)', 'production'],
  ], ['Retries everything forever', 'No idempotency']),
  q('py-live-ingest', 'python-coding', 'Live coding: write the paginated ingestion function with rate-limit retries and de-duplication.', ['How would you test this without calling the real API?', 'Where would you checkpoint the cursor?'], [
    ['Bounded retries per page', 'correctness'],
    ['Loop detection', 'production'],
    ['Explained testing with a fake client', 'communication'],
  ], ['Infinite retry loop'], 'py-a01'),
  q('py-live-batch', 'python-coding', 'Live coding: write a lazy batching generator.', ['Why does laziness matter for a 50 GB source?', 'Add a time-based flush every 5 seconds. How?'], [
    ['Used yield; no full materialisation', 'correctness'],
    ['Did not lose the final partial batch', 'correctness'],
    ['Explained memory complexity O(batch size)', 'concepts'],
  ], ['list(iterable) before batching'], 'py-i05'),
  q('py-live-intervals', 'python-coding', 'Live coding: merge overlapping watch intervals and explain the complexity.', ['Intervals stream in one at a time. What structure would you keep?'], [
    ['Sorted first and explained why', 'correctness'],
    ['Handled nested and touching intervals', 'correctness'],
    ['Stated O(n log n) and why', 'concepts'],
  ], ['Did not sort'], 'py-i01'),
  q('spark-lazy', 'spark', 'What actually happens when you call .count() on a DataFrame that reads Parquet, filters and joins?', ['Where does the shuffle happen and why?', 'Why can calling .count() twice be expensive?'], [
    ['Transformations are lazy; the action triggers a job', 'concepts'],
    ['Catalyst builds and optimises the plan (predicate and column pruning)', 'concepts'],
    ['The DAG splits into stages at shuffles; tasks per partition', 'concepts'],
    ['The join causes a shuffle unless one side is broadcast', 'correctness'],
    ['Caching trade-off for repeated actions', 'optimization'],
  ], ['Thinks each line executes immediately']),
  q('spark-join', 'spark', 'Broadcast hash join versus sort-merge join: how does Spark choose, and when would you force one?', ['The "small" table is 3 GB. Still broadcast?', 'What does AQE change at runtime?'], [
    ['Broadcast ships the small side to every executor; no shuffle of the big side', 'concepts'],
    ['Sort-merge shuffles and sorts both sides by key', 'concepts'],
    ['autoBroadcastJoinThreshold and hints', 'correctness'],
    ['Risk: driver/executor memory when broadcasting large tables', 'production'],
    ['AQE converts to broadcast or splits skew at runtime', 'optimization'],
  ], ['Broadcast everything']),
  q('spark-skew', 'spark', '199 tasks finish in 2 minutes and one runs for 2 hours. What is happening and what are three different fixes?', ['Explain salting with an example.', 'How would you detect this before it happens?'], [
    ['Data skew on the join or group key', 'problem'],
    ['Verified with the Spark UI (task metrics, shuffle read)', 'problem'],
    ['AQE skew join', 'optimization'],
    ['Salting the hot key', 'optimization'],
    ['Broadcast or isolate the hot key', 'optimization'],
    ['Monitoring for skew', 'production'],
  ], ['Answer is "add more executors"']),
  q('spark-files', 'spark', 'What is the small-files problem, and how do repartition, coalesce and table formats like Delta or Iceberg help?', ['Your streaming job writes a file every 10 seconds. What do you do?'], [
    ['Many tiny files: metadata and task overhead, slow reads', 'concepts'],
    ['repartition shuffles to N; coalesce merges without a full shuffle', 'correctness'],
    ['Compaction (OPTIMIZE / rewrite data files)', 'optimization'],
    ['Target file sizes (128 MB to 1 GB)', 'optimization'],
  ], ['Confuses repartition and coalesce']),
  q('pipe-idem', 'pipeline', 'Design a daily load into a partitioned table that is safe to retry and safe to backfill.', ['The job fails after writing half the partition. Now what?', 'How do you backfill one year without hurting today\'s run?'], [
    ['Partition overwrite or MERGE on a key instead of append', 'production'],
    ['Atomic publish (staging then swap, or table-format commits)', 'production'],
    ['Backfill per partition, parameterised by date, parallel with limits', 'production'],
    ['Write-audit-publish: checks before exposing data', 'design'],
    ['Explained trade-offs of overwrite vs merge', 'tradeoffs'],
  ], ['Plain INSERT with retries']),
  q('pipe-late', 'pipeline', 'How do you handle late-arriving data in a batch pipeline and in a streaming pipeline?', ['How late is too late, and who decides?', 'How do restated numbers reach the dashboard?'], [
    ['Batch: lookback windows and reprocessing recent partitions', 'production'],
    ['Streaming: event time, watermarks, allowed lateness', 'concepts'],
    ['Idempotent upserts so reprocessing is safe', 'production'],
    ['Communicating restatements to consumers', 'communication'],
    ['Trade-off between latency and completeness', 'tradeoffs'],
  ], ['Uses processing time for business metrics']),
  q('pipe-exactly', 'pipeline', 'What do "at-least-once" and "exactly-once" really mean in a Kafka to lakehouse pipeline? What can you actually guarantee?', ['Where can duplicates still appear end to end?'], [
    ['At-least-once can duplicate; exactly-once needs idempotent or transactional sinks', 'concepts'],
    ['Checkpointing offsets together with the sink commit', 'correctness'],
    ['Idempotent writes (MERGE on a key) as the practical answer', 'production'],
    ['Exactly-once is usually end-to-end effectively-once, with limits at external systems', 'tradeoffs'],
  ], ['Claims Kafka alone guarantees exactly-once end to end']),
  q('ts-doubled', 'troubleshooting', 'At 7:40 a dashboard shows double yesterday\'s revenue and every job is green. Walk me through your first 30 minutes.', ['You found the cause. How do you fix the data before 9:00, and what do you tell finance?'], [
    ['Contain first: flag the dashboard, inform stakeholders', 'production'],
    ['Compare counts and distinct keys between layers', 'problem'],
    ['Check retries and job history for partial runs', 'problem'],
    ['Fix the data idempotently and verify', 'production'],
    ['Prevention: idempotency, uniqueness gate, volume alert', 'production'],
  ], ['Starts by rerunning everything', 'No stakeholder communication']),
  q('ts-incomplete', 'troubleshooting', 'A pipeline succeeds every day but the business says some records are missing. How do you find out where they are lost and stop it happening again?', ['No error appears anywhere. Where could rows go?'], [
    ['Reconcile counts and sums layer by layer', 'problem'],
    ['Look for patterns in the missing rows (source, time, type)', 'problem'],
    ['Consider filters, inner joins, watermark gaps, schema drift', 'concepts'],
    ['Add reconciliation and completeness checks', 'production'],
  ], ['Assumes the source is wrong without evidence']),
  q('design-payments', 'design', 'Design a payments data platform: transactions must be available for fraud analytics within a minute and for finance reporting daily.', ['Traffic grows 100 times. What breaks first?', 'How do you handle a payment that is updated three times?', 'What does it cost, roughly?'], [
    ['Clarified requirements, latency tiers and volumes before drawing', 'communication'],
    ['Scale estimate with numbers (events/s, GB/day)', 'design'],
    ['Streaming path (Kafka + stream processor) and batch path (lakehouse/warehouse)', 'design'],
    ['Data model: fact grain, CDC/updates handled with MERGE', 'design'],
    ['Exactly-once vs idempotency discussion', 'tradeoffs'],
    ['Failure handling: replay, dead letters, backfills', 'production'],
    ['Security and PII: encryption, masking, access control', 'production'],
    ['Cost awareness', 'tradeoffs'],
  ], ['Drew boxes before asking any requirement', 'No numbers']),
  q('design-cdc', 'design', 'Design a CDC pipeline from an OLTP PostgreSQL database into a lakehouse for analytics.', ['A column is added in the source. What happens?', 'The connector is down for six hours. How do you recover?'], [
    ['Log-based CDC (WAL / Debezium) vs query polling and why', 'tradeoffs'],
    ['Ordering and de-duplication by key and log position', 'correctness'],
    ['Bronze append log, silver MERGE to current state, SCD where needed', 'design'],
    ['Schema evolution handling', 'production'],
    ['Recovery from offsets and replay', 'production'],
  ], ['Polling with updated_at and no discussion of its gaps']),
  q('design-dq', 'design', 'Design a data quality framework for 200 tables owned by six teams.', ['Who gets paged when a check fails at 3 a.m.?', 'How do you avoid alert fatigue?'], [
    ['Check types: schema, freshness, volume, uniqueness, nulls, business rules', 'design'],
    ['Blocking vs warning checks; write-audit-publish', 'design'],
    ['Ownership and routing per table', 'production'],
    ['Thresholds learned from history to avoid noise', 'tradeoffs'],
    ['Reporting and SLAs', 'communication'],
  ], ['One generic null check for everything']),
  q('beh-disagree', 'behavioral', 'Tell me about a time you disagreed with a senior engineer or your manager on a technical decision.', ['What would you do differently?'], [
    ['STAR structure: situation, task, action, result', 'communication'],
    ['Disagreed with data or a prototype, not opinion', 'tradeoffs'],
    ['Respectful outcome, including if I was wrong', 'communication'],
    ['Measurable result', 'communication'],
  ], ['Story where everyone else was wrong', 'No result']),
  q('beh-failure', 'behavioral', 'Tell me about a production failure you caused.', ['How did you make sure it could not happen again?'], [
    ['Owned it clearly ("I")', 'communication'],
    ['Explained impact honestly', 'communication'],
    ['Fix and systemic prevention', 'production'],
    ['What I learned and changed in how I work', 'communication'],
  ], ['Claims never to have caused a failure', 'Blames tools or others']),
  q('beh-initiative', 'behavioral', 'Tell me about something you improved that nobody asked you to.', ['How did you get buy-in?'], [
    ['Identified a real problem with evidence', 'problem'],
    ['Concrete action I took', 'communication'],
    ['Quantified result (time, cost, incidents)', 'communication'],
  ], ['Improvement with no measurable result']),
]
export const questionById = Object.fromEntries(QUESTIONS.map((item) => [item.id, item]))

// Picks one question per round of the persona, preferring questions used least in past sessions.
export function pickQuestions(personaId, formatId, sessions = []) {
  const persona = PERSONAS.find((item) => item.id === personaId)
  const rounds = formatId === 'short' ? persona.rounds.slice(0, 3) : persona.rounds
  const used = new Map()
  for (const session of sessions) for (const item of session.items) used.set(item.qid, (used.get(item.qid) || 0) + 1)
  const chosen = []
  for (const round of rounds) {
    const options = QUESTIONS.filter((item) => item.round === round && !chosen.includes(item.id))
    options.sort((a, b) => (used.get(a.id) || 0) - (used.get(b.id) || 0) || QUESTIONS.indexOf(a) - QUESTIONS.indexOf(b))
    if (options[0]) chosen.push(options[0].id)
  }
  return chosen
}

// Heuristic push-backs, shown as the interviewer's reaction. They are prompts to be specific, not grades.
export function pushBacks(answer, round) {
  const text = answer.trim()
  const words = text ? text.split(/\s+/).length : 0
  const notes = []
  if (words < 25) notes.push('That is brief. Be specific: what exactly would you do first, and why?')
  if (['design', 'pipeline', 'project', 'intro', 'spark'].includes(round) && !/\d/.test(text)) notes.push('No numbers yet. Give me rough volumes, latency or sizes.')
  if (['design', 'pipeline', 'sql', 'spark', 'python'].includes(round) && !/trade|instead|because|versus|vs\.?|cost|but\b|rather/i.test(text)) notes.push('What did you consider and reject? Give me the trade-off.')
  if (round === 'behavioral' && !/\bI\b/.test(text)) notes.push('I hear "we". What did you personally do?')
  return notes
}

// Coding rounds are scored from the Lab attempt made during the session.
export function codingScore(lab, problemId, since, until) {
  const problem = labProblemById[problemId]
  const attempts = (lab?.attempts || []).filter((attempt) => attempt.id === problemId && attempt.at >= since && (!until || attempt.at <= until))
  if (!attempts.length) return 0
  const pass = attempts.find((attempt) => attempt.status === 'pass')
  if (!pass) return 1
  if (pass.hints || pass.revealed) return 2
  return Number.isFinite(pass.ms) && pass.ms <= problem.minutes * 60_000 ? 4 : 3
}

export const PANEL_CAP = 50

export function finishPanel(draft, lab, finishedAt) {
  const { id, persona, format, startedAt } = draft
  const items = draft.items.map((item) => {
    const problem = questionById[item.qid].lab
    return problem ? { ...item, codingPoints: codingScore(lab, problem, startedAt, finishedAt) } : item
  })
  return { id, persona, format, startedAt, finishedAt, items }
}

// Dimension scores (0-4) from covered key points and coding results. Dimensions with no evidence stay null.
export function scoreSession(session, lab) {
  const totals = Object.fromEntries(DIMENSIONS.map(([id]) => [id, { got: 0, max: 0 }]))
  const flags = []
  for (const item of session.items) {
    const question = questionById[item.qid]
    question.points.forEach(([, dim], index) => {
      totals[dim].max += 1
      if (item.covered?.includes(index)) totals[dim].got += 1
    })
    for (const index of item.flags || []) flags.push(question.redFlags[index])
    if (question.lab) {
      const score = item.codingPoints ?? codingScore(lab, question.lab, session.startedAt, session.finishedAt)
      totals.coding.max += 4
      totals.coding.got += score
      totals.correctness.max += 4
      totals.correctness.got += score
    }
  }
  const penalty = Math.min(1, flags.length * 0.25)
  const scores = Object.fromEntries(
    DIMENSIONS.map(([id]) => {
      const { got, max } = totals[id]
      if (!max) return [id, null]
      return [id, Math.max(0, Math.round(((got / max) * 4 - penalty) * 10) / 10)]
    }),
  )
  const measured = Object.values(scores).filter((value) => value !== null)
  const overall = measured.length ? Math.round((measured.reduce((sum, value) => sum + value, 0) / measured.length) * 100) / 100 : 0
  return { scores, overall, flags, signal: signal(overall) }
}

export function signal(overall) {
  if (overall >= 3.5) return 'Strong evidence (self-assessed)'
  if (overall >= 3) return 'Solid coverage (self-assessed)'
  if (overall >= 2.3) return 'Refine the gaps (self-assessed)'
  return 'Targeted practice suggested (self-assessed)'
}

// Maps a session onto the original four-part mock rubric so readiness keeps one mock history.
export function legacyMock(session, result, date) {
  const avg = (...values) => {
    const list = values.filter((value) => value !== null)
    return list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null
  }
  const conservative = (value) => Math.min(4, Math.floor(value + 0.25))
  const { scores } = result
  const parts = [avg(scores.correctness), avg(scores.concepts, scores.tradeoffs, scores.problem), avg(scores.communication), avg(scores.production)]
  // Version 1 requires four integers, but a placeholder for an untested part is not a zero grade.
  const measured = parts.filter((part) => part !== null).map(conservative)
  const legacy = parts.map((part) => part === null ? 0 : conservative(part))
  return { date, panelId: session.id, scores: legacy, average: avg(...measured) ?? 0, weakness: `Panel (${session.persona}): ${result.flags.slice(0, 2).join('; ') || 'see report'}`, at: new Date().toISOString() }
}

export function validateSim(value, lab) {
  const record = (item) => item && typeof item === 'object' && !Array.isArray(item)
  const text = (item, max = 6000) => typeof item === 'string' && item.length <= max
  const indexes = (list, source) => list === undefined || (Array.isArray(list) && list.every((i) => Number.isInteger(i) && i >= 0 && i < source.length))
  const itemValid = (item) => {
    if (!record(item) || !Object.hasOwn(questionById, item.qid)) return false
    const q = questionById[item.qid]
    return text(item.answer ?? '') && Array.isArray(item.followUps) && item.followUps.length <= q.followUps.length &&
      item.followUps.every((answer) => text(answer)) && indexes(item.covered, q.points) && indexes(item.flags, q.redFlags) &&
      indexes(item.struggled, q.followUps) && (item.codingPoints === undefined ||
        (q.lab && Number.isInteger(item.codingPoints) && item.codingPoints >= 0 && item.codingPoints <= 4))
  }
  const timestamp = (time) => typeof time === 'string' && Number.isFinite(Date.parse(time))
  const sessionValid = (session) =>
    record(session) && text(session.id, 80) && PERSONAS.some((item) => item.id === session.persona) && FORMATS.some((item) => item.id === session.format) &&
    timestamp(session.startedAt) && (session.finishedAt === undefined || timestamp(session.finishedAt)) &&
    Array.isArray(session.items) && session.items.length > 0 && session.items.length <= 12 && session.items.every(itemValid)
  if (!record(value) || !Array.isArray(value.sessions) || value.sessions.length > PANEL_CAP || !value.sessions.every(sessionValid)) throw new Error('Invalid mock panel data.')
  const sessions = value.sessions.map((session) => {
    if (!lab || !session.finishedAt) return session
    const items = session.items.map((item) => {
      const problem = questionById[item.qid].lab
      return problem && item.codingPoints === undefined
        ? { ...item, codingPoints: codingScore(lab, problem, session.startedAt, session.finishedAt) }
        : item
    })
    return { ...session, items }
  })
  const draft = value.draft
  if (draft == null) return { ...value, sessions }
  if (!sessionValid(draft) || !text(draft.workingAnswer ?? '') || !['interview', 'assess'].includes(draft.phase))
    throw new Error('Invalid mock panel draft.')
  if (draft.phase === 'interview') {
    const { item, stage } = draft.cursor || {}
    if (!Number.isInteger(item) || !draft.items[item] || !Number.isInteger(stage) || stage < -1 || stage >= questionById[draft.items[item].qid].followUps.length)
      throw new Error('Invalid mock panel position.')
  }
  const items = draft.items.map((item) => ({ covered: [], flags: [], struggled: [], ...item }))
  return { ...value, sessions, draft: { ...draft, items } }
}
export const emptySim = () => ({ sessions: [], draft: null })
