// SQL Lab intermediate problems: window functions and analytical patterns. Original problems written for Stack.
import { sqlProblem } from './sqlKit.mjs'

const payments = {
  name: 'payments',
  columns: [['payment_id', 'int'], ['merchant_id', 'int'], ['customer_id', 'int'], ['amount', 'numeric(12,2)'], ['status', 'text'], ['created_at', 'timestamp']],
  note: 'One row per payment attempt. status is SUCCESS, FAILED or PENDING.',
}
const pay = (id, customer, amount, status, at, merchant = 10) => [id, merchant, customer, amount, status, at]

export const intermediate = [
  sqlProblem({
    id: 'sql-i01',
    title: 'Current status per payment from a CDC log',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'payments',
    concepts: ['dedup', 'ranking'],
    minutes: 15,
    context: 'A change-data-capture feed lands every status change of every payment. Retries create exact duplicates, and some events arrive late. Downstream needs exactly one current row per payment.',
    prompt: 'Return payment_id, status and event_ts of the current state of each payment. The latest event_ts wins. If two events share the same event_ts, the one ingested later (ingested_at) is a correction and wins. Any row order.',
    primer: 'ROW_NUMBER() OVER (PARTITION BY key ORDER BY ...) numbers rows within each key; keep rn = 1 to get one row per key. The ORDER BY must fully decide the winner, including ties; otherwise the database picks one arbitrarily and reruns can differ.',
    tables: [{ name: 'payment_events', columns: [['payment_id', 'int'], ['status', 'text'], ['event_ts', 'timestamp'], ['ingested_at', 'timestamp']], note: 'event_ts is when it happened at the source; ingested_at is when it reached the lake.' }],
    datasets: [
      {
        name: 'Sample',
        rows: {
          payment_events: [
            [1, 'CREATED', '2026-11-01 10:00:00', '2026-11-01 10:00:05'],
            [1, 'AUTHORIZED', '2026-11-01 10:00:02', '2026-11-01 10:00:06'],
            [1, 'CAPTURED', '2026-11-01 10:05:00', '2026-11-01 10:05:01'],
            [1, 'CAPTURED', '2026-11-01 10:05:00', '2026-11-01 10:05:01'],
            [2, 'CREATED', '2026-11-01 11:00:00', '2026-11-01 11:00:01'],
            [2, 'FAILED', '2026-11-01 11:00:30', '2026-11-01 11:00:31'],
            [3, 'AUTHORIZED', '2026-11-01 12:01:00', '2026-11-01 12:01:05'],
            [3, 'DECLINED', '2026-11-01 12:01:00', '2026-11-01 12:20:00'],
            [4, 'CREATED', '2026-11-01 13:00:00', '2026-11-01 13:30:00'],
            [4, 'CAPTURED', '2026-11-01 13:02:00', '2026-11-01 13:02:01'],
          ],
        },
      },
      {
        name: 'Late old event',
        hidden: true,
        note: 'An old event ingested last must not overwrite the newer state.',
        rows: { payment_events: [[7, 'SETTLED', '2026-11-02 18:00:00', '2026-11-02 18:00:02'], [7, 'AUTHORIZED', '2026-11-02 09:00:00', '2026-11-03 01:00:00']] },
      },
      {
        name: 'Duplicates only',
        hidden: true,
        rows: { payment_events: [[8, 'CREATED', '2026-11-04 09:00:00', '2026-11-04 09:00:01'], [8, 'CREATED', '2026-11-04 09:00:00', '2026-11-04 09:00:01'], [8, 'CREATED', '2026-11-04 09:00:00', '2026-11-04 09:00:01']] },
      },
    ],
    solution: `WITH ranked AS (
  SELECT payment_id, status, event_ts,
         ROW_NUMBER() OVER (PARTITION BY payment_id
                            ORDER BY event_ts DESC, ingested_at DESC) AS rn
  FROM payment_events
)
SELECT payment_id, status, event_ts
FROM ranked
WHERE rn = 1;`,
    explanation: 'Partition by the business key, order by business time and then by the correction rule. Exact duplicates tie on everything, but they are identical, so whichever ROW_NUMBER picks gives the same output.',
    alternatives: [
      {
        title: 'DISTINCT ON (PostgreSQL)',
        sql: `SELECT DISTINCT ON (payment_id) payment_id, status, event_ts
FROM payment_events
ORDER BY payment_id, event_ts DESC, ingested_at DESC;`,
        note: 'Concise PostgreSQL-only syntax. Snowflake and Databricks use QUALIFY ROW_NUMBER() ... = 1.',
      },
    ],
    mistakes: [
      { id: 'order-by-ingested', label: 'Ordered by ingestion time', sql: `SELECT payment_id, status, event_ts FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY payment_id ORDER BY ingested_at DESC) AS rn FROM payment_events) t WHERE rn = 1;`, explain: 'Ingestion order is not business order. A late-arriving old event would become "current". Order by event_ts first.' },
      { id: 'max-join-back', label: 'Joined back to MAX(event_ts) and got duplicates', sql: `SELECT e.payment_id, e.status, e.event_ts FROM payment_events e JOIN (SELECT payment_id, MAX(event_ts) AS m FROM payment_events GROUP BY payment_id) x ON x.payment_id = e.payment_id AND x.m = e.event_ts;`, explain: 'Every row at the max timestamp survives: exact duplicates and same-timestamp corrections both produce several "current" rows. ROW_NUMBER guarantees exactly one.' },
    ],
    hints: ['You need one row per payment_id. Which window function numbers rows inside a group?', 'Write the ORDER BY of the window so it fully decides the winner, including when event_ts ties.', 'Filter rn = 1 in an outer query (WHERE cannot see window results directly).'],
    edgeCases: ['Exact duplicate events', 'Same event_ts, different status', 'Old event ingested late'],
    followUps: ['The table is 5 TB and receives 50 million events a day. How do you maintain the current-state table incrementally instead of re-ranking everything?', 'Why might ROW_NUMBER give different answers on two runs if you forget the tie-breaker, and why is that a production problem?', 'Would you use RANK here? What would happen?'],
    performance: 'A full re-rank sorts the whole table by key. Incrementally, rank only the new batch and MERGE it into the current table, updating only when the incoming event is newer.',
    dialects: { snowflake: 'SELECT ... FROM payment_events QUALIFY ROW_NUMBER() OVER (PARTITION BY payment_id ORDER BY event_ts DESC, ingested_at DESC) = 1;', mysql: 'MySQL 8 supports ROW_NUMBER in a derived table; there is no QUALIFY or DISTINCT ON.' },
    rubric: ['One row per key guaranteed', 'Business time before ingestion time', 'Deterministic tie-break'],
  }),

  sqlProblem({
    id: 'sql-i02',
    title: 'Top two volume levels per category, ties included',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'ecommerce',
    concepts: ['ranking', 'aggregation', 'joins'],
    minutes: 15,
    context: 'Category managers feature their top merchants. If two merchants tie, both are featured; the feature list holds the two highest distinct volume levels.',
    prompt: 'Rank merchants by successful payment volume within their category. Return category, merchant_id, volume and volume_rank for merchants whose volume is among the two highest distinct volumes of their category. Only merchants with at least one successful payment are ranked. Any row order.',
    primer: 'For values 50, 50, 30: ROW_NUMBER gives 1, 2, 3 (ties broken arbitrarily); RANK gives 1, 1, 3 (skips after ties); DENSE_RANK gives 1, 1, 2 (no gaps). "Top N distinct values, keep ties" is DENSE_RANK.',
    tables: [
      { name: 'merchants', columns: [['merchant_id', 'int'], ['name', 'text'], ['category', 'text']], note: 'One row per merchant.' },
      payments,
    ],
    datasets: [
      {
        name: 'Sample',
        rows: {
          merchants: [[10, 'Chai Point', 'food'], [11, 'Dosa Hub', 'food'], [12, 'Biryani Box', 'food'], [13, 'Tiffin Co', 'food'], [20, 'BookNest', 'books'], [21, 'PageTurn', 'books'], [30, 'FitGear', 'sports'], [31, 'NoSales', 'sports']],
          payments: [
            pay(1, 100, 3000, 'SUCCESS', '2026-11-01 09:00:00', 10), pay(2, 101, 2000, 'SUCCESS', '2026-11-01 09:10:00', 10),
            pay(3, 102, 5000, 'SUCCESS', '2026-11-01 09:20:00', 11), pay(4, 103, 3000, 'SUCCESS', '2026-11-01 09:30:00', 12),
            pay(5, 104, 1000, 'SUCCESS', '2026-11-01 09:40:00', 13), pay(6, 105, 9000, 'FAILED', '2026-11-01 09:50:00', 13),
            pay(7, 106, 800, 'SUCCESS', '2026-11-01 10:00:00', 20), pay(8, 107, 1200, 'SUCCESS', '2026-11-01 10:10:00', 21),
            pay(9, 108, 400, 'SUCCESS', '2026-11-01 10:20:00', 30), pay(10, 109, 700, 'FAILED', '2026-11-01 10:30:00', 31),
          ],
        },
      },
      {
        name: 'Three-way tie at the top',
        hidden: true,
        rows: {
          merchants: [[40, 'A', 'toys'], [41, 'B', 'toys'], [42, 'C', 'toys'], [43, 'D', 'toys'], [44, 'E', 'toys']],
          payments: [pay(1, 1, 500, 'SUCCESS', '2026-11-02 09:00:00', 40), pay(2, 2, 500, 'SUCCESS', '2026-11-02 09:00:00', 41), pay(3, 3, 500, 'SUCCESS', '2026-11-02 09:00:00', 42), pay(4, 4, 200, 'SUCCESS', '2026-11-02 09:00:00', 43), pay(5, 5, 100, 'SUCCESS', '2026-11-02 09:00:00', 44)],
        },
      },
    ],
    solution: `WITH volume AS (
  SELECT m.category, p.merchant_id, SUM(p.amount) AS volume
  FROM payments p
  JOIN merchants m ON m.merchant_id = p.merchant_id
  WHERE p.status = 'SUCCESS'
  GROUP BY m.category, p.merchant_id
), ranked AS (
  SELECT category, merchant_id, volume,
         DENSE_RANK() OVER (PARTITION BY category ORDER BY volume DESC) AS volume_rank
  FROM volume
)
SELECT category, merchant_id, volume, volume_rank
FROM ranked
WHERE volume_rank <= 2;`,
    explanation: 'Aggregate first (one row per merchant), then rank within category. DENSE_RANK keeps every merchant tied at a level and does not skip the next level.',
    mistakes: [
      { id: 'row-number', label: 'ROW_NUMBER dropped tied merchants', sql: `WITH v AS (SELECT m.category, p.merchant_id, SUM(p.amount) AS volume FROM payments p JOIN merchants m ON m.merchant_id = p.merchant_id WHERE p.status = 'SUCCESS' GROUP BY 1, 2) SELECT category, merchant_id, volume, rn AS volume_rank FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY category ORDER BY volume DESC) AS rn FROM v) t WHERE rn <= 2;`, explain: 'ROW_NUMBER breaks ties arbitrarily and cuts tied merchants. The requirement keeps ties.' },
      { id: 'rank-skips', label: 'RANK skipped the second level after a tie', sql: `WITH v AS (SELECT m.category, p.merchant_id, SUM(p.amount) AS volume FROM payments p JOIN merchants m ON m.merchant_id = p.merchant_id WHERE p.status = 'SUCCESS' GROUP BY 1, 2) SELECT category, merchant_id, volume, r AS volume_rank FROM (SELECT *, RANK() OVER (PARTITION BY category ORDER BY volume DESC) AS r FROM v) t WHERE r <= 2;`, explain: 'With a tie at the top, RANK jumps from 1 to 3, so the second-highest volume level is lost. "Two highest distinct volumes" means DENSE_RANK.' },
      { id: 'all-statuses', label: 'Ranked failed payments too', sql: `WITH v AS (SELECT m.category, p.merchant_id, SUM(p.amount) AS volume FROM payments p JOIN merchants m ON m.merchant_id = p.merchant_id GROUP BY 1, 2) SELECT category, merchant_id, volume, r AS volume_rank FROM (SELECT *, DENSE_RANK() OVER (PARTITION BY category ORDER BY volume DESC) AS r FROM v) t WHERE r <= 2;`, explain: 'Failed payments are not volume.' },
    ],
    hints: ['First compute volume per merchant (one row each), then rank.', 'Which ranking function gives 1, 1, 2 for 50, 50, 30?', 'The rank must restart for each category: PARTITION BY.'],
    edgeCases: ['Tie at rank 1', 'Category with one merchant', 'Merchant with only failed payments'],
    followUps: ['How would you do this in PySpark? Name the functions.', 'Volumes change every minute. How would you serve "top merchants" to a website with low latency?', 'Explain the difference between RANK and DENSE_RANK with an example an interviewer can follow.'],
    performance: 'Aggregating before ranking means the window sorts one row per merchant instead of every payment.',
    dialects: { snowflake: 'Use QUALIFY DENSE_RANK() OVER (...) <= 2 without the outer query.', mysql: 'MySQL 8 has DENSE_RANK; use a derived table to filter.' },
    rubric: ['Aggregate then rank', 'DENSE_RANK chosen and justified', 'PARTITION BY category'],
  }),

  sqlProblem({
    id: 'sql-i03',
    title: 'Running balance per account',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'banking',
    concepts: ['running-totals'],
    minutes: 15,
    context: 'A statement shows the balance after every transaction. Two transactions can share a timestamp; the bank orders those by txn_id.',
    prompt: 'Return account_id, txn_id, txn_ts, amount and running_balance (balance after this transaction, starting from 0), ordered by account_id, txn_ts, txn_id.',
    primer: 'SUM(amount) OVER (PARTITION BY account ORDER BY ts) is a running total. With ORDER BY, the default frame is RANGE UNBOUNDED PRECEDING, which includes all rows with the same ORDER BY value ("peers"), so tied timestamps get the same total. Add a unique tie-breaker or say ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW.',
    tables: [{ name: 'account_txns', columns: [['txn_id', 'int'], ['account_id', 'text'], ['txn_ts', 'timestamp'], ['amount', 'numeric(12,2)']], note: 'Credits are positive, debits negative.' }],
    datasets: [
      {
        name: 'Sample',
        rows: {
          account_txns: [
            [1, 'A1', '2026-11-01 09:00:00', 1000], [2, 'A1', '2026-11-01 12:00:00', -250], [3, 'A2', '2026-11-01 10:00:00', 500],
            [4, 'A1', '2026-11-02 08:30:00', -100], [5, 'A2', '2026-11-02 09:00:00', -500], [6, 'A2', '2026-11-02 09:00:00', 200],
          ],
        },
      },
      { name: 'Single account, three tied timestamps', hidden: true, rows: { account_txns: [[9, 'B1', '2026-11-03 10:00:00', 10], [7, 'B1', '2026-11-03 10:00:00', 20], [8, 'B1', '2026-11-03 10:00:00', 30]] } },
    ],
    ordered: true,
    solution: `SELECT account_id, txn_id, txn_ts, amount,
       SUM(amount) OVER (PARTITION BY account_id
                         ORDER BY txn_ts, txn_id
                         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_balance
FROM account_txns
ORDER BY account_id, txn_ts, txn_id;`,
    explanation: 'PARTITION BY restarts the balance per account. ORDER BY txn_ts, txn_id is unique, and the explicit ROWS frame adds exactly one row at a time.',
    mistakes: [
      { id: 'range-frame', label: 'Default RANGE frame gave tied rows the same balance', sql: `SELECT account_id, txn_id, txn_ts, amount, SUM(amount) OVER (PARTITION BY account_id ORDER BY txn_ts) AS running_balance FROM account_txns ORDER BY account_id, txn_ts, txn_id;`, explain: 'With ORDER BY txn_ts only, rows with the same timestamp are peers and all receive the total including each other. Add txn_id to the ORDER BY or use a ROWS frame.' },
      { id: 'no-partition', label: 'Running total across all accounts', sql: `SELECT account_id, txn_id, txn_ts, amount, SUM(amount) OVER (ORDER BY account_id, txn_ts, txn_id) AS running_balance FROM account_txns ORDER BY account_id, txn_ts, txn_id;`, explain: 'Without PARTITION BY account_id, A2 starts from A1\'s final balance.' },
    ],
    hints: ['A running total is SUM(...) OVER (...).', 'The balance must restart for each account.', 'Look at A2\'s two transactions at 09:00. Is your ORDER BY unique? What frame does the window use by default?'],
    edgeCases: ['Tied timestamps', 'Negative balances', 'Several accounts interleaved in time'],
    followUps: ['Explain ROWS vs RANGE frames.', 'The ledger has 20 billion rows. Recomputing balances daily is too slow. Design an incremental approach.', 'A backdated transaction arrives for last week. What must be recomputed?'],
    performance: 'The window sorts each partition once. Incrementally, store the closing balance per account and add only new transactions, recomputing from the earliest backdated timestamp when late data arrives.',
    dialects: { snowflake: 'Identical; Snowflake also defaults to a cumulative frame with ORDER BY.', mysql: 'Identical in MySQL 8.' },
    rubric: ['PARTITION BY account', 'Unique ordering or ROWS frame', 'Can explain RANGE vs ROWS'],
  }),

  sqlProblem({
    id: 'sql-i04',
    title: 'Month-over-month revenue growth with gaps',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'ecommerce',
    concepts: ['lag-lead', 'dates', 'null-logic'],
    minutes: 20,
    context: 'The CFO deck shows revenue growth versus the previous calendar month. A month with no sales is 0 revenue, not "skip to the previous month that had sales".',
    prompt: 'For every month from the first to the last month with a successful payment, return month (first day, as a date), revenue (0 if none), prev_revenue (NULL for the first month) and growth_pct = 100 × (revenue − prev_revenue) / prev_revenue rounded to 2 decimals (NULL when prev_revenue is NULL or 0). Order by month.',
    primer: 'LAG(x) OVER (ORDER BY month) returns x from the previous row. "Previous row" is only "previous month" if every month has a row, so fill missing months first (generate_series between MIN and MAX month).',
    tables: [payments],
    datasets: [
      {
        name: 'Sample',
        rows: {
          payments: [
            pay(1, 100, 600, 'SUCCESS', '2026-01-03 10:00:00'), pay(2, 101, 400, 'SUCCESS', '2026-01-21 10:00:00'), pay(3, 102, 1500, 'SUCCESS', '2026-02-11 10:00:00'),
            pay(4, 103, 900, 'FAILED', '2026-03-05 10:00:00'), pay(5, 104, 600, 'SUCCESS', '2026-04-18 10:00:00'),
          ],
        },
      },
      { name: 'Across a year boundary', hidden: true, rows: { payments: [pay(1, 1, 100, 'SUCCESS', '2025-11-10 10:00:00'), pay(2, 2, 300, 'SUCCESS', '2026-01-02 10:00:00')] } },
      { name: 'Single month', hidden: true, rows: { payments: [pay(1, 1, 250, 'SUCCESS', '2026-05-10 10:00:00')] } },
    ],
    ordered: true,
    solution: `WITH monthly AS (
  SELECT date_trunc('month', created_at) AS month, SUM(amount) AS revenue
  FROM payments
  WHERE status = 'SUCCESS'
  GROUP BY 1
), calendar AS (
  SELECT generate_series(MIN(month), MAX(month), INTERVAL '1 month') AS month
  FROM monthly
), filled AS (
  SELECT c.month, COALESCE(m.revenue, 0) AS revenue
  FROM calendar c
  LEFT JOIN monthly m ON m.month = c.month
)
SELECT month::date AS month,
       revenue,
       LAG(revenue) OVER (ORDER BY month) AS prev_revenue,
       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month))
             / NULLIF(LAG(revenue) OVER (ORDER BY month), 0), 2) AS growth_pct
FROM filled
ORDER BY month;`,
    explanation: 'Months are generated between the first and last month with revenue, so March exists with 0. LAG then truly means "previous calendar month". NULLIF avoids dividing by zero after a month with no revenue.',
    mistakes: [
      { id: 'lag-over-gaps', label: 'LAG skipped the empty month', sql: `WITH m AS (SELECT date_trunc('month', created_at) AS month, SUM(amount) AS revenue FROM payments WHERE status = 'SUCCESS' GROUP BY 1) SELECT month::date AS month, revenue, LAG(revenue) OVER (ORDER BY month) AS prev_revenue, ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month)) / NULLIF(LAG(revenue) OVER (ORDER BY month), 0), 2) AS growth_pct FROM m ORDER BY month;`, explain: 'March had no sales, so April was compared with February. Fill the calendar before using LAG.' },
    ],
    hints: ['Compute revenue per month first.', 'Is "the previous row" always "the previous month"? What about a month with no successful payments?', 'LAG(revenue) OVER (ORDER BY month) gives the previous row\'s revenue. Guard the division with NULLIF.'],
    edgeCases: ['Month with no sales', 'Growth after a zero month', 'First month', 'Year boundary'],
    followUps: ['How would you compute year-over-year growth for the same month?', 'Revenue is restated when refunds arrive late. How do you keep the historical growth numbers consistent and auditable?', 'Why is it misleading to show growth after a zero month as a number?'],
    performance: 'The calendar is tiny; the cost is the monthly aggregation, which prunes well on a table partitioned by created_at.',
    dialects: { snowflake: 'No generate_series; use a date dimension or GENERATOR. DIV0NULL helps.', mysql: 'Build months with a recursive CTE.' },
    rubric: ['Calendar filled before LAG', 'NULL-safe division', 'Correct month boundaries'],
  }),

  sqlProblem({
    id: 'sql-i05',
    title: '7-day moving average with missing days',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'payments',
    concepts: ['moving-window', 'dates', 'joins'],
    minutes: 20,
    context: 'An ops dashboard smooths daily successful volume with a trailing 7-day average. Days without payments count as 0.',
    prompt: 'For each day from 2026-11-01 to 2026-11-10, return day, volume (sum of SUCCESS amounts that day, 0 if none) and avg_7d: the average volume over that day and the 6 days before it, counting only days inside the range (so the first days average fewer days). Round avg_7d to 2 decimals. Order by day. Ignore payments outside the range.',
    primer: 'AVG(x) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) averages the current row and up to 6 rows before it. Rows are not days: if a day is missing, the window reaches further back. Generate every day first.',
    tables: [payments],
    datasets: [
      {
        name: 'Sample',
        rows: {
          payments: [
            pay(1, 1, 700, 'SUCCESS', '2026-11-01 10:00:00'), pay(2, 2, 1000, 'SUCCESS', '2026-11-03 10:00:00'), pay(3, 3, 400, 'SUCCESS', '2026-11-03 18:00:00'),
            pay(4, 4, 700, 'SUCCESS', '2026-11-06 10:00:00'), pay(5, 5, 2100, 'SUCCESS', '2026-11-07 10:00:00'), pay(6, 6, 900, 'FAILED', '2026-11-08 10:00:00'),
            pay(7, 7, 3500, 'SUCCESS', '2026-11-10 23:59:59'), pay(8, 8, 9999, 'SUCCESS', '2026-10-31 12:00:00'),
          ],
        },
      },
      { name: 'Payments only at the edges', hidden: true, rows: { payments: [pay(1, 1, 70, 'SUCCESS', '2026-11-01 00:00:00'), pay(2, 2, 140, 'SUCCESS', '2026-11-10 12:00:00'), pay(3, 3, 5000, 'SUCCESS', '2026-11-11 00:00:00')] } },
    ],
    ordered: true,
    solution: `WITH days AS (
  SELECT d::date AS day
  FROM generate_series(DATE '2026-11-01', DATE '2026-11-10', INTERVAL '1 day') AS d
), daily AS (
  SELECT created_at::date AS day, SUM(amount) AS volume
  FROM payments
  WHERE status = 'SUCCESS'
    AND created_at >= DATE '2026-11-01' AND created_at < DATE '2026-11-11'
  GROUP BY 1
), filled AS (
  SELECT d.day, COALESCE(x.volume, 0) AS volume
  FROM days d
  LEFT JOIN daily x ON x.day = d.day
)
SELECT day, volume,
       ROUND(AVG(volume) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2) AS avg_7d
FROM filled
ORDER BY day;`,
    explanation: 'After zero-filling, one row is one day, so ROWS BETWEEN 6 PRECEDING AND CURRENT ROW is exactly seven days. The first six days average the days available.',
    mistakes: [
      { id: 'no-zero-fill', label: 'Averaged only days that had payments', sql: `WITH daily AS (SELECT created_at::date AS day, SUM(amount) AS volume FROM payments WHERE status = 'SUCCESS' AND created_at >= DATE '2026-11-01' AND created_at < DATE '2026-11-11' GROUP BY 1) SELECT day, volume, ROUND(AVG(volume) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2) AS avg_7d FROM daily ORDER BY day;`, explain: 'Missing days vanish, so "6 preceding rows" can span two weeks and the average ignores zero days. Build the calendar first.' },
      { id: 'range-without-fill', label: 'Used a RANGE interval without zero days', sql: `WITH daily AS (SELECT created_at::date AS day, SUM(amount) AS volume FROM payments WHERE status = 'SUCCESS' AND created_at >= DATE '2026-11-01' AND created_at < DATE '2026-11-11' GROUP BY 1) SELECT day, volume, ROUND(AVG(volume) OVER (ORDER BY day RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW), 2) AS avg_7d FROM daily ORDER BY day;`, explain: 'The RANGE frame covers the right 7 calendar days, but AVG divides by the number of rows present, not by the number of days. Zero days still have to exist as rows.' },
    ],
    hints: ['Generate all ten days first, then LEFT JOIN daily volume.', 'After that, every row is one day. Which window frame covers "this row and the 6 before"?', 'Round the average, not the volume.'],
    edgeCases: ['Days with no payments', 'First six days of the range', 'Payments just outside the range'],
    followUps: ['Should the first six days show an average at all? How would you return NULL until 7 days exist?', 'How do you compute a 7-day rolling count of distinct active customers? Why is that harder?', 'Build this in PySpark with Window.rowsBetween.'],
    performance: 'Pre-aggregate to one row per day before the window; the window then runs over 10 rows instead of every payment.',
    dialects: { snowflake: 'Same window syntax; generate days with a date dimension or GENERATOR.', mysql: 'MySQL 8 supports the ROWS frame; build days with a recursive CTE.' },
    rubric: ['Calendar zero-fill', 'Correct ROWS frame', 'Explains rows vs days'],
  }),

  sqlProblem({
    id: 'sql-i06',
    title: 'Longest daily payment streak per customer',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'ecommerce',
    concepts: ['gaps-islands', 'dedup'],
    minutes: 20,
    context: 'A loyalty programme rewards customers for consecutive days with a successful purchase.',
    prompt: 'For each customer with at least one SUCCESS payment, return customer_id, streak_start, streak_end and streak_days for their longest run of consecutive calendar days with a successful payment. If two runs are equally long, return the earlier one. Any row order.',
    primer: 'Gaps and islands: for distinct days d1 < d2 < ... number them with ROW_NUMBER(). For consecutive days, day − row_number stays constant, so it labels the island. GROUP BY that label to get each run. Remove duplicate days first.',
    tables: [payments],
    datasets: [
      {
        name: 'Sample',
        rows: {
          payments: [
            pay(1, 100, 10, 'SUCCESS', '2026-11-01 09:00:00'), pay(2, 100, 10, 'SUCCESS', '2026-11-02 09:00:00'), pay(3, 100, 15, 'SUCCESS', '2026-11-02 21:00:00'),
            pay(4, 100, 10, 'SUCCESS', '2026-11-03 09:00:00'), pay(5, 100, 10, 'SUCCESS', '2026-11-05 09:00:00'), pay(6, 100, 10, 'SUCCESS', '2026-11-06 09:00:00'),
            pay(7, 101, 20, 'SUCCESS', '2026-11-02 10:00:00'), pay(8, 101, 20, 'SUCCESS', '2026-11-04 10:00:00'), pay(9, 102, 30, 'FAILED', '2026-11-01 10:00:00'),
            pay(10, 103, 40, 'SUCCESS', '2026-11-10 10:00:00'), pay(11, 103, 40, 'SUCCESS', '2026-11-11 10:00:00'), pay(12, 103, 40, 'FAILED', '2026-11-12 10:00:00'),
            pay(13, 103, 40, 'SUCCESS', '2026-11-20 10:00:00'), pay(14, 103, 40, 'SUCCESS', '2026-11-21 10:00:00'),
          ],
        },
      },
      { name: 'Month boundary', hidden: true, rows: { payments: [pay(1, 200, 5, 'SUCCESS', '2026-10-30 23:00:00'), pay(2, 200, 5, 'SUCCESS', '2026-10-31 01:00:00'), pay(3, 200, 5, 'SUCCESS', '2026-11-01 00:30:00'), pay(4, 200, 5, 'SUCCESS', '2026-11-01 08:00:00')] } },
    ],
    solution: `WITH days AS (
  SELECT DISTINCT customer_id, created_at::date AS day
  FROM payments
  WHERE status = 'SUCCESS'
), islands AS (
  SELECT customer_id, day,
         day - CAST(ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY day) AS int) AS grp
  FROM days
), runs AS (
  SELECT customer_id, MIN(day) AS streak_start, MAX(day) AS streak_end, COUNT(*) AS streak_days
  FROM islands
  GROUP BY customer_id, grp
), best AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY streak_days DESC, streak_start) AS rn
  FROM runs
)
SELECT customer_id, streak_start, streak_end, streak_days
FROM best
WHERE rn = 1;`,
    explanation: 'DISTINCT first turns several payments on one day into one day. Subtracting the row number from the date gives the same value for every day of a run. The final ROW_NUMBER picks the longest run, earliest first on ties.',
    mistakes: [
      { id: 'no-distinct-days', label: 'Did not de-duplicate days', sql: `WITH islands AS (SELECT customer_id, created_at::date AS day, created_at::date - CAST(ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at) AS int) AS grp FROM payments WHERE status = 'SUCCESS'), runs AS (SELECT customer_id, MIN(day) AS streak_start, MAX(day) AS streak_end, COUNT(DISTINCT day) AS streak_days FROM islands GROUP BY customer_id, grp) SELECT customer_id, streak_start, streak_end, streak_days FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY streak_days DESC, streak_start) AS rn FROM runs) t WHERE rn = 1;`, explain: 'Two payments on one day consume two row numbers, which shifts the island label and splits a real streak. Reduce to distinct days first.' },
      { id: 'counted-failed', label: 'Counted failed-payment days', sql: `WITH days AS (SELECT DISTINCT customer_id, created_at::date AS day FROM payments), islands AS (SELECT customer_id, day, day - CAST(ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY day) AS int) AS grp FROM days), runs AS (SELECT customer_id, MIN(day) AS streak_start, MAX(day) AS streak_end, COUNT(*) AS streak_days FROM islands GROUP BY customer_id, grp) SELECT customer_id, streak_start, streak_end, streak_days FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY streak_days DESC, streak_start) AS rn FROM runs) t WHERE rn = 1;`, explain: 'Only successful purchases count toward the streak.' },
    ],
    hints: ['Reduce payments to distinct (customer, day) pairs that had a success.', 'Number those days per customer. What happens to (day − row_number) inside a run of consecutive days?', 'Group by that value to get each run, then pick the best run per customer.'],
    edgeCases: ['Several payments on one day', 'Runs across a month boundary', 'Two runs of equal length', 'Failed payments in between'],
    followUps: ['How would you find each customer\'s current streak as of today?', 'Solve it with LAG instead of ROW_NUMBER.', 'How would you allow one missed day ("streak freeze") inside a run?'],
    performance: 'DISTINCT shrinks payments to at most one row per customer per day before the windows sort them.',
    dialects: { snowflake: 'Use DATEADD(day, -ROW_NUMBER() OVER (...), day) for the island key.', mysql: 'Use DATE_SUB(day, INTERVAL ROW_NUMBER() OVER (...) DAY).' },
    rubric: ['Distinct days first', 'Correct island key', 'Deterministic tie-break'],
  }),

  sqlProblem({
    id: 'sql-i07',
    title: 'Sessionize app events',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'clickstream',
    concepts: ['sessionization', 'lag-lead', 'running-totals'],
    minutes: 20,
    context: 'Product analytics defines a session as a sequence of events from one user with no gap longer than 30 minutes. A gap of exactly 30 minutes stays in the same session.',
    prompt: 'Return user_id, session_no (1, 2, ... in time order per user), session_start, session_end (first and last event time) and events (event count), ordered by user_id, session_no.',
    primer: 'Sessionization is two window steps: (1) LAG(event_ts) per user gives the previous event; flag a new session when there is no previous event or the gap is too large; (2) a running SUM of that flag numbers the sessions.',
    tables: [{ name: 'events', columns: [['user_id', 'text'], ['event_ts', 'timestamp'], ['event_type', 'text']], note: 'One row per app event.' }],
    datasets: [
      {
        name: 'Sample',
        rows: {
          events: [
            ['u1', '2026-11-01 09:00:00', 'open'], ['u1', '2026-11-01 09:10:00', 'search'], ['u1', '2026-11-01 09:40:00', 'view'],
            ['u1', '2026-11-01 10:20:00', 'open'], ['u1', '2026-11-01 10:25:00', 'buy'], ['u2', '2026-11-01 09:05:00', 'open'],
            ['u2', '2026-11-01 11:00:00', 'open'], ['u2', '2026-11-01 11:29:00', 'view'], ['u3', '2026-11-01 23:50:00', 'open'], ['u3', '2026-11-02 00:10:00', 'view'],
          ],
        },
      },
      { name: 'Simultaneous events', hidden: true, rows: { events: [['u9', '2026-11-03 08:00:00', 'a'], ['u9', '2026-11-03 08:00:00', 'b'], ['u9', '2026-11-03 08:31:00', 'c']] } },
    ],
    ordered: true,
    solution: `WITH flagged AS (
  SELECT user_id, event_ts,
         CASE WHEN LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts) IS NULL
                OR event_ts - LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts) > INTERVAL '30 minutes'
              THEN 1 ELSE 0 END AS new_session
  FROM events
), numbered AS (
  SELECT user_id, event_ts,
         SUM(new_session) OVER (PARTITION BY user_id ORDER BY event_ts
                                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS session_no
  FROM flagged
)
SELECT user_id, session_no, MIN(event_ts) AS session_start, MAX(event_ts) AS session_end, COUNT(*) AS events
FROM numbered
GROUP BY user_id, session_no
ORDER BY user_id, session_no;`,
    explanation: 'A gap greater than 30 minutes starts a session; exactly 30 does not. The running sum of start flags is the session number. Partitioning by user keeps one user\'s events from closing another user\'s session, and midnight is not a boundary.',
    mistakes: [
      { id: 'gte-30', label: 'Started a session at exactly 30 minutes', sql: `WITH f AS (SELECT user_id, event_ts, CASE WHEN LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts) IS NULL OR event_ts - LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts) >= INTERVAL '30 minutes' THEN 1 ELSE 0 END AS s FROM events), n AS (SELECT user_id, event_ts, SUM(s) OVER (PARTITION BY user_id ORDER BY event_ts ROWS UNBOUNDED PRECEDING) AS session_no FROM f) SELECT user_id, session_no, MIN(event_ts) AS session_start, MAX(event_ts) AS session_end, COUNT(*) AS events FROM n GROUP BY 1, 2 ORDER BY 1, 2;`, explain: 'The definition says "longer than 30 minutes". A gap of exactly 30 continues the session.' },
      { id: 'no-partition', label: 'LAG across all users', sql: `WITH f AS (SELECT user_id, event_ts, CASE WHEN LAG(event_ts) OVER (ORDER BY event_ts) IS NULL OR event_ts - LAG(event_ts) OVER (ORDER BY event_ts) > INTERVAL '30 minutes' THEN 1 ELSE 0 END AS s FROM events), n AS (SELECT user_id, event_ts, SUM(s) OVER (PARTITION BY user_id ORDER BY event_ts ROWS UNBOUNDED PRECEDING) AS session_no FROM f) SELECT user_id, session_no, MIN(event_ts) AS session_start, MAX(event_ts) AS session_end, COUNT(*) AS events FROM n GROUP BY 1, 2 ORDER BY 1, 2;`, explain: 'Without PARTITION BY user_id, the previous event may belong to someone else.' },
      { id: 'split-midnight', label: 'Split sessions at midnight', sql: `WITH f AS (SELECT user_id, event_ts, CASE WHEN LAG(event_ts) OVER (PARTITION BY user_id, event_ts::date ORDER BY event_ts) IS NULL OR event_ts - LAG(event_ts) OVER (PARTITION BY user_id, event_ts::date ORDER BY event_ts) > INTERVAL '30 minutes' THEN 1 ELSE 0 END AS s FROM events), n AS (SELECT user_id, event_ts, SUM(s) OVER (PARTITION BY user_id ORDER BY event_ts ROWS UNBOUNDED PRECEDING) AS session_no FROM f) SELECT user_id, session_no, MIN(event_ts) AS session_start, MAX(event_ts) AS session_end, COUNT(*) AS events FROM n GROUP BY 1, 2 ORDER BY 1, 2;`, explain: 'Sessions are defined by inactivity, not by calendar day.' },
    ],
    hints: ['For each event, find the previous event of the same user.', 'Mark 1 when a new session starts, else 0. Check the boundary: > or >=?', 'A running SUM of those marks numbers the sessions.'],
    edgeCases: ['Gap of exactly 30 minutes', 'Session across midnight', 'Two events at the same time'],
    followUps: ['Events arrive up to 2 hours late. How do you sessionize a stream without waiting forever? (watermarks)', 'Do this in Spark Structured Streaming. What is session_window?', 'How do you compute average session length per user per day?'],
    performance: 'Both windows share one sort by (user_id, event_ts). In Spark, partition by user_id so each user\'s events land in one task.',
    dialects: { snowflake: 'Use DATEDIFF(minute, prev, event_ts) > 30 or TIMEDIFF; CONDITIONAL_TRUE_EVENT is a Snowflake shortcut for the running flag.', mysql: 'Use TIMESTAMPDIFF(MINUTE, prev, event_ts) > 30.' },
    rubric: ['Partition by user', 'Correct boundary', 'Running sum to number sessions'],
  }),

  sqlProblem({
    id: 'sql-i08',
    title: 'Strict checkout funnel',
    level: 'intermediate',
    difficulty: 'Hard',
    domain: 'clickstream',
    concepts: ['funnel', 'conditional-agg', 'lag-lead'],
    minutes: 25,
    context: 'Growth measures a strict funnel: view → add_to_cart → checkout → payment_success. A user counts for a step only if they did it at or after the time they reached the previous step.',
    prompt: 'Return step_no (1-4), step, users (distinct users who reached the step in order) and pct_of_previous (100 × users / previous step users, 1 decimal; NULL for step 1), ordered by step_no.',
    primer: 'For each user find t1 = first view; t2 = first add_to_cart at or after t1; t3 = first checkout at or after t2; t4 = first payment_success at or after t3. A LEFT JOIN with a time condition, then MIN, gives each next step. COUNT(t_k) counts users who reached step k.',
    tables: [{ name: 'events', columns: [['user_id', 'text'], ['event_type', 'text'], ['event_ts', 'timestamp']], note: 'event_type is view, add_to_cart, checkout or payment_success.' }],
    datasets: [
      {
        name: 'Sample',
        rows: {
          events: [
            ['u1', 'view', '2026-11-01 10:00:00'], ['u1', 'add_to_cart', '2026-11-01 10:05:00'], ['u1', 'checkout', '2026-11-01 10:07:00'], ['u1', 'payment_success', '2026-11-01 10:08:00'],
            ['u2', 'view', '2026-11-01 10:00:00'], ['u2', 'add_to_cart', '2026-11-01 10:10:00'],
            ['u3', 'add_to_cart', '2026-11-01 09:00:00'], ['u3', 'view', '2026-11-01 09:30:00'], ['u3', 'checkout', '2026-11-01 09:40:00'],
            ['u4', 'view', '2026-11-01 11:00:00'], ['u4', 'add_to_cart', '2026-11-01 11:01:00'], ['u4', 'checkout', '2026-11-01 11:02:00'],
            ['u5', 'payment_success', '2026-11-01 12:00:00'],
            ['u6', 'view', '2026-11-01 13:00:00'], ['u6', 'view', '2026-11-01 13:01:00'], ['u6', 'add_to_cart', '2026-11-01 13:02:00'], ['u6', 'add_to_cart', '2026-11-01 13:03:00'],
            ['u6', 'checkout', '2026-11-01 13:04:00'], ['u6', 'payment_success', '2026-11-01 13:05:00'],
          ],
        },
      },
      { name: 'Nobody pays', hidden: true, rows: { events: [['a', 'view', '2026-11-02 10:00:00'], ['a', 'add_to_cart', '2026-11-02 10:00:00'], ['b', 'view', '2026-11-02 10:00:00']] } },
    ],
    ordered: true,
    solution: `WITH s1 AS (
  SELECT user_id, MIN(event_ts) AS t1
  FROM events WHERE event_type = 'view'
  GROUP BY user_id
), s2 AS (
  SELECT s1.user_id, s1.t1, MIN(e.event_ts) AS t2
  FROM s1 LEFT JOIN events e
    ON e.user_id = s1.user_id AND e.event_type = 'add_to_cart' AND e.event_ts >= s1.t1
  GROUP BY s1.user_id, s1.t1
), s3 AS (
  SELECT s2.user_id, s2.t2, MIN(e.event_ts) AS t3
  FROM s2 LEFT JOIN events e
    ON e.user_id = s2.user_id AND e.event_type = 'checkout' AND e.event_ts >= s2.t2
  GROUP BY s2.user_id, s2.t2
), s4 AS (
  SELECT s3.user_id, s3.t2, s3.t3, MIN(e.event_ts) AS t4
  FROM s3 LEFT JOIN events e
    ON e.user_id = s3.user_id AND e.event_type = 'payment_success' AND e.event_ts >= s3.t3
  GROUP BY s3.user_id, s3.t2, s3.t3
), counts AS (
  SELECT 1 AS step_no, 'view' AS step, COUNT(*) AS users FROM s4
  UNION ALL SELECT 2, 'add_to_cart', COUNT(t2) FROM s4
  UNION ALL SELECT 3, 'checkout', COUNT(t3) FROM s4
  UNION ALL SELECT 4, 'payment_success', COUNT(t4) FROM s4
)
SELECT step_no, step, users,
       ROUND(100.0 * users / NULLIF(LAG(users) OVER (ORDER BY step_no), 0), 1) AS pct_of_previous
FROM counts
ORDER BY step_no;`,
    explanation: 'Each step looks for the first event of the next type at or after the previous step\'s time, so out-of-order events do not count. Users who never viewed never enter the funnel. COUNT(t_k) ignores NULL, which means "did not reach this step".',
    mistakes: [
      { id: 'non-strict', label: 'Counted each event type independently', sql: `WITH c AS (SELECT CASE event_type WHEN 'view' THEN 1 WHEN 'add_to_cart' THEN 2 WHEN 'checkout' THEN 3 ELSE 4 END AS step_no, event_type AS step, COUNT(DISTINCT user_id) AS users FROM events GROUP BY event_type) SELECT step_no, step, users, ROUND(100.0 * users / NULLIF(LAG(users) OVER (ORDER BY step_no), 0), 1) AS pct_of_previous FROM c ORDER BY step_no;`, explain: 'Counting users per event type ignores order: u3 added to cart before viewing and u5 paid without viewing. A funnel requires each step after the previous one.' },
      { id: 'order-ignored', label: 'Required earlier steps but ignored time order', sql: `WITH u AS (SELECT user_id, bool_or(event_type = 'view') AS v, bool_or(event_type = 'add_to_cart') AS a, bool_or(event_type = 'checkout') AS c, bool_or(event_type = 'payment_success') AS p FROM events GROUP BY user_id), counts AS (SELECT 1 AS step_no, 'view' AS step, COUNT(*) FILTER (WHERE v) AS users FROM u UNION ALL SELECT 2, 'add_to_cart', COUNT(*) FILTER (WHERE v AND a) FROM u UNION ALL SELECT 3, 'checkout', COUNT(*) FILTER (WHERE v AND a AND c) FROM u UNION ALL SELECT 4, 'payment_success', COUNT(*) FILTER (WHERE v AND a AND c AND p) FROM u) SELECT step_no, step, users, ROUND(100.0 * users / NULLIF(LAG(users) OVER (ORDER BY step_no), 0), 1) AS pct_of_previous FROM counts ORDER BY step_no;`, explain: 'u3 did all of view, add_to_cart and checkout, but added to cart before viewing. A strict funnel compares times.' },
    ],
    hints: ['Start with each user\'s first view time.', 'For step 2, find the first add_to_cart at or after that time (LEFT JOIN with a time condition, then MIN).', 'Repeat for steps 3 and 4, then count non-NULL times per step and use LAG for the percentage.'],
    edgeCases: ['Steps done out of order', 'Repeated events', 'Later steps without earlier ones', 'Simultaneous steps'],
    followUps: ['Product wants the funnel within a single session (30-minute gap). How does the query change?', 'How do you compute median time between steps?', 'At 2 billion events a day, how would you precompute this daily?'],
    performance: 'Each step joins events once; with an index or clustering on (user_id, event_type, event_ts) each lookup is cheap. In a warehouse, filter to the four event types first.',
    dialects: { snowflake: 'Same approach; MATCH_RECOGNIZE can also express ordered patterns.', mysql: 'Same approach with LEFT JOINs; no FILTER clause.' },
    rubric: ['Strict time ordering', 'Users without an earlier step excluded', 'Correct conversion percentages'],
  }),

  sqlProblem({
    id: 'sql-i09',
    title: 'Month-1 retention by signup cohort',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'ecommerce',
    concepts: ['cohort-retention', 'joins', 'dates'],
    minutes: 20,
    context: 'Leadership tracks whether new users come back: a user is retained if they make a successful payment in the calendar month after their signup month.',
    prompt: 'Return cohort_month (first day of the signup month, as a date), cohort_size, retained_users and retention_pct (100 × retained / size, 1 decimal), ordered by cohort_month.',
    primer: 'Cohort analysis: assign each user a cohort (date_trunc(\'month\', signup_date)), then check activity in a window relative to the cohort. Count the cohort from users, not from activity, or users without activity disappear from the denominator.',
    tables: [
      { name: 'users', columns: [['user_id', 'int'], ['signup_date', 'date']], note: 'One row per user.' },
      { name: 'payments', columns: [['payment_id', 'int'], ['user_id', 'int'], ['amount', 'numeric(12,2)'], ['status', 'text'], ['created_at', 'timestamp']], note: 'Payments by users.' },
    ],
    datasets: [
      {
        name: 'Sample',
        rows: {
          users: [[1, '2026-01-05'], [2, '2026-01-20'], [3, '2026-01-31'], [4, '2026-02-02'], [5, '2026-02-15'], [6, '2026-03-01']],
          payments: [
            [1, 1, 100, 'SUCCESS', '2026-02-10 10:00:00'], [2, 1, 100, 'SUCCESS', '2026-02-12 10:00:00'], [3, 2, 100, 'SUCCESS', '2026-01-25 10:00:00'],
            [4, 2, 100, 'FAILED', '2026-02-05 10:00:00'], [5, 3, 100, 'SUCCESS', '2026-03-02 10:00:00'], [6, 4, 100, 'SUCCESS', '2026-03-31 23:00:00'], [7, 6, 100, 'SUCCESS', '2026-04-01 00:00:00'],
          ],
        },
      },
      { name: 'Cohort with nobody retained', hidden: true, rows: { users: [[10, '2026-05-03'], [11, '2026-05-30']], payments: [[1, 10, 50, 'SUCCESS', '2026-05-04 10:00:00'], [2, 11, 50, 'SUCCESS', '2026-07-01 10:00:00']] } },
    ],
    ordered: true,
    solution: `WITH cohort AS (
  SELECT user_id, date_trunc('month', signup_date)::date AS cohort_month
  FROM users
), retained AS (
  SELECT DISTINCT c.user_id
  FROM cohort c
  JOIN payments p ON p.user_id = c.user_id
  WHERE p.status = 'SUCCESS'
    AND p.created_at >= c.cohort_month + INTERVAL '1 month'
    AND p.created_at <  c.cohort_month + INTERVAL '2 months'
)
SELECT c.cohort_month,
       COUNT(*) AS cohort_size,
       COUNT(r.user_id) AS retained_users,
       ROUND(100.0 * COUNT(r.user_id) / COUNT(*), 1) AS retention_pct
FROM cohort c
LEFT JOIN retained r ON r.user_id = c.user_id
GROUP BY c.cohort_month
ORDER BY c.cohort_month;`,
    explanation: 'The cohort comes from users, so user 5 (no payments) stays in the denominator. Retention is a half-open range covering the next calendar month. DISTINCT stops a user with two payments from being counted twice.',
    mistakes: [
      { id: 'inner-join-cohort', label: 'Cohort size counted only users who paid', sql: `SELECT date_trunc('month', u.signup_date)::date AS cohort_month, COUNT(DISTINCT u.user_id) AS cohort_size, COUNT(DISTINCT u.user_id) FILTER (WHERE p.status = 'SUCCESS' AND p.created_at >= date_trunc('month', u.signup_date) + INTERVAL '1 month' AND p.created_at < date_trunc('month', u.signup_date) + INTERVAL '2 months') AS retained_users, ROUND(100.0 * COUNT(DISTINCT u.user_id) FILTER (WHERE p.status = 'SUCCESS' AND p.created_at >= date_trunc('month', u.signup_date) + INTERVAL '1 month' AND p.created_at < date_trunc('month', u.signup_date) + INTERVAL '2 months') / COUNT(DISTINCT u.user_id), 1) AS retention_pct FROM users u JOIN payments p ON p.user_id = u.user_id GROUP BY 1 ORDER BY 1;`, explain: 'An inner join drops users with no payments from the cohort, so retention looks better than it is.' },
      { id: 'thirty-days', label: 'Used 30 days after signup instead of the next calendar month', sql: `WITH r AS (SELECT DISTINCT u.user_id FROM users u JOIN payments p ON p.user_id = u.user_id WHERE p.status = 'SUCCESS' AND p.created_at > u.signup_date AND p.created_at <= u.signup_date + INTERVAL '30 days') SELECT date_trunc('month', u.signup_date)::date AS cohort_month, COUNT(*) AS cohort_size, COUNT(r.user_id) AS retained_users, ROUND(100.0 * COUNT(r.user_id) / COUNT(*), 1) AS retention_pct FROM users u LEFT JOIN r ON r.user_id = u.user_id GROUP BY 1 ORDER BY 1;`, explain: 'The metric is defined on calendar months. A different definition can be valid, but it is a different metric; confirm the definition before writing SQL.' },
    ],
    hints: ['Build the cohort from users so everyone is in the denominator.', 'Find users with a successful payment in [cohort_month + 1 month, cohort_month + 2 months).', 'LEFT JOIN the retained users back to the cohort and count.'],
    edgeCases: ['User with no payments', 'Payment on the last second of the next month', 'Several qualifying payments', 'Cohort with nobody retained'],
    followUps: ['Extend to a full cohort matrix (month 0 to month 6).', 'Why do recent cohorts look worse in a retention matrix, and how do you present that?', 'How would you compute this daily on 300 million users?'],
    performance: 'Pre-filter payments to SUCCESS and to the needed time window before joining; in Spark broadcast the small cohort table if it fits.',
    dialects: { snowflake: 'DATE_TRUNC(\'month\', signup_date) and DATEADD(month, 1, ...).', mysql: 'Use DATE_FORMAT(signup_date, \'%Y-%m-01\') and DATE_ADD(..., INTERVAL 1 MONTH).' },
    rubric: ['Cohort denominator from users', 'Calendar-month window', 'No double counting'],
  }),

  sqlProblem({
    id: 'sql-i10',
    title: 'Repeated payments within 10 minutes',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'fraud',
    concepts: ['time-window-join', 'lag-lead'],
    minutes: 15,
    context: 'Duplicate charges anger customers. Risk flags a payment as a repeat if the same card paid the same merchant the same amount at most 10 minutes earlier.',
    prompt: 'Return the payment_id of every repeat payment: there is an earlier payment with the same card_id, merchant_id and amount, at most 10 minutes (inclusive) before it. Any row order.',
    primer: 'Two equivalent ways: (1) LAG(created_at) OVER (PARTITION BY card, merchant, amount ORDER BY created_at) and compare the gap; (2) a self-join a.created_at < b.created_at AND b.created_at <= a.created_at + INTERVAL \'10 minutes\'.',
    tables: [{ name: 'card_payments', columns: [['payment_id', 'int'], ['card_id', 'text'], ['merchant_id', 'int'], ['amount', 'numeric(12,2)'], ['created_at', 'timestamp']], note: 'One row per card payment.' }],
    datasets: [
      {
        name: 'Sample',
        rows: {
          card_payments: [
            [1, 'C1', 10, 499, '2026-11-01 10:00:00'], [2, 'C1', 10, 499, '2026-11-01 10:04:00'], [3, 'C1', 10, 499, '2026-11-01 10:14:00'],
            [4, 'C1', 10, 199, '2026-11-01 10:05:00'], [5, 'C1', 11, 499, '2026-11-01 10:06:00'], [6, 'C2', 10, 499, '2026-11-01 10:01:00'],
            [7, 'C2', 10, 499, '2026-11-01 10:12:00'], [8, 'C3', 12, 50, '2026-11-01 23:58:00'], [9, 'C3', 12, 50, '2026-11-02 00:03:00'],
          ],
        },
      },
      { name: 'No repeats', hidden: true, rows: { card_payments: [[1, 'D1', 10, 100, '2026-11-05 10:00:00'], [2, 'D1', 10, 100, '2026-11-05 10:10:01']] } },
    ],
    solution: `SELECT payment_id
FROM (
  SELECT payment_id, created_at,
         LAG(created_at) OVER (PARTITION BY card_id, merchant_id, amount ORDER BY created_at) AS prev_at
  FROM card_payments
) t
WHERE created_at - prev_at <= INTERVAL '10 minutes';`,
    explanation: 'Partitioning by card, merchant and amount means the previous row is the previous identical charge. If any identical charge is within 10 minutes, the immediately previous one is too, so comparing with LAG is enough. The first charge has no previous row and is never flagged.',
    alternatives: [
      {
        title: 'Self-join with EXISTS',
        sql: `SELECT b.payment_id
FROM card_payments b
WHERE EXISTS (
  SELECT 1 FROM card_payments a
  WHERE a.card_id = b.card_id AND a.merchant_id = b.merchant_id AND a.amount = b.amount
    AND a.created_at < b.created_at
    AND b.created_at <= a.created_at + INTERVAL '10 minutes'
);`,
        note: 'Easier to adapt to "within N minutes of any earlier charge" rules, but a range self-join can be expensive on large tables.',
      },
    ],
    mistakes: [
      { id: 'strict-lt', label: 'Excluded exactly 10 minutes', sql: `SELECT payment_id FROM (SELECT payment_id, created_at, LAG(created_at) OVER (PARTITION BY card_id, merchant_id, amount ORDER BY created_at) AS prev_at FROM card_payments) t WHERE created_at - prev_at < INTERVAL '10 minutes';`, explain: '"At most 10 minutes" includes 10 minutes.' },
      { id: 'flag-both', label: 'Flagged the original payment too', sql: `SELECT DISTINCT a.payment_id FROM card_payments a JOIN card_payments b ON a.card_id = b.card_id AND a.merchant_id = b.merchant_id AND a.amount = b.amount AND a.payment_id <> b.payment_id AND ABS(EXTRACT(EPOCH FROM (a.created_at - b.created_at))) <= 600;`, explain: 'Using an absolute difference flags both sides of a pair. Only the later payment is a repeat.' },
      { id: 'partition-card-only', label: 'Compared only with the card\'s previous payment', sql: `SELECT payment_id FROM (SELECT *, LAG(created_at) OVER (PARTITION BY card_id ORDER BY created_at) AS prev_at, LAG(merchant_id) OVER (PARTITION BY card_id ORDER BY created_at) AS prev_m, LAG(amount) OVER (PARTITION BY card_id ORDER BY created_at) AS prev_a FROM card_payments) t WHERE prev_m = merchant_id AND prev_a = amount AND created_at - prev_at <= INTERVAL '10 minutes';`, explain: 'Another payment between two identical charges hides the repeat. Partition by everything that defines "identical".' },
    ],
    hints: ['What makes two payments "the same charge"? Those columns define the partition.', 'Compare each payment with the previous identical one.', 'Check the boundary: is exactly 10 minutes a repeat?'],
    edgeCases: ['Exactly 10 minutes', 'Different merchant or amount in between', 'Across midnight', 'Chains of repeats'],
    followUps: ['Detect this in real time as payments stream in. What state does the stream processor keep, and for how long?', 'Amounts can differ by currency rounding (499.00 vs 499.01). How would you match "nearly equal" amounts?', 'How do you avoid flagging legitimate repeat purchases such as two coffees?'],
    performance: 'The LAG version sorts once per partition. A range self-join can explode when a card has many charges; bound it with the time window and partition keys.',
    dialects: { snowflake: 'Use DATEDIFF(second, prev_at, created_at) <= 600.', mysql: 'Use TIMESTAMPDIFF(SECOND, prev_at, created_at) <= 600.' },
    rubric: ['Correct definition of identical charges', 'Inclusive boundary', 'Only the later payment flagged'],
  }),

  sqlProblem({
    id: 'sql-i11',
    title: 'Reconcile the ledger with the bank statement',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'reconciliation',
    concepts: ['reconciliation', 'joins', 'null-logic'],
    minutes: 15,
    context: 'Every morning finance reconciles the internal ledger against the bank statement. Each side has at most one row per txn_ref.',
    prompt: "Return txn_ref, ledger_amount, bank_amount and issue for every mismatch: 'MISSING_IN_BANK' (only in the ledger), 'MISSING_IN_LEDGER' (only in the bank) or 'AMOUNT_MISMATCH' (in both, amounts differ; a NULL amount on one side counts as different). Matched rows are not returned. Any row order.",
    primer: 'FULL OUTER JOIN keeps unmatched rows from both sides. COALESCE(l.txn_ref, b.txn_ref) gives the key from whichever side exists. a <> b is unknown when either is NULL; a IS DISTINCT FROM b treats NULL as a comparable value.',
    tables: [
      { name: 'ledger', columns: [['txn_ref', 'text'], ['amount', 'numeric(12,2)'], ['booked_on', 'date']], note: 'Internal ledger.' },
      { name: 'bank', columns: [['txn_ref', 'text'], ['amount', 'numeric(12,2)'], ['value_date', 'date']], note: 'Bank statement.' },
    ],
    datasets: [
      {
        name: 'Sample',
        rows: {
          ledger: [['T1', 100, '2026-11-01'], ['T2', 250, '2026-11-01'], ['T3', 75.5, '2026-11-01'], ['T4', 300, '2026-11-02']],
          bank: [['T1', 100, '2026-11-01'], ['T2', 205, '2026-11-02'], ['T4', 300, '2026-11-02'], ['T5', 40, '2026-11-02']],
        },
      },
      { name: 'NULL amount', hidden: true, note: 'A NULL on one side is a mismatch, not a match.', rows: { ledger: [['T6', null, '2026-11-03'], ['T7', 10, '2026-11-03']], bank: [['T6', 10, '2026-11-03'], ['T7', 10, '2026-11-03']] } },
    ],
    solution: `SELECT COALESCE(l.txn_ref, b.txn_ref) AS txn_ref,
       l.amount AS ledger_amount,
       b.amount AS bank_amount,
       CASE WHEN b.txn_ref IS NULL THEN 'MISSING_IN_BANK'
            WHEN l.txn_ref IS NULL THEN 'MISSING_IN_LEDGER'
            ELSE 'AMOUNT_MISMATCH' END AS issue
FROM ledger l
FULL OUTER JOIN bank b ON b.txn_ref = l.txn_ref
WHERE l.txn_ref IS NULL
   OR b.txn_ref IS NULL
   OR l.amount IS DISTINCT FROM b.amount;`,
    explanation: 'FULL OUTER JOIN keeps both kinds of missing rows. Missing-ness is tested on the join key, which is never NULL in a real row. IS DISTINCT FROM makes NULL vs 10 a mismatch.',
    mistakes: [
      { id: 'left-join-only', label: 'LEFT JOIN missed bank-only rows', sql: `SELECT l.txn_ref, l.amount AS ledger_amount, b.amount AS bank_amount, CASE WHEN b.txn_ref IS NULL THEN 'MISSING_IN_BANK' ELSE 'AMOUNT_MISMATCH' END AS issue FROM ledger l LEFT JOIN bank b ON b.txn_ref = l.txn_ref WHERE b.txn_ref IS NULL OR l.amount IS DISTINCT FROM b.amount;`, explain: 'Money in the bank that the ledger does not know about is the most important case. A reconciliation needs both directions: FULL OUTER JOIN.' },
      { id: 'null-unsafe', label: 'Compared amounts with <>', sql: `SELECT COALESCE(l.txn_ref, b.txn_ref) AS txn_ref, l.amount AS ledger_amount, b.amount AS bank_amount, CASE WHEN b.txn_ref IS NULL THEN 'MISSING_IN_BANK' WHEN l.txn_ref IS NULL THEN 'MISSING_IN_LEDGER' ELSE 'AMOUNT_MISMATCH' END AS issue FROM ledger l FULL OUTER JOIN bank b ON b.txn_ref = l.txn_ref WHERE l.txn_ref IS NULL OR b.txn_ref IS NULL OR l.amount <> b.amount;`, explain: 'NULL <> 10 is unknown, so a missing amount is treated as a match. Use IS DISTINCT FROM.' },
    ],
    hints: ['Which join keeps unmatched rows from both tables?', 'How do you tell which side is missing? Test the join key, not the amount.', 'What does NULL <> 10 return? Try it.'],
    edgeCases: ['Row only in the ledger', 'Row only in the bank', 'NULL amount on one side'],
    followUps: ['txn_ref can appear twice on one side (split settlements). How does the query change?', 'Bank rows arrive up to 3 days late. How do you avoid raising false MISSING_IN_BANK alerts?', 'How would you run this daily over 100 million rows per side?'],
    performance: 'FULL OUTER JOIN on an equality key is a hash or merge join; in Spark both sides shuffle on txn_ref, so partition both feeds by date first to limit the volume.',
    dialects: { snowflake: 'Supports FULL OUTER JOIN and IS DISTINCT FROM; EQUAL_NULL(a, b) is the NULL-safe equality.', mysql: 'No FULL OUTER JOIN: UNION a LEFT JOIN and a RIGHT JOIN. NULL-safe equality is a <=> b.' },
    rubric: ['FULL OUTER JOIN', 'Missing-side test on the key', 'NULL-safe amount comparison'],
  }),

  sqlProblem({
    id: 'sql-i12',
    title: 'Account hierarchy roll-up',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'banking',
    concepts: ['recursive-cte', 'aggregation'],
    minutes: 20,
    context: 'Corporate banking shows each account\'s balance including all sub-accounts below it, at any depth.',
    prompt: 'Return account_id and subtree_balance: the account\'s own balance plus the balances of all its descendants. Any row order.',
    primer: 'WITH RECURSIVE has an anchor query and a recursive query joined with UNION ALL. To pair every account with all its descendants: anchor (account, account); recursive step joins children of the current descendant.',
    tables: [{ name: 'accounts', columns: [['account_id', 'int'], ['parent_id', 'int'], ['balance', 'numeric(12,2)']], note: 'parent_id is NULL for top-level accounts.' }],
    datasets: [
      { name: 'Sample', rows: { accounts: [[1, null, 100], [2, 1, 50], [3, 1, 25], [4, 2, 10], [5, 4, 5], [6, null, 70], [7, 6, 30]] } },
      { name: 'Deep chain', hidden: true, rows: { accounts: [[10, null, 1], [11, 10, 2], [12, 11, 3], [13, 12, 4], [14, 13, 5], [15, 14, 6]] } },
    ],
    solution: `WITH RECURSIVE pairs (ancestor_id, descendant_id) AS (
  SELECT account_id, account_id FROM accounts
  UNION ALL
  SELECT p.ancestor_id, a.account_id
  FROM pairs p
  JOIN accounts a ON a.parent_id = p.descendant_id
)
SELECT p.ancestor_id AS account_id, SUM(a.balance) AS subtree_balance
FROM pairs p
JOIN accounts a ON a.account_id = p.descendant_id
GROUP BY p.ancestor_id;`,
    explanation: 'Every account is its own descendant (anchor). Each recursive step adds the children of the descendants found so far, at any depth. Summing balances per ancestor gives the roll-up.',
    mistakes: [
      { id: 'one-level', label: 'Only added direct children', sql: `SELECT a.account_id, a.balance + COALESCE(SUM(c.balance), 0) AS subtree_balance FROM accounts a LEFT JOIN accounts c ON c.parent_id = a.account_id GROUP BY a.account_id, a.balance;`, explain: 'Grandchildren and deeper levels are missed. Hierarchies of unknown depth need recursion.' },
    ],
    hints: ['Think in pairs (ancestor, descendant). What is the simplest pair for every account?', 'If (A, D) is a pair and C is a child of D, then (A, C) is a pair.', 'Join the pairs back to accounts to sum the descendant balances.'],
    edgeCases: ['Leaf accounts', 'Several roots', 'Deep chains'],
    followUps: ['The data has a cycle (1 → 2 → 1). What happens, and how do you guard against it?', 'How would you store the hierarchy so roll-ups do not need recursion every time? (closure table, path column)', 'Spark SQL has no recursive CTE in older versions. How would you solve it there?'],
    performance: 'Recursion depth equals hierarchy depth. For large hierarchies, materialise a closure table (ancestor, descendant, depth) when the hierarchy changes.',
    dialects: { snowflake: 'WITH RECURSIVE works; CONNECT BY is also supported.', mysql: 'MySQL 8 supports WITH RECURSIVE.' },
    rubric: ['Correct anchor and recursive step', 'Handles any depth', 'Mentions cycle protection'],
  }),

  sqlProblem({
    id: 'sql-i13',
    title: 'Median and p95 gateway latency',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'payments',
    concepts: ['percentiles', 'aggregation'],
    minutes: 12,
    context: 'SRE reviews payment gateway latency. Averages hide slow tails, so they track the median and the 95th percentile.',
    prompt: 'For each gateway return gateway, calls, median_ms and p95_ms using continuous (interpolated) percentiles, both rounded to 1 decimal. Any row order.',
    primer: 'percentile_cont(0.5) WITHIN GROUP (ORDER BY x) interpolates between the two middle values; percentile_disc returns an actual value from the data. For p95 with few rows, the two differ a lot.',
    tables: [{ name: 'gateway_calls', columns: [['call_id', 'int'], ['gateway', 'text'], ['latency_ms', 'int']], note: 'One row per call.' }],
    datasets: [
      { name: 'Sample', rows: { gateway_calls: [[1, 'A', 100], [2, 'A', 120], [3, 'A', 130], [4, 'A', 150], [5, 'A', 900], [6, 'B', 80], [7, 'B', 90], [8, 'C', 200]] } },
      { name: 'Even count', hidden: true, rows: { gateway_calls: [[1, 'D', 10], [2, 'D', 20], [3, 'D', 30], [4, 'D', 40]] } },
    ],
    solution: `SELECT gateway,
       COUNT(*) AS calls,
       ROUND(percentile_cont(0.5)  WITHIN GROUP (ORDER BY latency_ms)::numeric, 1) AS median_ms,
       ROUND(percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)::numeric, 1) AS p95_ms
FROM gateway_calls
GROUP BY gateway;`,
    explanation: 'percentile_cont is an ordered-set aggregate. It returns double precision, so cast to numeric before ROUND(x, 1).',
    mistakes: [
      { id: 'average', label: 'Used AVG as the median', sql: `SELECT gateway, COUNT(*) AS calls, ROUND(AVG(latency_ms), 1) AS median_ms, ROUND(percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)::numeric, 1) AS p95_ms FROM gateway_calls GROUP BY gateway;`, explain: 'The 900 ms outlier pulls the average far above the typical call. That is exactly why latency is reported as percentiles.' },
      { id: 'discrete', label: 'Used percentile_disc', sql: `SELECT gateway, COUNT(*) AS calls, ROUND(percentile_disc(0.5) WITHIN GROUP (ORDER BY latency_ms)::numeric, 1) AS median_ms, ROUND(percentile_disc(0.95) WITHIN GROUP (ORDER BY latency_ms)::numeric, 1) AS p95_ms FROM gateway_calls GROUP BY gateway;`, explain: 'The requirement asks for continuous (interpolated) percentiles. Know which one your dashboard uses; they differ on small samples.' },
    ],
    hints: ['Percentiles are ordered-set aggregates: percentile_cont(p) WITHIN GROUP (ORDER BY col).', 'Continuous or discrete?', 'ROUND(double precision, 1) does not exist in PostgreSQL; cast to numeric.'],
    edgeCases: ['Single call', 'Even number of calls', 'Outliers'],
    followUps: ['Exact percentiles over 10 billion rows are expensive. What approximate method would you use?', 'Can you average p95 values of two hours to get the p95 of the day? Why not?', 'How would you alert when p95 doubles?'],
    performance: 'Exact percentiles sort each group. At scale use approximate sketches (t-digest, KLL; APPROX_PERCENTILE in Spark and Snowflake), which are mergeable across partitions.',
    dialects: { snowflake: 'PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ...); MEDIAN(x); APPROX_PERCENTILE(x, 0.95).', mysql: 'No percentile functions; emulate with window functions (ROW_NUMBER and COUNT).' },
    rubric: ['Ordered-set aggregate syntax', 'Continuous vs discrete explained', 'Mentions approximate percentiles at scale'],
  }),

  sqlProblem({
    id: 'sql-i14',
    title: 'Convert payments with the FX rate in effect',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'payments',
    concepts: ['asof-join', 'joins'],
    minutes: 20,
    context: 'International payments are reported in USD using the rate that was in effect on the payment date. Rates change on irregular dates.',
    prompt: 'Return payment_id and amount_usd = amount × the rate of the payment\'s currency with the latest effective_from on or before the payment date, rounded to 2 decimals. If no rate was in effect yet, amount_usd is NULL. Any row order.',
    primer: 'An as-of join finds, for each row, the latest row of another table at or before its time. In PostgreSQL use LEFT JOIN LATERAL (... ORDER BY effective_from DESC LIMIT 1) ON true; or turn rates into ranges with LEAD(effective_from) and join on the range.',
    tables: [
      { name: 'fx_rates', columns: [['currency', 'text'], ['rate_to_usd', 'numeric(12,6)'], ['effective_from', 'date']], note: 'A rate applies from effective_from until the next row for the same currency.' },
      { name: 'intl_payments', columns: [['payment_id', 'int'], ['currency', 'text'], ['amount', 'numeric(12,2)'], ['created_at', 'timestamp']], note: 'Payments in local currency.' },
    ],
    datasets: [
      {
        name: 'Sample',
        rows: {
          fx_rates: [['INR', 0.012, '2026-01-01'], ['INR', 0.0118, '2026-03-01'], ['EUR', 1.08, '2026-02-15']],
          intl_payments: [[1, 'INR', 10000, '2026-02-28 23:59:00'], [2, 'INR', 10000, '2026-03-01 00:00:00'], [3, 'EUR', 50, '2026-02-14 10:00:00'], [4, 'EUR', 50, '2026-02-20 10:00:00'], [5, 'INR', 2500, '2026-05-10 09:00:00']],
        },
      },
      { name: 'Rate changes on the payment day', hidden: true, rows: { fx_rates: [['GBP', 1.25, '2026-06-01'], ['GBP', 1.3, '2026-06-10']], intl_payments: [[1, 'GBP', 100, '2026-06-10 08:00:00'], [2, 'GBP', 100, '2026-06-09 23:00:00']] } },
    ],
    solution: `SELECT p.payment_id,
       ROUND(p.amount * r.rate_to_usd, 2) AS amount_usd
FROM intl_payments p
LEFT JOIN LATERAL (
  SELECT f.rate_to_usd
  FROM fx_rates f
  WHERE f.currency = p.currency
    AND f.effective_from <= p.created_at::date
  ORDER BY f.effective_from DESC
  LIMIT 1
) r ON true;`,
    explanation: 'For each payment, LATERAL picks the newest rate of the same currency that started on or before the payment date. LEFT JOIN keeps payments that have no rate yet, with NULL.',
    alternatives: [
      {
        title: 'Rate ranges with LEAD',
        sql: `WITH ranges AS (
  SELECT currency, rate_to_usd, effective_from,
         LEAD(effective_from) OVER (PARTITION BY currency ORDER BY effective_from) AS effective_to
  FROM fx_rates
)
SELECT p.payment_id, ROUND(p.amount * r.rate_to_usd, 2) AS amount_usd
FROM intl_payments p
LEFT JOIN ranges r
  ON r.currency = p.currency
 AND p.created_at::date >= r.effective_from
 AND (r.effective_to IS NULL OR p.created_at::date < r.effective_to);`,
        note: 'Ranges work in every engine, including Spark, and are the same shape as an SCD Type 2 dimension.',
      },
    ],
    mistakes: [
      { id: 'exact-date', label: 'Joined on the exact date', sql: `SELECT p.payment_id, ROUND(p.amount * f.rate_to_usd, 2) AS amount_usd FROM intl_payments p LEFT JOIN fx_rates f ON f.currency = p.currency AND f.effective_from = p.created_at::date;`, explain: 'Rates are not published every day. The rate in effect is the latest one on or before the date.' },
      { id: 'latest-overall', label: 'Used the newest rate regardless of the payment date', sql: `SELECT p.payment_id, ROUND(p.amount * r.rate_to_usd, 2) AS amount_usd FROM intl_payments p LEFT JOIN (SELECT DISTINCT ON (currency) currency, rate_to_usd FROM fx_rates ORDER BY currency, effective_from DESC) r ON r.currency = p.currency;`, explain: 'Historical payments must use historical rates, otherwise every report changes when a new rate arrives.' },
    ],
    hints: ['For one payment, write the query that finds its rate. Then make it run per payment.', 'LATERAL lets a subquery refer to the outer row.', 'What should happen when the payment is before the first rate?'],
    edgeCases: ['Payment before the first rate', 'Rate changing on the payment date', 'Payment at 23:59 the day before a change'],
    followUps: ['How is this the same problem as joining facts to an SCD Type 2 dimension?', 'How do you do an as-of join in Spark? In Snowflake (ASOF JOIN)?', 'Rates are corrected retroactively. What happens to already-reported revenue?'],
    performance: 'LATERAL with ORDER BY ... LIMIT 1 is fast with an index on (currency, effective_from). Range joins suit engines without LATERAL.',
    dialects: { snowflake: 'Snowflake has ASOF JOIN ... MATCH_CONDITION (p.created_at >= f.effective_from).', mysql: 'MySQL 8 supports LATERAL derived tables since 8.0.14.' },
    rubric: ['Correct as-of semantics', 'Keeps payments with no rate', 'Mentions SCD2-style ranges'],
  }),

  sqlProblem({
    id: 'sql-i15',
    title: 'City revenue and delivery fees without fan-out',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'food delivery',
    concepts: ['grain-fanout', 'aggregation', 'joins'],
    minutes: 15,
    context: 'A food-delivery company reports, per customer city, how many orders were placed, the food revenue from order items and the delivery fees collected. orders is at order grain (one delivery fee per order); order_items is at item grain (many rows per order). Last quarter the delivery-fee number on the city dashboard was about twice what finance collected.',
    prompt: 'Return city, orders (number of orders), item_revenue (sum of qty × unit_price over all items) and delivery_fees (each order\'s delivery_fee counted once) for every city with at least one order. Any row order.',
    primer: 'Every table has a grain: what one row means. Joining an order-grain table to an item-grain table repeats each order once per item, so any order-level measure summed after the join is multiplied (fan-out). Fix it by aggregating the finer table to the coarser grain first, then joining one row to one row. Example: WITH t AS (SELECT invoice_id, SUM(amount) AS lines FROM invoice_lines GROUP BY invoice_id) SELECT i.region, SUM(i.tax), SUM(t.lines) FROM invoices i JOIN t USING (invoice_id) GROUP BY i.region;',
    tables: [
      { name: 'customers', columns: [['customer_id', 'int'], ['city', 'text']], note: 'One row per customer.' },
      { name: 'orders', columns: [['order_id', 'int'], ['customer_id', 'int'], ['order_date', 'date'], ['delivery_fee', 'numeric(8,2)']], note: 'Order grain: one row per order.' },
      { name: 'order_items', columns: [['order_id', 'int'], ['item_name', 'text'], ['qty', 'int'], ['unit_price', 'numeric(8,2)']], note: 'Item grain: one or more rows per order.' },
    ],
    datasets: [
      {
        name: 'Sample',
        rows: {
          customers: [[1, 'Bengaluru'], [2, 'Bengaluru'], [3, 'Pune']],
          orders: [[101, 1, '2026-11-01', 40], [102, 1, '2026-11-01', 40], [103, 2, '2026-11-02', 25], [104, 3, '2026-11-02', 30]],
          order_items: [
            [101, 'Masala dosa', 2, 120], [101, 'Filter coffee', 2, 40],
            [102, 'Idli', 1, 60],
            [103, 'Biryani', 1, 280], [103, 'Raita', 1, 40], [103, 'Gulab jamun', 2, 50],
            [104, 'Misal pav', 1, 90],
          ],
        },
      },
      {
        name: 'Same fee on every order',
        hidden: true,
        note: 'Equal fees across orders catch SUM(DISTINCT delivery_fee); many items per order catch the fan-out.',
        rows: {
          customers: [[1, 'Hyderabad'], [2, 'Chennai'], [3, 'Chennai']],
          orders: [[201, 1, '2026-11-05', 35], [202, 2, '2026-11-05', 35], [203, 3, '2026-11-06', 35]],
          order_items: [
            [201, 'Haleem', 1, 100], [201, 'Naan', 1, 100], [201, 'Kebab', 1, 100], [201, 'Lassi', 1, 100],
            [202, 'Dosa', 3, 70],
            [203, 'Pongal', 1, 80], [203, 'Vada', 2, 30],
          ],
        },
      },
      {
        name: 'Free delivery and a customer with no orders',
        hidden: true,
        note: 'A zero fee still counts as an order; a city with no orders does not appear.',
        rows: {
          customers: [[1, 'Kochi'], [2, 'Delhi']],
          orders: [[301, 1, '2026-11-07', 0]],
          order_items: [[301, 'Appam', 2, 45], [301, 'Stew', 1, 120]],
        },
      },
    ],
    solution: `WITH items AS (
  SELECT order_id, SUM(qty * unit_price) AS item_revenue
  FROM order_items
  GROUP BY order_id
)
SELECT c.city,
       COUNT(*) AS orders,
       SUM(i.item_revenue) AS item_revenue,
       SUM(o.delivery_fee) AS delivery_fees
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
JOIN items i ON i.order_id = o.order_id
GROUP BY c.city;`,
    explanation: 'order_items is aggregated to order grain first, so the join from orders to items is one-to-one and every order-level value (the count and the delivery fee) appears exactly once per order. Only then is everything rolled up to city.',
    alternatives: [
      {
        title: 'Aggregate each grain to city separately, then join',
        sql: `WITH fees AS (
  SELECT c.city, COUNT(*) AS orders, SUM(o.delivery_fee) AS delivery_fees
  FROM orders o JOIN customers c ON c.customer_id = o.customer_id
  GROUP BY c.city
), food AS (
  SELECT c.city, SUM(oi.qty * oi.unit_price) AS item_revenue
  FROM order_items oi
  JOIN orders o ON o.order_id = oi.order_id
  JOIN customers c ON c.customer_id = o.customer_id
  GROUP BY c.city
)
SELECT f.city, f.orders, food.item_revenue, f.delivery_fees
FROM fees f JOIN food ON food.city = f.city;`,
        note: 'Also correct: each measure is summed at its own grain before the city-level join. It reads orders twice.',
      },
    ],
    mistakes: [
      { id: 'fanout-fee', label: 'Summed delivery_fee after joining to items', sql: `SELECT c.city, COUNT(DISTINCT o.order_id) AS orders, SUM(oi.qty * oi.unit_price) AS item_revenue, SUM(o.delivery_fee) AS delivery_fees FROM orders o JOIN customers c ON c.customer_id = o.customer_id JOIN order_items oi ON oi.order_id = o.order_id GROUP BY c.city;`, explain: 'After the join, each order appears once per item, so its delivery fee is added once per item. This is the classic fan-out: aggregate order_items to order grain before joining.' },
      { id: 'count-rows', label: 'Counted joined rows as orders', sql: `SELECT c.city, COUNT(*) AS orders, SUM(oi.qty * oi.unit_price) AS item_revenue, SUM(o.delivery_fee) AS delivery_fees FROM orders o JOIN customers c ON c.customer_id = o.customer_id JOIN order_items oi ON oi.order_id = o.order_id GROUP BY c.city;`, explain: 'COUNT(*) after the join counts item rows, not orders, and the fee is multiplied too. State the grain of the result before choosing COUNT(*).' },
      { id: 'sum-distinct-fee', label: 'Used SUM(DISTINCT delivery_fee) to undo the fan-out', sql: `SELECT c.city, COUNT(DISTINCT o.order_id) AS orders, SUM(oi.qty * oi.unit_price) AS item_revenue, SUM(DISTINCT o.delivery_fee) AS delivery_fees FROM orders o JOIN customers c ON c.customer_id = o.customer_id JOIN order_items oi ON oi.order_id = o.order_id GROUP BY c.city;`, explain: 'DISTINCT removes equal values, not repeated orders: two different orders with a ₹35 fee are counted once. Never use DISTINCT on a measure to hide a grain problem.' },
    ],
    hints: [
      'Write down the grain of orders and of order_items. What happens to an order row when it joins to 3 items?',
      'Which measures belong to the order grain, and which to the item grain?',
      'Aggregate order_items to one row per order_id in a CTE, then join it to orders.',
    ],
    edgeCases: ['Orders with several items (fan-out)', 'Different orders with the same delivery fee', 'Free delivery (fee 0)', 'Customer with no orders'],
    constraints: ['Every order has at least one item.', 'delivery_fee is never NULL.'],
    followUps: [
      'A dbt test should have caught this before the dashboard did. Which test would you write?',
      'How would you design the fact tables so analysts cannot make this mistake (fact_order vs fact_order_line)?',
      'Some orders now have no items yet (still being built in the cart). What changes in your query?',
    ],
    performance: 'Pre-aggregating order_items reduces the join input from item rows to order rows. In Spark the same pattern avoids shuffling the item-grain table twice; in a warehouse it keeps the join one-to-one.',
    dialects: { snowflake: 'Identical SQL.', mysql: 'Identical SQL in MySQL 8 (CTEs supported).' },
    rubric: ['States the grain of each table', 'Aggregates items to order grain before joining', 'Explains why SUM(DISTINCT) is wrong'],
  }),
]
