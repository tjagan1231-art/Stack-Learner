// SQL Lab advanced problems: idempotent loads, late data, fraud rules, rewrites and data quality.
// Original problems written for Stack. DML problems are checked by running the learner's statements and then `check`;
// idempotent problems run the learner's statements twice, as a retried pipeline would.
import { sqlProblem } from './sqlKit.mjs'

export const advanced = [
  sqlProblem({
    id: 'sql-a01',
    title: 'Idempotent SCD Type 2 customer load',
    level: 'advanced',
    difficulty: 'Hard',
    domain: 'warehousing',
    kind: 'dml',
    idempotent: true,
    concepts: ['scd2', 'null-logic', 'anti-join'],
    minutes: 30,
    context: 'dim_customer keeps history: one current row per customer (valid_to = 9999-12-31, is_current = true) plus closed versions. Each day stg_customer holds the latest attributes for some customers. The job is retried after failures, so running it twice must not change the result.',
    prompt: 'Write the statements that apply stg_customer to dim_customer as SCD Type 2. New customer: insert a current row valid from load_date. Changed city or segment (a NULL counts as a value): close the current row (valid_to = load_date − 1 day, is_current = false) and insert a new current row valid from load_date. Unchanged: do nothing. Your statements will be run twice.',
    tables: [
      { name: 'dim_customer', columns: [['customer_id', 'int'], ['city', 'text'], ['segment', 'text'], ['valid_from', 'date'], ['valid_to', 'date'], ['is_current', 'boolean']], note: 'SCD Type 2 dimension.' },
      { name: 'stg_customer', columns: [['customer_id', 'int'], ['city', 'text'], ['segment', 'text'], ['load_date', 'date']], note: 'Today\'s extract; at most one row per customer.' },
    ],
    check: 'SELECT customer_id, city, segment, valid_from, valid_to, is_current FROM dim_customer ORDER BY customer_id, valid_from;',
    datasets: [
      {
        name: 'Sample',
        rows: {
          dim_customer: [
            [1, 'Pune', 'RETAIL', '2026-01-01', '9999-12-31', true], [2, 'Delhi', null, '2026-01-01', '9999-12-31', true],
            [3, 'Chennai', 'GOLD', '2026-01-01', '2026-03-31', false], [3, 'Mumbai', 'GOLD', '2026-04-01', '9999-12-31', true],
          ],
          stg_customer: [[1, 'Pune', 'RETAIL', '2026-06-01'], [2, 'Delhi', 'GOLD', '2026-06-01'], [3, 'Bengaluru', 'GOLD', '2026-06-01'], [4, 'Kochi', 'RETAIL', '2026-06-01']],
        },
      },
      {
        name: 'Change back and NULL to NULL',
        hidden: true,
        note: 'Returning to an old value is still a change; NULL to NULL is not.',
        rows: {
          dim_customer: [[5, 'Goa', null, '2026-02-01', '9999-12-31', true], [6, 'Agra', 'GOLD', '2026-01-01', '2026-04-30', false], [6, 'Noida', 'GOLD', '2026-05-01', '9999-12-31', true]],
          stg_customer: [[5, 'Goa', null, '2026-07-01'], [6, 'Agra', 'GOLD', '2026-07-01']],
        },
      },
    ],
    solution: `-- 1. Close the current version of customers whose attributes changed.
UPDATE dim_customer d
SET valid_to = s.load_date - 1,
    is_current = false
FROM stg_customer s
WHERE d.customer_id = s.customer_id
  AND d.is_current
  AND (d.city IS DISTINCT FROM s.city OR d.segment IS DISTINCT FROM s.segment);

-- 2. Insert a current version for customers that now have none (new or just closed).
INSERT INTO dim_customer (customer_id, city, segment, valid_from, valid_to, is_current)
SELECT s.customer_id, s.city, s.segment, s.load_date, DATE '9999-12-31', true
FROM stg_customer s
WHERE NOT EXISTS (
  SELECT 1 FROM dim_customer d
  WHERE d.customer_id = s.customer_id AND d.is_current
);`,
    explanation: 'Step 1 closes only rows that really changed, using IS DISTINCT FROM so NULL to GOLD counts. Step 2 inserts for every staging customer without a current row: new customers and the ones just closed. On a rerun nothing differs from the current rows, so step 1 updates nothing and step 2 inserts nothing. That is idempotency by design, not by luck.',
    mistakes: [
      { id: 'null-unsafe', label: 'Change detection with <> missed NULL changes', sql: `UPDATE dim_customer d SET valid_to = s.load_date - 1, is_current = false FROM stg_customer s WHERE d.customer_id = s.customer_id AND d.is_current AND (d.city <> s.city OR d.segment <> s.segment); INSERT INTO dim_customer (customer_id, city, segment, valid_from, valid_to, is_current) SELECT s.customer_id, s.city, s.segment, s.load_date, DATE '9999-12-31', true FROM stg_customer s WHERE NOT EXISTS (SELECT 1 FROM dim_customer d WHERE d.customer_id = s.customer_id AND d.is_current);`, explain: 'NULL <> \'GOLD\' is unknown, so customer 2\'s change was never recorded. Use IS DISTINCT FROM (or compare hashes of COALESCEd columns).' },
      { id: 'rerun-duplicates', label: 'Correct once, duplicated on rerun', sql: `UPDATE dim_customer d SET valid_to = s.load_date - 1, is_current = false FROM stg_customer s WHERE d.customer_id = s.customer_id AND d.is_current AND (d.city IS DISTINCT FROM s.city OR d.segment IS DISTINCT FROM s.segment); INSERT INTO dim_customer (customer_id, city, segment, valid_from, valid_to, is_current) SELECT s.customer_id, s.city, s.segment, s.load_date, DATE '9999-12-31', true FROM stg_customer s WHERE EXISTS (SELECT 1 FROM dim_customer d WHERE d.customer_id = s.customer_id AND d.valid_to = s.load_date - 1) OR NOT EXISTS (SELECT 1 FROM dim_customer d WHERE d.customer_id = s.customer_id);`, explain: 'Finding "rows I just closed" by valid_to = load_date − 1 is still true on the second run, so new versions are inserted again. Guard inserts on the target\'s current state, not on side effects of the first run.' },
      { id: 'no-change-detection', label: 'Versioned unchanged customers', sql: `UPDATE dim_customer d SET valid_to = s.load_date - 1, is_current = false FROM stg_customer s WHERE d.customer_id = s.customer_id AND d.is_current AND d.valid_from < s.load_date; INSERT INTO dim_customer (customer_id, city, segment, valid_from, valid_to, is_current) SELECT s.customer_id, s.city, s.segment, s.load_date, DATE '9999-12-31', true FROM stg_customer s WHERE NOT EXISTS (SELECT 1 FROM dim_customer d WHERE d.customer_id = s.customer_id AND d.is_current);`, explain: 'Customer 1 did not change but got a new version. Without change detection the dimension grows every day and history becomes noise.' },
    ],
    hints: ['Split the work into two statements: close changed current rows, then insert missing current rows.', 'Which comparison treats NULL → GOLD as a change?', 'After the first run, what does dim_customer look like? Make sure the second run finds nothing to do.'],
    edgeCases: ['NULL to value', 'Value back to an old value', 'NULL to NULL', 'Rerun of the same load'],
    followUps: ['Write the same load as a single MERGE. Why is SCD2 awkward in one MERGE statement?', 'Two loads arrive out of order (June 2 processed before June 1). What breaks and how do you prevent it?', 'Facts must join to the version valid at transaction time. Write that join.', 'How do dbt snapshots implement this, and what does the check strategy compare?'],
    performance: 'Comparing every column is expensive on wide dimensions; teams store a hash of the tracked columns (md5 of the concatenated, COALESCEd values) and compare hashes.',
    dialects: { snowflake: 'Same two statements work (UPDATE ... FROM). Snowflake MERGE cannot both update and insert for the same source row, which is why SCD2 is two steps or uses a union trick.', mysql: 'UPDATE dim_customer d JOIN stg_customer s ON ... SET ...; NULL-safe comparison is NOT (a <=> b).' },
    rubric: ['NULL-safe change detection', 'Idempotent on rerun', 'Correct valid_to arithmetic', 'Explains retries and out-of-order loads'],
  }),

  sqlProblem({
    id: 'sql-a02',
    title: 'Late-arriving payment status upsert',
    level: 'advanced',
    difficulty: 'Hard',
    domain: 'payments',
    kind: 'dml',
    idempotent: true,
    concepts: ['merge-upsert', 'dedup'],
    minutes: 25,
    context: 'fact_payment_status holds the latest known status per payment. Each micro-batch in stg_status_events may contain several events for one payment, and events older than what the table already has (late arrivals). The batch can be replayed.',
    prompt: 'Apply stg_status_events to fact_payment_status: take the latest event per payment in the batch; insert payments that do not exist; update existing rows only if the incoming status_ts is strictly newer. Your statements will be run twice.',
    tables: [
      { name: 'fact_payment_status', columns: [['payment_id', 'int primary key'], ['status', 'text'], ['status_ts', 'timestamp']], note: 'One row per payment.' },
      { name: 'stg_status_events', columns: [['payment_id', 'int'], ['status', 'text'], ['status_ts', 'timestamp']], note: 'The incoming batch.' },
    ],
    check: 'SELECT payment_id, status, status_ts FROM fact_payment_status ORDER BY payment_id;',
    datasets: [
      {
        name: 'Sample',
        rows: {
          fact_payment_status: [[1, 'AUTHORIZED', '2026-11-01 10:00:00'], [2, 'CAPTURED', '2026-11-01 11:00:00'], [3, 'CREATED', '2026-11-01 12:00:00']],
          stg_status_events: [
            [1, 'CAPTURED', '2026-11-01 10:05:00'], [1, 'SETTLED', '2026-11-01 18:00:00'], [2, 'AUTHORIZED', '2026-11-01 10:50:00'],
            [3, 'FAILED', '2026-11-01 12:00:00'], [4, 'CREATED', '2026-11-01 13:00:00'], [4, 'AUTHORIZED', '2026-11-01 13:01:00'],
          ],
        },
      },
      { name: 'Only late events', hidden: true, rows: { fact_payment_status: [[9, 'SETTLED', '2026-11-05 18:00:00']], stg_status_events: [[9, 'CREATED', '2026-11-05 09:00:00'], [9, 'CAPTURED', '2026-11-05 09:05:00']] } },
    ],
    solution: `MERGE INTO fact_payment_status f
USING (
  SELECT DISTINCT ON (payment_id) payment_id, status, status_ts
  FROM stg_status_events
  ORDER BY payment_id, status_ts DESC
) s
ON f.payment_id = s.payment_id
WHEN MATCHED AND s.status_ts > f.status_ts THEN
  UPDATE SET status = s.status, status_ts = s.status_ts
WHEN NOT MATCHED THEN
  INSERT (payment_id, status, status_ts) VALUES (s.payment_id, s.status, s.status_ts);`,
    explanation: 'De-duplicating the source first gives MERGE at most one source row per target row (otherwise it errors). The guard s.status_ts > f.status_ts makes late or replayed events harmless, which is what makes the load idempotent and order-independent.',
    alternatives: [
      {
        title: 'INSERT ... ON CONFLICT',
        sql: `INSERT INTO fact_payment_status AS f (payment_id, status, status_ts)
SELECT payment_id, status, status_ts
FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY payment_id ORDER BY status_ts DESC) AS rn
  FROM stg_status_events
) s
WHERE rn = 1
ON CONFLICT (payment_id) DO UPDATE
SET status = EXCLUDED.status, status_ts = EXCLUDED.status_ts
WHERE EXCLUDED.status_ts > f.status_ts;`,
        note: 'PostgreSQL upsert; needs a unique constraint on payment_id. Same newer-wins guard.',
      },
    ],
    mistakes: [
      { id: 'no-newer-check', label: 'Late events overwrote newer status', sql: `MERGE INTO fact_payment_status f USING (SELECT DISTINCT ON (payment_id) payment_id, status, status_ts FROM stg_status_events ORDER BY payment_id, status_ts DESC) s ON f.payment_id = s.payment_id WHEN MATCHED THEN UPDATE SET status = s.status, status_ts = s.status_ts WHEN NOT MATCHED THEN INSERT (payment_id, status, status_ts) VALUES (s.payment_id, s.status, s.status_ts);`, explain: 'Payment 2 went back from CAPTURED to an older AUTHORIZED. Without a newer-wins guard, arrival order decides the state.' },
      { id: 'earliest-in-batch', label: 'Kept the earliest event of the batch', sql: `MERGE INTO fact_payment_status f USING (SELECT DISTINCT ON (payment_id) payment_id, status, status_ts FROM stg_status_events ORDER BY payment_id, status_ts ASC) s ON f.payment_id = s.payment_id WHEN MATCHED AND s.status_ts > f.status_ts THEN UPDATE SET status = s.status, status_ts = s.status_ts WHEN NOT MATCHED THEN INSERT (payment_id, status, status_ts) VALUES (s.payment_id, s.status, s.status_ts);`, explain: 'The batch must be reduced to its latest event per key; ordering the de-duplication ascending keeps the oldest.' },
    ],
    hints: ['MERGE fails if two source rows match the same target row. Reduce the batch to one row per payment first.', 'When should an existing row be updated? Compare timestamps.', 'Run your statements twice in your head. Does the second run change anything?'],
    edgeCases: ['Several events per payment in one batch', 'Event older than the stored state', 'Event with the same timestamp as the stored state', 'Replay of the same batch'],
    followUps: ['Two events for one payment share the same status_ts. How do you break the tie deterministically?', 'How would you do this in Databricks with Delta MERGE and Structured Streaming foreachBatch?', 'Why is "newer wins" safer than "last write wins" for a streaming pipeline?'],
    performance: 'MERGE scans the target on the join key; on Delta or Iceberg, partition or cluster the target so the MERGE only rewrites files that contain the batch\'s keys.',
    dialects: { snowflake: 'MERGE with WHEN MATCHED AND s.status_ts > f.status_ts is supported; de-duplicate with QUALIFY.', mysql: 'No MERGE: INSERT ... ON DUPLICATE KEY UPDATE status = IF(VALUES(status_ts) > status_ts, VALUES(status), status), ...' },
    rubric: ['Source de-duplicated', 'Newer-wins guard', 'Idempotent replay', 'Explains ordering and ties'],
  }),

  sqlProblem({
    id: 'sql-a03',
    title: 'Card velocity rule: three merchants in an hour',
    level: 'advanced',
    difficulty: 'Hard',
    domain: 'fraud',
    concepts: ['time-window-join', 'aggregation'],
    minutes: 25,
    context: 'A common card-testing pattern is a stolen card used at many different merchants in a short time. The rule flags a card that pays at least 3 distinct merchants within any 60-minute window.',
    prompt: 'Return the card_id of every card with at least 3 distinct merchant_ids among transactions whose txn_ts lies in [t, t + 60 minutes] for some transaction time t of that card (both ends inclusive). Any row order.',
    tables: [{ name: 'card_txns', columns: [['txn_id', 'int'], ['card_id', 'text'], ['merchant_id', 'int'], ['txn_ts', 'timestamp']], note: 'One row per card transaction.' }],
    datasets: [
      {
        name: 'Sample',
        rows: {
          card_txns: [
            [1, 'C1', 1, '2026-11-01 10:00:00'], [2, 'C1', 2, '2026-11-01 10:20:00'], [3, 'C1', 3, '2026-11-01 10:59:00'],
            [4, 'C2', 1, '2026-11-01 10:50:00'], [5, 'C2', 2, '2026-11-01 11:10:00'], [6, 'C2', 3, '2026-11-01 11:40:00'],
            [7, 'C3', 1, '2026-11-01 09:00:00'], [8, 'C3', 1, '2026-11-01 09:30:00'], [9, 'C3', 2, '2026-11-01 09:45:00'], [10, 'C3', 3, '2026-11-01 10:30:00'],
            [11, 'C4', 1, '2026-11-01 08:00:00'], [12, 'C4', 1, '2026-11-01 08:10:00'], [13, 'C4', 1, '2026-11-01 08:20:00'], [14, 'C4', 2, '2026-11-01 08:30:00'],
            [15, 'C5', 1, '2026-11-01 12:00:00'], [16, 'C5', 2, '2026-11-01 13:01:00'], [17, 'C5', 3, '2026-11-01 14:02:00'],
          ],
        },
      },
      { name: 'Spread over two hours', hidden: true, rows: { card_txns: [[1, 'D1', 1, '2026-11-02 10:00:00'], [2, 'D1', 2, '2026-11-02 10:45:00'], [3, 'D1', 3, '2026-11-02 11:30:00']] } },
    ],
    solution: `SELECT DISTINCT a.card_id
FROM card_txns a
JOIN card_txns b
  ON b.card_id = a.card_id
 AND b.txn_ts >= a.txn_ts
 AND b.txn_ts <= a.txn_ts + INTERVAL '60 minutes'
GROUP BY a.card_id, a.txn_id
HAVING COUNT(DISTINCT b.merchant_id) >= 3;`,
    explanation: 'Every transaction anchors a window starting at its own time. Any 60-minute window that contains 3 merchants also contains one that starts at its first transaction, so anchoring on transactions is complete. COUNT(DISTINCT ...) cannot be a window function in PostgreSQL, which is why this uses a bounded self-join.',
    mistakes: [
      { id: 'clock-hour', label: 'Grouped by clock hour', sql: `SELECT DISTINCT card_id FROM card_txns GROUP BY card_id, date_trunc('hour', txn_ts) HAVING COUNT(DISTINCT merchant_id) >= 3;`, explain: 'Clock hours are not sliding windows: C2\'s burst runs 10:50 to 11:40 and straddles the hour. Fraudsters do not respect the clock.' },
      { id: 'count-txns', label: 'Counted transactions, not distinct merchants', sql: `SELECT DISTINCT a.card_id FROM card_txns a JOIN card_txns b ON b.card_id = a.card_id AND b.txn_ts >= a.txn_ts AND b.txn_ts <= a.txn_ts + INTERVAL '60 minutes' GROUP BY a.card_id, a.txn_id HAVING COUNT(*) >= 3;`, explain: 'C4 made 4 purchases at only 2 merchants. The rule is about distinct merchants.' },
      { id: 'exclusive-end', label: 'Excluded the 60-minute boundary', sql: `SELECT DISTINCT a.card_id FROM card_txns a JOIN card_txns b ON b.card_id = a.card_id AND b.txn_ts >= a.txn_ts AND b.txn_ts < a.txn_ts + INTERVAL '60 minutes' GROUP BY a.card_id, a.txn_id HAVING COUNT(DISTINCT b.merchant_id) >= 3;`, explain: 'The window includes both ends. C3\'s third merchant is exactly 60 minutes after 09:30.' },
    ],
    hints: ['A sliding window can start at any transaction of the card.', 'Join each transaction to the same card\'s transactions in the next 60 minutes.', 'Count distinct merchants per anchor transaction and keep cards where any anchor reaches 3.'],
    edgeCases: ['Window across a clock hour', 'Exactly 60 minutes', 'Repeated merchant', 'Spread just too far apart'],
    followUps: ['A card has 50,000 transactions a day (a merchant aggregator). What happens to this self-join and how do you bound it?', 'Implement the rule in a streaming engine (Flink or Spark) with low latency. What state do you keep?', 'How would you measure false positives before turning the rule on?'],
    performance: 'The self-join is bounded by card and time, so with an index or clustering on (card_id, txn_ts) each anchor reads only its window. Unbounded per-card self-joins are quadratic.',
    dialects: { snowflake: 'Same self-join; Snowflake also lacks COUNT(DISTINCT) as a sliding window, but supports MATCH_RECOGNIZE.', mysql: 'Same self-join with DATE_ADD(a.txn_ts, INTERVAL 60 MINUTE).' },
    rubric: ['Sliding window, not clock buckets', 'Distinct merchants', 'Inclusive boundary', 'Discusses bounding the join'],
  }),

  sqlProblem({
    id: 'sql-a04',
    title: 'Rewrite a slow report to read payments once',
    level: 'advanced',
    difficulty: 'Medium',
    domain: 'payments',
    concepts: ['optimization', 'conditional-agg', 'joins'],
    minutes: 20,
    requireEfficiency: true,
    context: 'This merchant report runs three correlated subqueries per merchant, so the payments table is read again and again:\n\nSELECT m.merchant_id, m.name,\n  (SELECT COALESCE(SUM(p.amount), 0) FROM payments p WHERE p.merchant_id = m.merchant_id AND p.status = \'SUCCESS\') AS success_amount,\n  (SELECT COUNT(*) FROM payments p WHERE p.merchant_id = m.merchant_id AND p.status = \'FAILED\') AS failed_count,\n  (SELECT MAX(p.created_at) FROM payments p WHERE p.merchant_id = m.merchant_id) AS last_payment_at\nFROM merchants m;',
    prompt: 'Return exactly the same columns and values for every merchant (0 amounts and counts, NULL last_payment_at when a merchant has no payments), but read payments only once and without correlated subqueries. The grader checks the query plan.',
    tables: [
      { name: 'merchants', columns: [['merchant_id', 'int'], ['name', 'text']], note: 'One row per merchant.' },
      { name: 'payments', columns: [['payment_id', 'int'], ['merchant_id', 'int'], ['amount', 'numeric(12,2)'], ['status', 'text'], ['created_at', 'timestamp']], note: 'One row per payment.' },
    ],
    datasets: [
      {
        name: 'Sample',
        rows: {
          merchants: [[10, 'Chai Point'], [11, 'Dosa Hub'], [12, 'BookNest'], [13, 'New Merchant']],
          payments: [
            [1, 10, 500, 'SUCCESS', '2026-11-01 09:00:00'], [2, 10, 300, 'FAILED', '2026-11-01 10:00:00'], [3, 10, 200, 'SUCCESS', '2026-11-02 08:00:00'],
            [4, 11, 900, 'FAILED', '2026-11-01 11:00:00'], [5, 11, 100, 'FAILED', '2026-11-03 12:00:00'], [6, 12, 450, 'SUCCESS', '2026-11-02 13:00:00'], [7, 12, 50, 'PENDING', '2026-11-04 14:00:00'],
          ],
        },
      },
      { name: 'Payments for an unknown merchant', hidden: true, note: 'Payments whose merchant is not in merchants must not create rows.', rows: { merchants: [[20, 'Only']], payments: [[1, 20, 10, 'SUCCESS', '2026-11-05 09:00:00'], [2, 99, 999, 'SUCCESS', '2026-11-05 09:00:00']] } },
    ],
    solution: `SELECT m.merchant_id,
       m.name,
       COALESCE(a.success_amount, 0) AS success_amount,
       COALESCE(a.failed_count, 0)   AS failed_count,
       a.last_payment_at
FROM merchants m
LEFT JOIN (
  SELECT merchant_id,
         SUM(amount) FILTER (WHERE status = 'SUCCESS') AS success_amount,
         COUNT(*)    FILTER (WHERE status = 'FAILED')  AS failed_count,
         MAX(created_at)                               AS last_payment_at
  FROM payments
  GROUP BY merchant_id
) a ON a.merchant_id = m.merchant_id;`,
    explanation: 'One GROUP BY over payments computes all three metrics with conditional aggregation; a LEFT JOIN attaches them to every merchant. The plan has one scan of payments and no SubPlan, instead of three subqueries executed once per merchant.',
    mistakes: [
      { id: 'inner-join', label: 'Merchants without payments disappeared', sql: `SELECT m.merchant_id, m.name, COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'SUCCESS'), 0) AS success_amount, COUNT(*) FILTER (WHERE p.status = 'FAILED') AS failed_count, MAX(p.created_at) AS last_payment_at FROM merchants m JOIN payments p ON p.merchant_id = m.merchant_id GROUP BY m.merchant_id, m.name;`, explain: 'The original returns every merchant. Keep merchants as the preserved side of a LEFT JOIN.' },
      { id: 'all-amounts', label: 'success_amount included failed payments', sql: `SELECT m.merchant_id, m.name, COALESCE(a.success_amount, 0) AS success_amount, COALESCE(a.failed_count, 0) AS failed_count, a.last_payment_at FROM merchants m LEFT JOIN (SELECT merchant_id, SUM(amount) AS success_amount, COUNT(*) FILTER (WHERE status = 'FAILED') AS failed_count, MAX(created_at) AS last_payment_at FROM payments GROUP BY merchant_id) a ON a.merchant_id = m.merchant_id;`, explain: 'When you merge several subqueries into one aggregate, each metric keeps its own filter. The original summed only SUCCESS rows.' },
    ],
    hints: ['All three metrics come from the same rows. Which technique computes several metrics in one pass?', 'Aggregate payments per merchant once, then attach the result to merchants.', 'Which join keeps merchants that have no payments, and what do their metrics look like?'],
    edgeCases: ['Merchant with no payments', 'Payments for a merchant missing from merchants', 'PENDING payments'],
    followUps: ['Why does PostgreSQL not rewrite the correlated version for you here?', 'How would you verify the rewrite returns the same answer on production data before switching dashboards? (EXCEPT both ways)', 'In Snowflake, how would you confirm the improvement? What does the query profile show?'],
    performance: 'The original executes three SubPlans per merchant: with 100,000 merchants and an index, that is 300,000 index lookups; without one, 300,000 scans. The rewrite reads payments once and hash-joins 100,000 rows.',
    dialects: { snowflake: 'Use COUNT_IF / SUM(IFF(...)). Snowflake does decorrelate some subqueries but the single aggregate is still clearer and cheaper.', mysql: 'Replace FILTER with SUM(CASE ...).' },
    rubric: ['Single scan with conditional aggregation', 'Preserves every merchant', 'Can explain SubPlan cost from a plan'],
  }),

  sqlProblem({
    id: 'sql-a05',
    title: 'Data quality violations report',
    level: 'advanced',
    difficulty: 'Medium',
    domain: 'data-quality',
    concepts: ['data-quality', 'anti-join', 'set-ops', 'having'],
    minutes: 20,
    context: 'Before publishing orders to the warehouse (write-audit-publish), a gate query lists every violation. An empty result means the batch may be published. The run cut-off time is 2026-12-01 00:00:00.',
    prompt: "Return check_name and order_id for every violation, one row per (check_name, order_id): 'duplicate_order_id' (order_id appears more than once), 'missing_customer' (customer_id is NULL), 'orphan_customer' (customer_id not NULL and not in customers), 'negative_amount' (amount < 0), 'future_timestamp' (created_at after the cut-off). Any row order.",
    tables: [
      { name: 'customers', columns: [['customer_id', 'int']], note: 'Known customers.' },
      { name: 'orders', columns: [['order_id', 'int'], ['customer_id', 'int'], ['amount', 'numeric(12,2)'], ['created_at', 'timestamp']], note: 'The batch to audit.' },
    ],
    datasets: [
      {
        name: 'Sample',
        rows: {
          customers: [[1], [2], [3]],
          orders: [
            [100, 1, 250, '2026-11-20 10:00:00'], [101, 2, -40, '2026-11-21 10:00:00'], [102, 9, 100, '2026-11-22 10:00:00'], [103, null, 75, '2026-11-23 10:00:00'],
            [104, 3, 60, '2026-12-05 09:00:00'], [105, 1, 80, '2026-11-24 10:00:00'], [105, 1, 80, '2026-11-24 10:00:00'], [106, 9, -5, '2026-12-02 00:00:00'],
          ],
        },
      },
      { name: 'Clean batch', hidden: true, note: 'A clean batch returns no rows.', rows: { customers: [[1]], orders: [[1, 1, 10, '2026-11-30 23:59:59'], [2, 1, 0, '2026-12-01 00:00:00']] } },
    ],
    solution: `SELECT 'duplicate_order_id' AS check_name, order_id
FROM orders GROUP BY order_id HAVING COUNT(*) > 1
UNION ALL
SELECT DISTINCT 'missing_customer', order_id FROM orders WHERE customer_id IS NULL
UNION ALL
SELECT DISTINCT 'orphan_customer', o.order_id
FROM orders o
WHERE o.customer_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM customers c WHERE c.customer_id = o.customer_id)
UNION ALL
SELECT DISTINCT 'negative_amount', order_id FROM orders WHERE amount < 0
UNION ALL
SELECT DISTINCT 'future_timestamp', order_id FROM orders WHERE created_at > TIMESTAMP '2026-12-01 00:00:00';`,
    explanation: 'Each check is a small query returning violating keys; UNION ALL stacks them into one report. DISTINCT per check guarantees one row per (check, order). A NULL customer is its own check, not an orphan. 2026-12-01 00:00:00 itself is not in the future.',
    mistakes: [
      { id: 'null-is-orphan', label: 'Reported NULL customers as orphans', sql: `SELECT 'duplicate_order_id' AS check_name, order_id FROM orders GROUP BY order_id HAVING COUNT(*) > 1 UNION ALL SELECT DISTINCT 'missing_customer', order_id FROM orders WHERE customer_id IS NULL UNION ALL SELECT DISTINCT 'orphan_customer', o.order_id FROM orders o LEFT JOIN customers c ON c.customer_id = o.customer_id WHERE c.customer_id IS NULL UNION ALL SELECT DISTINCT 'negative_amount', order_id FROM orders WHERE amount < 0 UNION ALL SELECT DISTINCT 'future_timestamp', order_id FROM orders WHERE created_at > TIMESTAMP '2026-12-01 00:00:00';`, explain: 'A NULL key never matches, so the LEFT JOIN anti-join reports it as an orphan too. Decide which check owns NULLs and exclude them from the other.' },
      { id: 'duplicate-rows', label: 'Listed duplicates once per row', sql: `SELECT 'duplicate_order_id' AS check_name, o.order_id FROM orders o WHERE (SELECT COUNT(*) FROM orders x WHERE x.order_id = o.order_id) > 1 UNION ALL SELECT DISTINCT 'missing_customer', order_id FROM orders WHERE customer_id IS NULL UNION ALL SELECT DISTINCT 'orphan_customer', o.order_id FROM orders o WHERE o.customer_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM customers c WHERE c.customer_id = o.customer_id) UNION ALL SELECT DISTINCT 'negative_amount', order_id FROM orders WHERE amount < 0 UNION ALL SELECT DISTINCT 'future_timestamp', order_id FROM orders WHERE created_at > TIMESTAMP '2026-12-01 00:00:00';`, explain: 'The report asks for one row per (check, order). Aggregate with GROUP BY ... HAVING.' },
    ],
    hints: ['Write each check as its own small query that returns the violating order_ids.', 'Stack them with a set operator that does not remove anything you need.', 'Which check should a NULL customer_id appear in, and only in?'],
    edgeCases: ['Exact duplicate rows', 'NULL foreign key', 'Boundary at the cut-off', 'One order failing several checks', 'Clean batch'],
    followUps: ['Where does this query sit in a write-audit-publish pipeline, and what happens when it returns rows?', 'Which checks should block publishing and which should only warn?', 'How would you express these checks in dbt tests or Great Expectations?'],
    performance: 'Each branch scans orders; for large batches compute all row-level checks in one pass with CASE and unpivot, and run the duplicate check as one GROUP BY.',
    dialects: { snowflake: 'Identical. Snowflake also offers data metric functions for recurring checks.', mysql: 'Identical (TIMESTAMP literal syntax works).' },
    rubric: ['One query per rule, stacked with UNION ALL', 'NULLs handled deliberately', 'One row per violation'],
  }),

  sqlProblem({
    id: 'sql-a06',
    title: 'End-of-day balances with carry-forward',
    level: 'advanced',
    difficulty: 'Hard',
    domain: 'banking',
    concepts: ['running-totals', 'dates', 'joins'],
    minutes: 25,
    context: 'Regulatory reporting needs every account\'s end-of-day balance for every day of the reporting week, even on days without transactions. Balances include everything that happened before the week.',
    prompt: 'For every account with at least one transaction on or before 2026-11-07, return account_id, day and eod_balance for each day from 2026-11-01 to 2026-11-07 (inclusive). eod_balance is the sum of all the account\'s transactions up to and including that day. Order by account_id, day.',
    tables: [{ name: 'txns', columns: [['account_id', 'text'], ['txn_date', 'date'], ['amount', 'numeric(12,2)']], note: 'Signed amounts.' }],
    datasets: [
      {
        name: 'Sample',
        rows: {
          txns: [
            ['A1', '2026-10-30', 500], ['A1', '2026-11-02', -100], ['A1', '2026-11-02', 40], ['A1', '2026-11-05', 200],
            ['A2', '2026-11-03', 1000], ['A2', '2026-11-07', -300], ['A3', '2026-11-08', 50],
          ],
        },
      },
      { name: 'Only history before the week', hidden: true, rows: { txns: [['B1', '2026-09-01', 75], ['B1', '2026-10-15', 25]] } },
    ],
    ordered: true,
    solution: `WITH days AS (
  SELECT d::date AS day
  FROM generate_series(DATE '2026-11-01', DATE '2026-11-07', INTERVAL '1 day') AS d
), accounts AS (
  SELECT DISTINCT account_id FROM txns WHERE txn_date <= DATE '2026-11-07'
), opening AS (
  SELECT account_id, SUM(amount) AS amount
  FROM txns WHERE txn_date < DATE '2026-11-01'
  GROUP BY account_id
), daily AS (
  SELECT account_id, txn_date AS day, SUM(amount) AS amount
  FROM txns WHERE txn_date BETWEEN DATE '2026-11-01' AND DATE '2026-11-07'
  GROUP BY account_id, txn_date
)
SELECT a.account_id, d.day,
       COALESCE(o.amount, 0)
       + SUM(COALESCE(x.amount, 0)) OVER (PARTITION BY a.account_id ORDER BY d.day) AS eod_balance
FROM accounts a
CROSS JOIN days d
LEFT JOIN opening o ON o.account_id = a.account_id
LEFT JOIN daily x ON x.account_id = a.account_id AND x.day = d.day
ORDER BY a.account_id, d.day;`,
    explanation: 'accounts × days builds the full grid, so empty days exist. The opening balance carries everything before the week; a running sum of daily movements carries the balance forward across empty days. A3 has no activity until after the week and is excluded.',
    alternatives: [
      {
        title: 'Correlated sum per day',
        sql: `WITH days AS (
  SELECT d::date AS day FROM generate_series(DATE '2026-11-01', DATE '2026-11-07', INTERVAL '1 day') AS d
)
SELECT a.account_id, d.day,
       (SELECT COALESCE(SUM(t.amount), 0) FROM txns t WHERE t.account_id = a.account_id AND t.txn_date <= d.day) AS eod_balance
FROM (SELECT DISTINCT account_id FROM txns WHERE txn_date <= DATE '2026-11-07') a
CROSS JOIN days d
ORDER BY a.account_id, d.day;`,
        note: 'Correct and easy to read, but it rescans each account\'s history for every day: fine for a week, slow for years.',
      },
    ],
    mistakes: [
      { id: 'no-opening', label: 'Ignored transactions before the week', sql: `WITH days AS (SELECT d::date AS day FROM generate_series(DATE '2026-11-01', DATE '2026-11-07', INTERVAL '1 day') AS d), accounts AS (SELECT DISTINCT account_id FROM txns WHERE txn_date <= DATE '2026-11-07'), daily AS (SELECT account_id, txn_date AS day, SUM(amount) AS amount FROM txns WHERE txn_date BETWEEN DATE '2026-11-01' AND DATE '2026-11-07' GROUP BY 1, 2) SELECT a.account_id, d.day, SUM(COALESCE(x.amount, 0)) OVER (PARTITION BY a.account_id ORDER BY d.day) AS eod_balance FROM accounts a CROSS JOIN days d LEFT JOIN daily x ON x.account_id = a.account_id AND x.day = d.day ORDER BY 1, 2;`, explain: 'A balance is cumulative over all history. A1\'s 500 from 30 October belongs in every day of the week.' },
      { id: 'no-carry-forward', label: 'Days without transactions disappeared', sql: `SELECT account_id, txn_date AS day, SUM(SUM(amount)) OVER (PARTITION BY account_id ORDER BY txn_date) AS eod_balance FROM txns WHERE txn_date <= DATE '2026-11-07' GROUP BY account_id, txn_date HAVING txn_date >= DATE '2026-11-01' ORDER BY 1, 2;`, explain: 'Regulatory reports need a row for every account and day. Build the grid first, then carry the balance forward.' },
    ],
    hints: ['Build every (account, day) pair first with a CROSS JOIN.', 'What is an account\'s balance at the start of the week?', 'Add a running sum of daily movements to that opening balance.'],
    edgeCases: ['History before the period', 'Days without transactions', 'Account active only after the period', 'Several transactions on one day'],
    followUps: ['The bank has 50 million accounts and 10 years of history. How do you produce this daily without scanning all history every day?', 'A backdated transaction arrives for 2 November on 9 November. Which reported balances change, and how do you restate them?', 'How would you store daily balances: snapshot table, SCD2 on balance, or compute on read?'],
    performance: 'Keep a daily balance snapshot table and add each day\'s net movement to the previous snapshot. Recompute only from the earliest backdated date when late transactions arrive.',
    dialects: { snowflake: 'Build days with a date dimension or GENERATOR; the window is identical.', mysql: 'Build days with a recursive CTE; the window is identical in MySQL 8.' },
    rubric: ['Full account × day grid', 'Opening balance from history', 'Running sum carries forward', 'Discusses incremental snapshots'],
  }),

  sqlProblem({
    id: 'sql-a07',
    title: 'Fact load: surrogate keys from an SCD Type 2 dimension',
    level: 'advanced',
    difficulty: 'Hard',
    domain: 'warehousing',
    concepts: ['dim-lookup', 'asof-join', 'null-logic'],
    minutes: 20,
    context: 'An e-commerce warehouse loads fact_orders from stg_orders. Facts must carry the surrogate key (customer_sk) of the customer version that was in effect when the order was placed, so "revenue by the city the customer lived in at the time" stays correct after customers move. dim_customer is SCD Type 2 with half-open validity: a version is in effect from valid_from (inclusive) until valid_to (exclusive); the current version has valid_to = NULL.',
    prompt: 'Return order_id, customer_sk and amount for every row in stg_orders, exactly once. customer_sk is the key of the dim_customer version in effect at order_ts. If no version matches (unknown customer, or an order before the customer\'s first version), use the unknown member key -1. Any row order.',
    tables: [
      { name: 'dim_customer', columns: [['customer_sk', 'int'], ['customer_id', 'int'], ['city', 'text'], ['valid_from', 'timestamp'], ['valid_to', 'timestamp'], ['is_current', 'boolean']], note: 'SCD Type 2. valid_to is exclusive; NULL for the current version.' },
      { name: 'stg_orders', columns: [['order_id', 'int'], ['customer_id', 'int'], ['order_ts', 'timestamp'], ['amount', 'numeric(10,2)']], note: 'One row per order to load.' },
    ],
    datasets: [
      {
        name: 'Sample',
        rows: {
          dim_customer: [
            [1, 100, 'Pune', '2026-01-01 00:00:00', '2026-06-01 00:00:00', false],
            [2, 100, 'Bengaluru', '2026-06-01 00:00:00', null, true],
            [3, 200, 'Mumbai', '2026-03-15 00:00:00', null, true],
          ],
          stg_orders: [
            [1, 100, '2026-05-31 23:59:00', 450],
            [2, 100, '2026-06-01 00:00:00', 300],
            [3, 100, '2026-11-01 10:00:00', 120],
            [4, 200, '2026-03-01 12:00:00', 800],
            [5, 300, '2026-11-02 09:00:00', 99],
            [6, 200, '2026-11-03 18:30:00', 640],
          ],
        },
      },
      {
        name: 'Three versions and boundaries',
        hidden: true,
        note: 'Orders exactly on a boundary belong to the newer version only.',
        rows: {
          dim_customer: [
            [10, 500, 'Chennai', '2026-01-01 00:00:00', '2026-04-01 00:00:00', false],
            [11, 500, 'Hyderabad', '2026-04-01 00:00:00', '2026-09-01 00:00:00', false],
            [12, 500, 'Chennai', '2026-09-01 00:00:00', null, true],
          ],
          stg_orders: [
            [11, 500, '2026-02-10 08:00:00', 200],
            [12, 500, '2026-04-01 00:00:00', 210],
            [13, 500, '2026-08-31 23:59:59', 220],
            [14, 500, '2026-09-01 00:00:00', 230],
            [15, 600, '2026-10-10 10:00:00', 50],
          ],
        },
      },
      {
        name: 'Empty dimension',
        hidden: true,
        note: 'The first load ever: every order maps to the unknown member and none is dropped.',
        rows: { dim_customer: [], stg_orders: [[21, 1, '2026-11-01 09:00:00', 10], [22, 2, '2026-11-01 09:30:00', 20]] },
      },
    ],
    solution: `SELECT o.order_id,
       COALESCE(d.customer_sk, -1) AS customer_sk,
       o.amount
FROM stg_orders o
LEFT JOIN dim_customer d
  ON d.customer_id = o.customer_id
 AND o.order_ts >= d.valid_from
 AND (d.valid_to IS NULL OR o.order_ts < d.valid_to);`,
    explanation: 'A LEFT JOIN keeps every staged order, so the fact never loses rows. The join condition is the point-in-time rule: same natural key and order_ts inside the half-open interval [valid_from, valid_to). Because intervals do not overlap and the end is exclusive, at most one version matches, so there is no duplication. COALESCE maps "no version" to the unknown member -1.',
    alternatives: [
      {
        title: 'Open-ended valid_to replaced with a far-future date',
        sql: `SELECT o.order_id, COALESCE(d.customer_sk, -1) AS customer_sk, o.amount
FROM stg_orders o
LEFT JOIN dim_customer d
  ON d.customer_id = o.customer_id
 AND o.order_ts >= d.valid_from
 AND o.order_ts < COALESCE(d.valid_to, TIMESTAMP '9999-12-31');`,
        note: 'Same semantics. Many teams store 9999-12-31 instead of NULL for the current row so the range test needs no OR.',
      },
    ],
    mistakes: [
      { id: 'current-only', label: 'Joined to the current version only', sql: `SELECT o.order_id, COALESCE(d.customer_sk, -1) AS customer_sk, o.amount FROM stg_orders o LEFT JOIN dim_customer d ON d.customer_id = o.customer_id AND d.is_current;`, explain: 'is_current gives today\'s version, which turns SCD2 back into SCD1 for facts: old orders move to the customer\'s new city. Facts need the version in effect at the event time.' },
      { id: 'inner-drops', label: 'Used an INNER JOIN', sql: `SELECT o.order_id, d.customer_sk, o.amount FROM stg_orders o JOIN dim_customer d ON d.customer_id = o.customer_id AND o.order_ts >= d.valid_from AND (d.valid_to IS NULL OR o.order_ts < d.valid_to);`, explain: 'An inner join silently drops orders for unknown or early customers, so fact revenue no longer reconciles with the source. Keep every fact row and point it at the unknown member.' },
      { id: 'between-boundary', label: 'Used BETWEEN valid_from AND valid_to', sql: `SELECT o.order_id, COALESCE(d.customer_sk, -1) AS customer_sk, o.amount FROM stg_orders o LEFT JOIN dim_customer d ON d.customer_id = o.customer_id AND o.order_ts BETWEEN d.valid_from AND COALESCE(d.valid_to, TIMESTAMP '9999-12-31');`, explain: 'BETWEEN includes both ends, so an order exactly on a boundary matches two versions and is loaded twice. SCD2 ranges must be half-open: >= start and < end.' },
      { id: 'null-not-unknown', label: 'Left NULL instead of the unknown member', sql: `SELECT o.order_id, d.customer_sk, o.amount FROM stg_orders o LEFT JOIN dim_customer d ON d.customer_id = o.customer_id AND o.order_ts >= d.valid_from AND (d.valid_to IS NULL OR o.order_ts < d.valid_to);`, explain: 'A NULL foreign key disappears from inner joins in every downstream report. Kimball\'s unknown member row (-1) keeps the fact joinable and makes the gap visible.' },
    ],
    hints: [
      'Which join keeps every staged order even when no dimension row matches?',
      'The match is not just customer_id: order_ts must fall inside the version\'s validity window. Is valid_to inclusive or exclusive?',
      'Handle the current version (valid_to IS NULL) and map a missing match to -1 with COALESCE.',
    ],
    edgeCases: ['Order exactly on a version boundary', 'Order before the first version', 'Customer not in the dimension', 'Empty dimension on the first load'],
    constraints: ['Validity windows for one customer never overlap.', 'valid_to is exclusive and NULL for the current version.'],
    followUps: [
      'The customer row arrives 2 days after their first order (late-arriving dimension). How do you load the fact now and repair it later?',
      'How would you test, in dbt, that every fact row has exactly one matching dimension version?',
      'In Spark this range join on 500 million orders is slow. How would you make it fast?',
    ],
    performance: 'An index on dim_customer (customer_id, valid_from) serves the lookup. In Spark, a range join with no equality-only key can explode; join on customer_id first (it is an equality key here) and consider broadcasting the dimension if it is small. Snowflake and Databricks support ASOF JOIN for the same pattern.',
    dialects: { snowflake: 'Identical SQL. ASOF JOIN ... MATCH_CONDITION (o.order_ts >= d.valid_from) is an alternative.', mysql: 'Identical SQL in MySQL 8; use TIMESTAMP literals or CAST for the far-future date.' },
    rubric: ['Keeps every fact row (LEFT JOIN)', 'Half-open interval: >= start and < end', 'Unknown member -1 instead of NULL', 'Can explain late-arriving dimensions'],
  }),
]
