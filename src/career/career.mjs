// Career intelligence: target companies, saved jobs and (only after you switch it on) an application tracker.
// Pure functions over state.career. Company facts live in src/data/career/*.mjs with sources; nothing here invents data.
import { validDate, reportDate, sourceUrl } from '../validation.mjs'
import { SKILLS } from '../data/os/resources.mjs'
import { validateStories } from './stories.mjs'
export const MODES = { explore: 'Explore and prepare', apply: 'Application ready' }
export const COMPANY_STATUSES = [
  ['interested', 'Interested'],
  ['high-priority', 'High priority'],
  ['preparing', 'Preparing'],
  ['ready', 'Ready to apply'],
  ['application-started', 'Application started'],
  ['applied', 'Applied'],
  ['interviewing', 'Interviewing'],
  ['offer', 'Offer received'],
  ['not-interested', 'Not interested'],
]
export const APPLICATION_STAGES = [
  'Saved', 'Preparing', 'Ready to apply', 'Referral requested', 'Applied', 'Recruiter screening', 'Online assessment',
  'Technical round 1', 'Technical round 2', 'System design', 'Managerial round', 'HR', 'Offer', 'Rejected', 'Withdrawn', 'On hold',
]
export const LOCATIONS = ['Bengaluru', 'Hyderabad', 'Chennai', 'Pune', 'Mumbai', 'Gurugram', 'Noida', 'Delhi NCR', 'Kolkata', 'Kochi', 'Remote India']
// Skills a company's job descriptions can ask for, using Stack's readiness skill ids.
export const FOCUS_SKILLS = SKILLS.map((skill) => skill.id)

export const emptyCareer = () => ({ mode: 'explore', companies: {}, jobs: {}, applications: [], resumes: [], reports: [], stories: {}, prefs: { locations: [], targetMin: 12 } })

export function twoYearFit(job) {
  if (!Number.isFinite(job.minYears)) return 'unknown'
  if (job.minYears > 2 || (job.maxYears != null && job.maxYears < 2)) return 'outside'
  return job.track === 'Data engineering' ? 'direct' : 'related'
}

// Interview readiness for a company: your evidence-based readiness weighted by what its loop emphasises.
export function interviewReadiness(company, readinessSkills) {
  const focus = company.focus || { sql: 0.3, python: 0.2, modeling: 0.1, dsa: 0.15, spark: 0.15, aws: 0.1 }
  const value = Object.fromEntries(readinessSkills.map((skill) => [skill.id, skill.value]))
  const total = Object.values(focus).reduce((sum, weight) => sum + weight, 0)
  const score = Object.entries(focus).reduce((sum, [skill, weight]) => sum + weight * (value[skill] ?? 0), 0) / total
  const gaps = Object.entries(focus)
    .filter(([skill]) => (value[skill] ?? 0) < 60)
    .sort((a, b) => b[1] - a[1])
    .map(([skill]) => skill)
  return { value: Math.round(score), gaps }
}

// Profile compatibility: share of the skills a company or job asks for that you have demonstrated (readiness >= 45%).
export function profileCompatibility(required = [], readinessSkills) {
  if (!required.length) return { value: null, have: [], missing: [] }
  const value = Object.fromEntries(readinessSkills.map((skill) => [skill.id, skill.value]))
  const have = required.filter((skill) => (value[skill] ?? 0) >= 45)
  return { value: Math.round((have.length / required.length) * 100), have, missing: required.filter((skill) => !have.includes(skill)) }
}

// Compensation suitability compares sourced evidence for comparable experience with your target band.
export function compensationFit(evidence = [], target = {}) {
  const relevant = evidence.filter((item) => !['senior', 'unclear'].includes(item.experienceFit) && [item.typicalLpa, item.minLpa, item.maxLpa].some(Number.isFinite))
  if (!relevant.length) return { label: 'Unknown', value: null, basis: 'No sourced figure for comparable experience yet.' }
  const point = (item) => (Number.isFinite(item.typicalLpa) ? item.typicalLpa : ([item.minLpa, item.maxLpa].filter(Number.isFinite).reduce((a, b) => a + b, 0) / [item.minLpa, item.maxLpa].filter(Number.isFinite).length))
  const sorted = relevant.map(point).sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const typical = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
  let label = 'Sourced'
  if (Number.isFinite(target.min) && !Number.isFinite(target.max)) {
    const meets = relevant.every((item) => (item.minLpa ?? item.typicalLpa ?? -Infinity) >= target.min)
    const below = relevant.every((item) => (item.maxLpa ?? item.typicalLpa ?? Infinity) < target.min)
    label = meets ? 'Meets target' : below ? 'Below target' : 'Check range'
  } else if (Number.isFinite(target.min) && Number.isFinite(target.max)) {
    label = typical >= target.min ? (typical <= target.max ? 'In range' : 'Above range') : typical >= target.min * 0.8 ? 'Near range' : 'Below range'
  }
  return { label, value: Math.round(typical * 10) / 10, basis: `Median of ${relevant.length} sourced figure(s) for comparable experience.` }
}

