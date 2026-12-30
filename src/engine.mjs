// Shared date helpers, the saved-state shape, spaced-recall ratings and backup validation.
// The original 88-day calendar scheduler was removed: Stack has no deadline (see src/os/engine.mjs for planning).
import { emptyOs, validateOs } from './os/validate.mjs'
import { emptyLab, validateLab } from './lab/mastery.mjs'
import { emptySim, validateSim } from './data/simulator.mjs'
import { validateIncidents } from './data/incidents.mjs'
import { emptyCareer, validateCareer } from './career/career.mjs'
import { validateSprint } from './os/sprintSettings.mjs'
import { validDate } from './validation.mjs'

// Task states of the original v1 screens. Old backups may still contain them, so validation keeps accepting them.
export const STATES = ['Not started', 'In progress', 'Done', 'Skipped', 'Needs review']

export function addDays(date, count) {
  const value = new Date(`${date}T12:00:00Z`)
  value.setUTCDate(value.getUTCDate() + count)
  return value.toISOString().slice(0, 10)
}
export const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay()
export const localDate = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const mondayOf = (date) => addDays(date, -((weekday(date) + 6) % 7))
export const dates = (from, to) => {
  const result = []
  for (let date = from; date <= to; date = addDays(date, 1)) result.push(date)
  return result
}

const preferences = {
  name: '', goal: 'job-ready', level: 'intermediate', celebrations: true, badgeSound: false,
  theme: 'system', reduceMotion: false, profileSet: false,
}

export function initialState() {
  return {
    version: 1,
    settings: { weekdayTime: '20:30', weekendTime: '09:00', place: 'My desk', timer: 25, weekdayMinutes: 120, weekendMinutes: 360, ...preferences },
    acknowledgedBadges: [],
    pendingBadges: [],
    recentWisdom: [],
    checkins: {},
    tasks: {},
    mastery: {},
    reviews: {},
    recalls: [],
    notes: {},
    milestones: {},
    bullets: {},
    weekly: {},
    mocks: [],
    history: [],
    active: null,
    os: emptyOs(),
    lab: emptyLab(),
    sim: emptySim(),
    incidents: {},
    career: emptyCareer(),
    // Where you stopped inside each step-by-step lesson: { [unitId]: { step, at } }. Never counts as evidence.
    lessons: {},
    // Notes marked important: { [noteKey]: true }. Note text itself lives in `notes`.
    noteFlags: {},
  }
}

// Preference ids, kept here so backup validation does not depend on the planner module (src/os/engine.mjs).
export const GOAL_IDS = ['job-ready', 'interview', 'sql', 'python-spark', 'aws', 'platform', 'ai', 'projects', 'revise']
export const LEVEL_IDS = ['beginner', 'intermediate', 'advanced', 'expert']

export function rateReview(previous = {}, rating, date, confident) {
  const ease = Math.max(
    1.3,
    (previous.ease || 2.5) + ({ Again: -0.2, Hard: -0.15, Good: 0, Easy: 0.15 }[rating] ?? 0),
  )
  const interval =
    rating === 'Again'
      ? 1
      : rating === 'Hard'
        ? Math.max(1, Math.round((previous.interval || 1) * 1.2))
        : rating === 'Easy'
          ? Math.max(4, Math.round((previous.interval || 1) * ease * 1.3))
          : previous.interval
            ? Math.max(3, Math.round(previous.interval * ease))
            : 3
  return {
    interval,
    ease,
    due: addDays(date, interval),
    last: date,
    rating,
    confident,
    attempts: (previous.attempts || 0) + 1,
    successes: (previous.successes || 0) + (['Good', 'Easy'].includes(rating) ? 1 : 0),
  }
}

export const BACKUP_BYTES = 10_000_000

export function checkBackupSize(value) {
  const json = JSON.stringify(value)
  if (json.length > BACKUP_BYTES || (json.length * 3 > BACKUP_BYTES && new TextEncoder().encode(json).byteLength > BACKUP_BYTES))
    throw new Error('Backup exceeds 10 MB.')
}

