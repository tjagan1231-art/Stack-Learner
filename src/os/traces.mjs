// Small deterministic traces. These explain operators; they do not run or grade a distributed engine.
const frame = (operation, input, output, why) => ({ operation, input, output, why })
const join = (extra) => {
  const payments = extra ? [1, 1, 2] : [1, 2]
  const result = []
  return [1, 2, 3].map((id) => {
    const matches = payments.flatMap((key, i) => key === id ? [`C${id} + P${i + 1}`] : [])
    result.push(...(matches.length ? matches : [`C${id} + NULL`]))
    return frame(`Match customer C${id}`, payments.map((key, i) => `P${i + 1} → C${key}`), [...result],
      matches.length ? `${matches.length} matching payment rows. A join repeats the customer once per match.` : 'A LEFT JOIN preserves C3. Filtering the right table in WHERE could remove this row.')
  })
}

const totals = (missing, windowed) => {
  const values = [5, missing ? null : 3, 7, 2]
  let total = 0
  return values.map((amount, index) => {
    const input = values.slice(0, index + 1).map((value, i) => `row ${i + 1}: ${value ?? 'NULL'}`)
    total += amount ?? 0
    if (!windowed) return frame('Aggregate one group', input, [`SUM = ${total}`, `COUNT(*) = ${input.length}`, `COUNT(x) = ${values.slice(0, index + 1).filter((v) => v !== null).length}`],
      'GROUP BY produces one row per key. COUNT(*) includes missing amounts; SUM and COUNT(x) ignore them.')
    const from = Math.max(0, index - 1)
    const sum = values.slice(from, index + 1).reduce((s, v) => s + (v ?? 0), 0)
    return frame('ROWS BETWEEN 1 PRECEDING AND CURRENT ROW', input, [`Frame: ${from + 1}–${index + 1}`, `Frame sum: ${sum}`, `Running sum: ${total}`],
      'A window keeps each input row. This frame follows physical rows in a unique order, not elapsed days.')
  })
}

const frequencies = (repeat) => {
  const counts = new Map()
  return ['A', 'B', repeat ? 'A' : 'C', 'A'].map((key) => {
    const before = counts.get(key) || 0
    counts.set(key, before + 1)
    return frame(`counts[${key}] = ${before} + 1`, [`event: ${key}`], [...counts].map(([k, value]) => `${k} → ${value}`),
      'A dictionary lookup updates one bucket. Expected constant work per record; memory grows with distinct keys.')
  })
}

const shuffle = (hot) => {
  const partitions = [0, 0, 0]
  return (hot ? [3, 6, 9, 1, 12, 15] : [1, 2, 3, 4, 5, 6]).map((key) => {
    const dest = key % 3
    partitions[dest]++
    return frame(`Route key ${key} to bucket ${dest}`, [`${key} mod 3`], partitions.map((count, i) => `P${i}: ${count} rows`),
      'A simplified hash, not Spark’s actual partitioner. Compare the largest partition with the median: a single slow task can delay the stage.')
  })
}

const history = (late) => {
  const current = new Map()
  const updates = [['01', 'East'], ['08', 'West'], [late ? '04' : '12', 'North']]
  return updates.map(([day, region]) => {
    current.set(day, region)
    const sorted = [...current].sort(([a], [b]) => a.localeCompare(b))
    const output = sorted.map(([start, value], i) => `${value} [${start}, ${sorted[i + 1]?.[0] || '∞'})`)
    return frame(`Apply day ${day} by effective time`, [`C1 → ${region}`], output,
      'Use an inclusive start and exclusive end. A late change splits a past interval; rebuild affected lookups instead of overwriting the current row.')
  })
}

const replay = (keyed) => {
  const paid = new Map()
  return [['a', 8], ['b', 4], ['a', 8]].map(([id, amount], i) => {
    paid.set(keyed ? id : i, amount)
    return frame(keyed ? 'Upsert by event ID' : 'Append on every delivery', [`${id}: +${amount}`], [`Rows: ${paid.size}`, `Total: ${[...paid.values()].reduce((s, n) => s + n, 0)}`],
      'A retry replays event a. A stable, unique event key makes this identical redelivery harmless; corrections also need version ordering.')
  })
}

