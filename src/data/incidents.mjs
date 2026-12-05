// Incident labs: production failures to investigate before the answer is shown. Original scenarios written for Stack,
// modelled on common failure patterns; not descriptions of any real company's incident.
const incident = (spec) => ({ provenance: 'Original scenario written for Stack; not a real company incident.', ...spec })

export const incidents = [
  incident({
    id: 'inc-duplicate-revenue',
    title: 'Revenue doubled overnight',
    stack: ['Airflow', 'Snowflake', 'SQL'],
    difficulty: 'Medium',
    minutes: 25,
    page: '07:40. Finance pings #data-oncall: yesterday\'s revenue on the CFO dashboard is ₹4.1 crore. A normal day is about ₹2 crore. The daily orders DAG shows green.',
    impact: 'The CFO dashboard and the 09:00 board summary use this number. Wrong revenue reaching leadership is a severity-1 data incident.',
    architecture: 'Airflow runs load_orders daily at 01:00: (1) COPY the day\'s files from S3 into stg_orders; (2) INSERT INTO fact_orders SELECT ... FROM stg_orders WHERE order_date = {{ ds }}; (3) refresh the revenue dashboard. Task retries: 2, retry delay 10 minutes.',
    clues: [
      {
        title: 'Airflow task history for 2026-11-30',
        kind: 'log',
        body: 'load_orders.insert_fact  try 1  01:07:12 FAILED  (snowflake: Warehouse WH_ETL was suspended mid-query; session terminated after 1,204,331 rows affected)\nload_orders.insert_fact  try 2  01:17:40 SUCCESS (1,204,331 rows affected)\nload_orders.refresh_dashboard  01:19:02 SUCCESS',
      },
      {
        title: 'Row counts',
        kind: 'table',
        columns: ['table', 'order_date', 'rows', 'distinct order_id'],
        rows: [
          ['stg_orders', '2026-11-30', '1,204,331', '1,204,331'],
          ['fact_orders', '2026-11-30', '2,408,662', '1,204,331'],
          ['fact_orders', '2026-11-29', '1,187,902', '1,187,902'],
        ],
      },
      {
        title: 'Snowflake query history for try 1',
        kind: 'log',
        body: 'INSERT INTO fact_orders ...  status: FAILED_WITH_ERROR  rows_inserted: 1,204,331  error: "Statement terminated: warehouse suspended" (autocommit: ON, the INSERT committed before the session was killed)',
      },
    ],
    options: [
      { id: 'retry-append', text: 'The first try committed its rows before failing, and the retry appended them again because the load is a plain INSERT.', correct: true },
      { id: 'source-dupes', text: 'The source system sent every order twice in yesterday\'s files.', why: 'stg_orders has 1,204,331 rows and as many distinct order_ids. The staging data is clean.' },
      { id: 'dashboard-join', text: 'The dashboard query fans out on a join to a dimension with duplicate keys.', why: 'fact_orders itself holds 2× rows for the day, so the problem is in the load, not the dashboard.' },
      { id: 'timezone', text: 'A timezone change moved two days of orders into one day.', why: 'Distinct order_ids for the day match staging exactly; only the row count doubled.' },
    ],
    rootCause: 'The load is not idempotent. Try 1 inserted and committed 1.2 million rows before the warehouse was suspended, so Airflow saw a failure. The retry ran the same INSERT and appended the same rows again. Retries are only safe when the task can run twice with the same result.',
    fix: 'Immediately: delete the day\'s rows and reload once (or dedupe on order_id), then re-run the dashboard refresh and tell finance the corrected number and when it was fixed. Code fix: make the load replace the partition, for example DELETE WHERE order_date = {{ ds }} then INSERT in one transaction, or MERGE on order_id, or INSERT OVERWRITE for the partition.',
    prevention: [
      'Idempotent writes for every task that can retry: partition overwrite or MERGE on the business key.',
      'A uniqueness test on fact_orders.order_id that blocks publishing (write-audit-publish).',
      'A volume anomaly check: alert when a day\'s rows or revenue move more than a threshold from the trailing average.',
      'Run the whole day\'s load in one explicit transaction so partial commits cannot happen.',
    ],
    interviewAnswer: 'Situation: the CFO dashboard showed double revenue with a green DAG. Task: find the cause before the 09:00 board summary. Action: compared fact vs staging counts and distinct keys, saw 2× rows with 1× distinct order_ids, then found the failed try 1 had committed before the warehouse suspended and the retry appended again. Deleted and reloaded the partition, refreshed and informed finance. Then changed the task to an idempotent partition overwrite and added a uniqueness gate and a volume alert. Result: the number was corrected before the meeting and the failure mode cannot recur.',
    followUps: [
      'Why is "the DAG is green" not evidence that the data is right?',
      'Your fix uses DELETE then INSERT. What happens if the job dies between the two statements?',
      'How would the same bug look in Spark writing Parquet with mode("append")?',
    ],
  }),

  incident({
    id: 'inc-spark-skew',
    title: 'A 5-minute Spark job now takes 45 minutes',
    stack: ['Spark', 'Databricks'],
    difficulty: 'Hard',
    minutes: 30,
    page: 'The hourly settlement job (Databricks, 8 workers) used to finish in about 5 minutes. Since Monday it takes 40 to 50 minutes and misses its SLA. Input volume grew only 12%.',
    impact: 'Merchant settlement reports are late every hour; one large merchant has escalated.',
    architecture: 'payments (about 300 million rows a day) JOIN merchants (40,000 rows) for attributes, then JOIN refunds (25 million rows) ON merchant_id, then aggregate by merchant and hour. Spark 3.5, AQE enabled with default settings.',
    clues: [
      {
        title: 'Spark UI, stage 7 (the refunds join)',
        kind: 'table',
        columns: ['metric', 'min', 'median', 'max'],
        rows: [
          ['task duration', '4 s', '11 s', '38 min'],
          ['shuffle read size', '9 MB', '31 MB', '28.7 GB'],
          ['records read', '41 K', '160 K', '612 M'],
        ],
      },
      {
        title: 'Business change log',
        kind: 'log',
        body: 'Monday: a payment aggregator went live as a single merchant_id (M-77001). It now produces about 38% of all payments and 41% of refunds.',
      },
      {
        title: 'Cluster metrics during stage 7',
        kind: 'log',
        body: '199 of 200 tasks finished in under 30 s. One executor at 100% CPU for 38 min with heavy spill to disk; the other 7 workers idle. GC time is normal on the idle executors.',
      },
    ],
    options: [
      { id: 'skew', text: 'Data skew: one merchant_id holds a huge share of rows, so one join partition and its task do most of the work.', correct: true },
      { id: 'memory', text: 'Executors need more memory; the job is spilling because the cluster is too small.', why: 'Seven workers are idle. More memory per executor makes the one hot task a little faster but leaves the cluster idle; the imbalance is the problem.' },
      { id: 'small-files', text: 'Too many small input files are slowing the read stage.', why: 'The slow stage is a shuffle join, and only one task is slow. Small files slow every read task evenly.' },
      { id: 'broadcast-missing', text: 'The merchants join is not broadcast.', why: 'merchants is 40,000 rows and AQE broadcasts it. The slow stage is the refunds join, where both sides are large.' },
    ],
    rootCause: 'Data skew on merchant_id. A sort-merge join hashes every row with the same key to the same partition, so the aggregator\'s 600 million rows land in one task. AQE\'s skew-join handling did not split it because the defaults or the plan shape (aggregation, multiple joins) did not trigger it.',
    fix: 'Confirm AQE skew-join settings (spark.sql.adaptive.skewJoin.enabled, skewedPartitionFactor, skewedPartitionThresholdInBytes) and check the plan shows a skew split. If not: salt the hot key (add a random 0..N suffix on the large side and explode N copies on the other side), or process the hot merchant separately and UNION the results, or pre-aggregate refunds per merchant and hour before joining so the join input shrinks.',
    prevention: [
      'Monitor the task duration max/median ratio per stage and alert when one stage becomes skewed.',
      'Profile key distribution on join keys for new large tenants before go-live.',
      'Aggregate before joining when the output grain allows it.',
    ],
    interviewAnswer: 'I would open the Spark UI first, not the cluster size. One task of 200 reading 28 GB while the median reads 31 MB is classic skew; the business log explained it: an aggregator became one merchant_id with 38% of payments. I verified AQE skew handling in the plan, and where it could not split the partition I salted the hot key (or handled that merchant separately). I would also pre-aggregate refunds per merchant-hour before the join. Then I would add a skew alert so the next big tenant is caught before the SLA breaks.',
    followUps: [
      'Explain salting with a concrete example: what do you add to each side of the join?',
      'Why does adding more executors barely help a skewed stage?',
      'How would you detect skew before it hits production?',
    ],
  }),

  incident({
    id: 'inc-snowflake-credits',
    title: 'Snowflake spend tripled in a week',
    stack: ['Snowflake', 'dbt', 'BI'],
    difficulty: 'Medium',
    minutes: 25,
    page: 'Finance flags that Snowflake credits for the analytics account went from about 40 a day to 125 a day. Nothing "big" was deployed, says the team.',
    impact: 'At this rate the quarter\'s budget runs out in five weeks; the platform lead wants a root cause and a fix by Friday.',
    architecture: 'events table: 6 TB, about 410,000 micro-partitions, naturally ordered by event_ts. A BI dashboard on WH_BI (Medium) refreshes every 5 minutes. dbt models build nightly on WH_ETL.',
    clues: [
      {
        title: 'Credits by warehouse',
        kind: 'table',
        columns: ['warehouse', 'last week (avg/day)', 'this week (avg/day)'],
        rows: [
          ['WH_ETL', '28', '29'],
          ['WH_BI', '12', '96'],
        ],
      },
      {
        title: 'Query profile of the dashboard\'s main query',
        kind: 'log',
        body: "SELECT ... FROM events WHERE TO_VARCHAR(event_ts, 'YYYY-MM-DD') = TO_VARCHAR(CURRENT_DATE, 'YYYY-MM-DD') ...\nPartitions scanned: 409,880 of 411,200. Bytes scanned: 5.9 TB. Execution time: 3 m 40 s. Runs every 5 minutes.",
      },
      {
        title: 'Git history of the dashboard SQL',
        kind: 'log',
        body: "Last Tuesday: 'fix timezone display' changed WHERE event_ts >= CURRENT_DATE AND event_ts < DATEADD(day, 1, CURRENT_DATE) to WHERE TO_VARCHAR(event_ts, 'YYYY-MM-DD') = TO_VARCHAR(CURRENT_DATE, 'YYYY-MM-DD').",
      },
    ],
    options: [
      { id: 'pruning', text: 'Wrapping event_ts in a function stopped partition pruning, so every 5-minute refresh scans the whole 6 TB table.', correct: true },
      { id: 'etl-growth', text: 'Nightly dbt models grew and now take longer.', why: 'WH_ETL credits are flat; the increase is entirely on WH_BI.' },
      { id: 'warehouse-size', text: 'Someone resized WH_BI to X-Large.', why: 'Possible in general, but the profile shows 99.7% of partitions scanned per run: the work itself exploded, not just the rate.' },
      { id: 'result-cache', text: 'The result cache was disabled.', why: 'The data changes every few minutes, so the result cache would not help much here; and the scan size points at pruning.' },
    ],
    rootCause: 'A "harmless" change wrapped the filter column in TO_VARCHAR. Snowflake prunes micro-partitions using min/max metadata on event_ts; a function on the column makes the predicate non-sargable, so pruning fails and each refresh scans about 410,000 partitions instead of a few hundred. At 288 refreshes a day, that is the credit increase.',
    fix: 'Restore a range predicate on the raw column (event_ts >= :day_start AND event_ts < :next_day_start), doing any timezone conversion on the constants, not the column. Check the profile shows a few hundred partitions scanned. Reduce refresh frequency to what users need, set auto-suspend to 60 s, and add a resource monitor with a notify and suspend threshold.',
    prevention: [
      'Code review rule: no functions on filter or join columns of large tables.',
      'A resource monitor per warehouse with alerts at 80% of the daily budget.',
      'A weekly report of the top queries by credits (QUERY_HISTORY) owned by someone.',
    ],
    interviewAnswer: 'I split credits by warehouse first: ETL was flat, BI grew 8×. The dashboard query profile showed 99.7% of partitions scanned every 5 minutes, and git showed the filter had been changed to TO_VARCHAR(event_ts). Functions on the column defeat micro-partition pruning. I restored a range predicate, verified pruning in the profile, cut refresh frequency, set auto-suspend and added a resource monitor. Spend returned to baseline the next day.',
    followUps: [
      'How does micro-partition pruning work, and when would you add a clustering key?',
      'Why is a 5-minute refresh on a Medium warehouse expensive even when queries are fast? (per-second billing with a 60-second minimum, auto-resume)',
      'How would you do the timezone conversion without breaking pruning?',
    ],
  }),

  incident({
    id: 'inc-late-rows',
    title: 'Incremental load silently misses rows',
    stack: ['PostgreSQL', 'Airflow', 'Lakehouse'],
    difficulty: 'Hard',
    minutes: 30,
    page: 'Reconciliation between the source orders database and the lakehouse shows 0.3% fewer orders in the lakehouse every day. No job has failed in weeks.',
    impact: 'Finance reports under-count revenue by about ₹6 lakh a day; audit asks how long it has been happening.',
    architecture: 'An extract runs every 15 minutes: SELECT * FROM orders WHERE updated_at > :last_watermark, then sets last_watermark = MAX(updated_at) of the extracted rows. The source sets updated_at = now() at the start of each transaction. A nightly batch in the source updates orders in large transactions that can run 5 to 10 minutes.',
    clues: [
      {
        title: 'Missing rows sample',
        kind: 'table',
        columns: ['order_id', 'updated_at', 'committed (from source audit log)', 'watermark when the next extract ran'],
        rows: [
          ['O-88121', '02:10:04', '02:17:55', '02:16:30'],
          ['O-88733', '02:10:06', '02:17:55', '02:16:30'],
          ['O-90012', '02:41:10', '02:47:02', '02:46:58'],
        ],
      },
      {
        title: 'Pattern in the missing rows',
        kind: 'log',
        body: '100% of missing rows were written by the nightly batch job. Their updated_at is always 2 to 9 minutes earlier than their commit time. No missing rows come from the web application (short transactions).',
      },
    ],
    options: [
      { id: 'commit-lag', text: 'Rows become visible after the watermark has already moved past their updated_at, because updated_at is set at transaction start but committed minutes later.', correct: true },
      { id: 'timezone', text: 'The extract and the database use different time zones.', why: 'A timezone mismatch would shift whole hours and affect every row, not only the batch job\'s.' },
      { id: 'dedup-bug', text: 'The lakehouse MERGE drops rows as duplicates.', why: 'The rows never appear in the extracts at all; the loss happens before the MERGE.' },
      { id: 'network', text: 'Network errors drop some rows during transfer.', why: 'Transfers are checksummed and the losses are systematic: only long transactions are affected.' },
    ],
    rootCause: 'A high-watermark on a column set at transaction start is unsafe. A long transaction stamps rows at 02:10 but commits at 02:17. Meanwhile a web transaction commits at 02:16:30 and the extract moves the watermark to 02:16:30. When the batch rows become visible they have updated_at 02:10, which is below the watermark, so no future extract picks them up.',
    fix: 'Re-extract with a lookback: WHERE updated_at > :last_watermark - INTERVAL \'30 minutes\' (longer than the longest transaction) and make the load idempotent with MERGE on order_id so overlaps are harmless. Backfill the gap by re-extracting the affected days and reconciling counts. Long term, move to log-based CDC (for example Debezium reading the WAL), which captures changes in commit order.',
    prevention: [
      'Daily row-count and sum reconciliation between source and target, with an alert threshold.',
      'Overlapping watermark windows plus idempotent MERGE for every incremental extract.',
      'Prefer commit-ordered change streams (CDC) over timestamp polling for critical tables.',
    ],
    interviewAnswer: 'No job failed, so I started from reconciliation and looked for a pattern in the missing rows: all came from the nightly batch, and their updated_at was minutes before commit. With a polling watermark, rows committed late under an older timestamp fall behind the watermark forever. I added a 30-minute lookback with an idempotent MERGE, backfilled the affected days and proved it with reconciliation, and proposed log-based CDC for this table.',
    followUps: [
      'Why does the lookback window need an idempotent load?',
      'How long should the lookback be, and how would you measure it?',
      'What does log-based CDC guarantee that timestamp polling cannot?',
    ],
  }),

  incident({
    id: 'inc-json-drift',
    title: 'A mobile release broke the JSON contract',
    stack: ['AWS S3', 'Spark', 'Data quality'],
    difficulty: 'Medium',
    minutes: 20,
    page: 'Product reports that average order value on the growth dashboard dropped 7% overnight. The ingestion job from S3 succeeded.',
    impact: 'A pricing experiment is being judged on this metric; a wrong conclusion could ship a bad price change.',
    architecture: 'Mobile apps post order events as JSON to an API that writes them to S3. A Spark job reads them with spark.read.schema(order_schema).json(path) (default mode PERMISSIVE) and appends to silver.orders.',
    clues: [
      {
        title: 'Null rate of amount in silver.orders',
        kind: 'table',
        columns: ['day', 'rows', 'amount IS NULL'],
        rows: [
          ['2026-11-28', '1,912,004', '0.01%'],
          ['2026-11-29', '1,955,310', '0.01%'],
          ['2026-11-30', '2,001,876', '7.4%'],
        ],
      },
      {
        title: 'Raw S3 sample for a NULL row',
        kind: 'log',
        body: '{"order_id": "A-551", "amount": "1249,00", "currency": "INR", "app_version": "6.2.0", "items": [...]}\nEarlier versions send: "amount": 1249.0',
      },
      {
        title: 'App releases',
        kind: 'log',
        body: '2026-11-30 06:00: Android app 6.2.0 rolled out to 8% of users (localised number formatting).',
      },
    ],
    options: [
      { id: 'drift', text: 'App 6.2.0 sends amount as a localised string; with an explicit numeric schema in PERMISSIVE mode Spark sets it to NULL instead of failing, so the averages silently changed.', correct: true },
      { id: 'real-drop', text: 'Customers really spent less after the price experiment.', why: 'The drop coincides with 7.4% NULL amounts from one app version, not with the experiment start.' },
      { id: 'late-files', text: 'Some S3 files arrived late and were not processed.', why: 'Row counts are normal; values are NULL, not missing.' },
      { id: 'currency', text: 'Some orders switched to a different currency.', why: 'currency is still INR in the bad rows; the amount format changed.' },
    ],
    rootCause: 'Schema drift without a contract. The producer changed the type and format of amount. The reader\'s PERMISSIVE mode turned unparseable values into NULL silently, the job succeeded, and averages ignored NULLs, so the metric moved without any error.',
    fix: 'Quarantine instead of nulling: read with a corrupt-record column or badRecordsPath (Databricks) and route bad rows to a quarantine table; parse the localised amount for 6.2.0 explicitly; backfill the affected day once parsing is fixed; ask the mobile team to roll back or send canonical numbers.',
    prevention: [
      'A data contract for the event (types, formats, required fields) enforced at the API or with a schema registry.',
      'A write-audit-publish gate: block publishing when the NULL rate of key columns exceeds a threshold.',
      'Producer-side contract tests in the mobile CI pipeline.',
    ],
    interviewAnswer: 'A metric moved while the job was green, so I checked data quality before the business story: amount NULLs jumped from 0.01% to 7.4%, all from app 6.2.0, which sends localised strings. PERMISSIVE parsing had nulled them silently. I quarantined bad records, fixed parsing, backfilled and told product the experiment readout was invalid for that day. Then I added a NULL-rate publish gate and pushed for a schema contract with the app team.',
    followUps: [
      'Compare PERMISSIVE, DROPMALFORMED and FAILFAST. When would you choose each?',
      'Who owns a data contract, and how do you enforce it without slowing app releases?',
      'Your NULL-rate gate fires at 03:00. Who gets paged and what do they do?',
    ],
  }),
]

