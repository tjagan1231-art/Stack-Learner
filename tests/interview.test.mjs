import test from 'node:test'
import assert from 'node:assert/strict'
import { initialState, validateBackup } from '../src/engine.mjs'
import { PERSONAS, QUESTIONS, questionById, pickQuestions, pushBacks, scoreSession, codingScore, legacyMock, validateSim, signal } from '../src/data/simulator.mjs'
import { incidents, incidentScore, validateIncidents } from '../src/data/incidents.mjs'
import { labProblemById } from '../src/lab/mastery.mjs'
import { compensationFit, interviewReadiness, profileCompatibility, priorityClass, validateCareer, emptyCareer } from '../src/career/career.mjs'
import { intelFor, validateIntel, freshness, fromUserReport } from '../src/data/intel/intel.mjs'
import { reported } from '../src/data/intel/reported.mjs'
import { companies, CATEGORIES, DEFAULT_FOCUS } from '../src/data/career/companies.mjs'
import { boards } from '../src/data/career/boards.mjs'

const DAY = '2026-12-07'

test('question bank is complete: every round has questions, follow-ups, key points and valid lab links', () => {
  assert.equal(new Set(QUESTIONS.map((item) => item.id)).size, QUESTIONS.length)
  for (const persona of PERSONAS) for (const round of persona.rounds) assert.ok(QUESTIONS.some((item) => item.round === round), `${persona.id} needs a ${round} question`)
  for (const item of QUESTIONS) {
    assert.ok(item.followUps.length >= 1 && item.points.length >= 3 && item.redFlags.length >= 1, item.id)
    if (item.round.endsWith('coding')) assert.ok(labProblemById[item.lab], `${item.id} links to a lab problem`)
  }
})

test('panels pick one question per round and rotate to unused questions', () => {
  const first = pickQuestions('senior', 'full', [])
  assert.equal(first.length, PERSONAS.find((item) => item.id === 'senior').rounds.length)
  assert.equal(new Set(first).size, first.length)
  const past = [{ items: first.map((qid) => ({ qid })) }]
  const second = pickQuestions('senior', 'full', past)
  assert.ok(second.some((qid, i) => qid !== first[i]), 'a second panel varies the questions')
  assert.equal(pickQuestions('principal', 'short', []).length, 3)
})

test('push-backs ask for specifics, numbers, trade-offs and ownership', () => {
  assert.ok(pushBacks('Use Spark.', 'design').some((line) => /brief/.test(line)))
  assert.ok(pushBacks('A long design answer about Kafka topics, a stream processor and a lakehouse with medallion layers and quality gates everywhere for the analysts', 'design').some((line) => /numbers/.test(line)))
  assert.ok(pushBacks('We moved the job to a new cluster and the team fixed the issue together over the weekend with a lot of effort and care', 'behavioral').some((line) => /personally/.test(line)))
  const strong = 'I estimated 20k events per second, about 2 TB a day, and chose Kafka plus Flink instead of micro-batches because the fraud SLA is one minute; the cost is higher but replay is easy.'
  assert.deepEqual(pushBacks(strong, 'design'), [])
})

test('scoring uses only ticked key points and graded coding; untested dimensions stay null', () => {
  const qid = 'sql-rank'
  const question = questionById[qid]
  const session = { id: 's1', persona: 'sql', format: 'short', startedAt: `${DAY}T09:00:00.000Z`, items: [{ qid, answer: 'x', followUps: [], covered: question.points.map((_, i) => i), flags: [], struggled: [] }] }
  const full = scoreSession(session, initialState().lab)
  assert.equal(full.scores.correctness, 4)
  assert.equal(full.scores.design, null, 'design was not tested')
  const none = scoreSession({ ...session, items: [{ ...session.items[0], covered: [] }] }, initialState().lab)
  assert.equal(none.scores.correctness, 0)
  const flagged = scoreSession({ ...session, items: [{ ...session.items[0], flags: [0, 1] }] }, initialState().lab)
  assert.ok(flagged.overall < full.overall, 'red flags cost points')
  assert.equal(signal(3.6), 'Strong hire (self-assessed)')
  assert.equal(signal(2), 'No hire (self-assessed)')
})

