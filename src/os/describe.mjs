// Turns a plan block into the seven answers the Home screen must give:
// what, why, how long, which resource, which problem, when it is mastered (and readiness is shown alongside).
import { unitById } from '../data/os/units.mjs'
import { dsaDays } from '../data/os/dsa.mjs'
import { sqlDays } from '../data/os/sql.mjs'
import { taskById, projectMeta } from '../data/os/projectTasks.mjs'
import { resources, watchFor, kits, SKILLS } from '../data/os/resources.mjs'
import { MOCKS, problemIndex, coreProblems, recallTarget } from './engine.mjs'
import { labProblemById } from '../lab/mastery.mjs'
import { conceptById } from '../data/lab/concepts.mjs'

export const tierLabel = { must: 'Must know', good: 'Good to know', optional: 'Optional' }
const dsaById = Object.fromEntries(dsaDays.map((day) => [day.id, day]))
const sqlById = Object.fromEntries(sqlDays.map((day) => [day.id, day]))
export const skillName = (id) => SKILLS.find((skill) => skill.id === id)?.name || id
const asLink = (problem) => problem && { title: `${problem.num ? `${problem.num}. ` : ''}${problem.title}`, url: problem.url, note: problem.level }

export function describe(block, has = () => false) {
  switch (block.kind) {
    case 'lab': {
      const problem = labProblemById[block.problemId]
      const lab = problem.skill === 'sql' ? 'SQL Lab' : 'Python Lab'
      return {
        label: block.review ? `${lab} re-solve` : lab,
        title: problem.title,
        tier: 'must',
        why: block.review
          ? 'Spaced re-solve from a blank editor. Solving again after a gap is what makes the pattern available in an interview.'
          : `Practise ${problem.concepts.map((id) => conceptById[id]?.name || id).join(', ')}. Pass hidden tests without help to complete this step.`,
        minutes: block.minutes,
        resource: null,
        problem: { title: problem.prompt },
        mastered: `All visible and hidden tests pass without hints, within ${problem.minutes} minutes.`,
      }
    }
    case 'learn': {
      const unit = unitById[block.unitId]
      return {
        label: block.stretch ? 'Stretch topic' : 'Learn',
        title: `${unit.topic}: ${unit.subtopic}`,
        tier: unit.tier,
        why: `${tierLabel[unit.tier]}. Interviewers ask: "${unit.interview[0]}"`,
        minutes: block.minutes,
        resource: resources[unit.read[0]],
        watch: watchFor(unit.skill, unit.watch),
        problem: { title: unit.code },
        mastered: unit.check,
        outcome: unit.outcome,
      }
    }
    case 'sprint': {
      const kit = kits[block.skill]
      return {
        label: 'Weak-skill sprint',
        title: `Sprint: ${skillName(block.skill)}`,
        tier: 'must',
        why: 'Your lowest readiness skill gets the spare slot. Fixing the weakest area raises overall readiness fastest.',
        minutes: block.minutes,
        resource: resources[kit.docs],
        problem: { title: block.unitIds.length ? `Re-answer: ${unitById[block.unitIds[0]].check}` : 'Learn the first unlearned topic in this skill.' },
        mastered: 'You can answer each mastery check from memory.',
      }
    }
    case 'dsa': {
      const day = dsaById[block.dsaId]
      const next = coreProblems(day).find((problem) => !has(`p:${problem.id}`)) || coreProblems(day)[0]
      return {
        label: block.stretch ? 'DSA stretch' : 'DSA',
        title: `DSA: ${day.topic}`,
        tier: day.tier,
        why: `${day.importance} importance for DE interviews. ${day.why}`,
        minutes: block.minutes,
        resource: day.watch || resources['neetcode-roadmap'],
        problem: asLink(next),
        mastered: `${day.outcome} Re-solve from a blank editor on Sunday.`,
      }
    }
    case 'dsa-resolve':
    case 'sql-resolve': {
      const next = block.problemIds.map((id) => problemIndex[id]).find((problem) => !has(`r:${problem.id}`))
      const dsa = block.kind === 'dsa-resolve'
      return {
        label: dsa ? 'DSA re-solve' : 'SQL re-solve',
        title: dsa ? 'Re-solve DSA from memory' : 'Timed SQL re-solve',
        tier: 'must',
        why: 'Retrieval practice: solving again after a gap is what makes patterns available under interview pressure.',
        minutes: block.minutes,
        resource: dsa ? resources['neetcode-practice'] : resources['lc-sql50'],
        problem: asLink(next) || { title: 'Nothing due yet. Use the time on the next topic.' },
        mastered: dsa ? 'Each solved in 15 minutes without hints.' : 'Each solved in 10 minutes and explained out loud.',
      }
    }
    case 'sql': {
      const day = sqlById[block.sqlId]
      const next = day.problems.find((problem) => !has(`p:${problem.id}`)) || day.problems[0]
      return {
        label: 'SQL',
        title: `SQL: ${day.topic}`,
        tier: day.tier,
        why: `Real problem: ${day.industry}`,
        minutes: block.minutes,
        resource: resources[day.read],
        problem: asLink(next),
        mastered: day.outcome,
      }
    }
    case 'revise': {
      const unit = unitById[block.unitIds[0]]
      return {
        label: 'Revise',
        title: unit ? `Recall: ${block.unitIds.map((id) => unitById[id].subtopic).join(', ')}` : 'Recall cards',
        tier: 'must',
        why: 'Spaced revision: each lesson comes back after 1, 3, 7, 14, 30 and 60 days while you recall it well, and sooner when you do not.',
        minutes: block.minutes,
        resource: unit ? resources[unit.read[0]] : null,
        problem: { title: unit ? `From memory: ${unit.check}` : `Rate ${recallTarget(block)} cards in Interview > Recall.` },
        mastered: 'You answered from memory and rated it honestly.',
      }
    }
    case 'project': {
      const chunk = block.chunks.find((item) => !has(`t:${item.taskId}`)) || block.chunks[0]
      if (!chunk)
        return {
          label: 'Project buffer',
          title: block.polish ? 'Polish projects and rehearse the walkthrough' : 'Project buffer',
          tier: 'must',
          why: 'Finished, explained projects are your strongest interview evidence.',
          minutes: block.minutes,
          resource: null,
          problem: { title: 'Finish open checklist items, improve README, record a 3-minute walkthrough.' },
          mastered: 'README explains the problem, design, results and trade-offs.',
        }
      const task = taskById[chunk.taskId]
      const meta = projectMeta[task.project]
      const step = task.checklist.find((_, i) => !has(`c:${task.id}:${i}`))
      return {
        label: block.sprint ? 'Project sprint' : 'Project',
        title: `${meta.code}: ${task.title}`,
        tier: 'must',
        why: `${meta.name} (${meta.stack}). A shipped project is proof, not a claim.`,
        minutes: block.minutes,
        resource: null,
        problem: { title: step ? `Next step: ${step}` : task.deliverable },
        mastered: `Proof: ${task.proof}`,
      }
    }
    case 'drill':
      return {
        label: 'Interview drill',
        title: `Say ${recallTarget(block)} answers out loud`,
        tier: 'must',
        why: 'Explaining out loud is a separate skill from knowing; it is what interviews test.',
        minutes: block.minutes,
        resource: null,
        problem: { title: `Interview > Recall: rate ${recallTarget(block)} cards honestly.` },
        mastered: 'Most cards rated Good or Easy.',
      }
    case 'mock': {
      const mock = MOCKS.find((item) => item.id === block.mockId)
      return {
        label: 'Mock interview',
        title: `Timed self-mock: ${mock.title}`,
        tier: 'must',
        why: 'Write your answers, compare them with the examples and save your rubric. Coding in the mock panel is graded separately.',
        minutes: block.minutes,
        resource: null,
        problem: { title: mock.focus },
        mastered: 'Rubric average of 3 or more out of 4.',
      }
    }
    default:
      return { label: block.kind, title: block.kind, minutes: block.minutes, why: '', mastered: '' }
  }
}
