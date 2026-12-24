import { intermediateExercise as problem, table } from './sqlExtensionKit.mjs'

export const pipelinePatterns = [
  problem({
    id: 'sql-i16', title: 'Resume a bounded export without skipping ties', domain: 'ingestion', minutes: 15,
    concepts: ['select-filter', 'dates', 'optimization'],
    context: 'An exporter checkpoints the last delivered row. Its snapshot has a fixed upper timestamp, but multiple changes share the checkpoint second.',
    prompt: 'Return at most the next three change_id, changed_at pairs for the stream in cursor_state. Skip NULL changed_at and pairs (changed_at, change_id) at or before (last_at, last_id). Include times through ceiling_at. Sort by changed_at, change_id ascending; do not collapse equal timestamps.',
    primer: 'A row comparison in PostgreSQL is lexicographic: (a, b) > (x, y) means a > x or (a = x and b > y). A unique final key makes an ordered page resumable. Bound the snapshot before taking the page.',
    tables: [
      table('cursor_state', 'stream text, last_at timestamp, last_id int, ceiling_at timestamp', 'Exactly one cursor; times are UTC.'),
      table('changes', 'stream text, change_id int primary key, changed_at timestamp', 'Immutable changes; changed_at is nullable UTC.'),
    ],
    sample: {
      cursor_state: [['orders', '2026-05-04 10:00', 10, '2026-05-04 11:00']],
      changes: [['orders', 3, '2026-05-04 10:05'], ['orders', 10, '2026-05-04 10:00'], ['other', 12, '2026-05-04 10:00'], ['orders', 13, '2026-05-04 10:00'], ['orders', 11, '2026-05-04 10:00'], ['orders', 6, '2026-05-04 10:20'], ['orders', 2, null]],
    },
    hidden: [
      ['Upper edge included; older rows with larger IDs', { cursor_state: [['a', '2026-06-01', 7, '2026-06-02']], changes: [['a', 8, '2026-05-31'], ['a', 2, '2026-06-02'], ['a', 9, '2026-06-02 00:00:01'], ['a', 7, '2026-06-01']] }],
      ['An entire page inside the checkpoint second', { cursor_state: [['b', '2026-07-01', 4, '2026-07-01']], changes: [['b', 9, '2026-07-01'], ['b', 1, '2026-07-01'], ['b', 7, '2026-07-01'], ['b', 6, '2026-07-01'], ['b', 5, '2026-07-01']] }],
    ],
    solution: `SELECT c.change_id, c.changed_at
FROM changes c JOIN cursor_state s ON c.stream = s.stream
WHERE (c.changed_at, c.change_id) > (s.last_at, s.last_id)
  AND c.changed_at <= s.ceiling_at
ORDER BY c.changed_at, c.change_id
LIMIT 3;`,
    mistake: ['timestamp-only', 'Resumed by timestamp alone', '(c.changed_at, c.change_id) > (s.last_at, s.last_id)', 'c.changed_at > s.last_at', 'Rows sharing the checkpoint time but having larger IDs have not been delivered. Use the same ordered pair for seeking as for sorting.'],
    hints: ['Identify the two fields that locate one row in sort order.', 'Only compare IDs if the times tie.', 'Use a strict lower cursor, inclusive ceiling and final LIMIT.'],
    explanation: 'Restrict the stream, seek strictly past its last pair and freeze the upper time. SQL comparisons discard missing times. Sorting on the same pair before LIMIT ensures that the last returned cursor can resume the next page.',
    performance: 'A (stream, changed_at, change_id) index aligns the equality predicate, range and order. OFFSET would revisit earlier pages as the export grows.',
    followUps: ['When is it safe to persist the cursor?', 'What if a row arrives late below the cursor?', 'How would you express the seek without tuple comparison?'],
    rubric: ['Uses a strict composite resume key and inclusive ceiling', 'Paginates only the ordered selected stream'],
    dialects: { snowflake: 'Expand the tuple comparison into time greater OR equal time with greater ID.', mysql: 'Row comparisons work; compare EXPLAIN for the expanded predicate on the composite index.' },
  }),

  problem({
    id: 'sql-i17', title: 'Roll UTC telemetry into local service days', domain: 'observability', minutes: 18,
    concepts: ['dates', 'aggregation', 'null-logic'],
    context: 'Regional operators use local calendar days, not fixed UTC offsets. A monitor may report twice during the repeated hour when daylight saving ends.',
    prompt: 'Return site, local_day (date), signals (row count), devices (distinct known device IDs) for each site and local date represented by a signal with a known instant. Keep repeated signals; a NULL device still contributes to signals. Order by site, local_day ascending.',
    primer: 'A timestamptz represents an instant. Applying AT TIME ZONE with a named region produces that region’s local wall time. Cast to date only after conversion so midnight and daylight-saving transitions use the site clock.',
    tables: [table('signals', 'site text, zone_name text, seen_at timestamptz, device_id int', 'One IANA zone per site; seen_at and device_id may be NULL.')],
    sample: { signals: [
      ['ny', 'America/New_York', '2026-11-01 03:59+00', 7], ['ny', 'America/New_York', '2026-11-01 05:30+00', 7],
      ['ny', 'America/New_York', '2026-11-01 06:30+00', 7], ['ny', 'America/New_York', '2026-11-02 04:30+00', null],
      ['in', 'Asia/Kolkata', '2026-11-01 18:30+00', 1], ['in', 'Asia/Kolkata', null, 2],
    ] },
    hidden: [
      ['Seasonal offset changes the date at the same UTC hour', { signals: [['x', 'America/New_York', '2026-01-10 04:15+00', 1], ['x', 'America/New_York', '2026-07-10 04:15+00', 2]] }],
      ['Local year boundary and repeated signals without device IDs', { signals: [['a', 'Asia/Kolkata', '2025-12-31 18:29+00', 4], ['a', 'Asia/Kolkata', '2025-12-31 18:30+00', null], ['a', 'Asia/Kolkata', '2025-12-31 18:30+00', null], ['b', 'UTC', null, 1]] }],
    ],
    solution: `SELECT site, (seen_at AT TIME ZONE zone_name)::date AS local_day,
       COUNT(*) AS signals, COUNT(DISTINCT device_id) AS devices
FROM signals
WHERE seen_at IS NOT NULL
GROUP BY site, local_day
ORDER BY site, local_day;`,
    mistake: ['utc-day', 'Grouped by the session date', '(seen_at AT TIME ZONE zone_name)::date', 'seen_at::date', 'The session is UTC, so a direct cast can assign late-night local signals to tomorrow. Convert each instant to the site zone before extracting its date.'],
    hints: ['Discard records with no instant.', 'Use the zone name from the row, not a fixed hour adjustment.', 'Compare COUNT(*) with COUNT(DISTINCT device_id) in each local bucket.'],
    explanation: 'Translate the instant, then derive a calendar date. Two different instants may share a local clock reading, but they remain two signals. Count distinct known devices separately at the resulting site-day grain.',
    performance: 'A zone conversion per signal can be expensive. For a bounded report, prune by a safe UTC envelope before converting, then apply the exact local-day filter.',
    followUps: ['How long can a local day be across a clock change?', 'How would you disambiguate a local hourly report?', 'What happens if a site changes its reporting zone?'],
    rubric: ['Converts using the named zone before truncation', 'Counts signal rows and known devices at different grains'],
    dialects: { snowflake: 'Use CONVERT_TIMEZONE(zone_name, instant) on a timestamp with an explicit zone, then extract the date.', mysql: 'With UTC input use DATE(CONVERT_TZ(seen_at, \'+00:00\', zone_name)); named zones require populated time-zone tables.' },
  }),

  problem({
    id: 'sql-i18', title: 'Reconstruct a catalog at a log cut', domain: 'replication', minutes: 17,
    concepts: ['dedup', 'ranking', 'select-filter'],
    context: 'A downstream snapshot must match a source log position. Tombstones remove a key, but the key can be inserted again later.',
    prompt: "For each sku, consider only log positions through 50 inclusive. Choose its greatest (log_pos, ordinal) in lexicographic order. If that row is a DELETE omit the sku; otherwise return sku, label, log_pos, ordered by sku ascending. Preserve a NULL label on a PUT. Exact log replays count once.",
    primer: 'A tombstone is a state, not missing input. Limit the history to the requested cut, rank all operations including tombstones inside each key, and only then decide which winning states are live.',
    tables: [table('catalog_log', 'sku text, log_pos int, ordinal int, op text, label text', 'PUT or DELETE. Each sku/position/ordinal fixes one operation and nullable label, even on replay.')],
    sample: { catalog_log: [['a', 30, 1, 'PUT', 'red'], ['a', 45, 1, 'DELETE', null], ['b', 50, 2, 'PUT', 'blue'], ['b', 50, 1, 'DELETE', null], ['c', 10, 1, 'PUT', null], ['c', 51, 1, 'DELETE', null], ['d', 52, 1, 'PUT', 'late']] },
    hidden: [
      ['A delete wins within a single commit', { catalog_log: [['p', 50, 2, 'DELETE', null], ['p', 50, 1, 'PUT', 'live'], ['q', 3, 1, 'DELETE', null]] }],
      ['Recreated key with identical replays and a later correction', { catalog_log: [['z', 8, 9, 'DELETE', null], ['z', 9, 1, 'PUT', 'back'], ['z', 9, 1, 'PUT', 'back'], ['z', 60, 2, 'PUT', 'future']] }],
    ],
    solution: `WITH versions AS (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY sku ORDER BY log_pos DESC, ordinal DESC
  ) AS rn
  FROM catalog_log WHERE log_pos <= 50
)
SELECT sku, label, log_pos
FROM versions
WHERE rn = 1 AND op = 'PUT'
ORDER BY sku;`,
    alternatives: [{
      title: 'Keep the first ordered state per SKU',
      sql: `SELECT sku, label, log_pos
FROM (
  SELECT DISTINCT ON (sku) * FROM catalog_log
  WHERE log_pos <= 50 ORDER BY sku, log_pos DESC, ordinal DESC
) current_at_cut
WHERE op = 'PUT' ORDER BY sku;`,
      note: 'DISTINCT ON is PostgreSQL-specific. The operation predicate still belongs outside the version selection.',
    }],
    mistake: ['resurrected', 'Filtered out deletes before ranking', 'FROM catalog_log WHERE log_pos <= 50', "FROM catalog_log WHERE log_pos <= 50 AND op = 'PUT'", 'Removing a tombstone before choosing the last state brings back the prior PUT. Only filter the winning row by operation.'],
    hints: ['First remove operations beyond the snapshot.', 'Use both position and ordinal to order each key, including deletes.', 'Check the winning operation, not whether its label has a value.'],
    explanation: 'The cut defines which versions exist for this snapshot. Descending source position and ordinal identify one winner per key; tied replay copies agree. Emit a winner only when its operation materializes a live row.',
    performance: 'For recurring historical reads, keep periodic snapshots and replay only the tail. Preserve tombstones long enough for any older snapshot still in use.',
    followUps: ['How would you reject conflicting replays?', 'When can a tombstone safely expire?', 'How would a cut inside a commit change the filter?'],
    rubric: ['Ranks all operations visible at the cut', 'Honors intra-commit ordering, deletes and recreations'],
    dialects: { snowflake: 'QUALIFY can combine ROW_NUMBER() = 1 and the PUT predicate after the cut in WHERE.', mysql: 'Use ROW_NUMBER in a CTE on MySQL 8 and keep the PUT predicate outside.' },
  }),

  problem({
    id: 'sql-i19', title: 'Emit transitions from noisy health probes', domain: 'observability', minutes: 15,
    concepts: ['lag-lead', 'null-logic', 'ranking'],
    context: 'A health probe sends a row every minute, even when nothing changed. An explicit unknown state should open a new incident phase, not disappear.',
    prompt: 'For each service in increasing seq order retain its first probe and each probe whose state differs from the immediately preceding probe. NULL is a state equal to another NULL. Return service, seq, state ordered by service, seq ascending. A return to a previous state is a new transition.',
    primer: 'LAG returns NULL both when a preceding value is missing and when the preceding row actually contains NULL. Identify the first row separately and use IS DISTINCT FROM for a two-valued comparison that treats two NULLs as equal.',
    tables: [table('probes', 'service text, seq int, state text', 'Unique seq within service, not necessarily contiguous. Only state can be NULL.')],
    sample: { probes: [['api', 5, 'up'], ['api', 2, 'up'], ['api', 7, null], ['api', 8, null], ['api', 9, 'up'], ['db', 1, null], ['db', 3, 'down']] },
    hidden: [
      ['Only unknown readings', { probes: [['k', 12, null], ['k', 2, null], ['m', 2, null]] }],
      ['Nonconsecutive repeats and sparse sequences', { probes: [['p', 7, 'ok'], ['p', 8, 'slow'], ['p', 40, 'ok'], ['p', 80, null], ['p', 90, 'ok'], ['q', 1, 'ok']] }],
    ],
    solution: `WITH observed AS (
  SELECT *, ROW_NUMBER() OVER w AS rn, LAG(state) OVER w AS prev
  FROM probes
  WINDOW w AS (PARTITION BY service ORDER BY seq)
)
SELECT service, seq, state FROM observed
WHERE rn = 1 OR state IS DISTINCT FROM prev
ORDER BY service, seq;`,
    mistake: ['unknown-transition', 'Lost transitions involving NULL', 'state IS DISTINCT FROM prev', 'state <> prev', 'Ordinary inequality is unknown when either side is NULL, so it discards both entering and leaving the unknown state.'],
    hints: ['Compare neighbors, not all distinct state names.', 'Use the same per-service order for LAG and the row number.', 'Keep row one explicitly and compare the rest with NULL-safe inequality.'],
    explanation: 'Order the service stream once. The row number preserves its first observation regardless of value. Comparing each state to its neighbor discards only adjacent repeats; transitions back to a known state survive.',
    performance: 'Both windows use one ordering. For incremental compaction, seed each service with its last previous probe before processing the new partition.',
    followUps: ['How would you derive phase durations?', 'What changes if NULL means a lost reading instead?', 'What would a late probe invalidate?'],
    rubric: ['Preserves an initial unknown state', 'Compares consecutive observations without merging returns'],
    dialects: { snowflake: 'Use explicit OVER clauses for each function and IS DISTINCT FROM for state changes.', mysql: 'Use NOT (state <=> prev) for NULL-safe inequality on MySQL 8.' },
  }),
  problem({
    id: 'sql-i20', title: 'Gate a schema change against a consumer contract', domain: 'quality', minutes: 22,
    concepts: ['reconciliation', 'joins', 'case-buckets'],
    context: 'A catalog diff should block breaking changes without interrupting a release for a new optional field or a permitted widening.',
    prompt: "Compare old_fields with new_fields by dataset and field. Return dataset, field, issue only for breaks, ordered by dataset, field ascending. A removed field is 'removed'; a newly required field is 'required_add'. For shared fields report 'type' for any type change except int to bigint, otherwise 'tightened' if nullable became required. Emit at most one issue per key; type takes precedence.",
    primer: 'A FULL OUTER JOIN exposes old-only, new-only and matched keys in one relation. Use a non-null key to identify each side, then evaluate a CASE in priority order. A second SELECT can discard rows without an issue.',
    tables: [
      table('old_fields', 'dataset text, field text, kind text, nullable boolean', 'Prior schema; unique per dataset and field.'),
      table('new_fields', 'dataset text, field text, kind text, nullable boolean', 'Proposed schema with the same key; nullable is a non-NULL flag.'),
    ],
    sample: {
      old_fields: [['a', 'id', 'int', false], ['a', 'name', 'text', true], ['a', 'units', 'bigint', true], ['b', 'name', 'text', false]],
      new_fields: [['a', 'id', 'bigint', false], ['a', 'name', 'text', false], ['a', 'units', 'int', false], ['a', 'extra', 'text', true], ['b', 'id', 'int', false]],
    },
    hidden: [
      ['Allowed widening still tightens nullability', { old_fields: [['p', 'a', 'int', true], ['p', 'b', 'int', false]], new_fields: [['p', 'a', 'bigint', false], ['p', 'b', 'int', true]] }],
      ['Entirely new datasets with the same field names', { old_fields: [], new_fields: [['b', 'id', 'text', false], ['a', 'id', 'int', false], ['a', 'note', 'text', true]] }],
    ],
    solution: `WITH diff AS (
  SELECT dataset, field,
         CASE WHEN n.field IS NULL THEN 'removed'
              WHEN o.field IS NULL AND NOT n.nullable THEN 'required_add'
              WHEN o.kind <> n.kind AND NOT (o.kind = 'int' AND n.kind = 'bigint') THEN 'type'
              WHEN o.nullable AND NOT n.nullable THEN 'tightened'
         END AS issue
  FROM old_fields o FULL JOIN new_fields n USING (dataset, field)
)
SELECT dataset, field, issue FROM diff
WHERE issue IS NOT NULL
ORDER BY dataset, field;`,
    mistake: ['left-only', 'Only compared fields in the old schema', 'FULL JOIN new_fields', 'LEFT JOIN new_fields', 'Starting from the old schema alone hides new required columns. Include keys from either version before classifying compatibility.'],
    hints: ['Which join preserves a field present in only one schema?', 'Separate absence of a field from its nullable flag.', 'Test incompatible types before a nullability change; ignore a NULL issue.'],
    explanation: 'Join on both parts of the catalog key. USING provides a common output key even for missing sides. Classify removals and additions first, then check shared fields in priority order. A permitted widening does not exempt a nullability break.',
    performance: 'Limit both snapshots to the release scope first. Indexing their composite keys prevents accidental many-to-many diffs.',
    followUps: ['How would you maintain a type compatibility matrix?', 'How should a column rename be identified?', 'How would you detect a change in decimal scale?'],
    rubric: ['Checks both schema directions at dataset-field grain', 'Applies widening and issue precedence independently'],
    dialects: { snowflake: 'FULL OUTER JOIN works; use COALESCE on explicit keys if joining with ON.', mysql: 'Form a UNION of the two key lists and LEFT JOIN each schema to it; MySQL has no FULL JOIN.' },
  }),

  problem({
    id: 'sql-i21', title: 'Separate recovered runs from first-try successes', domain: 'orchestration', minutes: 18,
    concepts: ['aggregation', 'joins', 'conditional-agg'],
    context: 'The reliability report tracks a run only if failed attempts preceded its first successful attempt. Manual reruns after success are not part of recovery.',
    prompt: "Return pipeline, run_id, first_ok (smallest attempt_no with status 'OK'), failures (number of 'FAIL' attempts before first_ok) only for runs with both a success and at least one such failure. Ignore 'SKIP' and any attempts after first_ok. Sort by pipeline, run_id ascending.",
    primer: 'First derive a boundary per logical run with a conditional MIN. Join that small table back to the attempt history on the complete run key to count only rows before the boundary. Attempt numbers need not form a sequence.',
    tables: [table('attempts', 'pipeline text, run_id int, attempt_no int, status text', 'Unique per pipeline/run/attempt. Numbers may have gaps. Status is FAIL, SKIP or OK.')],
    sample: { attempts: [['a', 2, 1, 'OK'], ['a', 2, 2, 'FAIL'], ['a', 1, 1, 'FAIL'], ['a', 1, 4, 'SKIP'], ['a', 1, 8, 'OK'], ['a', 1, 9, 'FAIL'], ['b', 1, 2, 'FAIL'], ['c', 7, 1, 'SKIP'], ['c', 7, 3, 'OK']] },
    hidden: [
      ['Two successes with a failure between them', { attempts: [['x', 1, 8, 'OK'], ['x', 1, 4, 'OK'], ['x', 1, 6, 'FAIL'], ['x', 1, 1, 'FAIL'], ['x', 1, 3, 'FAIL']] }],
      ['Run identifiers reused by different pipelines', { attempts: [['a', 3, 4, 'FAIL'], ['b', 3, 1, 'OK'], ['c', 3, 2, 'FAIL'], ['c', 3, 5, 'OK'], ['c', 4, 2, 'FAIL']] }],
    ],
    solution: `WITH succeeded AS (
  SELECT pipeline, run_id, MIN(attempt_no) AS first_ok
  FROM attempts WHERE status = 'OK'
  GROUP BY pipeline, run_id
)
SELECT pipeline, run_id, s.first_ok, COUNT(*) AS failures
FROM succeeded s JOIN attempts a USING (pipeline, run_id)
WHERE a.status = 'FAIL' AND a.attempt_no < s.first_ok
GROUP BY pipeline, run_id, s.first_ok
ORDER BY pipeline, run_id;`,
    alternatives: [{
      title: 'Attach the boundary with a window',
      sql: `WITH tagged AS (
  SELECT *, MIN(attempt_no) FILTER (WHERE status = 'OK')
            OVER (PARTITION BY pipeline, run_id) AS first_ok
  FROM attempts
)
SELECT pipeline, run_id, first_ok, COUNT(*) AS failures
FROM tagged WHERE status = 'FAIL' AND attempt_no < first_ok
GROUP BY pipeline, run_id, first_ok ORDER BY pipeline, run_id;`,
      note: 'The window keeps the original attempts alongside the run boundary. Runs without success have a NULL boundary and cannot qualify.',
    }],
    mistake: ['last-success', 'Counted failures up to the last success', 'MIN(attempt_no)', 'MAX(attempt_no)', 'A rerun after the first success starts a different story. Use the earliest OK to keep later failures out of the recovery count.'],
    hints: ['Find the first success at pipeline and run grain.', 'Look back only at attempts with a smaller number and FAIL status.', 'Count surviving attempts, not the difference between attempt numbers.'],
    explanation: 'The success relation has one row per completed run. Rejoining the full key keeps pipelines separate. Filtering on status and the strict boundary leaves only genuine prior failures, so runs without them disappear.',
    performance: 'A (pipeline, run_id, attempt_no) index can support the history lookup. A window is another option when scanning nearly all attempts anyway.',
    followUps: ['How would you report runs still failing?', 'How would you measure elapsed recovery time?', 'What if a retried ingestion duplicates attempt rows?'],
    rubric: ['Uses the first successful attempt per full key', 'Counts actual prior failures and excludes incomplete runs'],
    dialects: { snowflake: 'Use MIN(IFF(status = \'OK\', attempt_no, NULL)) OVER (...) in the window version.', mysql: 'Both the grouped join and a MIN(CASE WHEN ... END) window work on MySQL 8.' },
  }),

  problem({
    id: 'sql-i22', title: 'Align two sensor clocks by nearest observation', domain: 'telemetry', minutes: 22,
    concepts: ['time-window-join', 'ranking', 'joins'],
    context: 'Calibration probes and production readings are sampled independently. An analyst needs a nearby calibration, even when the nearest one occurs just after the reading.',
    prompt: 'For every reading return reading_id, probe_id, lag_seconds (probe time minus reading time in seconds). Consider only the same device within 90 seconds either side, inclusive. Minimize absolute distance, then prefer earlier time, then smaller probe_id. No candidate or NULL reading time: both derived columns NULL. A probe can serve multiple readings. Sort by reading_id ascending.',
    primer: 'LEFT JOIN LATERAL evaluates a dependent query for each reading and preserves it even when that query returns no row. Rank by absolute distance but keep the signed difference for diagnosis. A final unique key resolves simultaneous probes.',
    tables: [
      table('readings', 'reading_id int primary key, device text, at_utc timestamp', 'Times are in whole seconds and may be NULL.'),
      table('calibrations', 'probe_id int primary key, device text, at_utc timestamp', 'One probe per row, in whole UTC seconds.'),
    ],
    sample: { readings: [[1, 'a', '2026-05-01 12:00'], [2, 'a', '2026-05-01 12:00:18'], [3, 'b', '2026-05-01 12:00'], [4, 'a', null]], calibrations: [[8, 'a', '2026-05-01 12:00:20'], [5, 'a', '2026-05-01 11:59:40'], [2, 'a', '2026-05-01 11:59:40'], [3, 'b', '2026-05-01 12:01:31']] },
    hidden: [
      ['Exact tolerances on either side of midnight', { readings: [[9, 'x', '2026-08-01 00:00'], [7, 'y', '2026-08-01 00:00']], calibrations: [[1, 'x', '2026-07-31 23:58:30'], [4, 'y', '2026-08-01 00:01:30']] }],
      ['One probe can serve several readings', { readings: [[6, 'd', '2026-10-01 01:00'], [2, 'd', '2026-10-01 01:00:05'], [1, 'z', '2026-10-01 01:00']], calibrations: [[14, 'd', '2026-10-01 01:00:05'], [7, 'd', '2026-10-01 01:00:05']] }],
    ],
    solution: `SELECT r.reading_id, c.probe_id, c.lag_seconds
FROM readings r
LEFT JOIN LATERAL (
  SELECT probe_id, EXTRACT(EPOCH FROM at_utc - r.at_utc) AS lag_seconds
  FROM calibrations
  WHERE device = r.device
    AND at_utc BETWEEN r.at_utc - INTERVAL '90 seconds' AND r.at_utc + INTERVAL '90 seconds'
  ORDER BY ABS(EXTRACT(EPOCH FROM at_utc - r.at_utc)), at_utc, probe_id
  LIMIT 1
) c ON true
ORDER BY r.reading_id;`,
    mistake: ['last-before', 'Considered only earlier probes', "AND r.at_utc + INTERVAL '90 seconds'", 'AND r.at_utc', 'This is nearest-neighbor matching rather than a backward as-of join. A future calibration inside tolerance may be closer or the only valid one.'],
    hints: ['Create a two-sided candidate interval by device.', 'Sort candidates by absolute distance, then by time and ID.', 'Keep only one candidate with a left lateral join or partitioned row number.'],
    explanation: 'The bounded device lookup excludes distant or unrelated probes. Within that small range, absolute distance chooses the neighbor while time and ID resolve ties. A left join keeps unmatched readings; the projection retains the direction of the offset.',
    performance: 'Index calibrations(device, at_utc). A bounded time predicate limits candidates before the distance expression, which an ordinary timestamp index cannot directly order.',
    followUps: ['How would one-to-one matching change this?', 'What if calibrations are only valid going forward?', 'How would you flag clock drift by device?'],
    rubric: ['Finds the nearest valid probe with deterministic ties', 'Keeps missing matches and returns a signed offset'],
    dialects: { snowflake: 'Use a bounded LEFT JOIN, DATEDIFF(second, ...) and QUALIFY ROW_NUMBER per reading.', mysql: 'Use TIMESTAMPDIFF(SECOND, reading_time, probe_time) with a window ranking on MySQL 8.' },
  }),

  problem({
    id: 'sql-i23', title: 'Normalize dataset tags without inflating adoption', domain: 'catalog', minutes: 18,
    concepts: ['aggregation', 'dedup', 'null-logic'],
    context: 'A catalog export stores plain comma-separated tags. A dataset can appear in several extracts, and owners often repeat tags with different spacing or case.',
    prompt: 'Return tag, datasets (distinct datasets carrying that tag), ordered by datasets descending then tag ascending. Split on each comma, trim outer spaces and lowercase ASCII names. Ignore NULL lists and empty tokens. Multiple mentions within or across rows for the same dataset count once per normalized tag.',
    primer: 'STRING_TO_ARRAY splits a plain delimited string. UNNEST expands its elements into rows that can reference the source key via LATERAL. Normalize tokens before applying any uniqueness or grouping rules.',
    tables: [table('tag_exports', 'dataset text, tags text', 'Each row is an observation; nullable lists have no quoting or embedded commas in names.')],
    sample: { tag_exports: [['orders', ' Finance, gold,FINANCE, '], ['orders', 'Gold, BI'], ['stock', 'gold,finance'], ['audit', null], ['logs', ', BI,,gold,']] },
    hidden: [
      ['Only separators, spaces and absent lists', { tag_exports: [['a', ' , ,'], ['b', ''], ['c', null]] }],
      ['Same label in repeated extracts; inner spaces matter', { tag_exports: [['a', 'data ops,data  ops'], ['a', 'Data Ops'], ['a', 'Data Ops'], ['b', ' DATA OPS,dev'], ['c', 'dev']] }],
    ],
    solution: `WITH tokens AS (
  SELECT e.dataset, LOWER(TRIM(t.raw)) AS tag
  FROM tag_exports e
  CROSS JOIN LATERAL UNNEST(STRING_TO_ARRAY(e.tags, ',')) AS t(raw)
)
SELECT tag, COUNT(DISTINCT dataset) AS datasets
FROM tokens WHERE tag <> ''
GROUP BY tag
ORDER BY datasets DESC, tag;`,
    mistake: ['count-mentions', 'Counted mentions instead of datasets', 'COUNT(DISTINCT dataset)', 'COUNT(*)', 'A dataset can emit the same normalized tag many times. Deduplicate dataset membership within each tag before reporting adoption.'],
    hints: ['Turn a list into one token per row, retaining dataset.', 'Normalize each token before rejecting blanks.', 'Count independent dataset keys inside each surviving tag.'],
    explanation: 'Explode lists with their dataset keys, then trim and fold case. Eliminate empty tokens after trimming. Counting distinct dataset keys per normalized label removes retries as well as repetition inside a single list.',
    performance: 'Expansion multiplies rows by token count. Persist distinct dataset-tag pairs for frequent catalog searches instead of parsing the text every time.',
    followUps: ['What if a quoted name can contain commas?', 'How would you count datasets with no usable tag?', 'How would you handle tag removals in later exports?'],
    rubric: ['Splits, trims and normalizes before grouping', 'Counts each dataset once per label'],
    dialects: { snowflake: 'LATERAL SPLIT_TO_TABLE(tags, \',\') yields one VALUE per token.', mysql: 'Prefer a normalized child table. JSON_TABLE can expand a properly encoded JSON array on MySQL 8.' },
  }),

  problem({
    id: 'sql-i24', title: 'Prove every release gate is satisfied', domain: 'quality', minutes: 20,
    concepts: ['anti-join', 'joins', 'aggregation'],
    context: 'A release can proceed only when every rule required by its profile has at least one passing attempt. Optional checks must not substitute for missing ones.',
    prompt: "Return release_id for each eligible release, ascending. For every distinct rule in its profile require a matching 'PASS' on that release. Extra results, repeated requirements and failures alongside a pass do not matter. A profile with no required rules qualifies even with no results. Ignore NULL result rules.",
    primer: 'To express “every required rule has a pass”, look for a counterexample: a required rule with no passing evidence. A second NOT EXISTS keeps releases without counterexamples, including the empty requirement set.',
    tables: [
      table('releases', 'release_id int primary key, profile text', 'All release candidates.'),
      table('required_rules', 'profile text, rule text', 'Repeated policy declarations are possible.'),
      table('results', 'release_id int, rule text, outcome text', 'One attempt; rule may be NULL.'),
    ],
    sample: { releases: [[1, 'full'], [2, 'full'], [3, 'none'], [4, 'lite']], required_rules: [['full', 'type'], ['full', 'fresh'], ['lite', 'type']], results: [[1, 'type', 'PASS'], [1, 'type', 'FAIL'], [1, 'fresh', 'PASS'], [2, 'type', 'PASS'], [2, 'other', 'PASS'], [2, 'fresh', 'FAIL'], [4, null, 'PASS']] },
    hidden: [
      ['Duplicate rules and duplicate successes', { releases: [[9, 'x'], [2, 'x']], required_rules: [['x', 'a'], ['x', 'a'], ['x', 'b']], results: [[9, 'a', 'PASS'], [9, 'b', 'PASS'], [2, 'b', 'PASS'], [2, 'b', 'PASS']] }],
      ['Empty policy set with no attempts', { releases: [[8, 'x'], [1, 'y']], required_rules: [], results: [] }],
    ],
    solution: `SELECT r.release_id
FROM releases r
WHERE NOT EXISTS (
  SELECT 1 FROM required_rules q
  WHERE q.profile = r.profile AND NOT EXISTS (
    SELECT 1 FROM results x
    WHERE x.release_id = r.release_id AND x.rule = q.rule AND x.outcome = 'PASS'
  )
)
ORDER BY r.release_id;`,
    alternatives: [{
      title: 'Compare required and satisfied rule sets by count',
      sql: `SELECT r.release_id
FROM releases r
LEFT JOIN required_rules q ON q.profile = r.profile
LEFT JOIN results x ON x.release_id = r.release_id AND x.rule = q.rule AND x.outcome = 'PASS'
GROUP BY r.release_id
HAVING COUNT(DISTINCT q.rule) = COUNT(DISTINCT x.rule)
ORDER BY r.release_id;`,
      note: 'Only count successes restricted to required rules. Two left joins preserve the zero-equals-zero case.',
    }],
    mistake: ['any-attempt', 'Treated a failed rule as covered', " AND x.outcome = 'PASS'", '', 'The inner test needs evidence of a pass, not merely that a rule was attempted. A failed required rule is still missing.'],
    hints: ['Pick one release and enumerate just its required rules.', 'Which of those rules has no passing result for that release?', 'Keep a release if the missing-rule set is empty.'],
    explanation: 'The inner test identifies unmet rules by release and name. The outer test rejects any release with at least one unmet rule. Existential tests cannot double-count retries and a rule-free policy has no possible counterexample.',
    performance: 'Index policy by (profile, rule) and passing outcomes by (release_id, rule). A distinct passing-key relation can reduce repeated probes on noisy logs.',
    followUps: ['What if the latest attempt is authoritative?', 'How would you list each missing rule?', 'Should a missing profile differ from a deliberately empty one?'],
    rubric: ['Checks every required name in its own release', 'Handles duplicate evidence, extra checks and empty policies'],
    dialects: { snowflake: 'The grouped LEFT JOIN form avoids nested correlated subqueries.', mysql: 'Both anti-existence and grouped distinct counts work; compare plans when results are large.' },
  }),
]