test('coding rounds score from the graded attempt made during the panel', () => {
  const since = `${DAY}T09:00:00.000Z`
  const attempt = (extra) => ({ id: 'sql-i01', skill: 'sql', d: DAY, at: `${DAY}T09:30:00.000Z`, status: 'pass', passed: 3, total: 3, hints: 0, revealed: false, ms: 10 * 60_000, mistakes: [], ...extra })
  assert.equal(codingScore({ attempts: [] }, 'sql-i01', since), 0)
  assert.equal(codingScore({ attempts: [attempt({ status: 'fail' })] }, 'sql-i01', since), 1)
  assert.equal(codingScore({ attempts: [attempt({ hints: 1 })] }, 'sql-i01', since), 2)
  assert.equal(codingScore({ attempts: [attempt({ ms: 60 * 60_000 })] }, 'sql-i01', since), 3)
  assert.equal(codingScore({ attempts: [attempt({})] }, 'sql-i01', since), 4)
  assert.equal(codingScore({ attempts: [attempt({ at: `${DAY}T08:00:00.000Z` })] }, 'sql-i01', since), 0, 'attempts before the panel do not count')
})

test('panel results feed the mock history conservatively and validate in backups', () => {
  const session = { id: 's1', persona: 'senior', format: 'short', startedAt: `${DAY}T09:00:00.000Z`, items: [{ qid: 'intro-role', answer: 'x', followUps: ['a', 'b'], covered: [0, 1, 2], flags: [], struggled: [] }] }
  const result = scoreSession(session, initialState().lab)
  const mock = legacyMock(session, result, DAY)
  assert.equal(mock.scores.length, 4)
  assert.ok(mock.scores.every((value) => Number.isInteger(value) && value >= 0 && value <= 4))
  const state = { ...initialState(), sim: { sessions: [session], draft: null }, mocks: [mock] }
  assert.equal(validateBackup(JSON.parse(JSON.stringify(state))).sim.sessions.length, 1)
  assert.throws(() => validateSim({ sessions: [{ ...session, persona: 'ceo' }], draft: null }))
  assert.throws(() => validateSim({ sessions: [{ ...session, items: [{ qid: 'made-up', followUps: [] }] }], draft: null }))
})

test('incident score rewards a correct first call and penalises opening every clue only slightly', () => {
  assert.equal(incidentScore({}), null)
  const first = incidents[0]
  const right = first.options.find((option) => option.correct).id
  const wrong = first.options.find((option) => !option.correct).id
  const solved = incidentScore({ [first.id]: { notes: ['a'], opened: 2, firstChoice: right, choice: right, completed: DAY } })
  const guessed = incidentScore({ [first.id]: { notes: ['a'], opened: 2, firstChoice: wrong, choice: right, completed: DAY } })
  assert.ok(solved.value > guessed.value)
  assert.equal(solved.completed, 1)
  for (const item of incidents) {
    assert.equal(item.options.filter((option) => option.correct).length, 1, `${item.id} has exactly one root cause`)
    assert.ok(item.options.filter((option) => !option.correct).every((option) => option.why), `${item.id} explains every wrong option`)
    assert.ok(item.clues.length >= 2 && item.prevention.length >= 2 && item.followUps.length >= 2)
  }
  assert.throws(() => validateIncidents({ 'not-an-incident': { notes: [], opened: 0 } }))
  assert.throws(() => validateIncidents({ [first.id]: { notes: 'x', opened: 0 } }))
})