export function validateBackup(value, { stored = false } = {}) {
  const record = (item) => item && typeof item === 'object' && !Array.isArray(item)
  const strings = (item) => record(item) && Object.values(item).every(entry => typeof entry === 'string')
  const stringList = (item) => Array.isArray(item) && item.every(entry => typeof entry === 'string')
  const optionalText = (item, fields) => fields.every(field => item[field] === undefined || typeof item[field] === 'string')
  const optionalMinutes = (item, fields) => fields.every(field => item[field] === undefined || (Number.isInteger(item[field]) && item[field] >= 10 && item[field] <= 720))
  const blockValid = (block) => record(block) && typeof block.id === 'string' && typeof block.topicId === 'string' && Number.isFinite(block.minutes) && block.minutes > 0 && block.minutes <= 420 && optionalText(block, ['title', 'kind', 'load', 'done', 'exercise', 'next', 'angle'])
  const object = record(value)
  if (!object || value.version !== 1) throw new Error('Unsupported backup version.')
  for (const key of [
    'settings',
    'checkins',
    'tasks',
    'mastery',
    'reviews',
    'notes',
    'milestones',
    'bullets',
    'weekly',
  ])
    if (!value[key] || typeof value[key] !== 'object' || Array.isArray(value[key]))
      throw new Error(`Invalid backup: ${key}`)
  for (const key of ['recalls', 'mocks', 'history'])
    if (!Array.isArray(value[key])) throw new Error(`Invalid backup: ${key}`)
  if (!stored) checkBackupSize(value)
  for (const item of Object.values(value.tasks))
    if (!item || !STATES.includes(item.status)) throw new Error('Invalid task state in backup.')
  for (const item of Object.values(value.checkins))
    if (
      !item ||
      ![item.energy, item.focus, item.mood].every(
        (number) => Number.isInteger(number) && number >= 1 && number <= 5,
      ) ||
      !(item.minutes > 0 && item.minutes <= 420)
    )
      throw new Error('Invalid check-in in backup.')
  if (!optionalText(value.settings, ['weekdayTime', 'weekendTime', 'place']) || ![25, 50].includes(value.settings.timer)) throw new Error('Invalid study settings in backup.')
  if (!optionalMinutes(value.settings, ['weekdayMinutes', 'weekendMinutes'])) throw new Error('Invalid typical study minutes in backup.')
  if (!optionalText(value.settings, ['name']) || (value.settings.name || '').length > 40) throw new Error('Invalid name in backup.')
  for (const key of ['celebrations', 'badgeSound', 'profileSet', 'reduceMotion'])
    if (value.settings[key] !== undefined && typeof value.settings[key] !== 'boolean') throw new Error(`Invalid celebration preferences or settings: ${key}`)
  if (value.settings.theme !== undefined && !['dark', 'light', 'system'].includes(value.settings.theme)) throw new Error('Invalid theme in backup.')
  for (const key of ['coding', 'databases'])
    if (value.settings[key] !== undefined && !['new', 'familiar', 'fluent'].includes(value.settings[key])) throw new Error('Invalid skill familiarity in backup.')
  for (const key of ['acknowledgedBadges', 'pendingBadges', 'recentWisdom']) {
    const ids = value[key]
    if (ids !== undefined && (!stringList(ids) || ids.length > (key === 'recentWisdom' ? 4 : 1000) || ids.some((id) => !id || id.length > 100) || new Set(ids).size !== ids.length))
      throw new Error(`Invalid badge history: ${key}`)
  }
  if ((value.settings.goal !== undefined && !GOAL_IDS.includes(value.settings.goal)) || (value.settings.level !== undefined && !LEVEL_IDS.includes(value.settings.level))) throw new Error('Invalid learning goal or level in backup.')
  if (!validateSprint(value.settings.sprint)) throw new Error('Invalid learning sprint in backup.')
  if (value.lessons !== undefined && (!record(value.lessons) || !Object.values(value.lessons).every((item) => record(item) && Number.isInteger(item.step) && item.step >= 0 && item.step < 20 && validDate(item.at) && (item.edited === undefined || Number.isFinite(item.edited)))))
    throw new Error('Invalid lesson progress in backup.')
  if (value.noteFlags !== undefined && (!record(value.noteFlags) || !Object.values(value.noteFlags).every((flag) => typeof flag === 'boolean'))) throw new Error('Invalid note flags in backup.')
  if (!strings(value.notes) || !strings(value.bullets)) throw new Error('Notes and resume drafts must be text.')
  for (const [date, item] of Object.entries(value.checkins)) if (!validDate(date) || !validDate(item.date) || !optionalText(item, ['time', 'place', 'recoveryUntil'])) throw new Error('Invalid check-in date or intention.')
  for (const item of Object.values(value.tasks)) if (!record(item) || !optionalText(item, ['note', 'at']) || (item.block !== undefined && !blockValid(item.block))) throw new Error('Invalid saved task block.')
  for (const item of Object.values(value.mastery)) if (!record(item) || !optionalText(item, ['evidence', 'date']) || !['explains', 'implements', 'deferred'].every(key => item[key] === undefined || typeof item[key] === 'boolean')) throw new Error('Invalid mastery evidence.')
  for (const item of Object.values(value.reviews)) if (!record(item) || !validDate(item.due) || !['Again', 'Hard', 'Good', 'Easy'].includes(item.rating) || ![item.interval, item.ease, item.attempts, item.successes].every(number => Number.isFinite(number) && number >= 0)) throw new Error('Invalid review record.')
  for (const item of Object.values(value.milestones)) if (!record(item) || typeof item.done !== 'boolean' || typeof item.evidence !== 'string' || !Array.isArray(item.checks) || !item.checks.every(number => Number.isInteger(number) && number >= 0 && number < 100)) throw new Error('Invalid milestone record.')
  for (const item of Object.values(value.weekly)) if (!record(item) || !optionalText(item, ['fragile', 'drop', 'date', 'targetWeek', 'learned', 'independent', 'fixed', 'practice']) || !stringList(item.carry)) throw new Error('Invalid weekly review.')
  for (const item of value.recalls) if (!record(item) || typeof item.id !== 'string' || typeof item.topicId !== 'string' || !validDate(item.due) || (item.completed !== undefined && !validDate(item.completed))) throw new Error('Invalid topic recall.')
  for (const item of value.mocks) if (!record(item) || !validDate(item.date) || !Number.isFinite(item.average) || item.average < 0 || item.average > 4 || !Array.isArray(item.scores) || item.scores.length !== 4 || !item.scores.every(number => Number.isInteger(number) && number >= 0 && number <= 4) || !optionalText(item, ['weakness', 'at'])) throw new Error('Invalid mock assessment.')
  for (const item of value.history) if (!record(item) || typeof item.type !== 'string' || !validDate(item.date) || !optionalText(item, ['note', 'status', 'rating', 'id'])) throw new Error('Invalid activity history.')
  if (value.active != null && (!record(value.active) || !blockValid(value.active.block) || !validDate(value.active.date) || !['focus', 'break'].includes(value.active.mode) || typeof value.active.running !== 'boolean' || ![value.active.duration, value.active.remaining, value.active.startedAt, value.active.focusSeconds].every(number => Number.isFinite(number) && number >= 0))) throw new Error('Invalid active timer.')
  if (value.mockDraft != null) {
    const draft = value.mockDraft
    if (!record(draft) || !stringList(draft.ids) || !draft.ids.length || draft.ids.length > 8 || new Set(draft.ids).size !== draft.ids.length || !strings(draft.answers) || ![20, 45].includes(draft.minutes) || !Number.isFinite(draft.startedAt) || !validDate(draft.date) || typeof draft.submitted !== 'boolean') throw new Error('Invalid active mock.')
    if (!optionalText(draft, ['weakness']) || (draft.scores !== undefined && (!Array.isArray(draft.scores) || draft.scores.length !== 4 || !draft.scores.every((n) => Number.isInteger(n) && n >= 0 && n <= 4)))) throw new Error('Invalid mock rubric.')
  }
  const os = value.os !== undefined ? validateOs(value.os) : emptyOs()
  const lab = value.lab !== undefined ? validateLab(value.lab) : emptyLab()
  const sim = value.sim !== undefined ? validateSim(value.sim, lab) : emptySim()
  const incidents = value.incidents !== undefined ? validateIncidents(value.incidents) : {}
  const career = value.career !== undefined ? validateCareer(value.career) : emptyCareer()
  // Only the preference fields added later get defaults; older settings are kept exactly as saved.
  return { ...initialState(), ...value, settings: { ...preferences, ...value.settings }, os, lab, sim, incidents, career, active: null }
}
