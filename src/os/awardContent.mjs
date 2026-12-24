import { BADGE_TARGETS, badges, milestones, nextCheckpoint, streak } from './engine.mjs'
import { unitById } from '../data/os/units.mjs'
import { independentPass, labProblemById, labProblems, problemStats } from '../lab/mastery.mjs'

// Original paraphrases, not translations. Each passage is identified in the dialog, including Plato as the source for Socrates.
const wisdom = {
  consistency: {
    author: 'Marcus Aurelius', portrait: 'marcus-aurelius', work: 'Meditations',
    passages: [
      ['5.9', 'There is joy in returning to a practice you love.'],
      ['5.1', 'Each morning brings another chance to do the work that is yours.'],
      ['5.6', 'A vine bears fruit, then quietly begins the work of another season.'],
      ['5.5', 'Patience and honest effort are already within your reach.'],
      ['5.3', 'Let the worth of the work guide you more than the opinions of others.'],
    ],
  },
  discipline: {
    author: 'Epictetus', portrait: 'epictetus', work: 'Enchiridion',
    passages: [
      ['10', 'Ask what strength this particular challenge gives you a chance to use.'],
      ['1', 'Your next action is yours to choose. Begin there.'],
      ['4', 'Before you begin, picture the obstacles and remember your purpose.'],
      ['5', 'You can reconsider the meaning you give a setback.'],
      ['9', 'An obstacle can change your path without taking away your choice.'],
    ],
  },
  perseverance: {
    author: 'Seneca', portrait: 'seneca', work: 'Letters',
    passages: [
      ['13.2', 'Courage shows itself in the act of getting back up.'],
      ['16.1', 'Steady practice turns a good intention into a lasting resolve.'],
      ['13.1', 'Meeting a real difficulty teaches you what strength you can trust.'],
      ['13.4', 'The difficulties we imagine often outweigh the ones we meet.'],
      ['16.2', 'Look closely at your own progress from more than one angle.'],
    ],
  },
  knowledge: {
    author: 'Socrates', portrait: 'socrates', work: "Plato's Apology",
    passages: [
      ['21d', 'Wisdom leaves room to say, I do not know yet.'],
      ['21b-c', 'Test even a surprising answer by looking for a counterexample.'],
      ['22a', 'A good question is worth pursuing beyond the first answer.'],
      ['22b-c', 'Creating something and understanding how it works are different skills.'],
      ['22d-e', 'Expertise in one craft still leaves much to learn in others.'],
    ],
  },
  mastery: {
    author: 'Aristotle', portrait: 'aristotle', work: 'Nicomachean Ethics',
    passages: [
      ['II.1, 1103a', 'We learn a craft by doing the work of that craft.'],
      ['II.1, 1103b', 'The way you practise shapes the kind of builder you become.'],
      ['II.2, 1104a', 'Good judgement means seeing what this particular case calls for.'],
      ['II.2, 1103b', 'The point of studying how to act is to change what we do.'],
      ['II.1, 1103a14', 'Understanding grows through teaching, experience and time.'],
    ],
  },
  improvement: {
    author: 'Confucius', portrait: 'confucius', work: 'Analects',
    passages: [
      ['2.11', 'Return to what you know and look for something new in it.'],
      ['1.1', 'There is joy in putting what you learn into practice.'],
      ['2.15', 'Let study and reflection sharpen each other.'],
      ['2.13', 'Let your actions lead, and your words follow.'],
      ['2.17', 'Be as clear about what you still need to learn as what you know.'],
    ],
  },
  patience: {
    author: 'Laozi', portrait: 'laozi', work: 'Dao De Jing',
    passages: [
      ['64.2', 'Even the tree you can barely wrap your arms around began as a sprout.'],
      ['63.2', 'Begin a difficult task while its first steps are still small.'],
      ['64.3', 'Bring the same care to the finish that you brought to the start.'],
      ['64.1', 'A little order early on can prevent a great tangle later.'],
      ['63.3', 'Respect the difficulty hidden in a task that looks easy.'],
    ],
  },
}

