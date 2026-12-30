// Behavioural rounds: a universal competency framework, industry-standard data engineering questions, a STAR
// self-check, and company packs. Company packs (behaviouralPacks.mjs) hold only values read on each company's own
// official pages, with the URL and access date. Mapping a value to competencies, and therefore to practice
// questions, is Stack's judgement: no question here is presented as one a company asked.
import { sourceUrl, validDate } from '../validation.mjs'

export const COMPETENCIES = [
  { id: 'ownership', name: 'Ownership', hint: 'You acted beyond your brief and closed the loop.' },
  { id: 'customer', name: 'Customer and business impact', hint: 'You started from what the data consumer or end customer needed.' },
  { id: 'dive-deep', name: 'Diving deep', hint: 'You found the root cause in the data, logs or metrics yourself.' },
  { id: 'delivery', name: 'Delivering results', hint: 'You shipped under pressure and protected what mattered.' },
  { id: 'quality', name: 'Quality and high standards', hint: 'You raised the bar with tests, checks or reviews.' },
  { id: 'failure', name: 'Failure and learning', hint: 'You owned a mistake and changed how you work.' },
  { id: 'conflict', name: 'Disagreement and commitment', hint: 'You disagreed with data, then committed to the decision.' },
  { id: 'influence', name: 'Influence and communication', hint: 'You persuaded or explained without authority.' },
  { id: 'ambiguity', name: 'Ambiguity and judgement', hint: 'You decided well with incomplete information.' },
  { id: 'collaboration', name: 'Collaboration and inclusion', hint: 'You made a team or partner team succeed.' },
  { id: 'innovation', name: 'Innovation and simplification', hint: 'You found a simpler, cheaper or faster way.' },
  { id: 'growth', name: 'Learning and growth', hint: 'You learned fast and acted on feedback.' },
  { id: 'integrity', name: 'Integrity, risk and trust', hint: 'You protected data, privacy or compliance and told the truth early.' },
  { id: 'prioritisation', name: 'Prioritisation and frugality', hint: 'You chose what not to do and used resources well.' },
  { id: 'leadership', name: 'Leading and developing others', hint: 'You mentored, set direction or raised a team.' },
]
export const competencyById = Object.fromEntries(COMPETENCIES.map((item) => [item.id, item]))

const q = (id, competency, prompt, strong) => ({ id, competency, prompt, strong })