export const incidentById = Object.fromEntries(incidents.map((item) => [item.id, item]))

// state.incidents = { [id]: { notes: [text...], opened: n, choice: optionId|null, firstChoice: optionId|null, fix: text, completed: date|null } }
export function incidentScore(progress = {}) {
  const done = incidents.filter((item) => progress[item.id]?.completed)
  if (!done.length) return null
  const points = incidents.reduce((sum, item) => {
    const entry = progress[item.id]
    if (!entry?.completed) return sum
    const correct = item.options.find((option) => option.id === entry.firstChoice)?.correct
    const extraClues = Math.max(0, (entry.opened || 0) - 2)
    return sum + (correct ? Math.max(0.6, 1 - 0.1 * extraClues) : 0.2)
  }, 0)
  return { value: Math.round((points / incidents.length) * 100), completed: done.length, total: incidents.length }
}

export function validateIncidents(value) {
  const record = (item) => item && typeof item === 'object' && !Array.isArray(item)
  if (!record(value)) throw new Error('Invalid incident progress.')
  for (const [id, entry] of Object.entries(value)) {
    if (!incidentById[id] || !record(entry) || !Array.isArray(entry.notes) || !entry.notes.every((note) => typeof note === 'string' && note.length <= 4000))
      throw new Error('Invalid incident entry.')
    if (!Number.isInteger(entry.opened) || entry.opened < 0 || entry.opened > 10) throw new Error('Invalid incident clue count.')
    for (const key of ['choice', 'firstChoice', 'completed']) if (entry[key] !== undefined && entry[key] !== null && typeof entry[key] !== 'string') throw new Error('Invalid incident field.')
    if (entry.fix !== undefined && (typeof entry.fix !== 'string' || entry.fix.length > 4000)) throw new Error('Invalid incident fix.')
  }
  return value
}