export const stories = {
  first: {
    theme: 'patience', passage: '64.2', next: 'streak-7', greeting: 'What a start',
    evidence: 'Your first study activity is on the record. Next time, start by recalling one thing you learned.',
  },
  'streak-7': {
    theme: 'consistency', passage: '5.1', next: 'streak-30', greeting: 'A week well earned',
    evidence: 'You built a seven-day study streak. Keep the part of your routine that works on busy days.',
  },
  'streak-30': {
    theme: 'consistency', passage: '5.6', exceptional: true, greeting: 'Look how far you’ve come',
    evidence: 'You reached 30 study days in one streak. Try an early problem again and notice what comes more easily.',
  },
  'sql-lab-10': {
    theme: 'mastery', passage: 'II.1, 1103b', next: 'sql-patterns', greeting: 'Your queries held up',
    evidence: 'You solved ten different SQL problems without help. Pick two and compare how they handle missing values.',
  },
  'py-lab-5': {
    theme: 'discipline', passage: '10', next: 'python-foundation', greeting: 'Five independent solutions',
    evidence: 'Your Python code passed the hidden tests on five problems. Try explaining the cost of your last solution.',
  },
  hash: {
    theme: 'mastery', passage: 'II.1, 1103a', next: 'python-foundation', greeting: 'Patterns well spotted',
    evidence: 'You completed the core problems across six sets, from hash lookups to prefix sums.',
  },
  'sql-50': {
    theme: 'perseverance', passage: '16.1', next: 'sql-advanced', exceptional: true, greeting: 'You saw it through',
    evidence: 'You marked the SQL 50 set complete. Pick a favourite query and explain why it works.',
  },
  modeler: {
    theme: 'knowledge', passage: '22b-c', next: 'modeling-core', greeting: 'Your model has a foundation',
    evidence: 'You passed four modeling checks. Explain how your choice of grain prevents double counting.',
  },
  shuffle: {
    theme: 'knowledge', passage: '21b-c', next: 'spark-core', greeting: 'Well reasoned',
    evidence: 'You passed both Spark checks on shuffles and skew. What would you look for in the slowest task?',
  },
  delta: {
    theme: 'improvement', passage: '2.15', next: 'spark-core', greeting: 'You connected the pieces',
    evidence: 'You passed four Delta Lake checks. Use time travel to show what changed after a merge.',
  },
  snowflake: {
    theme: 'knowledge', passage: '22a', next: 'p2', greeting: 'Five Snowflake checks passed',
    evidence: 'You covered storage, compute, pruning, loading and cost. Explain when a larger warehouse would waste credits.',
  },
  dag: {
    theme: 'discipline', passage: '4', next: 'p2', greeting: 'Your workflow is taking shape',
    evidence: 'You passed three Airflow checks covering architecture, tasks and scheduling. Try explaining how a rerun stays safe.',
  },
  p1: {
    theme: 'mastery', passage: 'II.1, 1103a14', next: 'p2', exceptional: true, greeting: 'You built it',
    evidence: 'You attached proof to every completed lakehouse task. Use it to explain the pipeline from source to output.',
  },
  p2: {
    theme: 'patience', passage: '64.1', next: 'p3', exceptional: true, greeting: 'You documented the whole build',
    evidence: 'Every warehouse task has proof. Trace one order from the source file to the final report.',
  },
  'mock-1': {
    theme: 'discipline', passage: '1', next: 'mock-3', greeting: 'Your first round is in',
    evidence: 'You scored your first mock interview. You now have a starting point for the next round.',
  },
  'mock-3': {
    theme: 'improvement', passage: '2.13', next: 'interview-ready', exceptional: true, greeting: 'You have a comparison now',
    evidence: 'You recorded three mock interviews. Compare your answers and choose one detail to refine.',
  },
  comeback: {
    theme: 'perseverance', passage: '13.2', next: 'streak-7', greeting: 'Welcome back',
    evidence: 'You returned to study after a break. The work you did before still counts.',
  },
  query: {
    theme: 'mastery', passage: 'II.1, 1103a', next: 'sql-foundation', greeting: 'Your query held up',
    evidence: 'You passed a SQL challenge independently, including the cases outside the sample.',
  },
  function: {
    theme: 'knowledge', passage: '21b-c', next: 'python-foundation', greeting: 'You wrote it yourself',
    evidence: 'Your Python solution passed the visible and hidden tests without a hint.',
  },
  repair: {
    theme: 'perseverance', passage: '13.1', greeting: 'You found the fix',
    evidence: 'You passed a previously failed problem without help. Keep the failing input as a regression test.',
  },
  pattern: {
    theme: 'perseverance', passage: '16.2', exceptional: true, greeting: 'You broke the pattern',
    evidence: 'You independently solved a problem after the same error pattern appeared more than once.',
  },
  retained: {
    theme: 'improvement', passage: '2.11', exceptional: true, greeting: 'That skill stayed with you',
    evidence: 'You passed the same challenge independently on two days at least a week apart.',
  },
  windows: {
    theme: 'mastery', passage: 'II.2, 1104a', next: 'sql-patterns', greeting: 'Well framed',
    evidence: 'You solved three window or ranking challenges without help. Explain how a tie changes the result.',
  },
  reconcile: {
    theme: 'knowledge', passage: '21b-c', next: 'sql-advanced', greeting: 'Your totals tell a story',
    evidence: 'You reconciled records across sources in an independently graded SQL solution.',
  },
  reviewer: {
    theme: 'consistency', passage: '5.9', greeting: 'You came back to the material',
    evidence: 'On three different days, you rated a lesson recall Good or Easy. Try explaining it in a new setting.',
  },
  responder: {
    theme: 'discipline', passage: '4', greeting: 'A precise diagnosis',
    evidence: 'You chose the correct cause on your first call in an incident simulation and wrote a repair plan.',
  },
  proof: {
    theme: 'improvement', passage: '2.13', greeting: 'Your work has a record',
    evidence: 'You attached a note or link to a completed project task. Keep the test result alongside it.',
  },
  stream: {
    theme: 'mastery', passage: 'II.2, 1104a', exceptional: true, greeting: 'You followed the stream end to end',
    evidence: 'Every streaming task now has your evidence attached. Explain how a replay avoids counting an event twice.',
  },
}

