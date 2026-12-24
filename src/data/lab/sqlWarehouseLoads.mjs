import { advancedExercise as problem, table } from './sqlExtensionKit.mjs'

export const warehouseLoads = [
  problem({
    id: 'sql-a40', title: 'Replace only certified partitions, including empty ones', domain: 'warehousing', minutes: 25,
    concepts: ['merge-upsert', 'aggregation', 'anti-join', 'dates'],
    context: 'A daily rebuild publishes a completeness manifest independently of its data files. Some certified days legitimately contain no rows; incomplete days must retain their last good state.',
    prompt: 'Replace daily_volume for every day marked complete in manifest with the sum of landed units by day and site. Repeated input lines add; retain zero totals. Delete old sites no longer present, including all rows for a certified empty day. Ignore unlisted or incomplete days entirely. Statements run twice. The check reads day, site, units ordered by day, site ascending.',
    primer: 'A partition overwrite has two parts: remove all target rows in the authoritative scope and insert exactly the reconstructed rows for that scope. Use the manifest for both operations. Deriving scope from staged facts cannot represent an empty partition.',
    tables: [
      table('manifest', 'day date primary key, complete boolean', 'One certification decision per listed day.'),
      table('landed', 'day date, site text, units int', 'Additive, nonnegative input rows; may include unapproved days.'),
      table('daily_volume', 'day date, site text, units bigint', 'Existing target with one row per day and site.'),
    ],
    sample: {
      manifest: [['2026-05-01', true], ['2026-05-02', true], ['2026-05-03', false]],
      landed: [['2026-05-01', 'a', 4], ['2026-05-01', 'a', 4], ['2026-05-01', 'b', 0], ['2026-05-03', 'c', 3], ['2026-05-04', 'a', 10]],
      daily_volume: [['2026-05-01', 'a', 2], ['2026-05-01', 'z', 9], ['2026-05-02', 'x', 5], ['2026-05-03', 'c', 17]],
    },
    hidden: [
      ['Certified empty day beside an untouched day', { manifest: [['2026-06-01', true]], landed: [], daily_volume: [['2026-06-01', 'a', 99], ['2026-06-01', 'b', 1], ['2026-06-02', 'a', 5]] }],
      ['First publication with stray incomplete rows', { manifest: [['2026-07-01', false], ['2026-07-03', true]], landed: [['2026-07-01', 'x', 8], ['2026-07-03', 'y', 7], ['2026-07-03', 'y', 3]], daily_volume: [] }],
    ],
    solution: `DELETE FROM daily_volume d
USING manifest m
WHERE d.day = m.day AND m.complete;

INSERT INTO daily_volume (day, site, units)
SELECT l.day, l.site, SUM(l.units)
FROM landed l JOIN manifest m ON m.day = l.day AND m.complete
GROUP BY l.day, l.site;`,
    check: 'SELECT day, site, units FROM daily_volume ORDER BY day, site;',
    mistake: ['stage-scope', 'Derived deletion scope from nonempty input', 'WHERE d.day = m.day AND m.complete;', 'WHERE d.day = m.day AND m.complete AND EXISTS (SELECT 1 FROM landed l WHERE l.day = d.day);', 'An empty day can still be certified. Its stale target rows have no matching staged facts, so the manifest alone must control deletion.'],
    hints: ['Separate which days are authoritative from the facts for those days.', 'Delete all existing target rows for certified days, not just matching sites.', 'Reinsert the grouped data restricted by the same manifest gate.'],
    explanation: 'First clear the exact approved day set. Then rebuild each site total only from the matching approved inputs. A certified empty partition stays empty. On retry the same scope is cleared and reconstructed, leaving the same table state.',
    performance: 'Partition pruning on day can restrict the write set. In production publish the delete and insert in one transaction against a stable manifest and input snapshot.',
    followUps: ['What happens if the job fails between statements?', 'How would you guard against a stale manifest generation?', 'What would a partition-swap implementation require?'],
    rubric: ['Uses the same certified scope for deletion and insertion', 'Removes stale and empty-day rows without touching other days', 'Produces the same totals on retry'],
    dialects: { snowflake: 'DELETE USING and INSERT SELECT can run in a transaction; avoid DDL between them.', mysql: 'Use DELETE d FROM daily_volume d JOIN manifest m ON ... WHERE m.complete followed by INSERT SELECT in an InnoDB transaction.' },
  }),

  problem({
    id: 'sql-a41', title: 'Apply sparse CDC patches with explicit field clears', domain: 'replication', minutes: 35,
    concepts: ['merge-upsert', 'dedup', 'null-logic'],
    context: 'A profile feed transmits only changed fields. An omitted city means “leave it alone”; a present city with a NULL value means “clear it”. The last event may not contain the latest value of every field.',
    prompt: 'Apply the batch to profiles by user_id. For each field separately, take its value from the greatest seq where its has_* flag is true, including explicit NULL. An omitted field keeps the stored value or defaults to NULL on insert. Ignore users with no supplied fields. Existing rows outside the batch stay intact. Statements run twice. The check reads user_id, city, tier ordered by user_id ascending.',
    primer: 'Presence and value are different signals. First reduce each field’s supplied patches to one row per key. A missing joined key means the field was absent; a present key with a NULL payload is an intentional update. Assemble one full target image before upserting.',
    tables: [table('profiles', 'user_id int primary key, city text, tier text', 'Nullable fields. Stored state predates this batch.'), table('patches', 'user_id int, seq int, has_city boolean, city text, has_tier boolean, tier text', 'Unique seq per user. Payloads are nullable; ignore values behind false flags.')],
    sample: { profiles: [[1, 'north', 'free'], [2, 'east', 'pro'], [3, null, 'team']], patches: [[1, 1, true, 'west', false, null], [1, 2, false, null, true, 'pro'], [2, 3, true, null, false, 'ignore'], [4, 2, false, 'ignore', true, 'free'], [5, 1, false, null, false, null]] },
    hidden: [
      ['Out-of-order replacements and explicit clears of both fields', { profiles: [[8, 'old', 'old']], patches: [[8, 5, false, 'stale', true, null], [8, 3, true, null, false, null], [8, 1, true, 'x', true, 'y']] }],
      ['New key with only an explicit NULL and an omitted later patch', { profiles: [], patches: [[2, 4, true, null, false, null], [3, 1, true, 'c', true, 'p'], [3, 2, false, 'x', false, 'x'], [5, 3, false, null, false, null]] }],
    ],
    solution: `WITH cities AS (
  SELECT DISTINCT ON (user_id) user_id, city
  FROM patches WHERE has_city ORDER BY user_id, seq DESC
), tiers AS (
  SELECT DISTINCT ON (user_id) user_id, tier
  FROM patches WHERE has_tier ORDER BY user_id, seq DESC
), touched AS (
  SELECT user_id FROM cities UNION SELECT user_id FROM tiers
)
INSERT INTO profiles (user_id, city, tier)
SELECT k.user_id, CASE WHEN c.user_id IS NULL THEN p.city ELSE c.city END,
       CASE WHEN t.user_id IS NULL THEN p.tier ELSE t.tier END
FROM touched k LEFT JOIN cities c USING (user_id)
LEFT JOIN tiers t USING (user_id) LEFT JOIN profiles p USING (user_id)
ON CONFLICT (user_id) DO UPDATE SET city = EXCLUDED.city, tier = EXCLUDED.tier;`,
    check: 'SELECT user_id, city, tier FROM profiles ORDER BY user_id;',
    mistake: ['null-as-omitted', 'Ignored an explicit city clear', 'CASE WHEN c.user_id IS NULL THEN p.city ELSE c.city END', 'COALESCE(c.city, p.city)', 'COALESCE cannot tell “omitted” from “supplied NULL”. Check whether the city patch row exists, not whether its value is known.'],
    hints: ['Select the last city patch independently of the last tier patch.', 'Union the touched user IDs so no-op records do not create profiles.', 'Test patch-row presence when reconstructing each field, then upsert one image per key.'],
    explanation: 'Filter on the presence flags before choosing each newest value. The union of field keys defines exactly the touched users. Fall back to the existing value only for absent patch rows. Upserting the reconstructed state is stable on repeated delivery, including clears.',
    performance: 'A wide patch format can require many field selections. For sparse high-dimensional feeds, a long-form field log indexed by key, field and descending sequence may be easier to maintain.',
    followUps: ['What if batches arrive out of sequence?', 'When is a per-field watermark required?', 'How would a row tombstone interact with earlier field patches?'],
    rubric: ['Resolves fields independently by supplied sequence', 'Distinguishes missing fields from explicit NULL', 'Upserts only touched users and is replay-safe'],
    dialects: { snowflake: 'Select each latest field with QUALIFY, then MERGE the reconstructed row into the target.', mysql: 'Use ROW_NUMBER per supplied field, then INSERT ... ON DUPLICATE KEY UPDATE on the user key.' },
  }),

  problem({
    id: 'sql-a42', title: 'Repair unknown fact keys only on an unambiguous match', domain: 'warehousing', minutes: 27,
    concepts: ['dim-lookup', 'scd2', 'data-quality', 'having'],
    context: 'Late dimension data is now available, but a backfill introduced overlapping versions. A repair job must not guess between candidates or rewrite previously resolved facts.',
    prompt: 'Update facts only where customer_sk = -1 and exactly one dimension row matches customer_ref at booked_on. Validity is [valid_from, valid_to), with NULL end open. A NULL reference, no match or several matches leaves -1. Never modify any other field or an already assigned key. Statements run twice. The check reads fact_id, customer_ref, booked_on, customer_sk, cents ordered by fact_id ascending.',
    primer: 'An UPDATE joined directly to multiple dimension rows can select an arbitrary source row. Count version matches per fact first. A HAVING condition can prove uniqueness; only then is an aggregate like MIN a safe way to retrieve the key.',
    tables: [
      table('facts', 'fact_id int primary key, customer_ref text, booked_on date, customer_sk int, cents int', 'One fact per ID. Customer reference may be NULL. Unknown key is -1.'),
      table('versions', 'sk int primary key, customer_ref text, valid_from date, valid_to date', 'Positive surrogate keys. Exclusive end is nullable; intervals may overlap.'),
    ],
    sample: {
      facts: [[1, 'a', '2026-04-30', -1, 70], [2, 'a', '2026-05-01', -1, 90], [3, 'a', '2026-05-06', -1, 90], [4, 'a', '2026-05-01', 88, 20], [5, null, '2026-05-01', -1, 13]],
      versions: [[10, 'a', '2026-01-01', '2026-05-01'], [11, 'a', '2026-05-01', null], [12, 'a', '2026-05-06', '2026-05-08']],
    },
    hidden: [
      ['Two facts share one candidate while another lies in a gap', { facts: [[8, 'x', '2026-05-02', -1, 5], [9, 'x', '2026-05-02', -1, 5], [1, 'x', '2026-05-01', -1, 2]], versions: [[4, 'x', '2026-05-02', null], [5, 'x', '2026-04-01', '2026-05-01']] }],
      ['Overlapping open versions and an unrelated customer', { facts: [[7, 'q', '2026-02-01', -1, 4], [2, 'r', '2026-02-01', -1, 5]], versions: [[3, 'q', '2025-01-01', null], [1, 'q', '2025-02-01', null], [5, 'r', '2026-02-01', null]] }],
    ],
    solution: `WITH safe AS (
  SELECT f.fact_id, MIN(v.sk) AS resolved
  FROM facts f JOIN versions v ON v.customer_ref = f.customer_ref
    AND v.valid_from <= f.booked_on AND (v.valid_to IS NULL OR f.booked_on < v.valid_to)
  WHERE f.customer_sk = -1
  GROUP BY f.fact_id HAVING COUNT(*) = 1
)
UPDATE facts f SET customer_sk = s.resolved
FROM safe s WHERE f.fact_id = s.fact_id;`,
    check: 'SELECT fact_id, customer_ref, booked_on, customer_sk, cents FROM facts ORDER BY fact_id;',
    mistake: ['guess-key', 'Chose the lowest surrogate among overlaps', ' HAVING COUNT(*) = 1', '', 'MIN is a retrieval device only after proving there is one candidate. A smaller key does not resolve competing validity intervals.'],
    hints: ['Start with unknown facts only.', 'Use inclusive starts and exclusive or open ends; group matches by fact ID.', 'Restrict the update source to groups of exactly one match.'],
    explanation: 'Build candidates only for unresolved facts at their booking date. Missing or NULL references have no candidates. Reject every ambiguous group before extracting the sole key. The UPDATE touches only those fact IDs, which are no longer eligible on retry.',
    performance: 'A partial index on unresolved facts can shrink the repair scan. Index dimensions by customer and start date or use a range index; separately audit rejected overlaps.',
    followUps: ['How would you report unmatched versus ambiguous facts?', 'How could you prevent overlapping versions at write time?', 'When should a resolved key be restated?'],
    rubric: ['Restricts writes to unknown facts', 'Proves exactly one half-open version per fact', 'Leaves amounts, other fields and ambiguous rows unchanged'],
    dialects: { snowflake: 'Use UPDATE FROM or MERGE with the uniqueness-screened source; avoid multiple update matches.', mysql: 'Join the grouped candidate relation to the target in UPDATE ... JOIN ... SET on MySQL 8.' },
  }),

  problem({
    id: 'sql-a43', title: 'Apply inventory deltas once with a receipt ledger', domain: 'inventory', minutes: 35,
    concepts: ['merge-upsert', 'dedup', 'aggregation', 'reconciliation'],
    context: 'An inventory consumer receives signed movements at least once. Simply adding every delivered delta again corrupts stock after a restart.',
    prompt: "For each incoming event_id absent from applied, record one copy there and add its delta to that item’s stock. Repeated deliveries of an ID agree; different IDs with identical values must both count. Already applied IDs change nothing. Preserve every item and prior receipt. Statements run twice. The check returns kind, item, event_id, units: 'balance' with NULL ID and on_hand, or 'event' with its ID and delta. Sorted by kind, item, event_id ascending.",
    primer: 'PostgreSQL data-modifying CTEs expose the rows actually changed through RETURNING. With a unique event key, INSERT ... ON CONFLICT DO NOTHING RETURNING yields just newly accepted deltas. Aggregate that stream by item before touching balances.',
    tables: [table('stock', 'item text primary key, on_hand bigint', 'All incoming and recorded items exist here.'), table('applied', 'event_id int primary key, item text, delta int', 'Stored receipts already reflected in stock.'), table('incoming', 'event_id int, item text, delta int', 'Immutable event ID and signed change, including possible exact replays.')],
    sample: { stock: [['a', 20], ['b', 9], ['c', 4]], applied: [[1, 'a', 5]], incoming: [[1, 'a', 5], [2, 'a', -3], [2, 'a', -3], [3, 'a', -3], [4, 'b', 2]] },
    hidden: [
      ['Net-zero movements must still leave receipts', { stock: [['q', 7]], applied: [], incoming: [[10, 'q', 2], [11, 'q', -2], [12, 'q', 0]] }],
      ['Every event already applied', { stock: [['a', 4], ['b', 19]], applied: [[4, 'a', -2], [5, 'b', 9]], incoming: [[4, 'a', -2], [5, 'b', 9], [5, 'b', 9]] }],
    ],
    solution: `WITH fresh AS (
  INSERT INTO applied (event_id, item, delta)
  SELECT DISTINCT event_id, item, delta FROM incoming
  ON CONFLICT (event_id) DO NOTHING
  RETURNING item, delta
), totals AS (
  SELECT item, SUM(delta) AS change FROM fresh GROUP BY item
)
UPDATE stock s SET on_hand = s.on_hand + t.change
FROM totals t WHERE t.item = s.item;`,
    check: `SELECT 'balance' AS kind, item, NULL::int AS event_id, on_hand AS units FROM stock
UNION ALL SELECT 'event', item, event_id, delta FROM applied
ORDER BY kind, item, event_id;`,
    alternatives: [{
      title: 'Update from unseen movements, then record them',
      sql: `WITH unseen AS (
  SELECT DISTINCT i.event_id, i.item, i.delta FROM incoming i
  WHERE NOT EXISTS (SELECT 1 FROM applied a WHERE a.event_id = i.event_id)
), totals AS (
  SELECT item, SUM(delta) AS change FROM unseen GROUP BY item
)
UPDATE stock s SET on_hand = s.on_hand + t.change FROM totals t WHERE t.item = s.item;
INSERT INTO applied (event_id, item, delta)
SELECT DISTINCT event_id, item, delta FROM incoming ON CONFLICT (event_id) DO NOTHING;`,
      note: 'Correct for the isolated lab. In production this version needs atomic execution and serialized consumers; otherwise two consumers can add the same unseen movement.',
    }],
    mistake: ['reapply-deltas', 'Updated stock from the delivery stream', 'FROM fresh GROUP BY item', 'FROM incoming GROUP BY item', 'The unique ledger prevents duplicate receipts but not duplicate arithmetic. Only rows actually inserted into the ledger may change stock.'],
    hints: ['Use event_id, not item and delta, to identify a replay.', 'Capture only successful receipt inserts using RETURNING.', 'Sum the newly accepted deltas by item so UPDATE sees one source row per item.'],
    explanation: 'Claim unique event IDs in the receipt ledger. Conflict handling suppresses old and replayed IDs; RETURNING exposes just newly accepted changes. Aggregate them to item grain and apply one signed change per item. On retry the insertion returns nothing, leaving both tables unchanged.',
    performance: 'The event primary key is the deduplication index. Aggregate before updating hot stock rows and retain receipts for the entire replay horizon. The single statement ties both effects together.',
    followUps: ['What if the same event ID arrives with a conflicting payload?', 'How should missing stock items be handled atomically?', 'What retention guarantee permits receipt compaction?'],
    rubric: ['Records each event exactly once even for a zero net change', 'Updates from the newly accepted set at item grain', 'Keeps balances and receipts consistent on retry'],
    dialects: { snowflake: 'Stage unseen IDs in a transaction, update stock and record receipts with serialized writers; standard table keys do not enforce uniqueness.', mysql: 'Use transactional InnoDB tables, a unique receipt key and a locked or serialized unseen-event stage; no PostgreSQL DML CTE RETURNING.' },
  }),
  problem({
    id: 'sql-a44', title: 'Splice backdated corrections into a price history', domain: 'warehousing', minutes: 38,
    concepts: ['scd2', 'merge-upsert', 'dedup', 'lag-lead'],
    context: 'A backfill can insert prices inside closed historical periods or revise an existing effective date. Closing only the current row would corrupt history.',
    prompt: 'Apply corrections to prices. For each sku and valid_from in the batch, the greatest edit_no wins over all stored values at that start. Preserve all other starts, even consecutive equal prices. Rebuild each affected timeline so valid_to is the next start (exclusive), NULL for the last. Leave other SKUs unchanged. Statements run twice. The check reads sku, valid_from, valid_to, cents ordered by sku, valid_from ascending.',
    primer: 'Treat the set of effective starts as authoritative and interval ends as derived data. Resolve competing edits before the upsert, then recompute end dates over the combined history of each affected SKU. A correction may split a closed interval without changing the current price.',
    tables: [table('prices', 'sku text, valid_from date, valid_to date, cents int', 'Unique (sku, valid_from), enforced by an index. Contiguous half-open periods; current end is NULL.'), table('corrections', 'sku text, valid_from date, edit_no int, cents int', 'Each sku/start/edit number fixes one price; exact replays can occur.')],
    extraSetup: 'CREATE UNIQUE INDEX price_starts ON prices (sku, valid_from);',
    sample: { prices: [['a', '2026-01-01', '2026-05-01', 20], ['a', '2026-05-01', null, 40], ['b', '2026-02-01', null, 15]], corrections: [['a', '2026-02-01', 2, 25], ['a', '2026-02-01', 1, 22], ['a', '2026-03-10', 1, 30], ['a', '2026-05-01', 1, 41], ['c', '2026-04-01', 1, 7]] },
    hidden: [
      ['Earlier first date, equal prices and a new final date', { prices: [['k', '2026-02-01', null, 5]], corrections: [['k', '2026-01-01', 1, 5], ['k', '2026-04-01', 1, 8], ['k', '2026-04-01', 1, 8]] }],
      ['An existing closed start is repriced by the last edit', { prices: [['x', '2026-01-01', '2026-02-01', 10], ['x', '2026-02-01', null, 90]], corrections: [['x', '2026-01-01', 7, 4], ['x', '2026-01-01', 4, 20], ['x', '2026-01-15', 1, 30]] }],
    ],
    solution: `INSERT INTO prices (sku, valid_from, cents)
SELECT DISTINCT ON (sku, valid_from) sku, valid_from, cents
FROM corrections ORDER BY sku, valid_from, edit_no DESC
ON CONFLICT (sku, valid_from) DO UPDATE SET cents = EXCLUDED.cents;

WITH timeline AS (
  SELECT sku, valid_from,
         LEAD(valid_from) OVER (PARTITION BY sku ORDER BY valid_from) AS next_start
  FROM prices WHERE sku IN (SELECT sku FROM corrections)
)
UPDATE prices p SET valid_to = t.next_start
FROM timeline t
WHERE p.sku = t.sku AND p.valid_from = t.valid_from
  AND p.valid_to IS DISTINCT FROM t.next_start;`,
    check: 'SELECT sku, valid_from, valid_to, cents FROM prices ORDER BY sku, valid_from;',
    mistake: ['batch-only-ends', 'Rebuilt bounds only between incoming dates', 'FROM prices WHERE sku IN (SELECT sku FROM corrections)', 'FROM prices WHERE (sku, valid_from) IN (SELECT sku, valid_from FROM corrections)', 'A newly inserted start also shortens its existing predecessor and must end at the next stored start, even if neither neighbor appears in the batch. Include the full affected timelines.'],
    hints: ['Use the unique start key for both inserts and corrections.', 'Resolve one price per start before writing.', 'After writing, compute LEAD over every stored start for touched SKUs, not just incoming dates.'],
    explanation: 'Upsert the latest edit for each effective start. Now every affected timeline contains old and new starts together. LEAD supplies all exclusive ends, including a NULL for the final row. The unique key and deterministic bounds keep a replay from adding versions or shifting dates.',
    performance: 'The unique (sku, valid_from) index supports conflict detection and ordered history reads. Serialize writers for a SKU and execute both statements in one transaction to hide transient bounds.',
    followUps: ['How would you preserve an intentional validity gap?', 'Which historical facts might require rekeying?', 'How would you avoid physical rewrites for an identical replay?'],
    rubric: ['Resolves competing edits by effective start', 'Recomputes both sides of historical splits', 'Retains every other start and a single open end on replay'],
    dialects: { snowflake: 'Use QUALIFY plus MERGE on the two-column start key, then UPDATE FROM a LEAD timeline.', mysql: 'Use ROW_NUMBER with INSERT ... ON DUPLICATE KEY UPDATE, then join a materialized window result to update bounds.' },
  }),

  problem({
    id: 'sql-a45', title: 'Prune run logs while preserving recovery anchors', domain: 'orchestration', minutes: 25,
    concepts: ['ranking', 'anti-join', 'null-logic', 'data-quality'],
    context: 'A cleanup job should free old log space without erasing the last usable restore point for an inactive pipeline. Pinned runs are retained independently of success.',
    prompt: "Delete unpinned runs finished strictly before 2026-06-01 00:00 UTC, except the latest finished OK run per pipeline across the entire table (greatest finished_at, then greatest run_id). Pinned successes also compete for latest. Keep NULL finished_at, the cutoff instant itself, and all newer runs. If no finished success exists, protect no extra run. Statements run twice. The check reads run_id, pipeline, status, finished_at, pinned ordered by run_id ascending.",
    primer: 'A retention predicate and a restore-anchor predicate have different scopes. Select the protected IDs from all finished successes before filtering deletion candidates. A deterministic top-one rule keeps the protected set stable under replay.',
    tables: [table('run_log', 'run_id int primary key, pipeline text, status text, finished_at timestamp, pinned boolean', 'UTC completion time may be NULL, including on incomplete status records.')],
    sample: { run_log: [[1, 'a', 'OK', '2026-01-01', false], [2, 'a', 'OK', '2026-02-01', false], [3, 'a', 'FAIL', '2026-04-01', false], [4, 'b', 'OK', '2026-02-01', false], [5, 'b', 'OK', '2026-06-01', false], [6, 'c', 'FAIL', '2025-12-01', true], [7, 'c', 'RUN', null, false]] },
    hidden: [
      ['Tied completions, a pinned winner and a missing completion', { run_log: [[1, 'x', 'OK', '2026-03-01', false], [3, 'x', 'OK', '2026-03-01', false], [4, 'x', 'OK', null, false], [5, 'y', 'OK', '2026-04-01', false], [6, 'y', 'OK', '2026-05-01', true]] }],
      ['No successful recovery point and a cutoff failure', { run_log: [[2, 'x', 'FAIL', '2026-05-31 23:59:59', false], [3, 'x', 'FAIL', '2026-06-01', false], [4, 'y', 'FAIL', '2025-01-01', false]] }],
    ],
    solution: `WITH anchors AS (
  SELECT DISTINCT ON (pipeline) run_id
  FROM run_log WHERE status = 'OK' AND finished_at IS NOT NULL
  ORDER BY pipeline, finished_at DESC, run_id DESC
)
DELETE FROM run_log r
WHERE NOT r.pinned AND r.finished_at < TIMESTAMP '2026-06-01'
  AND NOT EXISTS (SELECT 1 FROM anchors a WHERE a.run_id = r.run_id);`,
    check: 'SELECT run_id, pipeline, status, finished_at, pinned FROM run_log ORDER BY run_id;',
    alternatives: [{
      title: 'Look for a strictly better completed success',
      sql: `DELETE FROM run_log r
WHERE NOT r.pinned AND r.finished_at < TIMESTAMP '2026-06-01'
  AND (r.status <> 'OK' OR EXISTS (
    SELECT 1 FROM run_log n
    WHERE n.pipeline = r.pipeline AND n.status = 'OK' AND n.finished_at IS NOT NULL
      AND (n.finished_at, n.run_id) > (r.finished_at, r.run_id)
  ));`,
      note: 'An old success is removable exactly when another completed success outranks it. Non-successful old runs do not require this witness.',
    }],
    mistake: ['old-only-anchor', 'Protected a second, stale recovery point', "status = 'OK' AND finished_at IS NOT NULL", "status = 'OK' AND finished_at < TIMESTAMP '2026-06-01'", 'Choosing the latest old success ignores a newer restore point. Compute anchors from all finished successes, then apply age only to deletion candidates.'],
    hints: ['Choose a single finished success per pipeline before considering age.', 'Use run_id to break completion ties and do not let NULL sort as newest.', 'Delete only unpinned expired rows outside that protected ID set.'],
    explanation: 'Rank all completed successes, including recent and pinned ones. Their winners survive independently of the cutoff. Restrict deletion to strictly old unpinned rows not in that set. Because every winning anchor remains, another run cannot expose a different anchor for deletion.',
    performance: 'A partial index on (pipeline, finished_at DESC, run_id DESC) for completed successes can help. Large purges may require bounded transactions and monitoring of dead tuples.',
    followUps: ['How would you retain two restore points per pipeline?', 'What happens if an anchor is revoked after the purge?', 'Could a date partition be dropped without screening its contents?'],
    rubric: ['Computes global per-pipeline restore anchors deterministically', 'Protects pinned, unfinished and boundary rows', 'Leaves a stable survivor set on retry'],
    dialects: { snowflake: 'Use QUALIFY ROW_NUMBER() = 1 for anchors, then delete expired rows outside that set.', mysql: 'Materialize anchors in a derived table using ROW_NUMBER, then use a DELETE with a left anti-join.' },
  }),

  problem({
    id: 'sql-a46', title: 'Maintain an accumulating fulfillment snapshot', domain: 'warehousing', minutes: 28,
    concepts: ['merge-upsert', 'conditional-agg', 'null-logic'],
    context: 'Operational milestones arrive out of order. The fulfillment fact stores the earliest observed time of each milestone, not just the latest state of an order.',
    prompt: 'For each order, maintain the earliest known timestamp separately for OPEN, PACK and SHIP across stored milestones and scans. Ignore other actions, NULL times and exact replays. Insert an order only if it has a usable scan; missing milestones stay NULL. No prerequisite stage is required. Keep other orders. Statements run twice. The check reads order_id, opened_at, packed_at, shipped_at ordered by order_id ascending.',
    primer: 'An accumulating snapshot has several independent measures on one order row. Pivot a batch to the minimum usable timestamp per stage, then combine each with its stored counterpart. PostgreSQL LEAST chooses the earlier known value and returns NULL only when both are NULL.',
    tables: [table('milestones', 'order_id int primary key, opened_at timestamp, packed_at timestamp, shipped_at timestamp', 'Every UTC milestone is nullable.'), table('scans', 'order_id int, action text, scan_at timestamp', 'UTC scan times may be NULL; extra actions and replays are expected.')],
    sample: { milestones: [[1, '2026-04-02', '2026-04-04', null], [2, null, '2026-04-06', null]], scans: [[1, 'OPEN', '2026-04-03'], [1, 'PACK', '2026-04-03'], [1, 'SHIP', '2026-04-05'], [1, 'SHIP', '2026-04-07'], [3, 'SHIP', '2026-04-04'], [4, 'CANCEL', '2026-04-03'], [5, 'OPEN', null]] },
    hidden: [
      ['Earlier open and pack arrive after the shipment', { milestones: [[8, null, '2026-05-07', '2026-05-08']], scans: [[8, 'OPEN', '2026-05-01'], [8, 'PACK', '2026-05-05'], [8, 'PACK', '2026-05-05'], [8, 'SHIP', null]] }],
      ['Replayed scans for a new order and unusable actions', { milestones: [], scans: [[6, 'PACK', '2026-02-05'], [6, 'PACK', '2026-02-04'], [6, 'PACK', '2026-02-04'], [7, 'SHIP', null], [1, 'PING', '2026-02-01']] }],
    ],
    solution: `MERGE INTO milestones m
USING (
  SELECT order_id,
         MIN(scan_at) FILTER (WHERE action = 'OPEN') AS opened_at,
         MIN(scan_at) FILTER (WHERE action = 'PACK') AS packed_at,
         MIN(scan_at) FILTER (WHERE action = 'SHIP') AS shipped_at
  FROM scans
  WHERE scan_at IS NOT NULL AND action IN ('OPEN', 'PACK', 'SHIP')
  GROUP BY order_id
) s ON s.order_id = m.order_id
WHEN MATCHED THEN UPDATE SET
  opened_at = LEAST(m.opened_at, s.opened_at),
  packed_at = LEAST(m.packed_at, s.packed_at),
  shipped_at = LEAST(m.shipped_at, s.shipped_at)
WHEN NOT MATCHED THEN INSERT (order_id, opened_at, packed_at, shipped_at)
  VALUES (s.order_id, s.opened_at, s.packed_at, s.shipped_at);`,
    check: 'SELECT order_id, opened_at, packed_at, shipped_at FROM milestones ORDER BY order_id;',
    mistake: ['fill-only', 'Filled blanks but ignored earlier corrections', 'LEAST(m.packed_at, s.packed_at)', 'COALESCE(m.packed_at, s.packed_at)', 'A populated milestone is not final. A newly observed earlier event must replace it; first non-NULL is not necessarily earliest.'],
    hints: ['Filter unusable actions and times before creating source groups.', 'Pivot each valid action into a separate conditional minimum.', 'On a match take the earlier known timestamp independently for each field.'],
    explanation: 'Filter to valid evidence, then pivot to a single source row per order. MERGE inserts partial snapshots and updates existing snapshots field by field. Minimum is associative and idempotent, so event order, replays and missing fields cannot push a known first time later.',
    performance: 'Batch aggregation reduces target writes. For high replay rates add a changed-value predicate to matched updates to avoid physically rewriting identical rows.',
    followUps: ['How would you retract a bogus early scan?', 'Should impossible milestone order be blocked or reported?', 'How does this differ from a periodic snapshot?'],
    rubric: ['Produces one usable source row per order', 'Merges minima independently with correct NULL semantics', 'Keeps partial snapshots and remains stable on replay'],
    dialects: { snowflake: 'Use MIN(IFF(...)) and LEAST_IGNORE_NULLS for each matched timestamp in MERGE.', mysql: 'LEAST propagates NULL. Use explicit NULL branches before LEAST in an INSERT ... ON DUPLICATE KEY UPDATE.' },
  }),
  problem({
    id: 'sql-a47', title: 'Seed inferred dimension members for early facts', domain: 'warehousing', minutes: 27,
    concepts: ['dim-lookup', 'anti-join', 'ranking', 'dedup'],
    context: 'Facts can arrive before the supplier master. The loader needs a stable placeholder for each new business code without overwriting real members or the unknown-member row.',
    prompt: 'Trim outer spaces and uppercase each incoming supplier_code. Ignore NULL and empty results. For each distinct normalized code not already in suppliers, insert one row with supplier_name NULL and inferred true. Assign consecutive supplier_sk values in normalized code ascending order, starting one above the greater of 0 and the existing maximum (empty starts at 1). Never alter existing keys or attributes. Statements run twice. The check reads supplier_sk, supplier_code, supplier_name, inferred ordered by supplier_sk ascending.',
    primer: 'An inferred member has a known natural key but incomplete attributes. Normalize and deduplicate natural keys before assigning surrogates; otherwise duplicate facts consume independent IDs. Remove existing keys with NOT EXISTS, which tolerates an unknown-member NULL code.',
    tables: [table('suppliers', 'supplier_sk int primary key, supplier_code text, supplier_name text, inferred boolean', 'Existing non-NULL codes are unique normalized ASCII. Unknown member may have NULL code. Names are nullable. This exercise has one writer.'), table('incoming_facts', 'fact_id int primary key, supplier_code text', 'Raw nullable ASCII supplier codes. Several facts can name the same supplier.')],
    sample: { suppliers: [[-1, null, 'Unknown', false], [4, 'A', 'Alpha', false], [9, 'X', null, true]], incoming_facts: [[1, ' b '], [2, 'B'], [3, ' a'], [4, ' c '], [5, null], [6, '  '], [7, 'x']] },
    hidden: [
      ['Only the unknown member and repeated new codes', { suppliers: [[-1, null, 'Unknown', false]], incoming_facts: [[8, 'z'], [9, 'Z '], [3, 'AA'], [1, ' aa ']] }],
      ['Empty dimension and blank-only references', { suppliers: [], incoming_facts: [[7, ''], [2, null], [5, '  '], [4, 'm'], [6, 'abc']] }],
    ],
    solution: `WITH candidates AS (
  SELECT DISTINCT UPPER(TRIM(supplier_code)) AS code FROM incoming_facts
), missing AS (
  SELECT c.code FROM candidates c
  WHERE c.code <> '' AND NOT EXISTS (
    SELECT 1 FROM suppliers s WHERE s.supplier_code = c.code
  )
), base AS (
  SELECT GREATEST(0, COALESCE(MAX(supplier_sk), 0)) AS last_key FROM suppliers
)
INSERT INTO suppliers (supplier_sk, supplier_code, supplier_name, inferred)
SELECT b.last_key + ROW_NUMBER() OVER (ORDER BY m.code), m.code, NULL, true
FROM missing m CROSS JOIN base b;`,
    check: 'SELECT supplier_sk, supplier_code, supplier_name, inferred FROM suppliers ORDER BY supplier_sk;',
    mistake: ['one-per-fact', 'Assigned separate keys to the same normalized supplier', 'SELECT DISTINCT UPPER(TRIM(supplier_code))', 'SELECT UPPER(TRIM(supplier_code))', 'The anti-join sees the target before this insert, not other new rows in the statement. Deduplicate normalized codes before numbering or one supplier can receive several surrogates.'],
    hints: ['Normalize before deduplicating and remove blanks.', 'Use a NULL-safe anti-join to keep only unseen codes.', 'Add a deterministic row number to the nonnegative existing key maximum.'],
    explanation: 'Normalize the raw feed and collapse repeated codes. Exclude blank and already-known members, including earlier placeholders. Compute a single key base and number only the missing codes in stable order. A second run finds no remaining unseen code.',
    performance: 'MAX plus row numbering is deterministic only under the stated single-writer contract. In concurrent production loads use a sequence or identity and enforce uniqueness on the normalized natural key.',
    followUps: ['How would you hydrate a placeholder without changing its surrogate?', 'Why can two concurrent MAX-based allocators collide?', 'How should two source systems sharing a code be distinguished?'],
    rubric: ['Normalizes and deduplicates before key assignment', 'Preserves true and inferred members and skips missing codes', 'Allocates stable consecutive positive keys on replay'],
    dialects: { snowflake: 'Use a sequence for concurrent key allocation; QUALIFY or DISTINCT can reduce the source before insertion.', mysql: 'Use INSERT INTO ... WITH ... SELECT on MySQL 8 and choose a collation consistent with normalized key ordering.' },
  }),

  problem({
    id: 'sql-a48', title: 'Refresh both sides of a moved aggregate key', domain: 'warehousing', minutes: 35,
    concepts: ['merge-upsert', 'set-ops', 'aggregation', 'grain-fanout'],
    context: 'An edit can move an order to a different reporting day or region. Rebuilding only its current group leaves revenue behind in the old group, especially after deletion.',
    prompt: "For changed order IDs in before_keys, rebuild the union of their prior and current (day, region) keys in daily_sales. Use all current PAID orders at each such key, not just changed orders. Store count and sum of cents, keeping nonempty zero totals. Remove a key with no PAID orders. A NULL old key means insertion; an absent current order means deletion. Leave all other aggregates untouched. Statements run twice. The check reads day, region, orders, cents ordered by day, region ascending.",
    primer: 'A mutable grouping key creates two invalidations: the old cell and the new cell. Deduplicate the key set, then recompute each cell from the complete live source. Keep zero-member cells long enough to tell MERGE which targets must be deleted.',
    tables: [
      table('before_keys', 'order_id int primary key, old_day date, old_region text', 'Exactly the changed order IDs. Both old fields are NULL for an insert, otherwise both are known.'),
      table('live_orders', 'order_id int primary key, day date, region text, status text, cents int', 'Current order snapshot. Status may include cancellations; cents are signed.'),
      table('daily_sales', 'day date, region text, orders bigint, cents bigint', 'Existing aggregates, unique per day and region. May include archived cells outside this refresh.'),
    ],
    sample: {
      before_keys: [[1, '2026-06-01', 'a'], [2, '2026-06-02', 'b'], [4, null, null]],
      live_orders: [[1, '2026-06-02', 'a', 'PAID', 80], [3, '2026-06-01', 'a', 'PAID', 30], [4, '2026-06-02', 'a', 'PAID', 20]],
      daily_sales: [['2026-06-01', 'a', 2, 110], ['2026-06-02', 'b', 1, 90], ['2026-05-01', 'z', 2, 25]],
    },
    hidden: [
      ['Cancellation empties one key while a second nets to zero', { before_keys: [[1, '2026-01-01', 'x'], [2, '2026-01-02', 'y']], live_orders: [[1, '2026-01-01', 'x', 'VOID', 4], [2, '2026-01-02', 'y', 'PAID', 10], [3, '2026-01-02', 'y', 'PAID', -10]], daily_sales: [['2026-01-01', 'x', 1, 4], ['2026-01-02', 'y', 2, 9]] }],
      ['Two moves share an old key and one order is deleted', { before_keys: [[7, '2026-02-01', 'p'], [8, '2026-02-01', 'p'], [9, '2026-02-01', 'p']], live_orders: [[7, '2026-02-01', 'q', 'PAID', 2], [8, '2026-02-01', 'q', 'PAID', 3]], daily_sales: [['2026-02-01', 'p', 3, 10], ['2026-01-01', 'm', 1, 19]] }],
    ],
    solution: `WITH dirty AS (
  SELECT old_day AS day, old_region AS region FROM before_keys WHERE old_day IS NOT NULL
  UNION
  SELECT o.day, o.region FROM live_orders o JOIN before_keys b USING (order_id)
), rebuilt AS (
  SELECT d.day, d.region, COUNT(o.order_id) AS orders, SUM(o.cents) AS cents
  FROM dirty d LEFT JOIN live_orders o
    ON o.day = d.day AND o.region = d.region AND o.status = 'PAID'
  GROUP BY d.day, d.region
)
MERGE INTO daily_sales t USING rebuilt s ON t.day = s.day AND t.region = s.region
WHEN MATCHED AND s.orders = 0 THEN DELETE
WHEN MATCHED THEN UPDATE SET orders = s.orders, cents = s.cents
WHEN NOT MATCHED AND s.orders > 0 THEN INSERT (day, region, orders, cents)
  VALUES (s.day, s.region, s.orders, s.cents);`,
    check: 'SELECT day, region, orders, cents FROM daily_sales ORDER BY day, region;',
    mistake: ['new-keys-only', 'Refreshed only current grouping keys', 'SELECT old_day AS day, old_region AS region FROM before_keys WHERE old_day IS NOT NULL\n  UNION\n  SELECT o.day, o.region', 'SELECT DISTINCT o.day, o.region', 'After a move or deletion, the old cell may no longer appear among changed live orders. Include the before-image keys to correct stale counts or delete empty cells.'],
    hints: ['Union previous keys with current keys for the changed IDs.', 'Join the resulting distinct keys to all paid orders and count actual order IDs.', 'Delete zero-count matches, update other matches and insert only positive-count misses.'],
    explanation: 'The union supplies one refresh request for each old or new cell. Left joining all current paid orders preserves empty cells and includes unchanged contributors. MERGE uses the count, not the amount, to decide deletion. Recomputing absolute totals makes retries stable.',
    performance: 'A composite index on (day, region) for paid orders supports selective cell rebuilds. If changes touch most cells, compare a full partition rebuild to repeated small lookups.',
    followUps: ['What if the CDC feed has no before-image?', 'Which snapshot boundary must the changed IDs and live orders share?', 'How would you validate an incremental rebuild against a full one?'],
    rubric: ['Invalidates both sides of moves and deletion-only keys', 'Rebuilds from all live paid contributors without multiplying them', 'Removes empty but not zero-valued cells and preserves untouched history'],
    dialects: { snowflake: 'Place the dirty-key CTEs in the MERGE USING subquery and put the conditional DELETE before the general UPDATE.', mysql: 'Materialize affected totals once, delete zero-count cells and upsert positive cells in a single transaction.' },
  }),

  problem({
    id: 'sql-a49', title: 'Resume a partially claimed dispatch batch', domain: 'orchestration', minutes: 30,
    concepts: ['merge-upsert', 'ranking', 'conditional-agg', 'null-logic'],
    context: 'A dispatcher restarted after claiming part of a batch. Applying the original limit again would overfill it on each retry, including when completed tasks no longer look pending.',
    prompt: "For each dispatch row fill only the remaining capacity of its (queue, batch_id). Every task already assigned to that pair counts, even DONE. Never unassign a task if over capacity. Claim only unassigned PENDING tasks in the same queue with known ready_at <= cutoff_at. Prefer priority descending, then ready_at and task_id ascending. Set state to 'CLAIMED' and batch_id to the dispatch ID; change nothing else. Statements run twice. The check reads task_id, queue, state, priority, ready_at, batch_id ordered by task_id ascending.",
    primer: 'A restartable top-N update must remember work already assigned to this logical batch. Measure occupancy first, rank only eligible unassigned tasks, and cap each queue by its remaining slots. Recomputing the head of a queue without subtracting occupancy drains a second page.',
    tables: [table('dispatch', 'queue text primary key, batch_id int, capacity int, cutoff_at timestamp', 'One current dispatch per queue; nonnegative capacity and UTC cutoff. Batch IDs may repeat across queues.'), table('tasks', 'task_id int primary key, queue text, state text, priority int, ready_at timestamp, batch_id int', 'Nullable UTC ready_at and batch_id. NULL batch_id means unassigned. Single dispatcher in this exercise.')],
    sample: {
      dispatch: [['a', 9, 3, '2026-03-01 10:00'], ['b', 9, 1, '2026-03-01 10:00']],
      tasks: [[1, 'a', 'DONE', 1, '2026-03-01 08:00', 9], [2, 'a', 'PENDING', 5, '2026-03-01 10:00', null], [3, 'a', 'PENDING', 5, '2026-03-01 10:00', null], [4, 'a', 'PENDING', 8, '2026-03-01 09:30', null], [5, 'a', 'PENDING', 10, '2026-03-01 10:01', null], [6, 'b', 'PENDING', 4, '2026-03-01 09:00', null], [7, 'b', 'PENDING', 8, null, null]],
    },
    hidden: [
      ['Fresh one-slot batch with a second eligible page on retry', { dispatch: [['x', 3, 1, '2026-01-01']], tasks: [[9, 'x', 'PENDING', 1, '2025-12-01', null], [8, 'x', 'PENDING', 1, '2025-12-01', null], [1, 'x', 'PENDING', 1, '2025-12-02', null], [4, 'z', 'PENDING', 9, '2025-12-01', null]] }],
      ['Overfilled queue and unrelated earlier batches', { dispatch: [['m', 2, 1, '2026-05-02'], ['n', 2, 2, '2026-05-02']], tasks: [[1, 'm', 'DONE', 1, null, 2], [2, 'm', 'CLAIMED', 4, '2026-05-01', 2], [3, 'm', 'PENDING', 9, '2026-05-01', null], [4, 'n', 'CLAIMED', 1, '2026-05-01', 1], [5, 'n', 'PENDING', 3, '2026-05-01', null], [6, 'n', 'PAUSED', 9, '2026-05-01', null]] }],
    ],
    solution: `WITH slots AS (
  SELECT d.queue, d.batch_id, d.cutoff_at, d.capacity - COUNT(t.task_id) AS remaining
  FROM dispatch d LEFT JOIN tasks t ON t.queue = d.queue AND t.batch_id = d.batch_id
  GROUP BY d.queue, d.batch_id, d.cutoff_at, d.capacity
), candidates AS (
  SELECT t.task_id, s.batch_id, s.remaining,
         ROW_NUMBER() OVER (PARTITION BY t.queue ORDER BY t.priority DESC, t.ready_at, t.task_id) AS pos
  FROM tasks t JOIN slots s ON s.queue = t.queue
  WHERE t.batch_id IS NULL AND t.state = 'PENDING' AND t.ready_at <= s.cutoff_at
)
UPDATE tasks t SET state = 'CLAIMED', batch_id = c.batch_id
FROM candidates c WHERE c.task_id = t.task_id AND c.pos <= c.remaining;`,
    check: 'SELECT task_id, queue, state, priority, ready_at, batch_id FROM tasks ORDER BY task_id;',
    mistake: ['full-capacity-again', 'Reused the full capacity on every attempt', 'd.capacity - COUNT(t.task_id) AS remaining', 'd.capacity AS remaining', 'Filtering out assigned tasks prevents double-claiming a task but does not prevent claiming a second page. Subtract all existing assignments for this queue and batch first.'],
    hints: ['Count all assignments by queue and batch, not by task state.', 'Rank only unassigned ready tasks after excluding other queues and future times.', 'Update positions through the remaining capacity; nonpositive capacity naturally admits none.'],
    explanation: 'Measure occupancy using the complete queue-batch key. Eligible tasks receive deterministic positions within their queue. Update only the available prefix. The next attempt sees the newly assigned tasks in occupancy, so the same dispatch cannot consume an extra page.',
    performance: 'Use an index on (queue, batch_id) for occupancy and a partial ordered index on pending unassigned tasks. With concurrent dispatchers, serialize each batch’s capacity decision; ranking alone does not lock slots.',
    followUps: ['How would two dispatchers coordinate on the same queue?', 'What if a claimed task fails and must be retried?', 'How should a batch behave when its capacity is lowered?'],
    rubric: ['Counts prior work for the correct queue and batch regardless of state', 'Claims only the deterministic eligible prefix', 'Never overfills on retry or rewrites old assignments'],
    dialects: { snowflake: 'Use UPDATE FROM with the ranked source and coordinate dispatch externally for single-writer capacity decisions.', mysql: 'Use UPDATE JOIN against a materialized ranked candidate set on MySQL 8; consider locking the dispatch row in a transaction.' },
  }),
]
