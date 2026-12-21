// Checks the candidate careers URL of every company in src/data/career/companies.mjs and writes
// public/career-status.json. robots.txt is respected; a page that could not be fetched is recorded as not verified.
// Run: npm run verify:careers
import { writeFile } from 'node:fs/promises'
import robotsParser from 'robots-parser'
import { companies } from '../src/data/career/companies.mjs'

const AGENT = 'StackCareerCheck/1.0 (personal study app; link check only)'
const today = new Date().toISOString().slice(0, 10)
const policies = new Map()
const results = {}

async function allowed(url) {
  const origin = new URL(url).origin
  if (!policies.has(origin)) {
    try {
      const response = await fetch(`${origin}/robots.txt`, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': AGENT } })
      policies.set(origin, response.ok ? robotsParser(`${origin}/robots.txt`, await response.text()) : response.status === 404 ? robotsParser(`${origin}/robots.txt`, '') : null)
    } catch {
      policies.set(origin, null)
    }
  }
  const policy = policies.get(origin)
  return policy ? policy.isAllowed(url, AGENT) !== false : null
}

for (const company of companies) {
  const permitted = await allowed(company.careers)
  if (permitted === false) {
    results[company.id] = { ok: false, status: null, finalUrl: null, checkedOn: today, note: 'robots.txt disallows automated checks; open it yourself.' }
    continue
  }
  try {
    const response = await fetch(company.careers, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': AGENT, Accept: 'text/html' } })
    results[company.id] = {
      ok: response.ok,
      status: response.status,
      finalUrl: response.url,
      checkedOn: today,
      note: response.ok ? (permitted === null ? 'Loaded; robots.txt could not be read.' : 'Loaded.') : `HTTP ${response.status}`,
    }
  } catch (error) {
    results[company.id] = { ok: false, status: null, finalUrl: null, checkedOn: today, note: `Not reachable: ${error.cause?.code || error.name}` }
  }
  process.stdout.write(`${results[company.id].ok ? 'ok ' : 'NO '} ${company.name} ${results[company.id].status ?? ''}\n`)
  await new Promise((resolve) => setTimeout(resolve, 300))
}

await writeFile(new URL('../public/career-status.json', import.meta.url), `${JSON.stringify({ checkedOn: today, results }, null, 1)}\n`)
const ok = Object.values(results).filter((item) => item.ok).length
console.log(`\n${ok}/${companies.length} careers pages loaded on ${today}. Written to public/career-status.json.`)
