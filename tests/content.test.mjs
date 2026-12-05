import test from 'node:test'
import assert from 'node:assert/strict'
import { topics, phases, resources } from '../src/data/curriculum.mjs'
import { questions, comparisons } from '../src/data/questions.mjs'
import { projects, designs } from '../src/data/projects.mjs'

test('curriculum has six phases, unique topics, valid prerequisites and usable lesson fields', () => {
  assert.equal(phases.length, 6)
  const ids = new Set(topics.map((topic) => topic.id))
  assert.equal(ids.size, topics.length)
  for (const topic of topics) {
    assert.equal(topic.hierarchy.length, 4, topic.id)
    assert.ok(resources[topic.resource], topic.id)
    assert.ok(
      topic.prerequisites.every((id) => ids.has(id)),
      topic.id,
    )
    for (const field of ['exercise', 'done', 'failure', 'performance', 'angle'])
      assert.ok(topic[field].length > 20, `${topic.id}:${field}`)
  }
})
test('the curriculum keeps core Snowflake and Databricks depth', () => {
  assert.ok(
    topics.filter((topic) => topic.area === 'Snowflake' && topic.priority === 'Core').length >= 7,
  )
  assert.ok(
    topics.filter((topic) => topic.area === 'Databricks' && topic.priority === 'Core').length >= 7,
  )
})

test('at least 100 unique interview cards with concrete answers and valid links', () => {
  assert.ok(questions.length >= 100)
  assert.equal(new Set(questions.map((question) => question.id)).size, questions.length)
  assert.equal(new Set(questions.map((question) => question.prompt)).size, questions.length)
  for (const question of questions) {
    assert.ok(topics.some((topic) => topic.id === question.topicId))
    assert.ok([1, 2, 3, 4].includes(question.level))
    assert.ok(resources[question.resource])
    for (const field of ['prompt', 'spoken', 'deeper', 'tradeoff', 'followup', 'avoid'])
      assert.ok(question[field]?.length > 15, `${question.id}:${field}`)
  }
  assert.ok(comparisons.every(([, id]) => questions.some((question) => question.id === id)))
})

test('projects include evidence-gated milestones and ten distinct design briefs', () => {
  assert.equal(projects.length, 2)
  assert.equal(designs.length, 10)
  assert.equal(
    new Set(projects.flatMap((project) => project.milestones.map((item) => item.id))).size,
    16,
  )
  for (const project of projects) {
    assert.ok(project.local.length > 100 && project.cloud.length > 100)
    assert.ok(
      project.resume.every((bullet) =>
        project.milestones.some((item) => item.id === bullet.milestone),
      ),
    )
    assert.ok(
      project.milestones.every(
        (item) => item.steps.length >= 3 && item.test && item.failure && item.evidence,
      ),
    )
  }
})