const offsets = (early) => [
  frame('Read the next record', ['Partition 0 · offset 7'], ['Committed next: 7', 'Sink: empty'], 'Consumer groups track the next offset separately for each partition.'),
  frame('Simulate a crash', [early ? 'Commit 8 before writing' : 'Write before commit'], early ? ['Next: 8', 'Sink: empty'] : ['Next: 7', 'Sink: event 7'], 'A broker offset and an external sink write are separate unless coordinated.'),
  frame('Restart the consumer', [early ? 'Read from offset 8' : 'Replay offset 7'], early ? ['Event 7 lost'] : ['Event 7 seen twice'], early ? 'The checkpoint skipped an unwritten record.' : 'Commit after a durable write and deduplicate by event ID in the sink.'),
]

const dag = (fail) => [
  frame('Extract the interval', ['Orders', 'Customers'], ['Both landed'], 'Use the logical data interval instead of the current wall clock.'),
  frame('Validate before publishing', ['Check order keys', 'Check foreign keys'], [fail ? 'Orders: failed' : 'Orders: passed', 'Customers: passed'], 'Parallel tasks can succeed or fail separately.'),
  frame('Apply all_success', ['Orders', 'Customers'], [fail ? 'Publish: blocked' : 'Publish: ready'], fail ? 'Repair and rerun the failed partition; avoid republishing the whole history.' : 'All direct upstream tasks passed. Publish the staged data atomically.'),
]

const recovery = (saturated) => {
  const incoming = 100
  const outage = 12
  const backlog = incoming * outage * 60
  const capacity = saturated ? 100 : 250
  const drain = capacity - incoming
  const minutes = drain > 0 ? backlog / drain / 60 : null
  return [
    frame('Measure the backlog', [`Arrivals: ${incoming}/s`, `Consumer down: ${outage} min`], [`Waiting: ${backlog} events`],
      'Assume the log retained all arrivals. Verify the last recoverable offset against the committed source before claiming a recovery point.'),
    frame('Subtract continuing arrivals', [`Consumer: ${capacity}/s`, `Arrivals: ${incoming}/s`], [`Net drain: ${drain}/s`, minutes === null ? 'No catch-up' : `Catch-up: ${minutes} min`],
      'Divide the backlog by spare throughput, not total throughput. With no spare capacity, even a healthy consumer cannot clear the queue.'),
    frame('Check the recovery time objective', ['Target: 30 min', 'Verification: 4 min'], minutes === null ? ['Target missed: backlog persists'] : [`Restored in ${outage + minutes + 4} min`],
      'Start the clock at the outage. Allow for verification before switching readers. This estimate assumes constant rates and no extra retries; compare it with a measured replay.'),
  ]
}

const alias = (copy) => [
  frame('Create a list', ['a = [2]'], ['a → list A: [2]'], 'The name points to a mutable list.'),
  frame('Bind another name', [copy ? 'b = a.copy()' : 'b = a'], [copy ? 'b → list B: [2]' : 'b → list A: [2]'], copy ? 'A shallow copy creates a new outer container.' : 'Assignment shares the object; it does not copy it.'),
  frame('Mutate through b', ['b.append(5)'], [copy ? 'a: [2]' : 'a: [2, 5]', 'b: [2, 5]'], 'Appending changes the list in place. A shallow copy would still share nested objects.'),
]

const capture = (gap) => {
  const ledger = new Map()
  const events = [['A', 1, 10], ['A', 3, null], ['A', 2, 20], ['B', 1, 9]]
  return events.map(([key, version, value], index) => {
    const missing = gap && index === 1
    if (!missing && (ledger.get(key)?.version ?? -1) < version) ledger.set(key, { version, value })
    const total = [...ledger.values()].reduce((sum, row) => sum + (row.value ?? 0), 0)
    return frame('Apply a captured change', [missing ? 'Delete missing from capture' : `${key} v${version}: ${value ?? 'delete'}`],
      [...ledger].map(([id, row]) => `${id} v${row.version}: ${row.value ?? 'deleted'}`).concat(`Live total: ${total}`),
      gap && index >= 1 ? 'A missing source delete cannot be inferred from an upsert. Compare with the source total of 9 at the final boundary and block publication on mismatch.'
        : 'Retain the greatest version per key including deletes. A lower version cannot revive a deleted order.')
  })
}