// Industry-standard practice written for data engineers. Not attributed to any company.
export const QUESTIONS = [
  q('own-1', 'ownership', "Tell me about a time you took ownership of a problem that wasn't formally yours.", 'You noticed it, acted without being asked, and made sure it stayed fixed (for example, another team’s failing feed).'),
  q('own-2', 'ownership', 'Describe a pipeline or report you owned end to end. What did you do after it went live?', 'Monitoring, alerts, runbooks and handover, not only the build.'),
  q('cus-1', 'customer', 'Tell me about a time you changed your technical plan because of what a data consumer actually needed.', 'You asked how the data is used, and the change is visible in a metric the consumer cares about.'),
  q('cus-2', 'customer', 'Describe a time a stakeholder asked for something you believed was the wrong solution.', 'You uncovered the underlying need and offered a better option without dismissing them.'),
  q('dd-1', 'dive-deep', 'Tell me about a time a number in a dashboard looked wrong. How did you find the root cause?', 'A step-by-step trace through sources, joins and grain, with the specific query or check that proved it.'),
  q('dd-2', 'dive-deep', 'Describe the hardest data issue you debugged. Which metrics or logs led you to the answer?', 'Hypotheses you ruled out, the evidence for each, and the permanent fix.'),
  q('dd-3', 'dive-deep', 'Tell me about a time you found a problem others had missed because you checked the data yourself.', 'You verified rather than trusted a summary, and the finding changed a decision.'),
  q('del-1', 'delivery', 'Tell me about a time you delivered under a tight deadline. What did you cut, and what did you refuse to cut?', 'An explicit scope trade-off, agreed with stakeholders, with correctness protected.'),
  q('del-2', 'delivery', 'Describe a time a project was at risk of missing its date. How did you get it back on track?', 'Early warning, a recovery plan and the outcome against the original date.'),
  q('qual-1', 'quality', 'Tell me about a time you refused to ship something because the quality was not good enough.', 'The specific risk, the evidence and how you still met the business need.'),
  q('qual-2', 'quality', 'Describe a data quality check or test you added that later caught a real problem.', 'What the check asserts, where it runs, and the incident it prevented.'),
  q('fail-1', 'failure', 'Tell me about a mistake you made that affected production data or users. What did you change afterwards?', 'Clear personal ownership, the impact, the recovery, and a lasting process change.'),
  q('fail-2', 'failure', 'Describe a project that failed or did not meet its goal. What would you do differently?', 'Honest analysis of your own part, not blaming others.'),
  q('con-1', 'conflict', 'Tell me about a time you disagreed with your manager or a senior engineer. How was it resolved?', 'You disagreed respectfully with data, listened, and the outcome was decided on merit.'),
  q('con-2', 'conflict', 'Describe a conflict with another team over data ownership, definitions or priorities.', 'A shared definition or contract that ended the conflict, not a one-off workaround.'),
  q('con-3', 'conflict', 'Tell me about a time you committed fully to a decision you had argued against.', 'You stated your view, then executed wholeheartedly and supported the team.'),
  q('inf-1', 'influence', 'Tell me about a time you persuaded people to adopt a tool, standard or practice without authority over them.', 'A pilot, evidence and allies; adoption you can measure.'),
  q('inf-2', 'influence', 'Describe how you explained a complex technical trade-off to a non-technical stakeholder.', 'Plain language, the options and their business cost, and the decision they made.'),
  q('amb-1', 'ambiguity', 'Tell me about a time you started work with unclear requirements. How did you decide what to build?', 'You turned ambiguity into explicit assumptions and validated them early.'),
  q('amb-2', 'ambiguity', 'Describe a decision you made quickly with incomplete data. How did you limit the risk?', 'A reversible decision, a safeguard and a check you scheduled afterwards.'),
  q('col-1', 'collaboration', 'Tell me about a time you helped a teammate succeed, even though it slowed your own work.', 'Specific help, why it mattered and the team result.'),
  q('col-2', 'collaboration', 'Describe working with a difficult colleague or partner team. What did you do to make it work?', 'Empathy for their constraints and a working agreement, without gossip.'),
  q('inn-1', 'innovation', 'Tell me about a time you simplified a process, pipeline or piece of code that others found complicated.', 'Before and after, and what became easier for others.'),
  q('inn-2', 'innovation', 'Describe an idea you proposed that improved cost, speed or reliability. How did you prove it worked?', 'A baseline, an experiment and a measured improvement.'),
  q('gro-1', 'growth', 'Tell me about a time you had to learn a new technology quickly to deliver something.', 'How you learned, what you shipped and what you would now do better.'),
  q('gro-2', 'growth', 'Describe feedback that was hard to hear. What did you change?', 'You accepted it without defensiveness and can show the change.'),
  q('int-1', 'integrity', 'Tell me about a time you raised a concern about data privacy, security or compliance.', 'The risk, who you told, and the control that resulted.'),
  q('int-2', 'integrity', 'Describe a time you reported bad news early, such as a wrong number already shared with leadership.', 'Speed and transparency over looking good; how trust was kept.'),
  q('pri-1', 'prioritisation', 'Tell me about a time you had more requests than time. How did you decide what to do first?', 'Explicit criteria such as impact, urgency and effort, communicated to requesters.'),
  q('pri-2', 'prioritisation', 'Describe a time you achieved more with less: less compute, less cost or fewer people.', 'A resource constraint, a creative approach and the saving in numbers.'),
  q('lead-1', 'leadership', 'Tell me about a time you mentored someone or led a small effort. What was the result?', 'Their growth or the team result, not only your effort.'),
  q('lead-2', 'leadership', 'Describe a time you set a technical direction that others followed.', 'How you built agreement and how the direction held up later.'),
]
export const questionById = Object.fromEntries(QUESTIONS.map((item) => [item.id, item]))

// Self-check after answering aloud. For this attempt only; it is not a grade.
export const STAR_CHECKS = [
  'Situation and task in under 30 seconds, with scale (data volume, users, deadline or SLA)',
  'Clear "I": my own decisions and actions, not only the team’s',
  'At least one alternative I considered and why I rejected it',
  'A measurable result (time, cost, errors, accuracy or adoption)',
  'What I learned or would do differently',
  'About 2 to 3 minutes, with room for follow-up questions',
  'Honest: a practice or portfolio example is labelled as one',
]

export const questionsFor = (competencies) => QUESTIONS.filter((item) => competencies.includes(item.competency))

const storiesFor = (competencies, stories) => stories.filter((story) => story.competencies.some((id) => competencies.includes(id)))

// Values (or, without a pack, universal competencies) with the stories that cover each.
export function coverage(pack, stories) {
  const rows = pack
    ? pack.values.map((value) => ({ id: value.name, name: value.name, summary: value.summary, competencies: value.competencies }))
    : COMPETENCIES.map((item) => ({ id: item.id, name: item.name, summary: item.hint, competencies: [item.id] }))
  const items = rows.map((row) => ({ ...row, stories: storiesFor(row.competencies, stories) }))
  return { items, covered: items.filter((item) => item.stories.length).length, total: items.length }
}

