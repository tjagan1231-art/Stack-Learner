// SQL Lab foundation problems: payments and e-commerce data. Original problems written for Stack.
import { sqlProblem } from './sqlKit.mjs'

const payments = {
  name: 'payments',
  columns: [['payment_id', 'int'], ['merchant_id', 'int'], ['customer_id', 'int'], ['amount', 'numeric(12,2)'], ['status', 'text'], ['created_at', 'timestamp']],
  note: 'One row per payment attempt. status is SUCCESS, FAILED or PENDING.',
}
const customers = { name: 'customers', columns: [['customer_id', 'int'], ['name', 'text'], ['city', 'text']], note: 'One row per customer.' }

export const foundation = [
  sqlProblem({
    id: 'sql-f01',
    title: 'Large failed payments',
    level: 'foundation',
    difficulty: 'Easy',
    domain: 'payments',
    concepts: ['select-filter', 'null-logic'],
    minutes: 8,
    context: 'The payments operations team calls merchants about failed payments of ₹5,000 or more. They want a list sorted so the biggest problems are on top.',
    prompt: 'Return payment_id, merchant_id and amount for every FAILED payment with an amount of 5000 or more. Sort by amount (highest first), then by payment_id (lowest first).',
    primer: 'WHERE keeps the rows for which the condition is TRUE. Combine conditions with AND. A comparison with NULL (NULL >= 5000) is neither true nor false, it is unknown, so the row is dropped. Example on a different table: SELECT order_id FROM orders WHERE status = \'SHIPPED\' AND total >= 100 ORDER BY total DESC, order_id;',
    tables: [payments],
    datasets: [
      {
        name: 'Sample',
        rows: {
          payments: [
            [1, 10, 100, 7500, 'FAILED', '2026-11-01 09:15:00'],
            [2, 10, 101, 5000, 'FAILED', '2026-11-01 09:20:00'],
            [3, 11, 102, 12000, 'SUCCESS', '2026-11-01 09:31:00'],
            [4, 12, 103, 4999.99, 'FAILED', '2026-11-01 10:02:00'],
            [5, 11, 104, null, 'FAILED', '2026-11-01 10:40:00'],
            [6, 12, 105, 7500, 'FAILED', '2026-11-01 11:05:00'],
            [7, 13, 106, 9100, 'PENDING', '2026-11-01 11:30:00'],
            [8, 13, 107, 15250.5, 'FAILED', '2026-11-01 12:10:00'],
          ],
        },
      },
      {
        name: 'Nothing qualifies',
        hidden: true,
        note: 'Every large payment succeeded; the result must be empty.',
        rows: { payments: [[1, 10, 100, 800, 'FAILED', '2026-11-02 09:00:00'], [2, 11, 101, 9000, 'SUCCESS', '2026-11-02 09:05:00']] },
      },
      {
        name: 'Equal amounts',
        hidden: true,
        note: 'Several payments share an amount, so the tie-breaker decides the order.',
        rows: {
          payments: [
            [30, 10, 100, 6000, 'FAILED', '2026-11-03 09:00:00'],
            [12, 11, 100, 6000, 'FAILED', '2026-11-03 09:01:00'],
            [21, 12, 100, 6000, 'FAILED', '2026-11-03 09:02:00'],
            [5, 13, 100, 9000, 'FAILED', '2026-11-03 09:03:00'],
          ],
        },
      },
    ],
    ordered: true,
    solution: `SELECT payment_id, merchant_id, amount
FROM payments
WHERE status = 'FAILED'
  AND amount >= 5000
ORDER BY amount DESC, payment_id;`,
    explanation: 'Both conditions must hold, so they are joined with AND. ">=" makes 5000 itself qualify. The NULL amount never satisfies a comparison, so it drops out without extra code. Two sort keys make the order deterministic when amounts tie.',
    mistakes: [
      { id: 'strict-boundary', label: 'Used > instead of >=', sql: `SELECT payment_id, merchant_id, amount FROM payments WHERE status = 'FAILED' AND amount > 5000 ORDER BY amount DESC, payment_id;`, explain: '"5000 or more" includes 5000. Read boundaries in the requirement word by word; boundary bugs are the most common SQL interview error.' },
      { id: 'not-success', label: "Filtered with status <> 'SUCCESS'", sql: `SELECT payment_id, merchant_id, amount FROM payments WHERE status <> 'SUCCESS' AND amount >= 5000 ORDER BY amount DESC, payment_id;`, explain: 'PENDING is not FAILED. Filter for the value you want instead of excluding the one you do not want; new status values will appear in production.' },
    ],
    hints: [
      'You need two conditions in WHERE, joined with AND.',
      'Check the boundary: should a payment of exactly 5000 appear?',
      'ORDER BY accepts several columns: ORDER BY amount DESC, payment_id.',
    ],
    edgeCases: ['Amount exactly 5000', 'NULL amount', 'Equal amounts need a tie-breaker', 'No qualifying rows'],
    constraints: ['Status values are upper case: SUCCESS, FAILED, PENDING.'],
    followUps: [
      'Status sometimes arrives as "failed" or " FAILED". How do you make the filter robust, and what does a function on the column do to index use?',
      'The table has 2 billion rows partitioned by day on created_at. How do you make this query read only today\'s partition?',
      'Why does an interviewer care that equal amounts come back in a fixed order?',
    ],
    performance: 'On PostgreSQL a partial index (amount) WHERE status = \'FAILED\' serves this query directly. Warehouses such as Snowflake have no indexes: filter on the clustering or partition column (created_at) so whole micro-partitions are skipped.',
    dialects: { snowflake: 'Identical SQL. String comparison is case-sensitive, as in PostgreSQL.', mysql: 'Identical SQL, but MySQL\'s default collation is case-insensitive, so \'failed\' = \'FAILED\' is true there.' },
    rubric: ['Inclusive boundary (>=)', 'Deterministic ordering with a tie-breaker', 'Can explain why the NULL amount is excluded'],
  }),

  sqlProblem({
    id: 'sql-f02',
    title: 'Merchants above ₹10,000 in successful payments',
    level: 'foundation',
    difficulty: 'Easy',
    domain: 'payments',
    concepts: ['aggregation', 'having', 'null-logic'],
    minutes: 10,
    context: 'Finance pays a volume bonus to merchants that processed at least ₹10,000 of successful payments.',
    prompt: 'Using only SUCCESS payments, return merchant_id, success_count (number of successful payment rows) and success_amount (sum of their amounts) for merchants whose success_amount is at least 10000. Any row order.',
    primer: 'GROUP BY collapses rows into one row per group; aggregates (COUNT, SUM) summarize each group. WHERE filters rows before grouping; HAVING filters groups after. COUNT(*) counts rows, COUNT(col) counts non-NULL values. Example: SELECT store_id, COUNT(*) AS orders FROM orders WHERE status = \'PAID\' GROUP BY store_id HAVING COUNT(*) >= 3;',
    tables: [payments],
    datasets: [
      {
        name: 'Sample',
        rows: {
          payments: [
            [1, 10, 100, 4000, 'SUCCESS', '2026-11-01 09:00:00'],
            [2, 10, 101, 6000, 'SUCCESS', '2026-11-01 09:05:00'],
            [3, 10, 102, 9000, 'FAILED', '2026-11-01 09:10:00'],
            [4, 11, 103, 9999.99, 'SUCCESS', '2026-11-01 09:20:00'],
            [5, 12, 104, 15000, 'SUCCESS', '2026-11-01 10:00:00'],
            [6, 12, 105, 2500, 'SUCCESS', '2026-11-01 10:30:00'],
            [7, 13, 106, 30000, 'FAILED', '2026-11-01 11:00:00'],
            [8, 12, 107, null, 'SUCCESS', '2026-11-01 11:15:00'],
          ],
        },
      },
      {
        name: 'Many small payments reach the threshold',
        hidden: true,
        rows: {
          payments: [
            [1, 20, 100, 2500, 'SUCCESS', '2026-11-02 09:00:00'],
            [2, 20, 101, 2500, 'SUCCESS', '2026-11-02 09:01:00'],
            [3, 20, 102, 2500, 'SUCCESS', '2026-11-02 09:02:00'],
            [4, 20, 103, 2500, 'SUCCESS', '2026-11-02 09:03:00'],
            [5, 21, 104, 12000, 'PENDING', '2026-11-02 09:04:00'],
          ],
        },
      },
      {
        name: 'Only NULL amounts',
        hidden: true,
        note: 'SUM of only NULLs is NULL, which never passes HAVING.',
        rows: { payments: [[1, 30, 100, null, 'SUCCESS', '2026-11-03 09:00:00'], [2, 31, 101, 10000, 'SUCCESS', '2026-11-03 09:00:00']] },
      },
    ],
    solution: `SELECT merchant_id,
       COUNT(*)    AS success_count,
       SUM(amount) AS success_amount
FROM payments
WHERE status = 'SUCCESS'
GROUP BY merchant_id
HAVING SUM(amount) >= 10000;`,
    explanation: 'WHERE removes non-successful rows before grouping. GROUP BY produces one row per merchant. HAVING filters on the aggregate, which WHERE cannot see. COUNT(*) counts the successful row with a NULL amount; SUM ignores that NULL.',
    mistakes: [
      { id: 'count-column', label: 'Used COUNT(amount) instead of COUNT(*)', sql: `SELECT merchant_id, COUNT(amount) AS success_count, SUM(amount) AS success_amount FROM payments WHERE status = 'SUCCESS' GROUP BY merchant_id HAVING SUM(amount) >= 10000;`, explain: 'COUNT(amount) skips NULL amounts. The requirement counts successful payment rows, so COUNT(*) is right. Know which one you mean.' },
      { id: 'no-status-filter', label: 'Did not filter to SUCCESS', sql: `SELECT merchant_id, COUNT(*) AS success_count, SUM(amount) AS success_amount FROM payments GROUP BY merchant_id HAVING SUM(amount) >= 10000;`, explain: 'Failed and pending payments were summed. Apply the row filter in WHERE before grouping.' },
      { id: 'strict-boundary', label: 'Used > 10000 in HAVING', sql: `SELECT merchant_id, COUNT(*) AS success_count, SUM(amount) AS success_amount FROM payments WHERE status = 'SUCCESS' GROUP BY merchant_id HAVING SUM(amount) > 10000;`, explain: '"At least 10000" includes exactly 10000.' },
    ],
    hints: ['Filter to SUCCESS rows first, then GROUP BY merchant_id.', 'A condition on SUM(...) cannot go in WHERE. Which clause filters groups?', 'Should the successful row with a NULL amount be counted? Compare COUNT(*) and COUNT(amount).'],
    edgeCases: ['Exactly 10000', 'Successful row with NULL amount', 'Merchant with only failed payments', 'Merchant whose only successful amounts are NULL'],
    followUps: ['Why can\'t you write WHERE SUM(amount) >= 10000?', 'The bonus should use net amount after refunds stored in another table. How does the query change, and how do you avoid double counting when joining?', 'How would this aggregation run in Spark, and where does the shuffle happen?'],
    performance: 'Filtering before grouping reduces the rows the aggregation has to hash. In Spark the GROUP BY is a shuffle on merchant_id; filtering first shrinks the shuffle.',
    dialects: { snowflake: 'Identical.', mysql: 'Identical.' },
    rubric: ['Filter in WHERE, aggregate condition in HAVING', 'Correct COUNT(*) vs COUNT(column) choice', 'Inclusive threshold'],
  }),

  sqlProblem({
    id: 'sql-f03',
    title: 'Total spend for every customer',
    level: 'foundation',
    difficulty: 'Easy',
    domain: 'ecommerce',
    concepts: ['joins', 'null-logic', 'aggregation'],
    minutes: 12,
    context: 'Marketing wants every customer in a re-engagement list with their total successful spend, including customers who never paid. Those must show 0, not be missing.',
    prompt: 'Return customer_id, name and total_spend (sum of SUCCESS payment amounts, 0 when there are none) for every customer. Sort by total_spend (highest first), then customer_id.',
    primer: 'INNER JOIN keeps only rows that match on both sides. LEFT JOIN keeps every row of the left table and fills the right side with NULL when there is no match. A condition on the right table placed in WHERE removes those NULL rows again, so put it in ON. COALESCE(x, 0) turns NULL into 0. Example: SELECT s.store_id, COALESCE(SUM(o.total), 0) FROM stores s LEFT JOIN orders o ON o.store_id = s.store_id AND o.status = \'PAID\' GROUP BY s.store_id;',
    tables: [customers, payments],
    datasets: [
      {
        name: 'Sample',
        rows: {
          customers: [[100, 'Asha', 'Bengaluru'], [101, 'Ravi', 'Hyderabad'], [102, 'Meera', 'Pune'], [103, 'Kabir', 'Chennai'], [104, 'Zoya', 'Mumbai']],
          payments: [
            [1, 10, 100, 1200, 'SUCCESS', '2026-11-01 09:00:00'],
            [2, 11, 100, 800, 'SUCCESS', '2026-11-02 10:00:00'],
            [3, 10, 101, 5000, 'FAILED', '2026-11-02 11:00:00'],
            [4, 12, 102, 2500, 'SUCCESS', '2026-11-03 12:00:00'],
            [5, 12, 102, 300, 'FAILED', '2026-11-03 12:05:00'],
            [6, 13, 103, 2000, 'SUCCESS', '2026-11-04 13:00:00'],
          ],
        },
      },
      {
        name: 'Two customers with the same name',
        hidden: true,
        note: 'Customers are identified by id, not by name.',
        rows: {
          customers: [[200, 'Asha', 'Delhi'], [201, 'Asha', 'Kochi'], [202, 'Neel', 'Pune']],
          payments: [[1, 10, 200, 100, 'SUCCESS', '2026-11-05 09:00:00'], [2, 10, 201, 300, 'SUCCESS', '2026-11-05 09:30:00']],
        },
      },
      {
        name: 'Successful payment with NULL amount',
        hidden: true,
        rows: { customers: [[300, 'Tara', 'Goa'], [301, 'Om', 'Agra']], payments: [[1, 10, 300, null, 'SUCCESS', '2026-11-06 09:00:00'], [2, 10, 301, 50, 'SUCCESS', '2026-11-06 09:10:00']] },
      },
    ],
    ordered: true,
    solution: `SELECT c.customer_id,
       c.name,
       COALESCE(SUM(p.amount), 0) AS total_spend
FROM customers c
LEFT JOIN payments p
  ON p.customer_id = c.customer_id
 AND p.status = 'SUCCESS'
GROUP BY c.customer_id, c.name
ORDER BY total_spend DESC, c.customer_id;`,
    explanation: 'customers is the left table, so every customer survives. The status filter lives in ON, so a customer with only failed payments still keeps one row (with NULL payment columns). SUM over NULLs is NULL; COALESCE turns it into 0. Grouping by the key (customer_id) keeps two customers with the same name apart.',
    alternatives: [
      {
        title: 'Aggregate first, then join',
        sql: `WITH spend AS (
  SELECT customer_id, SUM(amount) AS total
  FROM payments
  WHERE status = 'SUCCESS'
  GROUP BY customer_id
)
SELECT c.customer_id, c.name, COALESCE(s.total, 0) AS total_spend
FROM customers c
LEFT JOIN spend s ON s.customer_id = c.customer_id
ORDER BY total_spend DESC, c.customer_id;`,
        note: 'Pre-aggregating avoids join fan-out when you later join more one-to-many tables, and it is often faster on large data.',
      },
    ],
    mistakes: [
      { id: 'where-on-left-join', label: 'Put the status filter in WHERE after a LEFT JOIN', sql: `SELECT c.customer_id, c.name, COALESCE(SUM(p.amount), 0) AS total_spend FROM customers c LEFT JOIN payments p ON p.customer_id = c.customer_id WHERE p.status = 'SUCCESS' GROUP BY c.customer_id, c.name ORDER BY total_spend DESC, c.customer_id;`, explain: 'Customers without a successful payment have p.status = NULL, and WHERE removes them. A right-table filter in WHERE silently turns a LEFT JOIN into an INNER JOIN. Move it into ON.' },
      { id: 'no-coalesce', label: 'Returned NULL instead of 0', sql: `SELECT c.customer_id, c.name, SUM(p.amount) AS total_spend FROM customers c LEFT JOIN payments p ON p.customer_id = c.customer_id AND p.status = 'SUCCESS' GROUP BY c.customer_id, c.name ORDER BY total_spend DESC NULLS LAST, c.customer_id;`, explain: 'SUM of no rows is NULL. The requirement says 0. Wrap it in COALESCE.' },
      { id: 'all-statuses', label: 'Summed failed payments too', sql: `SELECT c.customer_id, c.name, COALESCE(SUM(p.amount), 0) AS total_spend FROM customers c LEFT JOIN payments p ON p.customer_id = c.customer_id GROUP BY c.customer_id, c.name ORDER BY total_spend DESC, c.customer_id;`, explain: 'Only SUCCESS payments count as spend. Add the status condition to the ON clause.' },
      { id: 'group-by-name', label: 'Grouped by name instead of id', sql: `SELECT MIN(c.customer_id) AS customer_id, c.name, COALESCE(SUM(p.amount), 0) AS total_spend FROM customers c LEFT JOIN payments p ON p.customer_id = c.customer_id AND p.status = 'SUCCESS' GROUP BY c.name ORDER BY total_spend DESC, customer_id;`, explain: 'Names are not unique. Group by the key.' },
    ],
    hints: ['Which table must keep all its rows? Put it on the LEFT side.', 'Where does the status filter go so it does not remove customers who never paid: ON or WHERE?', 'SUM over no matching rows is NULL. Which function turns NULL into 0?'],
    edgeCases: ['Customer with no payments', 'Customer with only failed payments', 'Duplicate names', 'Successful payment with NULL amount'],
    followUps: ['You now also join an addresses table with several rows per customer. What happens to total_spend, and how do you prevent it?', 'Is LEFT JOIN or INNER JOIN cheaper here, and does it matter for correctness?', 'customers has 50 million rows and payments 5 billion. Would you aggregate first or join first? Why?'],
    performance: 'Aggregating payments before the join shrinks 5 billion rows to one per customer before matching. In Spark this also avoids shuffling the full payments table for the join.',
    dialects: { snowflake: 'Identical. ZEROIFNULL(SUM(...)) is a Snowflake shortcut for COALESCE(..., 0).', mysql: 'Identical; IFNULL(x, 0) also works.' },
    rubric: ['LEFT JOIN from the table that must be complete', 'Right-table filter in ON, not WHERE', 'NULL to 0 with COALESCE', 'Groups by key'],
  }),

  sqlProblem({
    id: 'sql-f04',
    title: 'Payment success rate per merchant',
    level: 'foundation',
    difficulty: 'Easy',
    domain: 'payments',
    concepts: ['conditional-agg', 'null-logic', 'aggregation'],
    minutes: 12,
    context: 'The risk team monitors success rate per merchant. PENDING payments have no outcome yet and must not count as attempts.',
    prompt: 'For every merchant in payments return merchant_id, attempts (SUCCESS + FAILED rows) and success_rate_pct = 100 × SUCCESS / attempts, rounded to 2 decimals. If a merchant has no attempts, success_rate_pct is NULL. Any row order.',
    primer: 'Conditional aggregation counts different things in one pass: COUNT(*) FILTER (WHERE status = \'X\') or SUM(CASE WHEN status = \'X\' THEN 1 ELSE 0 END). Integer division truncates: 2 / 3 = 0. Multiply by 100.0 (a decimal) first. NULLIF(d, 0) returns NULL when d is 0, which turns a division-by-zero error into NULL.',
    tables: [payments],
    datasets: [
      {
        name: 'Sample',
        rows: {
          payments: [
            [1, 10, 100, 500, 'SUCCESS', '2026-11-01 09:00:00'],
            [2, 10, 101, 700, 'SUCCESS', '2026-11-01 09:10:00'],
            [3, 10, 102, 900, 'FAILED', '2026-11-01 09:20:00'],
            [4, 11, 103, 300, 'SUCCESS', '2026-11-01 10:00:00'],
            [5, 11, 104, 450, 'PENDING', '2026-11-01 10:05:00'],
            [6, 12, 105, 200, 'FAILED', '2026-11-01 11:00:00'],
            [7, 12, 106, 250, 'FAILED', '2026-11-01 11:30:00'],
            [8, 13, 107, 999, 'PENDING', '2026-11-01 12:00:00'],
          ],
        },
      },
      {
        name: 'Rounding',
        hidden: true,
        note: '2 of 7 is 28.571...%.',
        rows: {
          payments: [
            [1, 20, 1, 10, 'SUCCESS', '2026-11-02 09:00:00'], [2, 20, 2, 10, 'SUCCESS', '2026-11-02 09:00:00'], [3, 20, 3, 10, 'FAILED', '2026-11-02 09:00:00'],
            [4, 20, 4, 10, 'FAILED', '2026-11-02 09:00:00'], [5, 20, 5, 10, 'FAILED', '2026-11-02 09:00:00'], [6, 20, 6, 10, 'FAILED', '2026-11-02 09:00:00'],
            [7, 20, 7, 10, 'FAILED', '2026-11-02 09:00:00'], [8, 21, 8, 10, 'SUCCESS', '2026-11-02 09:00:00'], [9, 21, 9, 10, 'FAILED', '2026-11-02 09:00:00'],
            [10, 21, 10, 10, 'FAILED', '2026-11-02 09:00:00'],
          ],
        },
      },
    ],
    solution: `SELECT merchant_id,
       COUNT(*) FILTER (WHERE status IN ('SUCCESS', 'FAILED')) AS attempts,
       ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'SUCCESS')
             / NULLIF(COUNT(*) FILTER (WHERE status IN ('SUCCESS', 'FAILED')), 0), 2) AS success_rate_pct
FROM payments
GROUP BY merchant_id;`,
    explanation: 'One scan computes both counts with FILTER. 100.0 forces decimal arithmetic. NULLIF turns a zero denominator into NULL, so merchant 13 (only PENDING) gets NULL instead of an error. Merchant 13 must still appear, so the status filter cannot go in WHERE.',
    alternatives: [
      {
        title: 'SUM(CASE ...) works in every dialect',
        sql: `SELECT merchant_id,
       SUM(CASE WHEN status IN ('SUCCESS', 'FAILED') THEN 1 ELSE 0 END) AS attempts,
       ROUND(100.0 * SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END)
             / NULLIF(SUM(CASE WHEN status IN ('SUCCESS', 'FAILED') THEN 1 ELSE 0 END), 0), 2) AS success_rate_pct
FROM payments
GROUP BY merchant_id;`,
        note: 'FILTER is PostgreSQL syntax (Snowflake supports COUNT_IF). CASE works everywhere.',
      },
    ],
    mistakes: [
      { id: 'integer-division', label: 'Integer division truncated the rate', sql: `SELECT merchant_id, COUNT(*) FILTER (WHERE status IN ('SUCCESS', 'FAILED')) AS attempts, ROUND(100 * COUNT(*) FILTER (WHERE status = 'SUCCESS') / NULLIF(COUNT(*) FILTER (WHERE status IN ('SUCCESS', 'FAILED')), 0), 2) AS success_rate_pct FROM payments GROUP BY merchant_id;`, explain: '100 * 2 / 3 in integers is 66, not 66.67. Use 100.0 or cast to numeric before dividing.' },
      { id: 'pending-in-denominator', label: 'Counted PENDING as an attempt', sql: `SELECT merchant_id, COUNT(*) AS attempts, ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'SUCCESS') / COUNT(*), 2) AS success_rate_pct FROM payments GROUP BY merchant_id;`, explain: 'PENDING has no outcome yet. Including it lowers the rate and hides the zero-attempt case.' },
      { id: 'where-drops-merchant', label: 'Filtered statuses in WHERE and lost a merchant', sql: `SELECT merchant_id, COUNT(*) AS attempts, ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'SUCCESS') / COUNT(*), 2) AS success_rate_pct FROM payments WHERE status IN ('SUCCESS', 'FAILED') GROUP BY merchant_id;`, explain: 'Merchant 13 has only PENDING rows, so WHERE removes it entirely. The requirement lists every merchant.' },
    ],
    hints: ['You need two different counts per merchant from the same rows.', 'Try 2 / 3 and 2 * 100.0 / 3 in the editor. What changes?', 'How do you divide without an error when the denominator is 0?'],
    edgeCases: ['Only PENDING rows (zero attempts)', 'Rounding to 2 decimals', 'All failed (0.00)'],
    followUps: ['A merchant with 1 attempt and 100% success ranks above one with 10,000 attempts and 99%. How would you report success rate fairly?', 'How do you compute this per merchant per hour for a live dashboard over 1 billion rows a day?', 'Why is one scan with conditional aggregation better than two subqueries?'],
    performance: 'Conditional aggregation computes several metrics in a single scan; separate subqueries would read the table once per metric.',
    dialects: { snowflake: 'COUNT_IF(status = \'SUCCESS\') or SUM(IFF(...)). DIV0NULL(a, b) returns NULL on division by zero.', mysql: 'No FILTER clause; use SUM(CASE ...). MySQL\'s / always returns a decimal, so the integer-division trap does not occur there, but it does in PostgreSQL and SQL Server.' },
    rubric: ['Single scan with conditional aggregation', 'Avoids integer division', 'Handles a zero denominator', 'Keeps merchants with no attempts'],
  }),

  sqlProblem({
    id: 'sql-f05',
    title: 'Customers who never paid successfully',
    level: 'foundation',
    difficulty: 'Easy',
    domain: 'ecommerce',
    concepts: ['anti-join', 'null-logic'],
    minutes: 10,
    context: 'Growth wants to send a first-purchase voucher to customers who have never completed a successful payment.',
    prompt: 'Return customer_id and name of customers with no SUCCESS payment (including customers with no payments at all), sorted by customer_id. Guest checkouts have a NULL customer_id.',
    primer: 'An anti-join returns rows from A that have no match in B. NOT EXISTS (SELECT 1 FROM B WHERE B.key = A.key) is the safe form. Beware NOT IN: if the subquery returns even one NULL, "x NOT IN (...)" is never true, so the query returns nothing.',
    tables: [customers, payments],
    datasets: [
      {
        name: 'Sample',
        rows: {
          customers: [[100, 'Asha', 'Bengaluru'], [101, 'Ravi', 'Hyderabad'], [102, 'Meera', 'Pune'], [103, 'Kabir', 'Chennai']],
          payments: [
            [1, 10, 100, 500, 'SUCCESS', '2026-11-01 09:00:00'],
            [2, 10, 101, 700, 'FAILED', '2026-11-01 09:30:00'],
            [3, 11, 101, 300, 'FAILED', '2026-11-01 10:00:00'],
            [4, 11, 103, 900, 'PENDING', '2026-11-01 10:30:00'],
            [5, 12, 100, 200, 'FAILED', '2026-11-01 11:00:00'],
          ],
        },
      },
      {
        name: 'Guest checkouts',
        hidden: true,
        note: 'A successful guest payment has customer_id NULL.',
        rows: {
          customers: [[100, 'Asha', 'Bengaluru'], [101, 'Ravi', 'Hyderabad'], [102, 'Meera', 'Pune']],
          payments: [[1, 10, 100, 500, 'SUCCESS', '2026-11-02 09:00:00'], [2, 12, null, 400, 'SUCCESS', '2026-11-02 09:05:00'], [3, 10, 101, 50, 'FAILED', '2026-11-02 09:10:00']],
        },
      },
    ],
    ordered: true,
    solution: `SELECT c.customer_id, c.name
FROM customers c
WHERE NOT EXISTS (
  SELECT 1
  FROM payments p
  WHERE p.customer_id = c.customer_id
    AND p.status = 'SUCCESS'
)
ORDER BY c.customer_id;`,
    explanation: 'NOT EXISTS asks, for each customer, whether any successful payment exists. NULL customer_ids never equal anything, so guest payments cannot match and cannot break the result.',
    alternatives: [
      {
        title: 'LEFT JOIN ... IS NULL',
        sql: `SELECT c.customer_id, c.name
FROM customers c
LEFT JOIN payments p
  ON p.customer_id = c.customer_id
 AND p.status = 'SUCCESS'
WHERE p.payment_id IS NULL
ORDER BY c.customer_id;`,
        note: 'Equivalent anti-join. The status filter must be in ON; the IS NULL test goes on a column that is never NULL in a real match.',
      },
    ],
    mistakes: [
      { id: 'not-in-null', label: 'NOT IN with a subquery that contains NULL', sql: `SELECT customer_id, name FROM customers WHERE customer_id NOT IN (SELECT customer_id FROM payments WHERE status = 'SUCCESS') ORDER BY customer_id;`, explain: 'One NULL in the subquery makes every NOT IN comparison unknown, so the query returns no rows. This is a classic interview trap. Use NOT EXISTS, or filter NULLs out of the subquery.' },
      { id: 'any-non-success', label: 'Returned customers with any non-successful payment', sql: `SELECT DISTINCT c.customer_id, c.name FROM customers c LEFT JOIN payments p ON p.customer_id = c.customer_id WHERE p.status <> 'SUCCESS' OR p.payment_id IS NULL ORDER BY c.customer_id;`, explain: 'Asha had a failed payment but also a successful one, so she must be excluded. "Never succeeded" is a statement about all of a customer\'s payments, which is what an anti-join expresses.' },
    ],
    hints: ['You want customers for whom something does NOT exist.', 'Write the subquery that finds a successful payment for one customer, then wrap it in NOT EXISTS.', 'What does 5 NOT IN (1, NULL) evaluate to? Try SELECT 5 NOT IN (1, NULL);'],
    edgeCases: ['Customer with no payments', 'Customer with both failed and successful payments', 'NULL customer_id in payments'],
    followUps: ['Which is faster on large tables: NOT EXISTS, NOT IN or LEFT JOIN ... IS NULL? What does the planner turn them into?', 'In Spark, what join type implements this, and what happens if payments is skewed on one customer_id?', 'The voucher must also exclude customers who received one in the last 30 days (another table). Extend the query.'],
    performance: 'PostgreSQL plans NOT EXISTS as a hash anti join. Spark has a left_anti join type for the same thing.',
    dialects: { snowflake: 'Identical; NOT IN has the same NULL behaviour.', mysql: 'Identical; NOT IN has the same NULL behaviour.' },
    rubric: ['Uses NOT EXISTS or a correct LEFT JOIN anti-join', 'Explains the NOT IN NULL trap', 'Keeps customers with no payments'],
  }),

  sqlProblem({
    id: 'sql-f06',
    title: 'Payment size histogram with empty buckets',
    level: 'foundation',
    difficulty: 'Easy',
    domain: 'payments',
    concepts: ['case-buckets', 'joins', 'aggregation'],
    minutes: 15,
    context: 'A dashboard shows successful payments in three size buckets. Every bucket must always be shown, even with zero payments, so the chart does not jump.',
    prompt: "Bucket SUCCESS payments by amount: '<1k' (below 1000), '1k-10k' (1000 up to but not including 10000), '10k+' (10000 and above). Return bucket, payment_count and total_amount (0 when empty) for all three buckets in that order.",
    primer: 'CASE WHEN ... THEN ... ELSE ... END classifies each row. To show a group that has no rows, start from a list of all groups (VALUES or a table) and LEFT JOIN the data to it. VALUES (\'a\', 1), (\'b\', 2) builds a small inline table.',
    tables: [payments],
    datasets: [
      {
        name: 'Sample',
        rows: {
          payments: [
            [1, 10, 100, 250, 'SUCCESS', '2026-11-01 09:00:00'],
            [2, 10, 101, 999.99, 'SUCCESS', '2026-11-01 09:05:00'],
            [3, 11, 102, 1000, 'SUCCESS', '2026-11-01 09:10:00'],
            [4, 11, 103, 4500, 'SUCCESS', '2026-11-01 09:15:00'],
            [5, 12, 104, 9999.99, 'SUCCESS', '2026-11-01 09:20:00'],
            [6, 12, 105, 10000, 'SUCCESS', '2026-11-01 09:25:00'],
            [7, 13, 106, 25000, 'SUCCESS', '2026-11-01 09:30:00'],
            [8, 13, 107, 50000, 'FAILED', '2026-11-01 09:35:00'],
          ],
        },
      },
      {
        name: 'No large payments',
        hidden: true,
        note: 'The 10k+ bucket must still appear with 0 and 0.',
        rows: { payments: [[1, 10, 100, 120, 'SUCCESS', '2026-11-02 09:00:00'], [2, 10, 101, 3000, 'SUCCESS', '2026-11-02 09:05:00'], [3, 11, 102, 70000, 'FAILED', '2026-11-02 09:10:00']] },
      },
    ],
    ordered: true,
    solution: `WITH buckets (bucket, sort_key, lo, hi) AS (
  VALUES ('<1k', 1, 0, 1000),
         ('1k-10k', 2, 1000, 10000),
         ('10k+', 3, 10000, NULL)
)
SELECT b.bucket,
       COUNT(p.payment_id)        AS payment_count,
       COALESCE(SUM(p.amount), 0) AS total_amount
FROM buckets b
LEFT JOIN payments p
  ON p.status = 'SUCCESS'
 AND p.amount >= b.lo
 AND (b.hi IS NULL OR p.amount < b.hi)
GROUP BY b.bucket, b.sort_key
ORDER BY b.sort_key;`,
    explanation: 'The bucket list drives the result, so every bucket exists even with no payments. Half-open ranges (>= lo AND < hi) put every amount in exactly one bucket. COUNT(p.payment_id) counts only real matches; COUNT(*) would count the NULL row of an empty bucket as 1.',
    alternatives: [
      {
        title: 'CASE first, then join to the bucket list',
        sql: `WITH labelled AS (
  SELECT CASE WHEN amount < 1000 THEN '<1k'
              WHEN amount < 10000 THEN '1k-10k'
              ELSE '10k+' END AS bucket,
         amount
  FROM payments
  WHERE status = 'SUCCESS'
)
SELECT b.bucket, COUNT(l.amount) AS payment_count, COALESCE(SUM(l.amount), 0) AS total_amount
FROM (VALUES ('<1k', 1), ('1k-10k', 2), ('10k+', 3)) AS b (bucket, sort_key)
LEFT JOIN labelled l ON l.bucket = b.bucket
GROUP BY b.bucket, b.sort_key
ORDER BY b.sort_key;`,
        note: 'Readable and common. Both read payments once.',
      },
    ],
    mistakes: [
      { id: 'missing-empty-bucket', label: 'Empty bucket disappeared', sql: `SELECT CASE WHEN amount < 1000 THEN '<1k' WHEN amount < 10000 THEN '1k-10k' ELSE '10k+' END AS bucket, COUNT(*) AS payment_count, SUM(amount) AS total_amount FROM payments WHERE status = 'SUCCESS' GROUP BY 1 ORDER BY MIN(amount);`, explain: 'GROUP BY only creates groups that have rows. Drive the query from a list of all buckets and LEFT JOIN the data.' },
      { id: 'boundary-1000', label: 'Put exactly 1000 in the wrong bucket', sql: `WITH labelled AS (SELECT CASE WHEN amount <= 1000 THEN '<1k' WHEN amount <= 10000 THEN '1k-10k' ELSE '10k+' END AS bucket, amount FROM payments WHERE status = 'SUCCESS') SELECT b.bucket, COUNT(l.amount) AS payment_count, COALESCE(SUM(l.amount), 0) AS total_amount FROM (VALUES ('<1k', 1), ('1k-10k', 2), ('10k+', 3)) AS b (bucket, sort_key) LEFT JOIN labelled l ON l.bucket = b.bucket GROUP BY b.bucket, b.sort_key ORDER BY b.sort_key;`, explain: '"Below 1000" excludes 1000. Use half-open ranges: lower bound inclusive, upper bound exclusive.' },
    ],
    hints: ['Start from the list of buckets, not from payments.', 'Use VALUES to create the three buckets with a sort order.', 'In an empty bucket, what does COUNT(*) return after a LEFT JOIN? What about COUNT(p.payment_id)?'],
    edgeCases: ['Amount exactly on a boundary', 'Bucket with no payments', 'Failed payments excluded'],
    followUps: ['Product wants bucket boundaries editable without a code change. Where do they live?', 'How would you build the same histogram in PySpark?', 'Why is COUNT(*) wrong for an empty bucket after a LEFT JOIN?'],
    performance: 'Range join conditions cannot use a hash join; with three buckets that is irrelevant, but with thousands of ranges prefer computing a bucket key (e.g. floor(amount / 1000)) and joining on equality.',
    dialects: { snowflake: 'Identical; WIDTH_BUCKET also exists.', mysql: 'MySQL 8 supports VALUES in a CTE as VALUES ROW(...), or use SELECT ... UNION ALL.' },
    rubric: ['Every bucket present', 'Half-open boundaries', 'COUNT on a right-table column after LEFT JOIN'],
  }),

  sqlProblem({
    id: 'sql-f07',
    title: 'Monthly GMV including months with no sales',
    level: 'foundation',
    difficulty: 'Medium',
    domain: 'ecommerce',
    concepts: ['dates', 'joins', 'aggregation'],
    minutes: 15,
    context: 'Finance needs gross merchandise value (GMV, sum of successful payments) for January to June 2026. A month with no sales must show 0 so the trend line is honest.',
    prompt: 'Return month (the first day of the month, as a date) and gmv for every month from 2026-01 to 2026-06, in month order. Months with no successful payments show 0.',
    primer: "generate_series(DATE '2026-01-01', DATE '2026-06-01', INTERVAL '1 month') produces one row per month. Join payments to it with a half-open range: created_at >= month AND created_at < month + INTERVAL '1 month'. A half-open range never double-counts midnight.",
    tables: [payments],
    datasets: [
      {
        name: 'Sample',
        rows: {
          payments: [
            [1, 10, 100, 400, 'SUCCESS', '2025-12-30 10:00:00'],
            [2, 10, 101, 1000, 'SUCCESS', '2026-01-05 11:00:00'],
            [3, 11, 102, 500, 'SUCCESS', '2026-01-20 12:00:00'],
            [4, 11, 103, 700, 'SUCCESS', '2026-02-14 13:00:00'],
            [5, 12, 104, 5000, 'FAILED', '2026-03-10 14:00:00'],
            [6, 12, 105, 1200, 'SUCCESS', '2026-04-01 00:00:00'],
            [7, 13, 106, 300, 'SUCCESS', '2026-04-30 23:59:59'],
            [8, 13, 107, 800, 'SUCCESS', '2026-05-31 18:00:00'],
            [9, 10, 108, 900, 'SUCCESS', '2026-07-01 00:00:00'],
          ],
        },
      },
      {
        name: 'Previous year and midnight edges',
        hidden: true,
        rows: {
          payments: [
            [1, 10, 100, 999, 'SUCCESS', '2025-01-15 10:00:00'],
            [2, 10, 101, 50, 'SUCCESS', '2026-02-01 00:00:00'],
            [3, 11, 102, 75, 'SUCCESS', '2026-06-30 23:59:59'],
          ],
        },
      },
    ],
    ordered: true,
    solution: `SELECT m.month::date AS month,
       COALESCE(SUM(p.amount), 0) AS gmv
FROM generate_series(DATE '2026-01-01', DATE '2026-06-01', INTERVAL '1 month') AS m (month)
LEFT JOIN payments p
  ON p.status = 'SUCCESS'
 AND p.created_at >= m.month
 AND p.created_at <  m.month + INTERVAL '1 month'
GROUP BY m.month
ORDER BY m.month;`,
    explanation: 'The calendar comes first so March and June exist. The half-open range assigns 2026-07-01 00:00:00 to July (outside the report) and 2026-04-01 00:00:00 to April. Payments outside the six months match no calendar row and vanish.',
    alternatives: [
      {
        title: 'Aggregate by date_trunc, then fill the gaps',
        sql: `WITH monthly AS (
  SELECT date_trunc('month', created_at) AS month, SUM(amount) AS gmv
  FROM payments
  WHERE status = 'SUCCESS'
    AND created_at >= DATE '2026-01-01' AND created_at < DATE '2026-07-01'
  GROUP BY 1
)
SELECT c.month::date AS month, COALESCE(m.gmv, 0) AS gmv
FROM generate_series(DATE '2026-01-01', DATE '2026-06-01', INTERVAL '1 month') AS c (month)
LEFT JOIN monthly m ON m.month = c.month
ORDER BY c.month;`,
        note: 'Aggregate once, then join 6 calendar rows to at most 6 aggregate rows. This scales better than a range join on billions of rows.',
      },
    ],
    mistakes: [
      { id: 'missing-months', label: 'Months with no sales are missing', sql: `SELECT date_trunc('month', created_at)::date AS month, SUM(amount) AS gmv FROM payments WHERE status = 'SUCCESS' AND created_at >= DATE '2026-01-01' AND created_at < DATE '2026-07-01' GROUP BY 1 ORDER BY 1;`, explain: 'GROUP BY cannot invent March. Generate the calendar and LEFT JOIN the data to it.' },
      { id: 'inclusive-end', label: 'Used <= for the end of the month', sql: `SELECT m.month::date AS month, COALESCE(SUM(p.amount), 0) AS gmv FROM generate_series(DATE '2026-01-01', DATE '2026-06-01', INTERVAL '1 month') AS m (month) LEFT JOIN payments p ON p.status = 'SUCCESS' AND p.created_at >= m.month AND p.created_at <= m.month + INTERVAL '1 month' GROUP BY m.month ORDER BY m.month;`, explain: 'A payment at exactly midnight on the 1st lands in two months. Use >= start AND < next start.' },
    ],
    hints: ['Which months exist in the data, and which months must exist in the output?', 'generate_series can produce the six month starts.', 'Write the join condition as a half-open range.'],
    edgeCases: ['Month with only failed payments', 'Payment at exactly midnight on the 1st', 'Data outside the requested range'],
    followUps: ['Finance asks for India time (IST) months while created_at is stored in UTC. What changes?', 'How do you make this incremental, so each night only the current month is recomputed?', 'What is a date dimension table and why do warehouses keep one?'],
    performance: 'Aggregating first (alternative) turns a range join into an equality join on 6 rows. On a fact table partitioned by date, the WHERE range also prunes partitions.',
    dialects: { snowflake: 'No generate_series; use a date dimension table or SELECT DATEADD(month, SEQ4(), \'2026-01-01\') FROM TABLE(GENERATOR(ROWCOUNT => 6)).', mysql: 'Use a recursive CTE to build the months.' },
    rubric: ['Calendar-driven so empty months appear', 'Half-open date ranges', 'COALESCE to 0'],
  }),

  sqlProblem({
    id: 'sql-f08',
    title: 'Daily net settlement per merchant',
    level: 'foundation',
    difficulty: 'Medium',
    domain: 'payments',
    concepts: ['set-ops', 'joins', 'aggregation'],
    minutes: 15,
    context: 'Settlement pays merchants net of refunds. A refund reduces the merchant\'s balance on the day the refund happened, not the day of the original payment.',
    prompt: 'Return merchant_id, day and net_amount: successful payment amounts on their created_at date minus refund amounts on their refunded_at date. Include every merchant-day that has a payment or a refund. Any row order.',
    primer: 'UNION ALL stacks result sets with the same columns. UNION also removes duplicate rows, which silently loses real money movements that happen to look identical. To net two kinds of rows, stack them as one ledger (one sign each) and aggregate once.',
    tables: [payments, { name: 'refunds', columns: [['refund_id', 'int'], ['payment_id', 'int'], ['amount', 'numeric(12,2)'], ['refunded_at', 'timestamp']], note: 'Each refund belongs to one payment.' }],
    datasets: [
      {
        name: 'Sample',
        rows: {
          payments: [
            [1, 10, 100, 1000, 'SUCCESS', '2026-11-01 10:00:00'],
            [2, 10, 101, 1000, 'SUCCESS', '2026-11-01 10:00:00'],
            [3, 11, 102, 500, 'SUCCESS', '2026-11-01 12:00:00'],
            [4, 11, 103, 700, 'FAILED', '2026-11-02 09:00:00'],
            [5, 10, 104, 300, 'SUCCESS', '2026-11-02 15:00:00'],
          ],
          refunds: [[1, 1, 1000, '2026-11-02 11:00:00'], [2, 3, 200, '2026-11-01 18:00:00']],
        },
      },
      {
        name: 'Refund on a day without payments',
        hidden: true,
        rows: {
          payments: [[1, 20, 100, 800, 'SUCCESS', '2026-11-05 10:00:00']],
          refunds: [[1, 1, 300, '2026-11-07 09:00:00']],
        },
      },
    ],
    solution: `WITH ledger AS (
  SELECT merchant_id, created_at::date AS day, amount
  FROM payments
  WHERE status = 'SUCCESS'
  UNION ALL
  SELECT p.merchant_id, r.refunded_at::date AS day, -r.amount
  FROM refunds r
  JOIN payments p ON p.payment_id = r.payment_id
)
SELECT merchant_id, day, SUM(amount) AS net_amount
FROM ledger
GROUP BY merchant_id, day;`,
    explanation: 'Each money movement becomes one ledger line with a sign. UNION ALL keeps the two identical-looking ₹1000 payments as two lines. Refunds use their own date, so a refund-only day still appears.',
    mistakes: [
      { id: 'union-dedupes', label: 'UNION removed a real payment', sql: `WITH ledger AS (SELECT merchant_id, created_at::date AS day, amount FROM payments WHERE status = 'SUCCESS' UNION SELECT p.merchant_id, r.refunded_at::date, -r.amount FROM refunds r JOIN payments p ON p.payment_id = r.payment_id) SELECT merchant_id, day, SUM(amount) AS net_amount FROM ledger GROUP BY merchant_id, day;`, explain: 'Two different payments had the same merchant, day and amount. UNION treated them as duplicates and dropped one. Use UNION ALL unless you need de-duplication; it is also cheaper because it skips a sort or hash.' },
      { id: 'refund-on-payment-day', label: 'Booked refunds on the payment date', sql: `SELECT p.merchant_id, p.created_at::date AS day, SUM(p.amount) - COALESCE(SUM(r.amount), 0) AS net_amount FROM payments p LEFT JOIN refunds r ON r.payment_id = p.payment_id WHERE p.status = 'SUCCESS' GROUP BY p.merchant_id, p.created_at::date;`, explain: 'The refund belongs to the day it happened. Joining refunds onto payments also hides refund-only days.' },
    ],
    hints: ['Think of every payment and every refund as one line in a ledger with a signed amount.', 'Which set operator keeps identical rows?', 'Refunds do not store merchant_id. Where do you get it from?'],
    edgeCases: ['Two identical-looking payments', 'Refund on a day with no payments', 'Failed payments excluded'],
    followUps: ['Refunds can arrive days late after the settlement file was sent. How do you design the pipeline so late refunds are not lost?', 'Why is UNION ALL cheaper than UNION?', 'How would you test this query before it moves real money?'],
    performance: 'UNION ALL is a simple append. UNION adds a sort or hash over the whole result to remove duplicates.',
    dialects: { snowflake: 'Identical; created_at::date works.', mysql: 'Use DATE(created_at) instead of ::date.' },
    rubric: ['Signed ledger with UNION ALL', 'Refunds dated by refunded_at', 'Keeps refund-only days'],
  }),
]