const retrieval = (staff) => {
  const rows = [['Staff policy', 'staff', 1, 0], ['Returns', 'public', 3, 4], ['Delivery', 'public', 0, 1]]
  const allowed = rows.filter(([, audience]) => staff || audience === 'public')
  const ranked = allowed.map(([id, , x, y]) => ({ id, score: x / Math.hypot(x, y) })).sort((a, b) => b.score - a.score)
  return [
    frame('Restrict the search space', [staff ? 'Audience: staff' : 'Audience: public'], allowed.map(([id]) => id),
      'Determine access before ranking. This example allows staff to see public material too.'),
    frame('Rank by cosine to (1, 0)', allowed.map(([id, , x, y]) => `${id}: (${x}, ${y})`), ranked.map(({ id, score }) => `${id}: ${score}`),
      'Divide the dot product by both lengths. A larger unnormalised vector is not necessarily a better match.'),
    frame('Answer: what is the staff discount?', [`Nearest permitted: ${ranked[0].id}`],
      [ranked[0].id === 'Staff policy' ? '20 percent [rates:v1]' : 'Insufficient evidence'],
      'Only the staff policy supports the claim. Never invent an answer just because a nearest neighbour exists.'),
  ]
}

export const traces = [
  { id: 'join', title: 'LEFT JOIN and fan-out', modes: ['One match', 'Duplicate match'], units: ['dm-02', 'dm-03', 'sp-05'], run: join, lab: 'sql-i15' },
  { id: 'group', title: 'GROUP BY and NULL', modes: ['All present', 'Missing amount'], units: ['sp-06'], run: (v) => totals(v, false), lab: 'sql-f02' },
  { id: 'window', title: 'Sliding window frames', modes: ['All present', 'Missing amount'], units: ['sp-06'], run: (v) => totals(v, true), lab: 'sql-i05' },
  { id: 'alias', title: 'Python references', modes: ['Assignment', 'Shallow copy'], units: ['py-01', 'py-06'], run: alias, lab: 'py-f05' },
  { id: 'map', title: 'Counting with a dictionary', modes: ['New key', 'Repeated key'], units: ['py-02', 'py-04'], run: frequencies, lab: 'py-f01' },
  { id: 'shuffle', title: 'Partition routing and skew', modes: ['Balanced', 'Hot partition'], units: ['sp-01', 'sp-07', 'sp-08', 'sp-11', 'db-12'], run: shuffle, lab: 'sql-i02' },
  { id: 'history', title: 'SCD2 validity timeline', modes: ['In order', 'Late change'], units: ['dm-04', 'db-03', 'dbt-04'], run: history, lab: 'sql-a07' },
  { id: 'replay', title: 'Retry-safe ingestion', modes: ['Append', 'Keyed write'], units: ['dm-06', 'dm-07', 'db-11', 'sf-05', 'af-04', 'dbt-03'], run: replay, lab: 'sql-a02' },
  { id: 'offsets', title: 'Kafka offsets and recovery', modes: ['Write first', 'Commit first'], units: ['aws-10', 'sp-13', 'aws-08'], run: offsets, lab: 'py-f03' },
  { id: 'dag', title: 'DAG dependencies', modes: ['Checks pass', 'One check fails'], units: ['af-01', 'af-02', 'af-07', 'db-10'], run: dag, lab: 'sql-a05' },
  { id: 'recovery', title: 'Recovery under live traffic', modes: ['Spare capacity', 'At capacity'], units: ['af-11', 'aws-12'], run: recovery, lab: 'sql-f12' },
  { id: 'capture', title: 'CDC tombstones and missing changes', modes: ['Complete capture', 'Missing delete'], units: ['plat-01', 'plat-02'], run: capture, lab: 'py-i40' },
  { id: 'retrieval', title: 'Vector search and grounded answers', modes: ['Public reader', 'Staff reader'], units: ['ai-02', 'ai-03', 'ai-04', 'ai-05'], run: retrieval, lab: 'py-i41' },
]