// A: credible pay evidence near the target, roles at your experience and enough readiness; B: worth building toward; C: stretch.
export function priorityClass(company, readinessSkills, target) {
  const comp = compensationFit(company.compensation, target)
  const ready = interviewReadiness(company, readinessSkills).value
  const payNear = ['Meets target', 'In range', 'Above range', 'Near range'].includes(comp.label)
  if (company.experienceFit === 'stretch') return { id: 'C', label: 'Stretch target', why: 'You marked the role as a stretch. Compare its requirements with your project evidence.' }
  if ((payNear || comp.label === 'Sourced') && company.experienceFit === 'fits' && ready >= 60) return { id: 'A', label: 'Strong target', why: 'You recorded a comparable role, sourced compensation and practice evidence for the expected skills.' }
  if (company.experienceFit === 'fits' && comp.label === 'Below target') return { id: 'B', label: 'Check compensation', why: 'The role fits your experience, but the sourced pay is below your minimum.' }
  if (payNear || company.experienceFit === 'fits') return { id: 'B', label: 'Build skills and target', why: ready >= 60 ? 'Promising, but pay evidence or experience fit is not confirmed yet.' : 'Good fit on paper; close the readiness gaps first.' }
  return { id: 'C', label: 'Stretch or unverified', why: 'Not enough sourced evidence of matching roles or pay yet.' }
}

export function validateCareer(value) {
  const record = (item) => item && typeof item === 'object' && !Array.isArray(item)
  const text = (item, max = 4000) => item === undefined || (typeof item === 'string' && item.length <= max)
  const date = (item) => item == null || item === '' || validDate(item)
  if (!record(value) || !Object.keys(MODES).includes(value.mode)) throw new Error('Invalid career data.')
  if (!record(value.companies) || !record(value.jobs) || !Array.isArray(value.applications) || !Array.isArray(value.resumes) || !record(value.prefs)) throw new Error('Invalid career data.')
  const statuses = COMPANY_STATUSES.map(([id]) => id)
  const evidenceValid = (item) =>
    record(item) &&
    text(item.roleTitle, 200) &&
    text(item.experienceBand, 100) &&
    text(item.note, 1000) &&
    sourceUrl(item.sourceUrl) &&
    date(item.pageDate) &&
    ['minLpa', 'typicalLpa', 'maxLpa'].every((key) => item[key] === undefined || item[key] === null || (Number.isFinite(item[key]) && item[key] >= 0 && item[key] <= 500)) &&
    (item.experienceFit === undefined || ['comparable', 'senior', 'unclear'].includes(item.experienceFit))
  for (const entry of Object.values(value.companies))
    if (
      !record(entry) ||
      (entry.status !== undefined && !statuses.includes(entry.status)) ||
      !text(entry.notes) ||
      (entry.bookmarked !== undefined && typeof entry.bookmarked !== 'boolean') ||
      (entry.experienceFit !== undefined && !['fits', 'stretch', 'unknown'].includes(entry.experienceFit)) ||
      (entry.compensation !== undefined && (!Array.isArray(entry.compensation) || entry.compensation.length > 30 || !entry.compensation.every(evidenceValid))) ||
      (entry.required !== undefined && (!Array.isArray(entry.required) || !entry.required.every((item) => typeof item === 'string'))) ||
      (entry.locations !== undefined && (!Array.isArray(entry.locations) || !entry.locations.every((item) => typeof item === 'string')))
    )
      throw new Error('Invalid company entry.')
  if (value.reports !== undefined && (!Array.isArray(value.reports) || value.reports.length > 500 || !value.reports.every((item) =>
    record(item) && typeof item.id === 'string' && typeof item.prompt === 'string' && text(item.prompt, 2000) &&
    typeof item.company === 'string' && text(item.company, 100) && sourceUrl(item.url) && reportDate(item.reportedDate) && validDate(item.accessedOn))))
    throw new Error('Invalid reported question.')
  for (const job of Object.values(value.jobs))
    if (!record(job) || !text(job.title, 300) || !text(job.company, 200) || !text(job.url, 1000) || !text(job.notes) || !text(job.location, 300) ||
      !date(job.savedOn) || !date(job.closesOn) || !date(job.postedOn) || !date(job.fetchedOn) || !date(job.checkedOn) ||
      !date(job.updatedOn) || !text(job.track, 100) || !text(job.resumeId, 200) || !text(job.source, 300) || !text(job.companyId, 200) ||
      (job.minYears !== undefined && (!Number.isFinite(job.minYears) || job.minYears < 0 || !job.track || !job.checkedOn || !sourceUrl(job.url))) ||
      (job.maxYears !== undefined && (!Number.isFinite(job.maxYears) || !(job.maxYears >= job.minYears))) ||
      (job.skills !== undefined && (!Array.isArray(job.skills) || !job.skills.every((skill) => typeof skill === 'string')))) throw new Error('Invalid saved job.')
  if (value.applications.length > 500) throw new Error('Too many applications.')
  for (const item of value.applications)
    if (
      !record(item) ||
      typeof item.id !== 'string' ||
      !APPLICATION_STAGES.includes(item.stage) ||
      !text(item.company, 200) ||
      !text(item.role, 300) ||
      !text(item.url, 1000) ||
      !text(item.resume) || !text(item.compensation) ||
      !text(item.notes) ||
      !date(item.appliedOn) ||
      !date(item.followUp) ||
      (item.interviews !== undefined && (!Array.isArray(item.interviews) || !item.interviews.every((round) => record(round) && date(round.date) && text(round.round, 200) && text(round.feedback))))
    )
      throw new Error('Invalid application record.')
  if (value.resumes.length > 20 || !value.resumes.every((item) => record(item) && typeof item.id === 'string' && text(item.name, 120) && text(item.text, 20_000))) throw new Error('Invalid resume version.')
  if (value.stories !== undefined) validateStories(value.stories)
  const prefs = value.prefs
  if ((prefs.locations && (!Array.isArray(prefs.locations) || !prefs.locations.every((item) => typeof item === 'string'))) || ![prefs.targetMin, prefs.targetMax].every((item) => item === undefined || (Number.isFinite(item) && item >= 0 && item <= 500)))
    throw new Error('Invalid career preferences.')
  return { ...emptyCareer(), ...value, prefs: { ...emptyCareer().prefs, ...prefs } }
}