const groups = {
  Foundations: ['first', 'query', 'function'],
  Consistency: ['streak-7', 'streak-30', 'reviewer'],
  Resilience: ['comeback', 'repair', 'pattern'],
  Engineering: ['p1', 'p2', 'proof', 'stream', 'responder', 'reconcile'],
  Interview: ['mock-1', 'mock-3'],
  Retention: ['retained'],
}

const criteria = {
  first: 'Record your first study activity.',
  'streak-7': 'Reach a seven-day study streak.',
  'sql-lab-10': 'Solve ten distinct SQL problems independently.',
  'py-lab-5': 'Solve five distinct Python problems independently.',
  hash: 'Finish all core problems in the first six DSA sets.',
  'sql-50': 'Finish the LeetCode problems in the first 19 SQL sets.',
  modeler: 'Pass the checks for modeling lessons 2, 3, 4 and 10.',
  shuffle: 'Pass the Spark checks for shuffles and skew.',
  delta: 'Pass the checks for Databricks lessons 2 through 5.',
  snowflake: 'Pass the checks for Snowflake lessons 1 through 5.',
  dag: 'Pass the checks for Airflow lessons 1, 2 and 4.',
  p1: 'Complete every lakehouse task and attach proof to each.',
  p2: 'Complete every warehouse task and attach proof to each.',
  'mock-1': 'Save a scored mock interview.',
  'mock-3': 'Save three scored mock interviews.',
  comeback: 'Return to practice after at least three days away.',
}

export function medalDetails(badge) {
  const category = Object.keys(groups).find((key) => groups[key].includes(badge.id)) || 'Mastery'
  const tier = badge.id === 'retained' ? 'Platinum' : stories[badge.id]?.exceptional ? 'Gold' : category === 'Foundations' ? 'Bronze' : 'Silver'
  return { tier, category, requirement: criteria[badge.id] || badge.why }
}

function nextMilestone(state, date, results, target) {
  const badge = results.find((item) => item.id === target && !item.earned)
  if (badge && BADGE_TARGETS[target]) {
    const value = target === 'mock-3' ? state.mocks.length : streak(state.os, date).current
    const total = BADGE_TARGETS[target]
    return { title: badge.title, label: `${value}/${total}`, percent: (value / total) * 100 }
  }
  const open = milestones(state, date).filter((item) => !item.done)
  const mark = open.find((item) => item.id === target) || nextCheckpoint(open, state.settings.level)
  if (!mark) return null
  const percent = Math.round(mark.progress * 100)
  return { title: mark.title, label: `${percent}%`, percent }
}

function evidenceFor(state, date, id, story) {
  if (id === 'first') {
    const [kind, key] = state.os.events[0].k.split(':')
    const lesson = kind === 'u' && unitById[key]
    if (lesson) return `You studied “${lesson.subtopic}”. Try explaining one example from memory.`
  }
  if (id === 'query' || id === 'function') {
    const skill = id === 'query' ? 'sql' : 'python'
    const pass = state.lab.attempts.find((item) => item.d <= date && independentPass(item) && labProblemById[item.id]?.skill === skill)
    if (pass) return `You solved “${labProblemById[pass.id].title}” without help on all ${pass.total} ${skill === 'sql' ? 'datasets' : 'tests'}, including the hidden ones.`
  }
  if (id === 'retained') {
    const problem = labProblems.find((item) => problemStats(state.lab, item.id, date).resolved)
    if (problem) return `You solved “${problem.title}” without help, then did it again at least a week later.`
  }
  return story.evidence
}

export function awardFor(state, date, id) {
  const results = badges(state, date)
  const badge = results.find((item) => item.id === id && item.earned)
  if (!badge) return null
  const story = stories[id] || { theme: 'improvement', greeting: 'Well earned', evidence: badge.why }
  const { author, portrait, work, passages } = wisdom[story.theme]
  const choices = passages.filter(([ref]) => !state.recentWisdom.includes(`${work} ${ref}`))
  const [section, text] = choices.find(([ref]) => ref === story.passage) || choices[state.acknowledgedBadges.length % choices.length]
  const name = state.settings.name.trim()
  return {
    ...badge,
    ...story,
    ...medalDetails(badge),
    greeting: `${story.greeting}${name ? `, ${name}` : ''}${id === 'first' || id === 'comeback' ? '!' : '.'}`,
    evidence: evidenceFor(state, date, id, story),
    wisdom: { text, author, portrait, source: `${work} ${section}` },
    goal: nextMilestone(state, date, results, story.next),
  }
}
