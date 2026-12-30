// STAR story bank for behavioural rounds: state.career.stories = { [id]: story }. Pure functions so the rules run
// under node --test. A deleted story keeps a timestamped tombstone, so a merge with an older copy from another
// device cannot bring it back.
export const STORY_LIMIT = 200
export const STORY_TEXT = { title: 120, situation: 1500, task: 1500, action: 3000, result: 1500, learned: 1500 }
export const STORY_COMPETENCIES = 6

const record = (item) => item && typeof item === 'object' && !Array.isArray(item)

export function validateStories(value) {
  if (!record(value) || Object.keys(value).length > STORY_LIMIT * 2) throw new Error('Invalid story bank.')
  for (const [id, story] of Object.entries(value)) {
    const ok =
      id.length <= 100 &&
      record(story) &&
      Number.isFinite(story.updatedAt) &&
      (story.deleted === undefined || typeof story.deleted === 'boolean') &&
      (story.deleted ||
        (Object.entries(STORY_TEXT).every(([field, max]) => story[field] === undefined || (typeof story[field] === 'string' && story[field].length <= max)) &&
          Array.isArray(story.competencies) &&
          story.competencies.length <= STORY_COMPETENCIES &&
          story.competencies.every((item) => typeof item === 'string' && item.length <= 40) &&
          (story.practiced === undefined || /^\d{4}-\d{2}-\d{2}$/.test(story.practiced))))
    if (!ok) throw new Error('Invalid STAR story.')
  }
  return value
}

export const liveStories = (career) =>
  Object.entries(career?.stories || {})
    .filter(([, story]) => !story.deleted)
    .map(([id, story]) => ({ id, ...story }))
    .sort((a, b) => b.updatedAt - a.updatedAt)

// Keeps the newest tombstones only, so live stories plus tombstones always stay within the validated size.
function prune(stories) {
  const old = Object.entries(stories)
    .filter(([, story]) => story.deleted)
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
    .slice(STORY_LIMIT)
  if (!old.length) return stories
  const kept = { ...stories }
  for (const [id] of old) delete kept[id]
  return kept
}

const withStories = (state, stories) => ({ ...state, career: { ...state.career, stories: prune(stories) } })

export function saveStory(state, id, fields, now) {
  const stories = state.career.stories || {}
  if (!stories[id] && liveStories(state.career).length >= STORY_LIMIT) throw new Error(`The story bank holds up to ${STORY_LIMIT} stories. Delete one first.`)
  const story = { competencies: [...new Set(fields.competencies || [])].slice(0, STORY_COMPETENCIES), updatedAt: now }
  for (const [field, max] of Object.entries(STORY_TEXT)) story[field] = String(fields[field] || '').slice(0, max)
  if (stories[id]?.practiced) story.practiced = stories[id].practiced
  return withStories(state, { ...stories, [id]: story })
}

export const deleteStory = (state, id, now) => withStories(state, { ...state.career.stories, [id]: { deleted: true, updatedAt: now } })

export function markPracticed(state, id, date, now) {
  const story = state.career.stories?.[id]
  if (!story || story.deleted) return state
  return withStories(state, { ...state.career.stories, [id]: { ...story, practiced: date, updatedAt: now } })
}

// Per story, the later edit wins; on a tie the copy treated as newer wins.
export function mergeStories(older = {}, newer = {}) {
  const merged = { ...older }
  for (const [id, story] of Object.entries(newer)) if (!merged[id] || story.updatedAt >= merged[id].updatedAt) merged[id] = story
  return prune(merged)
}
