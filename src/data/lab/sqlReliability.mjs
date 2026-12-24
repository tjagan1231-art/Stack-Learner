import { advancedExercise as problem, table } from './sqlExtensionKit.mjs'

export const reliability = [
  problem({
    id: 'sql-a18', title: 'Advance checkpoints only through contiguous acknowledgments', domain: 'streaming', minutes: 25,
    concepts: ['gaps-islands', 'dedup', 'ranking', 'merge-upsert'],
    context: 'Workers acknowledge log records out of order. Committing the highest seen offset could lose unprocessed records on restart.',
    prompt: 'For every registered shard return shard, committed_through (the largest offset safe to commit, starting from last_done), ordered by shard ascending. Advance only over consecutive offsets with at least one OK acknowledgment, starting at last_done + 1. Ignore NULL offsets, retries at or below last_done and unknown shards. A failure does not undo an OK. Never jump a gap or move backward.',
    primer: 'After sorting distinct acknowledged offsets beyond the checkpoint, the nth offset in a complete prefix must be last_done + n. Once an offset exceeds its expected value, the gap persists for every later distinct offset.',
    tables: [table('checkpoints', 'shard int primary key, last_done int', 'Last fully processed offset; -1 means start at 0.'), table('acks', 'shard int, pos int, outcome text', 'Acknowledgments can repeat and arrive in any order. Position may be NULL.')],
    sample: { checkpoints: [[1, 7], [2, -1], [3, 20]], acks: [[1, 10, 'FAIL'], [1, 11, 'OK'], [1, 9, 'OK'], [1, 8, 'OK'], [1, 8, 'OK'], [1, 7, 'OK'], [2, 0, 'FAIL'], [2, 0, 'OK'], [2, 2, 'OK'], [4, 21, 'OK']] },
    hidden: [
      ['First offset is missing despite high successes', { checkpoints: [[7, 100], [8, 0]], acks: [[7, 101, 'FAIL'], [7, 102, 'OK'], [7, 103, 'OK'], [8, null, 'OK'], [8, 0, 'OK']] }],
      ['Replays before and inside an unbroken prefix', { checkpoints: [[3, 2], [9, -1]], acks: [[3, 2, 'OK'], [3, 3, 'OK'], [3, 3, 'OK'], [3, 5, 'OK'], [3, 4, 'OK'], [9, 0, 'OK'], [9, 1, 'OK'], [9, 1, 'FAIL']] }],
    ],
    solution: `WITH done AS (
  SELECT DISTINCT c.shard, c.last_done, a.pos
  FROM checkpoints c JOIN acks a USING (shard)
  WHERE a.outcome = 'OK' AND a.pos > c.last_done
), numbered AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY shard ORDER BY pos) AS n
  FROM done
)
SELECT c.shard, COALESCE(MAX(d.pos), c.last_done) AS committed_through
FROM checkpoints c LEFT JOIN numbered d
  ON c.shard = d.shard AND d.pos = c.last_done + d.n
GROUP BY c.shard, c.last_done ORDER BY c.shard;`,
    mistake: ['max-ack', 'Committed beyond an unprocessed gap', ' AND d.pos = c.last_done + d.n', '', 'The highest acknowledged offset is not a contiguous checkpoint. Validate each position against its ordinal after removing retries.'],
    hints: ['Discard old, unknown and unsuccessful positions before ranking.', 'Give each distinct remaining position an ordinal per shard.', 'Keep positions equal to last_done plus their ordinal and fall back to last_done.'],
    explanation: 'Deduplicate successful new positions. Because two adjacent distinct integers differ by at least one, the difference between offset and expected ordinal never decreases. Only the initial contiguous run has zero difference. A left join preserves idle and blocked shards.',
    performance: 'A partial index on successful (shard, pos) supports the checkpoint range. Keep sparse outstanding acknowledgments beyond a gap for the next run.',
    followUps: ['How would you commit atomically with sink writes?', 'What if the source legitimately skips offsets?', 'How would you bound memory when one position never finishes?'],
    rubric: ['Removes replays before numbering offsets', 'Stops at the first hole without regressing idle shards'],
    dialects: { snowflake: 'Use DISTINCT in a separate stage before ROW_NUMBER; QUALIFY alone does not deduplicate before numbering.', mysql: 'MySQL 8 supports the CTE and ROW_NUMBER approach. Use signed positions when -1 is the initial checkpoint.' },
  }),

  problem({
    id: 'sql-a19', title: 'Cut a micro-batch without splitting source transactions', domain: 'replication', minutes: 28,
    concepts: ['running-totals', 'conditional-agg', 'ranking'],
    context: 'Replication reads transaction headers in commit order. A batch must be a prefix; it may not skip an unsealed or expensive transaction to fit cheaper later ones.',
    prompt: 'Per stream, process headers in commit_no order. Stop before the first unsealed transaction or the first that would put cumulative row_count above 100. Exception: always take the first transaction alone if sealed and oversized. Return stream, commit_no, rows_in_batch (cumulative rows through that admitted commit), ordered by stream, commit_no ascending. No output for streams blocked immediately.',
    primer: 'A prefix rule can be expressed with running totals of both work and blockers. Filter only after computing these over the full ordered input, otherwise an excluded blocker disappears and later rows incorrectly become admissible.',
    tables: [table('headers', 'stream text, commit_no int, row_count int, sealed boolean', 'Unique commit numbers within each stream, possibly sparse. Row counts are positive.')],
    sample: { headers: [['a', 1, 40, true], ['a', 4, 60, true], ['a', 6, 2, true], ['b', 8, 110, true], ['b', 9, 4, true], ['c', 3, 10, true], ['c', 6, 5, false], ['c', 7, 2, true], ['d', 2, 10, false]] },
    hidden: [
      ['An unsealed first header blocks all later work', { headers: [['x', 5, 120, false], ['x', 9, 1, true], ['y', 10, 2, false], ['y', 15, 3, true]] }],
      ['Small transaction behind a budget-breaking one', { headers: [['k', 8, 1, true], ['k', 5, 80, true], ['k', 7, 30, true], ['r', 42, 100, true], ['r', 44, 1, true]] }],
    ],
    solution: `WITH prefixes AS (
  SELECT *, SUM(row_count) OVER w AS rows_in_batch,
         COUNT(*) FILTER (WHERE NOT sealed) OVER w AS blockers,
         ROW_NUMBER() OVER w AS ordinal
  FROM headers
  WINDOW w AS (PARTITION BY stream ORDER BY commit_no ROWS UNBOUNDED PRECEDING)
)
SELECT stream, commit_no, rows_in_batch FROM prefixes
WHERE blockers = 0 AND (rows_in_batch <= 100 OR ordinal = 1)
ORDER BY stream, commit_no;`,
    mistake: ['skip-unsealed', 'Skipped an unsealed transaction', 'WHERE blockers = 0', 'WHERE sealed', 'A later sealed commit is not safe when an earlier one is incomplete. Count unsealed headers across the entire prefix, not just the current row.'],
    hints: ['Scan the whole commit order within each stream.', 'Track cumulative row count and cumulative unsealed count.', 'The first-row exception relaxes only the budget, not sealing.'],
    explanation: 'Both prefix counts are nondecreasing. After a blocker or a budget violation no later row may be admitted. An oversized sealed first row is the sole exception; because counts are positive, all following rows stay over budget.',
    performance: 'An index on (stream, commit_no) helps ordered processing. Bound the input to pending commits so a micro-batch does not revisit already checkpointed history.',
    followUps: ['How would you stop after a byte budget as well?', 'How would you publish a checkpoint per accepted stream?', 'How would you handle a single transaction too large for memory?'],
    rubric: ['Maintains commit-order prefixes through both limits', 'Admits an oversized first commit only if sealed'],
    dialects: { snowflake: 'Use a running SUM(IFF(sealed, 0, 1)) and ROW_NUMBER with an ordered partition.', mysql: 'MySQL 8 supports SUM(CASE WHEN sealed THEN 0 ELSE 1 END) over the prefix; specify ROWS explicitly.' },
  }),

  problem({
    id: 'sql-a20', title: 'Reconcile duplicate-preserving migration extracts', domain: 'migration', minutes: 25,
    concepts: ['set-ops', 'reconciliation', 'null-logic', 'aggregation'],
    context: 'Two exports have equal row counts and matching distinct keys. Finance still suspects that some duplicate facts were lost and others repeated in the migration.',
    prompt: 'Compare the full (bucket, code, cents) multiset, treating NULLs as equal within each field. Return bucket, code, cents, excess_side (old or new), extra_copies (absolute count difference) for combinations with unequal multiplicity only. Order by bucket, code NULLS FIRST, cents NULLS FIRST ascending. A changed value yields two separate differences.',
    primer: 'EXCEPT ALL cancels matching copies one at a time, while plain EXCEPT removes duplicates before comparing. Running the bag difference in both directions identifies which export contains the excess, including rows with nullable fields.',
    tables: [table('old_export', 'bucket int, code text, cents int', 'One physical row per fact. Both code and cents may be NULL.'), table('new_export', 'bucket int, code text, cents int', 'Same shape as old_export; duplicates are meaningful.')],
    sample: { old_export: [[1, 'a', 9], [1, 'a', 9], [1, 'a', 9], [1, 'b', 9], [2, null, null], [2, 'x', 0]], new_export: [[1, 'a', 9], [1, 'b', 9], [1, 'b', 9], [1, 'b', 9], [2, null, null], [2, 'x', null]] },
    hidden: [
      ['Only excess NULL-bearing copies differ', { old_export: [[7, null, 1], [7, null, 1], [7, 'z', null]], new_export: [[7, null, 1], [7, 'z', null], [7, 'z', null]] }],
      ['An empty source and repeated destination rows', { old_export: [], new_export: [[2, 'b', 0], [2, null, null], [2, 'b', 0], [1, 'b', 0]] }],
    ],
    solution: `WITH removed AS (
  SELECT bucket, code, cents FROM old_export
  EXCEPT ALL SELECT bucket, code, cents FROM new_export
), added AS (
  SELECT bucket, code, cents FROM new_export
  EXCEPT ALL SELECT bucket, code, cents FROM old_export
), differences AS (
  SELECT *, 'old' AS excess_side FROM removed
  UNION ALL
  SELECT *, 'new' AS excess_side FROM added
)
SELECT bucket, code, cents, excess_side, COUNT(*) AS extra_copies
FROM differences GROUP BY bucket, code, cents, excess_side
ORDER BY bucket, code NULLS FIRST, cents NULLS FIRST;`,
    alternatives: [{
      title: 'Use a signed count per full row',
      sql: `WITH copies AS (
  SELECT bucket, code, cents, 1 AS delta FROM old_export
  UNION ALL
  SELECT bucket, code, cents, -1 FROM new_export
)
SELECT bucket, code, cents, CASE WHEN SUM(delta) > 0 THEN 'old' ELSE 'new' END AS excess_side,
       ABS(SUM(delta)) AS extra_copies
FROM copies GROUP BY bucket, code, cents HAVING SUM(delta) <> 0
ORDER BY bucket, code NULLS FIRST, cents NULLS FIRST;`,
      note: 'This scans each side once and avoids a nullable equality join. Grouping coalesces identical NULL patterns.',
    }],
    mistake: ['set-not-bag', 'Lost excess copies from the old export', 'EXCEPT ALL SELECT bucket, code, cents FROM new_export', 'EXCEPT SELECT bucket, code, cents FROM new_export', 'A combination present on both sides disappears under plain EXCEPT even when the source has extra copies. Preserve multiplicity on both differences.'],
    hints: ['Use the full three-column row as the comparison unit.', 'Subtract copies in both directions, not only distinct combinations.', 'Tag each surviving side and count the unmatched copies.'],
    explanation: 'Cancel destination copies against source copies and vice versa. A combination can have excess on only one side. Label the residuals before stacking them, then count copies without joining on nullable columns.',
    performance: 'Two bag differences read each export twice. The signed-count alternative uses one pass per input and can pre-aggregate per partition before a global reduction.',
    followUps: ['How could you validate one partition at a time?', 'What if decimals are rounded differently across engines?', 'Why can equal counts and sums still hide corruption?'],
    rubric: ['Preserves multiplicities and NULL equality', 'Reports direction and size of every full-row discrepancy'],
    dialects: { snowflake: 'Use the signed UNION ALL and grouped SUM approach instead of EXCEPT ALL.', mysql: 'The signed-count approach works across MySQL 8 releases; specify collation if code comparisons must be case-sensitive.' },
  }),

  problem({
    id: 'sql-a21', title: 'Reject invalid journals before currency netting', domain: 'finance', minutes: 25,
    concepts: ['conditional-agg', 'data-quality', 'null-logic', 'aggregation'],
    context: 'A journal can appear balanced in aggregate because a shortfall in one currency offsets a surplus in another. Posting rules must hold for each currency independently.',
    prompt: "For each journal_id, currency group return at most one issue, in this priority: 'unknown' if any signed cents are NULL; 'single_account' if fewer than two distinct account IDs occur; 'unbalanced' if signed cents do not sum to zero. Omit clean groups. Return journal_id, currency, issue, net_cents (NULL if any amount is unknown, otherwise the signed sum). Count every line, including repeats. Order by journal_id, currency ascending.",
    primer: 'SUM ignores NULL inputs, so a plausible total is not proof of completeness. Count missing amounts separately, check the distinct account grain, then apply priority rules to the group. Monetary sums from different currencies cannot be netted together.',
    tables: [table('postings', 'journal_id int, currency text, account_id int, cents int', 'Each row is a distinct posting. Signed cents may be NULL; positive and negative amounts are opposing entries.')],
    sample: { postings: [[1, 'USD', 1, 10], [1, 'USD', 2, -8], [1, 'EUR', 1, 5], [1, 'EUR', 2, -7], [2, 'EUR', 3, 40], [2, 'EUR', 3, -40], [3, 'USD', 4, null], [4, 'USD', 8, 6], [4, 'USD', 9, -6]] },
    hidden: [
      ['A partial zero sum with a missing third amount', { postings: [[8, 'JPY', 1, 8], [8, 'JPY', 2, -8], [8, 'JPY', 2, null], [9, 'JPY', 3, 5]] }],
      ['Repeated lines and repeated accounts with zero net', { postings: [[5, 'X', 11, 7], [5, 'X', 11, 7], [5, 'X', 12, -14], [2, 'X', 7, 0], [2, 'X', 7, 0], [2, 'Y', 7, 5], [2, 'Y', 8, 0]] }],
    ],
    solution: `WITH balances AS (
  SELECT journal_id, currency, COUNT(DISTINCT account_id) AS accounts,
         CASE WHEN COUNT(cents) = COUNT(*) THEN SUM(cents) END AS net_cents
  FROM postings GROUP BY journal_id, currency
), classified AS (
  SELECT *, CASE WHEN net_cents IS NULL THEN 'unknown'
                 WHEN accounts < 2 THEN 'single_account'
                 WHEN net_cents <> 0 THEN 'unbalanced' END AS issue
  FROM balances
)
SELECT journal_id, currency, issue, net_cents FROM classified
WHERE issue IS NOT NULL ORDER BY journal_id, currency;`,
    mistake: ['partial-sum', 'Reported an incomplete monetary total', 'CASE WHEN COUNT(cents) = COUNT(*) THEN SUM(cents) END', 'SUM(cents)', 'SUM silently skips missing amounts. Require as many known amounts as posting rows before treating any net as meaningful.'],
    hints: ['Group by journal and currency before testing balance.', 'Compare the known amount count to the physical line count.', 'Use one ordered CASE for precedence and omit groups with no issue.'],
    explanation: 'Aggregate independently by currency. Guard the sum with a completeness check so unknown totals remain unknown. Classify the result in the specified order, using distinct accounts rather than posting count to detect self-balancing entries.',
    performance: 'The account distinct count may dominate memory. For very large journals, first group by journal, currency and account while retaining an explicit missing-amount flag and full additive totals.',
    followUps: ['What if a journal must use a clearing account?', 'How would you report every violation instead of one?', 'How would you reconcile rounded FX legs without offsetting currencies?'],
    rubric: ['Preserves currency grain and all physical postings', 'Propagates missing amounts and respects issue precedence', 'Requires genuinely different accounts'],
    dialects: { snowflake: 'The COUNT(column) versus COUNT(*) guard and CASE are portable to Snowflake.', mysql: 'Keep both grouping dimensions in the SELECT and GROUP BY. SUM over integers returns an exact decimal.' },
  }),
  problem({
    id: 'sql-a22', title: 'Expand nested order lines without unsafe casts', domain: 'ingestion', minutes: 30,
    concepts: ['data-quality', 'grain-fanout', 'conditional-agg', 'null-logic'],
    context: 'A JSON order feed mixes numeric strings, missing fields and malformed quantities. One bad item must be quarantined without losing the rest of the order.',
    prompt: 'Return order_id, valid_lines, rejected_lines, subtotal_cents ordered by order_id ascending. For each element of lines, the text extracted from qty and cents must each be 1–5 ASCII digits, with qty > 0. Accept leading zeroes and JSON integers or strings. Missing, JSON null and other values fail. Sum qty × cents for valid lines only. Count repeated elements separately. Empty or SQL NULL arrays give three zeros.',
    primer: 'jsonb_array_elements expands one JSON array. WITH ORDINALITY supplies a 1-based position even when an element is JSON null. A LEFT JOIN produces a synthetic NULL position for an empty list. Guard casts inside CASE and use a wide enough numeric product.',
    tables: [table('orders', 'order_id int primary key, lines jsonb', 'A nullable JSON array. Digit tests apply to PostgreSQL ->> text, not to the raw JSON encoding.')],
    sample: { orders: [[1, '[{"qty":2,"cents":"150"},{"qty":"001","cents":0},{"qty":"bad","cents":50},{"qty":0,"cents":12}]'], [2, '[]'], [3, null], [4, '[null,{},{"qty":2,"cents":null}]']] },
    hidden: [
      ['Repeated large valid products exceed signed 32-bit range', { orders: [[8, '[{"qty":99999,"cents":99999},{"qty":99999,"cents":99999},{"qty":"00000","cents":8}]']] }],
      ['Fractions, signs, whitespace, oversized fields and scalar elements', { orders: [[4, '[{"qty":"-2","cents":4},{"qty":1,"cents":" 4"},{"qty":"1.5","cents":1},{"qty":1,"cents":100000},7,{"qty":"01","cents":"00009"}]'], [2, '[null]']] }],
    ],
    solution: `WITH expanded AS (
  SELECT o.order_id, x.pos, x.item ->> 'qty' AS qty, x.item ->> 'cents' AS cents
  FROM orders o
  LEFT JOIN LATERAL jsonb_array_elements(o.lines) WITH ORDINALITY AS x(item, pos) ON true
), priced AS (
  SELECT order_id, pos,
         CASE WHEN qty ~ '^[0-9]{1,5}$' AND cents ~ '^[0-9]{1,5}$'
              THEN NULLIF(qty::bigint, 0) * cents::bigint END AS amount
  FROM expanded
)
SELECT order_id, COUNT(amount) AS valid_lines, COUNT(pos) - COUNT(amount) AS rejected_lines,
       COALESCE(SUM(amount), 0) AS subtotal_cents
FROM priced GROUP BY order_id ORDER BY order_id;`,
    mistake: ['phantom-item', 'Counted an empty array as one reject', 'COUNT(pos) - COUNT(amount)', 'COUNT(*) - COUNT(amount)', 'A left lateral join preserves an empty order with one synthetic row. Count non-NULL positions to distinguish a real bad element from no element at all.'],
    hints: ['Expand with a left lateral join and keep ordinality.', 'Check both text fields in CASE before any cast; turn zero qty into NULL.', 'Count positions for actual elements and known products for valid lines.'],
    explanation: 'Expand arrays without dropping empty orders. Validate extracted text before casting to bigint to avoid parse errors and overflow. Valid products include zero-cost items. Subtract the number of known products from actual positions for rejects; the aggregate over no valid products defaults to zero.',
    performance: 'JSON expansion increases row count by array length. Parse and validate once into a typed child table keyed by order and position if downstream reports reuse lines.',
    followUps: ['How would you store per-position rejection reasons?', 'What should happen when the top-level value is not an array?', 'What idempotency key would survive a reordering of items?'],
    rubric: ['Guards casts and multiplication before aggregation', 'Preserves empty orders without phantom items', 'Counts repeated, malformed and free lines correctly'],
    dialects: { snowflake: 'Use LATERAL FLATTEN with OUTER => TRUE, inspect INDEX for actual elements, and validate text before TRY_TO_NUMBER.', mysql: 'JSON_TABLE with FOR ORDINALITY can expose positions and raw strings; guard conversion with REGEXP_LIKE and CASE.' },
  }),

  problem({
    id: 'sql-a23', title: 'Distinguish missing JSON fields from explicit nulls', domain: 'quality', minutes: 27,
    concepts: ['data-quality', 'conditional-agg', 'null-logic', 'joins'],
    context: 'A producer can omit a property, send JSON null or send a value of the wrong type. The schema owner needs distinct counts to decide whether a change is compatible.',
    prompt: 'For each contract row return topic, field, missing, explicit_null, wrong_type, ordered by topic, field ascending. Count documents of that topic only. SQL NULL payloads and absent top-level keys are missing. A present JSON null counts only as explicit_null. Other present values count as wrong_type if their JSON type differs from expected_type (no coercion). Count each document; include zeros for unused contracts.',
    primer: 'In jsonb, key existence, a JSON null value and an SQL NULL expression are different tests. The ? operator tests a top-level key; -> keeps the JSON type. Extracting text with ->> would erase the distinction between missing and explicit null.',
    tables: [
      table('contract', 'topic text, field text, expected_type text', 'Unique topic/field. Expected type is number, string, boolean, object or array.'),
      table('documents', 'doc_id int primary key, topic text, payload jsonb', 'Nullable JSON objects. Field names are literal top-level keys.'),
    ],
    sample: { contract: [['a', 'qty', 'number'], ['a', 'active', 'boolean'], ['b', 'id', 'string']], documents: [[1, 'a', '{"qty":2,"active":true}'], [2, 'a', '{"qty":"2","active":null}'], [3, 'a', '{"qty":null}'], [4, 'a', null], [5, 'c', '{}']] },
    hidden: [
      ['Nested names, empty arrays and strings that spell null', { contract: [['x', 'items', 'array'], ['x', 'flag', 'string']], documents: [[2, 'x', '{"items":[],"flag":"null"}'], [1, 'x', '{"items":{},"nested":{"flag":"x"}}'], [3, 'x', '{"items":null,"flag":false}']] }],
      ['Identical documents and a topic with no observed rows', { contract: [['z', 'id', 'number'], ['p', 'id', 'string']], documents: [[2, 'z', '{}'], [3, 'z', '{}'], [1, 'z', '{"id":"7"}']] }],
    ],
    solution: `WITH observed AS (
  SELECT c.topic, c.field, c.expected_type, d.doc_id,
         COALESCE(d.payload ? c.field, false) AS present,
         jsonb_typeof(d.payload -> c.field) AS actual
  FROM contract c LEFT JOIN documents d ON d.topic = c.topic
)
SELECT topic, field,
       COUNT(doc_id) FILTER (WHERE NOT present) AS missing,
       COUNT(doc_id) FILTER (WHERE actual = 'null') AS explicit_null,
       COUNT(doc_id) FILTER (WHERE actual <> 'null' AND actual <> expected_type) AS wrong_type
FROM observed GROUP BY topic, field ORDER BY topic, field;`,
    mistake: ['null-is-wrong-type', 'Counted explicit nulls twice', "actual <> 'null' AND actual <> expected_type", 'actual <> expected_type', 'The JSON type of an explicit null is the string null. It differs from every declared type here, but belongs only in the explicit-null counter.'],
    hints: ['Preserve contract keys even without documents.', 'Separate key presence from the value type using ? and jsonb_typeof.', 'Count document IDs so a synthetic left-join row cannot become a missing document.'],
    explanation: 'Pair each contract field with documents in its topic. Use key existence to classify absence and keep JSON values typed to identify explicit nulls. Count only real documents with mutually exclusive predicates; topics without documents then produce zeros.',
    performance: 'The join expands documents by fields per topic. Restrict the time or partition scope first and consider materializing typed observations for large recurring contract reports.',
    followUps: ['How would you discover unregistered keys?', 'What if nested paths are part of the contract?', 'How would you distinguish integers from nonintegral numbers?'],
    rubric: ['Separates absent, JSON null and wrong-type signals', 'Preserves unused contract fields and literal key semantics'],
    dialects: { snowflake: 'Use GET on VARIANT, IS_NULL_VALUE for JSON null, and map TYPEOF results into the contract vocabulary.', mysql: 'Use JSON_CONTAINS_PATH and JSON_TYPE(JSON_EXTRACT(...)); normalize integer and decimal type names before comparing.' },
  }),

  problem({
    id: 'sql-a24', title: 'Count missed delivery slots in a live schedule', domain: 'orchestration', minutes: 30,
    concepts: ['dates', 'time-window-join', 'conditional-agg', 'data-quality'],
    context: 'Feeds run at different cadences. An incident report must distinguish late files from still-open delivery windows and count empty slots for completely silent feeds.',
    prompt: 'At 2026-10-01 12:00 UTC, generate slots first_slot + k × cadence_min for integers k >= 0. A slot is due when slot + grace_min is at or before the audit instant. Match receipts by feed and exact slot. An OK receipt at or before its deadline is on time; otherwise any OK by audit is late, else missing. Return feed, due_slots, late_slots, missing_slots, first_miss (earliest missing slot, NULL if none) for every feed, sorted by feed ascending. Ignore duplicates, failures and NULL receipt times.',
    primer: 'A generated schedule supplies the expected grain independently of observed deliveries. Build the series only through the last possible due slot. Collapse repeated successes to the first known arrival before comparing with each deadline.',
    tables: [
      table('schedule', 'feed text primary key, first_slot timestamp, cadence_min int, grace_min int', 'UTC. Positive cadence; grace is nonnegative.'),
      table('receipts', 'feed text, slot timestamp, received_at timestamp, status text', 'Scheduled slot and nullable UTC receipt time. Retries can repeat.'),
    ],
    sample: {
      schedule: [['a', '2026-10-01 09:00', 60, 10], ['b', '2026-10-01 11:50', 5, 10], ['c', '2026-10-01 11:59', 10, 5]],
      receipts: [['a', '2026-10-01 09:00', '2026-10-01 09:15', 'OK'], ['a', '2026-10-01 09:00', '2026-10-01 09:10', 'OK'], ['a', '2026-10-01 10:00', '2026-10-01 10:11', 'OK'], ['a', '2026-10-01 11:00', '2026-10-01 11:02', 'FAIL'], ['b', '2026-10-01 11:50', '2026-10-01 12:01', 'OK']],
    },
    hidden: [
      ['Zero grace and a deadline exactly at audit', { schedule: [['q', '2026-10-01 11:30', 30, 0]], receipts: [['q', '2026-10-01 12:00', '2026-10-01 12:00', 'OK'], ['q', '2026-10-01 11:30', null, 'OK'], ['q', '2026-10-01 11:31', '2026-10-01 11:32', 'OK']] }],
      ['Overlapping grace windows, retries and a future feed', { schedule: [['y', '2026-10-01 11:00', 15, 30], ['x', '2026-10-02', 1, 0]], receipts: [['y', '2026-10-01 11:00', '2026-10-01 11:45', 'OK'], ['y', '2026-10-01 11:00', '2026-10-01 11:45', 'OK']] }],
    ],
    solution: `WITH first_ok AS (
  SELECT feed, slot, MIN(received_at) AS arrived
  FROM receipts
  WHERE status = 'OK' AND received_at <= TIMESTAMP '2026-10-01 12:00'
  GROUP BY feed, slot
), due AS (
  SELECT s.feed, d.slot, d.slot + s.grace_min * INTERVAL '1 minute' AS deadline
  FROM schedule s LEFT JOIN LATERAL generate_series(
    s.first_slot, TIMESTAMP '2026-10-01 12:00' - s.grace_min * INTERVAL '1 minute',
    s.cadence_min * INTERVAL '1 minute'
  ) d(slot) ON true
)
SELECT feed, COUNT(slot) AS due_slots,
       COUNT(slot) FILTER (WHERE arrived > deadline) AS late_slots,
       COUNT(slot) FILTER (WHERE arrived IS NULL) AS missing_slots,
       MIN(slot) FILTER (WHERE arrived IS NULL) AS first_miss
FROM due LEFT JOIN first_ok USING (feed, slot)
GROUP BY feed ORDER BY feed;`,
    mistake: ['premature-slot', 'Counted slots still inside their grace period', "TIMESTAMP '2026-10-01 12:00' - s.grace_min * INTERVAL '1 minute'", "TIMESTAMP '2026-10-01 12:00'", 'A slot can have started without being due. Stop generation at audit time minus the feed’s grace period so open windows do not page anyone.'],
    hints: ['Compute the last eligible start by subtracting grace from audit time.', 'Generate one series per feed and preserve feeds with no due slots.', 'Use the earliest visible success at the exact key and count only real slot timestamps.'],
    explanation: 'Build one delivery timestamp per feed-slot from events visible at audit. Generate due slots using a left lateral series, which preserves future feeds. Join at the scheduled slot key, not by nearest arrival. Compare an observed timestamp to the deadline; only its absence is a miss.',
    performance: 'Persist a calendar for long-running feeds and limit each audit to a reporting horizon. A filtered (feed, slot, received_at) index on OK receipts helps derive the earliest arrivals.',
    followUps: ['How would you suppress planned pauses?', 'Should a late repair close the original incident?', 'How would you handle a change in cadence mid-day?'],
    rubric: ['Generates only matured slots including the boundary', 'Collapses visible successes per exact slot', 'Keeps future feeds without phantom misses'],
    dialects: { snowflake: 'Use a bounded numbers table and DATEADD for variable per-feed schedules; preserve feeds with no due numbers.', mysql: 'Use a recursive CTE or numbers table with TIMESTAMPADD and conditional aggregates.' },
  }),
  problem({
    id: 'sql-a25', title: 'Enumerate dependency loops without rotated duplicates', domain: 'lineage', minutes: 38,
    concepts: ['recursive-cte', 'dedup', 'data-quality'],
    context: 'A scheduler refuses cyclic dependencies. Operators need one reproducible path for every distinct directed loop, not all possible starting points or every upstream job affected.',
    prompt: "Return each simple directed cycle once as loop_path (job IDs joined with '>', repeating the start at the end), hops (number of edges). Start at the smallest numeric job ID in the cycle. No other node may repeat. Include self-loops; ignore duplicate edges. Opposite directed traversals are distinct unless rotations of one another. Sort by loop_path ascending as text.",
    primer: 'A recursive walk needs path-local memory to reject repeated nodes without discarding alternate paths. Carry a PostgreSQL array of visited IDs. A revisit is legal only when closing the start; restricting the start to the smallest ID eliminates rotations.',
    tables: [table('edges', 'from_id int, to_id int', 'A directed edge from a positive job ID to another. Edges can repeat.')],
    sample: { edges: [[3, 1], [1, 2], [2, 3], [2, 3], [2, 4], [4, 2], [6, 6], [7, 1], [3, 8]] },
    hidden: [
      ['Both orientations of a triangle and numeric versus text order', { edges: [[2, 10], [10, 2], [2, 3], [3, 2], [3, 10], [10, 3], [3, 3]] }],
      ['Diamond paths that meet but never loop', { edges: [[1, 2], [1, 3], [2, 4], [3, 4], [4, 5], [4, 5]] }],
    ],
    solution: `WITH RECURSIVE links AS (
  SELECT DISTINCT from_id, to_id FROM edges
), walks(root, node, path, closed) AS (
  SELECT DISTINCT from_id, from_id, ARRAY[from_id], false FROM links
  UNION ALL
  SELECT w.root, e.to_id, w.path || e.to_id, e.to_id = w.root
  FROM walks w JOIN links e ON e.from_id = w.node
  WHERE NOT w.closed AND e.to_id >= w.root
    AND (e.to_id = w.root OR NOT (e.to_id = ANY(w.path)))
)
SELECT ARRAY_TO_STRING(path, '>') AS loop_path, CARDINALITY(path) - 1 AS hops
FROM walks WHERE closed ORDER BY loop_path;`,
    mistake: ['rotated', 'Reported every rotation of a loop', ' AND e.to_id >= w.root', '', 'A loop can be discovered from each member. Requiring every visited ID to be at least the starting ID leaves just the smallest numeric start.'],
    hints: ['Deduplicate edges before walking and start once at each possible root.', 'Reject a next node already in the path unless it closes the root. Stop expanding closed paths.', 'Never descend to an ID below the chosen root. Format the numeric path only at output.'],
    explanation: 'Seed one path per origin. A branch may add only an unvisited node or the original root, and a return to the root ends it. The minimum-ID restriction gives each directed cycle exactly one legal rotation. Count edges rather than vertices and sort the formatted paths.',
    performance: 'Enumerating all simple cycles can grow exponentially. Restrict to the affected graph or strongly connected components first; if only existence matters, avoid enumerating paths.',
    followUps: ['How would you find just one cycle witness?', 'Why is a global visited-node set insufficient?', 'How would an edge with a validity window change the graph?'],
    rubric: ['Terminates on self-loops and longer cycles', 'Suppresses duplicate edges and rotations but not alternate paths', 'Uses numeric root choice and textual output order'],
    dialects: { snowflake: 'Use ARRAY_CONSTRUCT, ARRAY_APPEND and ARRAY_CONTAINS with matching value types; pre-deduplicate edges outside recursion.', mysql: 'Use JSON_ARRAY, JSON_ARRAY_APPEND and JSON_CONTAINS to carry a visited path through a recursive CTE.' },
  }),

  problem({
    id: 'sql-a26', title: 'Find each pipeline sink’s critical path', domain: 'orchestration', minutes: 35,
    concepts: ['recursive-cte', 'ranking', 'anti-join'],
    context: 'All parent jobs must finish before a child starts, but independent jobs run in parallel with unlimited workers. Summing all ancestor durations overstates completion time.',
    prompt: "For each sink (a job with no outgoing edges), return sink_id, finish_min (longest sum of job durations on any root-to-sink path), critical_path (job IDs joined by '>'). Roots have no incoming edges and start at 0. Include isolated jobs. Break equal durations by the lexicographically smallest sequence of numeric IDs, not its text. Ignore duplicate edges. Order by sink_id ascending.",
    primer: 'In an acyclic dependency graph a path’s length is the sum of its node durations. At a fan-in, only the slowest parent constrains the earliest start. Enumerate path totals on these small graphs and use numeric arrays for deterministic tie comparisons.',
    tables: [table('tasks', 'job_id int primary key, duration_min int', 'Nonnegative whole minutes; isolated tasks are valid.'), table('deps', 'parent_id int, child_id int', 'Acyclic edges between known tasks; duplicate declarations may appear.')],
    sample: { tasks: [[1, 3], [2, 5], [3, 2], [4, 7], [5, 1], [6, 4]], deps: [[1, 3], [2, 3], [3, 4], [1, 4], [2, 5], [2, 5]] },
    hidden: [
      ['Tied paths where formatted ID order would choose wrongly', { tasks: [[10, 5], [2, 5], [4, 1], [9, 0]], deps: [[10, 4], [2, 4], [4, 9]] }],
      ['Shared prefix branches, rejoins and an isolated task', { tasks: [[1, 1], [2, 2], [3, 8], [4, 1], [5, 0]], deps: [[1, 2], [1, 3], [2, 4], [3, 4]] }],
    ],
    solution: `WITH RECURSIVE links AS (
  SELECT DISTINCT parent_id, child_id FROM deps
), paths(job_id, finish_min, path) AS (
  SELECT t.job_id, t.duration_min::bigint, ARRAY[t.job_id]
  FROM tasks t WHERE NOT EXISTS (SELECT 1 FROM links d WHERE d.child_id = t.job_id)
  UNION ALL
  SELECT t.job_id, p.finish_min + t.duration_min, p.path || t.job_id
  FROM paths p JOIN links d ON d.parent_id = p.job_id
  JOIN tasks t ON t.job_id = d.child_id
), ranked AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY job_id ORDER BY finish_min DESC, path) AS rn
  FROM paths p WHERE NOT EXISTS (SELECT 1 FROM links d WHERE d.parent_id = p.job_id)
)
SELECT job_id AS sink_id, finish_min, ARRAY_TO_STRING(path, '>') AS critical_path
FROM ranked WHERE rn = 1 ORDER BY sink_id;`,
    mistake: ['fastest-path', 'Selected the earliest arriving parent', 'ORDER BY finish_min DESC, path', 'ORDER BY finish_min ASC, path', 'A dependent job waits for every parent. The fastest path is not enough; the longest path determines its earliest possible completion.'],
    hints: ['Seed only jobs without incoming edges, including isolated tasks.', 'Accumulate duration and the numeric job sequence as you follow children.', 'Restrict to sinks and rank candidate paths by total descending, numeric path ascending.'],
    explanation: 'Each root begins at time zero. Recursion extends every path by the child duration, preserving competing arrivals at a join. A sink waits for the last such arrival, so rank by maximum total. PostgreSQL compares integer arrays element by element before text formatting.',
    performance: 'Path enumeration can explode in a wide DAG. A production scheduler can propagate the best predecessor in topological order, storing only a winning prefix per node.',
    followUps: ['What if workers are limited?', 'How would you detect an invalid cycle before computing the schedule?', 'Which tasks have slack relative to a deadline?'],
    rubric: ['Includes real roots and isolated sinks', 'Uses the longest path rather than the sum of every ancestor', 'Breaks ties by numeric sequence'],
    dialects: { snowflake: 'Use an array for traversal and a fixed-width numeric encoding for deterministic path sorting.', mysql: 'In a MySQL 8 recursive CTE, cast the seed path wide enough and use padded positive IDs for numeric ordering.' },
  }),

  problem({
    id: 'sql-a27', title: 'Explode a bill of materials through shared subassemblies', domain: 'manufacturing', minutes: 30,
    concepts: ['recursive-cte', 'grain-fanout', 'aggregation', 'anti-join'],
    context: 'A kit and its subassemblies may require the same raw part through several independent branches. Purchasing needs total raw quantities for each work order.',
    prompt: 'Each recipe edge consumes units_per of component per assembly. Recursively expand every order line, multiplying quantities along its path. Return order_id, part, units_needed for leaves only (parts with no recipe), summed across all paths and all lines of that order. Identical order lines are separate demand. A directly ordered leaf counts too. Sort by order_id, part ascending.',
    primer: 'Recursive expansion here must preserve multiplicity, unlike a reachability set. Seed the ordered units, multiply on each descent and delay aggregation until all leaf contributions are known. A finite acyclic bill guarantees termination.',
    tables: [table('order_lines', 'order_id int, part text, units int', 'Each physical line adds positive demand.'), table('recipe', 'assembly text, component text, units_per int', 'Unique parent-child edges, positive factors and no cycles.')],
    sample: { order_lines: [[1, 'kit', 2], [1, 'bolt', 1], [2, 'case', 3]], recipe: [['kit', 'frame', 2], ['kit', 'case', 1], ['frame', 'bolt', 3], ['frame', 'bar', 2], ['case', 'bolt', 4], ['case', 'panel', 1]] },
    hidden: [
      ['Equal contributions from two paths and repeated order lines', { order_lines: [[7, 'a', 2], [7, 'a', 2]], recipe: [['a', 'b', 1], ['a', 'c', 1], ['b', 'z', 3], ['c', 'z', 3]] }],
      ['Leaf-only demand and a deep multiplicative chain', { order_lines: [[2, 'raw', 4], [1, 'a', 10], [1, 'mid', 2]], recipe: [['a', 'b', 1000], ['b', 'mid', 1000], ['mid', 'raw', 1000]] }],
    ],
    solution: `WITH RECURSIVE demand(order_id, part, units) AS (
  SELECT order_id, part, units::numeric FROM order_lines
  UNION ALL
  SELECT d.order_id, r.component, d.units * r.units_per
  FROM demand d JOIN recipe r ON r.assembly = d.part
)
SELECT order_id, part, SUM(units) AS units_needed
FROM demand d
WHERE NOT EXISTS (SELECT 1 FROM recipe r WHERE r.assembly = d.part)
GROUP BY order_id, part ORDER BY order_id, part;`,
    mistake: ['dedup-paths', 'Removed independent component demand', 'UNION ALL', 'UNION', 'Equal part quantities may come from two branches or duplicate order lines. A set union erases real demand; keep every contribution until the final sum.'],
    hints: ['Start with each physical line, including directly ordered leaves.', 'Multiply the carried quantity by each component factor with UNION ALL.', 'Keep nodes with no outgoing recipe edge and sum by order and leaf.'],
    explanation: 'Each ordered quantity starts its own expansion. At every edge multiply the current units by the recipe factor. UNION ALL preserves even identical contributions. Only terminal nodes are raw purchases; their grouped sum includes both direct and indirect demand.',
    performance: 'Index recipe by assembly. For a stable product graph, cache per-unit leaf quantities by recipe version to avoid walking shared branches for every order.',
    followUps: ['How would you quarantine a cyclic recipe?', 'Which date should determine a recipe version?', 'At what stage should available subassembly stock reduce demand?'],
    rubric: ['Multiplies factors through all levels with sufficient precision', 'Preserves path and order-line multiplicity', 'Reports only terminal parts at order grain'],
    dialects: { snowflake: 'Use a recursive CTE with UNION ALL and a suitable NUMBER precision in the anchor and recursive expression.', mysql: 'Cast initial units to a sufficiently wide DECIMAL in MySQL 8; recursive column types come from the anchor.' },
  }),
]
