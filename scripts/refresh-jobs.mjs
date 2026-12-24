// Refreshes Data Engineer openings in India from PUBLIC job-board APIs (Greenhouse, Lever, Ashby, SmartRecruiters).
// These endpoints exist so third parties can list a company's openings; no login, no scraping of private pages.
// Writes public/intel/jobs.json with the fetch date, source URL per posting and skill frequencies.
//   npm run refresh:jobs              fetch boards listed in src/data/career/boards.mjs
//   npm run refresh:jobs -- --probe   try slug variants for every company and print boards that answer with postings
import { mkdir, writeFile } from 'node:fs/promises'
import { boards } from '../src/data/career/boards.mjs'
import { companies } from '../src/data/career/companies.mjs'

const AGENT = 'StackJobRefresh/1.0 (personal study app)'
const today = new Date().toISOString().slice(0, 10)
const TITLE = /data engineer|dataops engineer|data platform|analytics engineer|big data|\betl\b|pyspark|databricks|snowflake developer|data infrastructure|(software engineer|sde|developer)[^,]{0,30}\bdata\b/i
const INDIA = /india|bengaluru|bangalore|hyderabad|chennai|pune|mumbai|gurugram|gurgaon|noida|delhi|kolkata|kochi/i
const SKILLS = {
  sql: /\bsql\b/i, python: /\bpython\b/i, spark: /\bspark|pyspark\b/i, databricks: /databricks/i, snowflake: /snowflake/i, dbt: /\bdbt\b/i,
  airflow: /airflow/i, kafka: /kafka/i, aws: /\baws\b|amazon web services|\bs3\b|\bglue\b|\bemr\b/i, azure: /azure/i, gcp: /\bgcp\b|bigquery/i,
  scala: /\bscala\b/i, java: /\bjava\b(?!\s+script)/i, flink: /\bflink\b/i, iceberg: /iceberg/i, delta: /delta lake/i, terraform: /terraform/i, docker: /docker|kubernetes/i,
}

const api = {
  greenhouse: (token) => `https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`,
  lever: (token) => `https://api.lever.co/v0/postings/${token}?mode=json`,
  ashby: (token) => `https://api.ashbyhq.com/posting-api/job-board/${token}?includeCompensation=true`,
  smartrecruiters: (token) => `https://api.smartrecruiters.com/v1/companies/${token}/postings?limit=100&country=in`,
}
const decode = (html = '') => html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/<[^>]+>/g, ' ')

function normalise(ats, data) {
  if (ats === 'greenhouse')
    return (data.jobs || []).map((job) => ({ id: String(job.id), title: job.title, location: job.location?.name || '', url: job.absolute_url, updatedOn: job.updated_at?.slice(0, 10) || null, text: decode(job.content) }))
  if (ats === 'lever')
    return (Array.isArray(data) ? data : []).map((job) => ({ id: job.id, title: job.text, location: job.categories?.location || '', url: job.hostedUrl, updatedOn: job.createdAt ? new Date(job.createdAt).toISOString().slice(0, 10) : null, text: [job.descriptionPlain, ...(job.lists || []).map((section) => decode(section.content))].join(' ') }))
  if (ats === 'ashby')
    return (data.jobs || []).map((job) => ({ id: job.id, title: job.title, location: [job.location, ...(job.secondaryLocations || []).map((item) => item.location)].join(', '), url: job.jobUrl, updatedOn: job.publishedAt?.slice(0, 10) || null, text: job.descriptionPlain || '' }))
  return (data.content || []).map((job) => ({ id: job.id, title: job.name, location: [job.location?.city, job.location?.country === 'in' ? 'India' : job.location?.country].filter(Boolean).join(', '), url: `https://jobs.smartrecruiters.com/${job.company?.identifier}/${job.id}`, updatedOn: job.releasedDate?.slice(0, 10) || null, text: '' }))
}

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': AGENT, Accept: 'application/json' } })
  if (!response.ok) return { ok: false, status: response.status }
  try {
    return { ok: true, status: response.status, data: await response.json() }
  } catch {
    return { ok: false, status: response.status }
  }
}

if (process.argv.includes('--probe')) {
  const variants = (company) => [...new Set([company.id.replace(/-/g, ''), company.id, company.name.toLowerCase().replace(/[^a-z0-9]/g, '')])]
  for (const company of companies)
    for (const token of variants(company))
      for (const ats of Object.keys(api)) {
        const result = await getJson(api[ats](token))
        const postings = result.ok ? normalise(ats, result.data) : []
        if (postings.length) console.log(`FOUND ${company.id} ${ats} ${token} postings=${postings.length} india-data=${postings.filter((job) => TITLE.test(job.title) && INDIA.test(job.location)).length}`)
        await new Promise((resolve) => setTimeout(resolve, 150))
      }
  process.exit(0)
}

const jobs = []
const sources = []
for (const board of boards) {
  const url = api[board.ats](board.token)
  const result = await getJson(url)
  if (!result.ok) throw new Error(`Cannot refresh ${board.companyId} (HTTP ${result.status}). Keeping the previous snapshot.`)
  const postings = normalise(board.ats, result.data)
  if (board.ats === 'smartrecruiters') {
    while (postings.length < result.data.totalFound) {
      const page = await getJson(`${url}&offset=${postings.length}`)
      if (!page.ok || page.data.offset !== postings.length || !page.data.content?.length)
        throw new Error(`Incomplete ${board.companyId} board at offset ${postings.length}. Keeping the previous snapshot.`)
      postings.push(...normalise(board.ats, page.data))
    }
  }
  const company = companies.find((item) => item.id === board.companyId)
  const relevant = postings.filter((job) => TITLE.test(job.title) && !/learning & development|recruiter|sales executive|growth manager|sap master data|senior data scientist/i.test(job.title) && INDIA.test(job.location))
  sources.push({ companyId: board.companyId, ats: board.ats, url, ok: result.ok, status: result.status, postings: postings.length, relevant: relevant.length })
  for (const job of relevant) {
    if (board.ats === 'smartrecruiters') {
      const detail = await getJson(`https://api.smartrecruiters.com/v1/companies/${board.token}/postings/${job.id}`)
      if (!detail.ok) throw new Error(`Cannot load ${job.url} (HTTP ${detail.status}). Keeping the previous snapshot.`)
      job.url = detail.data.postingUrl || job.url
      const sections = detail.data.jobAd?.sections
      job.text = decode([sections?.jobDescription?.text, sections?.qualifications?.text].join(' '))
    }
    jobs.push({
      key: `${board.companyId}:${job.id}`,
      companyId: board.companyId,
      company: company?.name || board.companyId,
      title: job.title.trim(),
      location: job.location,
      url: job.url,
      updatedOn: job.updatedOn,
      fetchedOn: today,
      source: `${board.ats} public job board`,
      skills: Object.entries(SKILLS).filter(([, pattern]) => pattern.test(`${job.title} ${job.text}`)).map(([skill]) => skill),
    })
  }
}
const frequency = Object.fromEntries(Object.keys(SKILLS).map((skill) => [skill, jobs.filter((job) => job.skills.includes(skill)).length]))
await mkdir(new URL('../public/intel/', import.meta.url), { recursive: true })
await writeFile(new URL('../public/intel/jobs.json', import.meta.url), `${JSON.stringify({ fetchedOn: today, sources, frequency, jobs }, null, 1)}\n`)
console.log(`${jobs.length} relevant openings from ${sources.filter((item) => item.ok).length}/${sources.length} boards. Written to public/intel/jobs.json.`)
