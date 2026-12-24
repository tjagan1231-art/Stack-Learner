import test from 'node:test'
import assert from 'node:assert/strict'
import { initialState, validateBackup } from '../src/engine.mjs'
import { PERSONAS, FORMATS, QUESTIONS, questionById, pickQuestions, pushBacks, finishPanel, scoreSession, codingScore, legacyMock, validateSim, signal } from '../src/data/simulator.mjs'
import { incidents, incidentById, incidentScore, incidentStep, updateIncident, validateIncidents, INCIDENT_TEXT_LIMIT } from '../src/data/incidents.mjs'
import { cases, caseStudy, saveCaseResponse, CASE_TEXT_LIMIT } from '../src/data/cases.mjs'
import { designs } from '../src/data/projects.mjs'
import { labProblemById } from '../src/lab/mastery.mjs'
import { compensationFit, interviewReadiness, profileCompatibility, priorityClass, validateCareer, emptyCareer, twoYearFit } from '../src/career/career.mjs'
import { marketRoles, reviewedRoles } from '../src/data/career/roles.mjs'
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
  assert.equal(signal(3.6), 'Strong evidence (self-assessed)')
  assert.equal(signal(2), 'Targeted practice suggested (self-assessed)')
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
  assert.equal(codingScore({ attempts: [attempt({})] }, 'sql-i01', since, `${DAY}T09:20:00.000Z`), 0, 'future work cannot improve a finished panel')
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

test('all panel formats rotate and a finished coding score survives a later merge in the same timestamp range', () => {
  for (const persona of PERSONAS) for (const { id: format } of FORMATS) {
    const ids = pickQuestions(persona.id, format)
    assert.deepEqual(ids.map((id) => questionById[id].round), format === 'short' ? persona.rounds.slice(0, 3) : persona.rounds)
    const items = ids.map((qid) => ({ qid, answer: 'My proposed decision and evidence.', followUps: questionById[qid].followUps.map(() => 'Compare the two deployment options.'), covered: [0], flags: [] }))
    const session = finishPanel({ id: 'demo', persona: persona.id, format, startedAt: `${DAY}T09:00:00.000Z`, items },
      { attempts: [{ id: 'sql-i01', at: `${DAY}T09:15:00.000Z`, status: 'pass', ms: 300000 }] }, `${DAY}T09:40:00.000Z`)
    const report = scoreSession(session, { attempts: [] })
    const restored = validateBackup({ ...initialState(), sim: { sessions: [session], draft: null } })
    const delayed = { attempts: [{ id: 'sql-i01', at: `${DAY}T09:10:00.000Z`, status: 'fail' }] }
    assert.deepEqual(scoreSession(restored.sim.sessions[0], delayed), report)
    if (ids.includes('sql-live-dedupe') && format === 'short') assert.equal(report.scores.coding, 4)
    assert.ok(Number.isFinite(report.overall))
  }
})

