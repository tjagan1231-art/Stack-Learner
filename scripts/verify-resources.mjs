import { writeFile } from 'node:fs/promises'
import robotsParser from 'robots-parser'
import { resources } from '../src/data/curriculum.mjs'
import { verifiedUrls } from '../src/data/os/resources.mjs'

const entries = Object.entries(resources)
const seen = new Set(entries.map(([, resource]) => resource.url))
for (const item of verifiedUrls())
  if (!seen.has(item.url)) {
    seen.add(item.url)
    entries.push([`os:${item.id}`, item])
  }

const policies = new Map()
const results = []
for (const [id, resource] of entries) {
  const origin = new URL(resource.url).origin
  try {
    if (!policies.has(origin)) {
      const robotsUrl = `${origin}/robots.txt`
      const response = await fetch(robotsUrl, { signal: AbortSignal.timeout(20000) })
      if (response.ok) policies.set(origin, robotsParser(robotsUrl, await response.text()))
      else if (response.status === 404) policies.set(origin, robotsParser(robotsUrl, ''))
      else throw new Error(`Robots check returned ${response.status}; page not fetched`)
    }
    if (policies.get(origin).isAllowed(resource.url, 'GitHub-Copilot') === false)
      throw new Error('Automated access disallowed; manually verify this link')
    const response = await fetch(resource.url, {
      signal: AbortSignal.timeout(25000),
      headers: { 'User-Agent': 'GitHub-Copilot resource-link-check' },
    })
    const body = await response.text()
    const title =
      body
        .match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
        ?.replace(/\s+/g, ' ')
        .trim() || ''
    const blocked = /access denied|just a moment|browser isolation|bad server certificate/i.test(
      title,
    )
    const item = {
      id,
      url: resource.url,
      finalUrl: response.url,
      status: response.status,
      title,
      checkedAt: new Date().toISOString(),
      verified: response.ok && !blocked,
      note: blocked
        ? 'Access-block page; content not verified'
        : 'HTTP/content availability check; features remain version-specific',
    }
    results.push(item)
    console.log(
      `${id}: ${item.verified ? 'OK' : 'UNVERIFIED'} ${item.status} ${title.slice(0, 80)}`,
    )
  } catch (error) {
    results.push({
      id,
      url: resource.url,
      checkedAt: new Date().toISOString(),
      verified: false,
      note: error.message,
    })
    console.log(`${id}: UNVERIFIED ${error.message}`)
  }
}
const checkOnly = process.argv.includes('--check-only')
if (!checkOnly) {
  await writeFile(
    new URL('../public/resource-status.json', import.meta.url),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2),
  )
}
console.log(
  `${results.filter((value) => value.verified).length}/${results.length} links verified. ${checkOnly ? 'Saved report unchanged.' : 'Report: public/resource-status.json'}`,
)