test('career scores are three separate dimensions and unknown pay stays unknown', () => {
  const skills = [{ id: 'sql', value: 80 }, { id: 'python', value: 70 }, { id: 'spark', value: 20 }, { id: 'aws', value: 50 }, { id: 'dsa', value: 40 }]
  assert.deepEqual(compensationFit([]).label, 'Unknown')
  assert.equal(compensationFit([{ typicalLpa: 30, experienceFit: 'senior' }]).label, 'Unknown', 'senior pay is never used for a 2-year profile')
  assert.equal(compensationFit([{ minLpa: 14, maxLpa: 22 }]).label, 'In range')
  assert.equal(compensationFit([{ typicalLpa: 9 }]).label, 'Below range')
  const ready = interviewReadiness({ focus: { sql: 0.5, spark: 0.5 } }, skills)
  assert.equal(ready.value, 50)
  assert.deepEqual(ready.gaps, ['spark'])
  const fit = profileCompatibility(['sql', 'spark', 'aws'], skills)
  assert.deepEqual(fit, { value: 67, have: ['sql', 'aws'], missing: ['spark'] })
  assert.equal(priorityClass({ experienceFit: 'stretch', compensation: [] }, skills).id, 'C')
  assert.equal(priorityClass({ experienceFit: 'fits', focus: { sql: 1 }, compensation: [{ typicalLpa: 18 }] }, skills).id, 'A')
  assert.equal(priorityClass({ experienceFit: 'unknown', compensation: [] }, skills).id, 'C')
})

test('career data validates and never auto-applies', () => {
  assert.equal(emptyCareer().mode, 'explore', 'learning-first mode is the default')
  assert.equal(emptyCareer().applications.length, 0)
  const ok = validateCareer({ ...emptyCareer(), companies: { visa: { status: 'preparing', notes: 'SQL heavy' } }, applications: [{ id: 'a1', company: 'Visa', role: 'Data Engineer', stage: 'Applied', appliedOn: DAY }] })
  assert.equal(ok.companies.visa.status, 'preparing')
  assert.throws(() => validateCareer({ ...emptyCareer(), mode: 'auto-apply' }))
  assert.throws(() => validateCareer({ ...emptyCareer(), applications: [{ id: 'a1', stage: 'Hired by robot' }] }))
  assert.equal(validateBackup({ ...initialState(), career: undefined }).career.mode, 'explore')
})

test('interview intelligence keeps practice unattributed and every reported question sourced', () => {
  const items = validateIntel(intelFor(null))
  validateIntel(reported)
  for (const item of items.filter((entry) => entry.evidence === 'simulation')) {
    assert.equal(item.companies.length, 0, item.id)
    assert.equal(freshness(item, DAY), 'AI simulation')
  }
  const report = { id: 'u1', prompt: 'Second highest payment per merchant', topic: 'sql', company: 'visa', url: 'https://example.org/post', reportedDate: '2026-10', accessedOn: DAY }
  const item = fromUserReport(report)
  assert.equal(item.evidence, 'reported')
  assert.equal(freshness(item, DAY), 'Recently reported')
  assert.equal(freshness({ ...item, sources: [{ ...item.sources[0], reportedDate: '2023-01' }] }, DAY), 'Historical')
  assert.deepEqual(intelFor('visa', [report]).filter((entry) => entry.addedByYou).map((entry) => entry.id), ['u1'])
  assert.equal(intelFor('amazon', [report]).filter((entry) => entry.addedByYou).length, 0, 'a report never leaks to another company')
  assert.throws(() => validateIntel([{ ...item, sources: [{ ...item.sources[0], url: '' }] }]), /source URL/)
  assert.throws(() => validateIntel([{ ...item, evidence: 'pattern' }]), /two independent sources/)
  assert.throws(() => validateIntel([{ ...item, evidence: 'simulation' }]), /must not be attributed/)
})

test('company directory has unique ids, https careers pages, known categories and resolvable job boards', () => {
  const ids = new Set(companies.map((company) => company.id))
  assert.equal(ids.size, companies.length)
  for (const company of companies) {
    assert.match(company.careers, /^https:\/\//, company.id)
    assert.ok(CATEGORIES[company.category], company.id)
  }
  for (const [category, focus] of Object.entries(DEFAULT_FOCUS)) {
    assert.ok(CATEGORIES[category], category)
    assert.ok(Math.abs(Object.values(focus).reduce((sum, value) => sum + value, 0) - 1) < 1e-9, `${category} weights sum to 1`)
  }
  for (const board of boards) assert.ok(ids.has(board.companyId), board.companyId)
})