// The next question: favour competencies the learner has no story for, then ones not practised recently.
// With `weakest`, only values with the fewest stories and practice are drawn from.
export function nextQuestion(pack, stories, previousId, random = Math.random, { weakest = false } = {}) {
  const competencies = weakest ? weakestCompetencies(pack, stories) : pack ? [...new Set(pack.values.flatMap((value) => value.competencies))] : COMPETENCIES.map((item) => item.id)
  const pool = questionsFor(competencies).filter((item) => item.id !== previousId)
  if (!pool.length) return weakest ? nextQuestion(pack, stories, previousId, random) : null
  const gaps = pool.filter((item) => !storiesFor([item.competency], stories).length)
  const list = gaps.length && random() < 0.6 ? gaps : pool
  return list[Math.floor(random() * list.length)]
}

// Status of a value: 'gap' (no story), 'story' (written, not practised) or 'practised'.
export const valueStatus = (item) => (!item.stories.length ? 'gap' : item.stories.some((story) => story.practiced) ? 'practised' : 'story')

// Competencies behind the weakest values: fewest stories, then nothing practised.
export function weakestCompetencies(pack, stories) {
  const items = coverage(pack, stories).items
  const score = (item) => item.stories.length * 2 + item.stories.filter((story) => story.practiced).length
  const low = Math.min(...items.map(score))
  return [...new Set(items.filter((item) => score(item) === low).flatMap((item) => item.competencies))]
}

const words = (text = '') => text.trim().split(/\s+/).filter(Boolean)
export const SPEAKING_WPM = 150

// Gentle, non-blocking hints for a STAR story, plus an estimated speaking time in seconds.
export function storyHints(story) {
  const hints = []
  const spoken = [story.situation, story.task, story.action, story.result, story.learned].join(' ')
  const own = words([story.task, story.action, story.result].join(' ')).map((word) => word.toLowerCase().replace(/[^a-z']/g, ''))
  const we = own.filter((word) => ['we', 'our', 'us', "we've", "we'd"].includes(word)).length
  const i = own.filter((word) => ['i', 'my', 'me', "i've", "i'd", "i'm"].includes(word)).length
  if (we > i) hints.push({ field: 'action', text: `Mostly “we” (${we}) instead of “I” (${i}). Say what you did yourself.` })
  if (story.result?.trim() && !/\d/.test(story.result)) hints.push({ field: 'result', text: 'Add a number to the result: time, cost, rows, errors or a percentage.' })
  const situation = words(story.situation).length
  if (situation > 60) hints.push({ field: 'situation', text: `The situation is ${situation} words. Aim for under 60 so you reach your actions quickly.` })
  const seconds = Math.round((words(spoken).length / SPEAKING_WPM) * 60)
  if (seconds > 180) hints.push({ field: 'action', text: 'Over 3 minutes spoken. Trim the situation and keep the strongest actions.' })
  return { hints, seconds }
}

// Company values that a question practises, for display next to it.
export const valuesFor = (pack, question) => (pack ? pack.values.filter((value) => value.competencies.includes(question.competency)).map((value) => value.name) : [])

export function validatePacks(packs, companyIds) {
  const ids = new Set()
  for (const pack of packs) {
    const where = pack.id || 'pack'
    if (!companyIds.has(pack.id) || ids.has(pack.id)) throw new Error(`${where}: unknown or duplicate company`)
    ids.add(pack.id)
    if (!pack.framework || !sourceUrl(pack.source?.url) || !pack.source.title || !validDate(pack.source.accessedOn)) throw new Error(`${where}: a pack needs a framework name and an official source URL, title and access date`)
    if (pack.guidance && (!sourceUrl(pack.guidance.url) || !pack.guidance.title || !pack.guidance.summary || pack.guidance.summary.length > 220)) throw new Error(`${where}: interview guidance needs a URL, title and short summary`)
    if (pack.note !== undefined && (typeof pack.note !== 'string' || !pack.note || pack.note.length > 300)) throw new Error(`${where}: a caveat note must be short text`)
    if (!pack.values.length || new Set(pack.values.map((value) => value.name)).size !== pack.values.length) throw new Error(`${where}: values must be present and unique`)
    for (const value of pack.values)
      if (!value.name || !value.summary || value.summary.length > 180 || !value.competencies.length || !value.competencies.every((id) => competencyById[id]))
        throw new Error(`${where}: ${value.name} needs a short summary and known competencies`)
  }
  return packs
}