test('unmeasured dimensions do not become failing grades in the mock average', () => {
  const result = { scores: { correctness: null, concepts: null, tradeoffs: 3, problem: null, communication: 4, production: 2 }, flags: [] }
  assert.equal(legacyMock({ id: 'one', persona: 'manager' }, result, DAY).average, 3)
  const draft = { id: 'two', persona: 'manager', format: 'short', startedAt: `${DAY}T09:00:00Z`, phase: 'interview', items: [{ qid: 'intro-role', followUps: [] }] }
  for (const cursor of [undefined, { item: 1, stage: -1 }, { item: 0, stage: 20 }])
    assert.throws(() => validateSim({ sessions: [], draft: { ...draft, cursor } }), /position/)
  const restored = validateSim({ sessions: [], draft: { ...draft, cursor: { item: 0, stage: -1 } } })
  assert.deepEqual(restored.draft.items[0].flags, [])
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

test('30 investigations have distinct evidence and retain the original incident links', () => {
  assert.equal(incidents.length, 30)
  for (const id of ['duplicate-revenue', 'spark-skew', 'snowflake-credits', 'late-rows', 'json-drift', 'slow-query', 'ist-mismatch', 'partial-delivery'])
    assert.ok(incidentById[`inc-${id}`], id)
  for (const field of ['id', 'title', 'page', 'rootCause', 'fix']) assert.equal(new Set(incidents.map((item) => item[field])).size, incidents.length, field)
  for (const item of incidents) {
    assert.equal(incidentById[item.id], item)
    assert.equal(new Set(item.options.map((option) => option.id)).size, item.options.length, item.id)
    assert.equal(new Set(item.clues.map((clue) => clue.title)).size, item.clues.length, item.id)
    for (const clue of item.clues) {
      if (clue.kind === 'log') assert.ok(clue.body.trim(), item.id)
      else {
        assert.equal(clue.kind, 'table', item.id)
        assert.ok(clue.rows.length && clue.rows.every((row) => row.length === clue.columns.length), item.id)
      }
    }
  }
})

test('incident debrief needs evidence, a matching cause and a submitted repair; closed progress round-trips', () => {
  const progress = {}
  for (const item of incidents) {
    const right = item.options.find((option) => option.correct).id
    let entry = updateIncident(item, undefined, 'choose', right)
    assert.equal(entry.choice, null)
    assert.deepEqual(incidentStep(item, entry).options, [])
    entry = updateIncident(item, entry, 'note', '    Too short     ')
    assert.equal(updateIncident(item, entry, 'reveal').opened, 0)
    entry = updateIncident(item, entry, 'note', 'Compare the inputs with the last good run.')
    entry = updateIncident(item, entry, 'reveal')
    const first = incidentStep(item, entry)
    assert.deepEqual(first.clues, [item.clues[0]])
    assert.equal(first.canReveal, false, 'a fresh hypothesis is needed for each clue')
    assert.equal(first.debrief, null)
    assert.ok(first.options.every((option) => !('correct' in option || 'why' in option)))
    assert.equal(updateIncident(item, entry, 'fix', 'A repair before a cause').fix, '')
    entry = updateIncident(item, entry, 'choose', right)
    entry = updateIncident(item, entry, 'fix', '   Too short        ')
    assert.equal(updateIncident(item, entry, 'close', DAY).completed, null)
    entry = updateIncident(item, entry, 'fix', 'Pause publication, repair and verify before releasing.')
    assert.equal(incidentStep(item, entry).debrief, null)
    progress[item.id] = updateIncident(item, entry, 'close', DAY)
    assert.equal(incidentStep(item, progress[item.id]).debrief.rootCause, item.rootCause)
  }
  const restored = validateBackup(JSON.parse(JSON.stringify({ ...initialState(), incidents: progress })))
  assert.deepEqual(restored.incidents, progress)
  assert.deepEqual(incidentScore(restored.incidents), { value: 100, completed: 30, total: 30 })
})

test('revising an incident call preserves first choice and holds later evidence until unlocked', () => {
  const item = incidentById['inc-idle-watermark']
  const wrong = item.options.find((option) => !option.correct)
  const right = item.options.find((option) => option.correct)
  let entry = updateIncident(item, undefined, 'note', 'x'.repeat(INCIDENT_TEXT_LIMIT + 1))
  assert.equal(entry.notes[0].length, INCIDENT_TEXT_LIMIT)
  entry = updateIncident(item, entry, 'reveal')
  entry = updateIncident(item, entry, 'choose', wrong.id)
  assert.equal(incidentStep(item, entry).feedback, null)
  for (let index = 1; index < item.clues.length; index++) {
    entry = updateIncident(item, entry, 'note', 'Check input event times against each partition clock.')
    entry = updateIncident(item, entry, 'reveal')
  }
  assert.equal(incidentStep(item, entry).feedback, wrong.why)
  entry = updateIncident(item, entry, 'choose', right.id)
  assert.equal(entry.firstChoice, wrong.id)
  assert.equal(updateIncident(item, entry, 'choose', wrong.id).choice, right.id)
  assert.throws(() => validateIncidents({ [item.id]: { ...entry, opened: 4 } }), /clue count/)
  assert.throws(() => validateIncidents({ [item.id]: { ...entry, choice: 'unknown' } }), /choice/)
  assert.throws(() => validateIncidents({ [item.id]: { ...entry, fix: 'x'.repeat(INCIDENT_TEXT_LIMIT + 1) } }), /fix/)
  assert.throws(() => validateIncidents({ [item.id]: { ...entry, completed: DAY } }), /completion/)
})

test('case studio adds 20 modeling and 10 independent design exercises with worked trade-offs', () => {
  assert.equal(cases.length, 30)
  assert.equal(cases.filter((item) => item.kind === 'modeling').length, 20)
  assert.equal(cases.filter((item) => item.kind === 'design').length, 10)
  const all = [...designs, ...cases]
  for (const field of ['id', 'title']) assert.equal(new Set(all.map((item) => item[field])).size, all.length, field)
  for (const field of ['prompt', 'failure', 'reasoning', 'recovery', 'followUp', 'tradeoff']) {
    assert.equal(new Set(cases.map((item) => item[field])).size, cases.length, field)
    assert.ok(cases.every((item) => item[field].trim()), field)
  }
  for (const item of cases) {
    assert.match(item.id, /^[a-z][a-z0-9-]+$/)
    assert.ok(item.constraints.length >= 2 && item.solution.length >= 2 && new Set(item.rubric).size >= 3, item.id)
    assert.match(item.constraints.join(' '), /\d/, item.id)
  }
})

test('case answers and rubrics stay hidden until a written or spoken response and explicit reveal', () => {
  for (const item of cases) {
    const draft = { response: 'I would start by checking the unit of work.' }
    for (const view of [caseStudy(item), caseStudy(item, { response: '  ', reveal: true }), caseStudy(item, draft), caseStudy(item, { spoken: true })]) {
      assert.equal(view.reference, null)
      for (const field of ['solution', 'reasoning', 'recovery', 'followUp', 'tradeoff', 'rubric']) assert.equal(field in view, false)
    }
    assert.equal(caseStudy(item, { ...draft, reveal: true }).reference.reasoning, item.reasoning)
    assert.deepEqual(caseStudy(item, { spoken: true, reveal: true }).reference.rubric, item.rubric)
  }
})

test('case drafts use only bounded, independent notes and do not grade a response on restore', () => {
  const state = { ...initialState(), notes: { 'lesson:example': 'keep this note' } }
  const first = cases[0].id
  const last = cases.at(-1).id
  const edited = saveCaseResponse(saveCaseResponse(state, first, 'a'.repeat(CASE_TEXT_LIMIT + 10)), last, 'Keep the prior release.')
  assert.deepEqual({ ...edited, notes: state.notes }, state)
  const restored = validateBackup(JSON.parse(JSON.stringify(edited)))
  assert.deepEqual(restored.notes, { 'lesson:example': 'keep this note', [`case:${first}`]: 'a'.repeat(CASE_TEXT_LIMIT), [`case:${last}`]: 'Keep the prior release.' })
  assert.equal(caseStudy(cases[0], { response: restored.notes[`case:${first}`] }).reference, null)
})

test('career scores are three separate dimensions and unknown pay stays unknown', () => {
  const skills = [{ id: 'sql', value: 80 }, { id: 'python', value: 70 }, { id: 'spark', value: 20 }, { id: 'aws', value: 50 }, { id: 'dsa', value: 40 }]
  assert.deepEqual(compensationFit([]).label, 'Unknown')
  assert.equal(compensationFit([{ typicalLpa: 30, experienceFit: 'senior' }]).label, 'Unknown', 'non-comparable evidence is excluded')
  assert.equal(compensationFit([{ minLpa: 14, maxLpa: 22 }], { min: 16, max: 24 }).label, 'In range')
  assert.equal(compensationFit([{ typicalLpa: 9 }], { min: 16, max: 24 }).label, 'Below range')
  const sourced = compensationFit([{ typicalLpa: 10 }, { typicalLpa: 20 }])
  assert.equal(sourced.label, 'Sourced')
  assert.equal(sourced.value, 15)
  const ready = interviewReadiness({ focus: { sql: 0.5, spark: 0.5 } }, skills)
  assert.equal(ready.value, 50)
  assert.deepEqual(ready.gaps, ['spark'])
  const fit = profileCompatibility(['sql', 'spark', 'aws'], skills)
  assert.deepEqual(fit, { value: 67, have: ['sql', 'aws'], missing: ['spark'] })
  assert.equal(priorityClass({ experienceFit: 'stretch', compensation: [] }, skills).id, 'C')
  assert.equal(priorityClass({ experienceFit: 'fits', focus: { sql: 1 }, compensation: [{ typicalLpa: 18 }] }, skills).id, 'A')
  assert.equal(priorityClass({ experienceFit: 'unknown', compensation: [] }, skills).id, 'C')
})

test('a salary floor distinguishes supporting evidence from overlapping or incomplete ranges', () => {
  const target = { min: 12 }
  assert.equal(compensationFit([{ minLpa: 12 }], target).label, 'Meets target')
  assert.equal(compensationFit([{ maxLpa: 11.9 }], target).label, 'Below target')
  assert.equal(compensationFit([{ minLpa: 10, maxLpa: 18 }], target).label, 'Check range')
  assert.equal(compensationFit([{ minLpa: 10, maxLpa: null, typicalLpa: null }], target).label, 'Check range')
  assert.equal(compensationFit([{ typicalLpa: 18, experienceFit: 'senior' }], target).label, 'Unknown')
  assert.equal(validateCareer({ ...emptyCareer(), prefs: { locations: [] } }).prefs.targetMin, 12)
  assert.equal(validateCareer({ ...emptyCareer(), prefs: { targetMin: 15 } }).prefs.targetMin, 15)
})

test('two-year matches require a reviewed range and distinguish adjacent roles', () => {
  const job = { track: 'Data engineering', minYears: 2 }
  assert.equal(twoYearFit(job), 'direct')
  assert.equal(twoYearFit({ ...job, minYears: 1, maxYears: 2 }), 'direct')
  assert.equal(twoYearFit({ ...job, minYears: 3 }), 'outside')
  assert.equal(twoYearFit({ ...job, minYears: 0, maxYears: 1 }), 'outside')
  assert.equal(twoYearFit({ ...job, track: 'Platform support' }), 'related')
  assert.equal(twoYearFit({ title: 'Data Engineer I' }), 'unknown')
  const jobs = Object.fromEntries(reviewedRoles.map((role) => [role.key, role]))
  assert.equal(Object.keys(jobs).length, reviewedRoles.length)
  assert.equal(new Set(reviewedRoles.map((role) => role.url)).size, reviewedRoles.length)
  assert.doesNotThrow(() => validateCareer({ ...emptyCareer(), jobs }))
  for (const bad of [{ checkedOn: '' }, { url: 'not a source' }, { maxYears: -1 }]) {
    assert.throws(() => validateCareer({ ...emptyCareer(), jobs: { bad: { ...reviewedRoles[0], ...bad } } }), /saved job/)
  }
})

test('a board update neither duplicates nor re-dates a reviewed requirement', () => {
  const role = reviewedRoles[0]
  const newJob = { key: 'other:1', title: role.title, url: 'https://example.org/new' }
  const result = marketRoles({ jobs: [{ ...role, checkedOn: '2030-01-01' }, { ...role, key: 'other:2' }, newJob] })
  assert.deepEqual(result.filter((item) => item.url === role.url), [role])
  assert.equal(twoYearFit(result.find((item) => item.key === newJob.key)), 'unknown')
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

test('unclear experience, missing sources and impossible reporting dates cannot support a career claim', () => {
  assert.equal(compensationFit([{ typicalLpa: 20, experienceFit: 'unclear' }]).label, 'Unknown')
  const report = { id: 'validation', company: 'fixture', prompt: 'Validation fixture', topic: 'sql', reportedDate: '2026-11', accessedOn: DAY, url: 'https://example.org/source' }
  for (const invalid of [{ url: 'https://' }, { reportedDate: '2026-02-29' }, { reportedDate: '2026-13' }, { accessedOn: null }]) {
    const entry = { ...report, ...invalid }
    assert.throws(() => validateCareer({ ...emptyCareer(), reports: [entry] }), /reported question/)
    assert.throws(() => validateIntel([fromUserReport(entry)]), /source URL/)
  }
  assert.throws(() => validateIntel([fromUserReport({ ...report, reportedDate: '2027-01' })]), /report date/)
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
