import { foundationExercise as problem, table } from './sqlExtensionKit.mjs'

export const intake = [
  problem({
    id: 'sql-f09', title: 'Resolve an alert owner from two catalogs', domain: 'observability', minutes: 8,
    concepts: ['null-logic', 'select-filter'],
    context: 'Feed owners override the team on call. A blank override from a spreadsheet currently sends alerts nowhere.',
    prompt: "Return feed_id, alert_team for every feed, ordered by feed_id ascending. Strip leading and trailing spaces from both labels. Prefer override_team, then default_team, then 'unassigned'; skip NULL and empty labels. Lowercase the chosen label but retain internal spaces.",
    primer: "TRIM removes outer spaces, not NULLs. NULLIF(value, '') turns an empty string into NULL. COALESCE evaluates candidates from left to right and stops at the first non-NULL value.",
    tables: [table('feeds', 'feed_id int primary key, override_team text, default_team text', 'Both team labels are nullable ASCII text.')],
    sample: { feeds: [[3, '   ', ' Growth '], [1, ' FM Ops ', 'Billing'], [4, null, ''], [2, null, 'FM Ops']] },
    hidden: [
      ['Both candidates contain only spaces', { feeds: [[7, '', '   '], [8, null, null]] }],
      ['Overrides with meaningful internal spaces', { feeds: [[21, ' A  B ', null], [12, 'Ops', 'Ops QA'], [9, '  ', ' ETL ']] }],
    ],
    solution: `SELECT feed_id,
       LOWER(COALESCE(NULLIF(TRIM(override_team), ''),
                      NULLIF(TRIM(default_team), ''), 'unassigned')) AS alert_team
FROM feeds
ORDER BY feed_id;`,
    mistake: ['blank-wins', 'Blank override wins over the fallback', "NULLIF(TRIM(override_team), '')", 'TRIM(override_team)', 'An empty string is still a value. Convert the trimmed empty result to NULL before choosing a team.'],
    hints: ['Start with one row per feed; no grouping is needed.', 'Which check can make spaces behave like a missing label?', 'Normalize each candidate before COALESCE, then lowercase its result.'],
    explanation: 'First trim each label, then discard empty strings. COALESCE now respects precedence even for a blank override. Applying LOWER only to the final result also covers the default team.',
    performance: 'This is one projection per feed. If many jobs filter by the resolved label, normalize it during ingestion rather than repeating text functions in every filter.',
    followUps: ['Should tabs count as blanks?', 'How would you return which catalog supplied the label?', 'How would you detect two feeds mapped to the same normalized name?'],
    rubric: ['Skips blanks before applying precedence', 'Keeps every feed and preserves inner spaces'],
    dialects: { snowflake: 'TRIM, NULLIF and COALESCE compose the same way.', mysql: 'TRIM removes spaces by default; specify the collation if team comparison must be case-sensitive.' },
  }),

  problem({
    id: 'sql-f10', title: 'Build a due-now retry queue', domain: 'orchestration', minutes: 10,
    concepts: ['select-filter', 'null-logic', 'dates'],
    context: 'An orchestrator polls for queued jobs. A retry without a scheduled time is immediately eligible, but a manual hold always wins.',
    prompt: "At 2026-04-01 08:00:00 UTC, return job_id, priority, retry_at for unheld QUEUED jobs with retry_at NULL or no later than the poll. Sort by priority descending, then retry_at ascending with NULL first, then job_id ascending.",
    primer: 'AND binds more tightly than OR. Parenthesize alternative ways to satisfy one condition so a later OR cannot undo the state and hold checks. Use NULLS FIRST to make missing times sort explicitly.',
    tables: [table('jobs', 'job_id int primary key, state text, held boolean, priority int, retry_at timestamp', 'One row per job; retry_at is nullable UTC.')],
    sample: { jobs: [[4, 'QUEUED', false, 3, '2026-04-01 08:00'], [2, 'DONE', false, 5, null], [7, 'QUEUED', false, 3, null], [6, 'QUEUED', true, 4, '2026-04-01 07:00'], [1, 'QUEUED', false, 1, '2026-04-01 08:01'], [8, 'QUEUED', false, 4, '2026-03-31 21:00']] },
    hidden: [
      ['Holds and terminal rows with no time', { jobs: [[3, 'QUEUED', true, 9, null], [6, 'CANCELLED', false, 1, null], [4, 'DONE', false, 7, '2026-03-31']] }],
      ['Same priority and time; one second too late', { jobs: [[12, 'QUEUED', false, 1, '2026-04-01 08:00'], [10, 'QUEUED', false, 1, '2026-04-01 08:00'], [2, 'QUEUED', false, 2, '2026-04-01 08:00:01'], [11, 'QUEUED', false, 1, null]] }],
    ],
    solution: `SELECT job_id, priority, retry_at
FROM jobs
WHERE state = 'QUEUED' AND NOT held
  AND (retry_at IS NULL OR retry_at <= TIMESTAMP '2026-04-01 08:00:00')
ORDER BY priority DESC, retry_at NULLS FIRST, job_id;`,
    mistake: ['unguarded-or', 'Due time bypassed the hold', "(retry_at IS NULL OR retry_at <= TIMESTAMP '2026-04-01 08:00:00')", "retry_at IS NULL OR retry_at <= TIMESTAMP '2026-04-01 08:00:00'", 'An ungrouped OR admits any old timestamp, even on a held job. Keep both time options inside a single eligibility condition.'],
    hints: ['Hold and state apply to both kinds of retry.', 'A timestamp comparison alone cannot admit NULL.', 'Set null ordering on the second sort key, not the priority.'],
    explanation: 'Apply mandatory state and hold checks, then allow either missing or due times. Priority sets the work class; null placement and the unique job ID make the order stable within a class.',
    performance: 'A partial index on the unheld queued subset can reduce work. Its ordering should reflect the sort keys if the poller takes a small page.',
    followUps: ['How could two workers avoid claiming the same job?', 'How would you prevent low priorities from starving?', 'What happens if local wall time is stored instead of UTC?'],
    rubric: ['Combines mandatory guards with both time options', 'Orders equal-priority jobs deterministically'],
    dialects: { snowflake: 'Use TIMESTAMP_NTZ for these UTC wall-clock values and state NULLS FIRST explicitly.', mysql: 'Order by priority DESC, retry_at IS NOT NULL, retry_at, job_id to put missing times first.' },
  }),

  problem({
    id: 'sql-f11', title: 'Quarantine malformed shard labels', domain: 'ingestion', minutes: 10,
    concepts: ['select-filter', 'null-logic', 'case-buckets'],
    context: 'A file router expects a region and a four-digit shard. Routing a label that merely contains a valid fragment can corrupt a destination partition.',
    prompt: "Return file_id, issue for rejected rows only, ordered by file_id ascending. A NULL or empty label is 'missing'. Any other label not exactly two uppercase ASCII letters, a hyphen and four ASCII digits is 'format'. Do not trim or change case. Different files may share a label.",
    primer: "In PostgreSQL, value ~ 'pattern' tests a case-sensitive regular expression. ^ anchors the start, $ the end, and {n} fixes a repeat count. NOT matching a pattern does not itself detect SQL NULL.",
    tables: [table('incoming', 'file_id int primary key, label text', 'Labels are nullable single-line strings.')],
    sample: { incoming: [[4, 'US-0021'], [2, 'au-0099'], [8, 'XUS-0021'], [7, null], [1, ''], [3, 'EU-42'], [9, 'JP-0000']] },
    hidden: [
      ['Valid substring with a suffix or spaces', { incoming: [[4, 'US-0001 '], [11, ' US-0001'], [5, 'AA-11112'], [2, ' ']] }],
      ['Repeated bad labels and leading zeroes', { incoming: [[8, 'IN-0077'], [13, 'IN-00B7'], [9, 'IN-00B7'], [10, 'X1-8888']] }],
    ],
    solution: `SELECT file_id,
       CASE WHEN label IS NULL OR label = '' THEN 'missing' ELSE 'format' END AS issue
FROM incoming
WHERE label IS NULL OR label !~ '^[A-Z]{2}-[0-9]{4}$'
ORDER BY file_id;`,
    mistake: ['substring', 'Validated a substring instead of the field', '^[A-Z]{2}-[0-9]{4}$', '[A-Z]{2}-[0-9]{4}', 'A valid fragment can occur inside a bad label. Anchor the match at both ends, including after the last digit.'],
    hints: ['A missing value is a rejection, not an unknown outcome.', 'Describe the valid format once and negate the match.', 'Use CASE to distinguish the two reasons after filtering.'],
    explanation: 'Match the complete field with a case-sensitive pattern. The negative match captures malformed strings including empty text; a separate NULL test captures missing values. Classify each rejected file without collapsing repeated labels.',
    performance: 'A full regular expression check costs work per string. Validate newly landed files once and persist the rejection reason for downstream routing.',
    followUps: ['How would you restrict regions to a lookup table?', 'Would trimming change which producer is accountable?', 'How would you monitor the reject rate by source?'],
    rubric: ['Rejects prefixes, suffixes and lowercase letters', 'Separates missing values from malformed labels'],
    dialects: { snowflake: 'REGEXP_LIKE is implicitly anchored and case-sensitive by default; negate it for rejects.', mysql: "Use NOT REGEXP_LIKE(label, '^[A-Z]{2}-[0-9]{4}$', 'c') on MySQL 8 for case-sensitive matching." },
  }),

  problem({
    id: 'sql-f12', title: 'Measure throughput over unequal batch durations', domain: 'observability', minutes: 12,
    concepts: ['aggregation', 'null-logic', 'select-filter'],
    context: 'A capacity planner needs rows per busy second. Short test batches should not get as much influence as long production loads.',
    prompt: 'Use only batches with known rows_loaded and positive seconds_busy. Return worker, batches (eligible row count), rows_per_second (total eligible rows divided by total eligible seconds, rounded to 2 decimals) for workers with eligible batches. Count zero-row batches and repeated measurements. Order by worker ascending.',
    primer: 'A rate over unequal durations is a ratio of sums, not a mean of rates. Filter both measures on the same rows first. Cast to numeric before division because dividing two integers truncates the fractional part.',
    tables: [table('batches', 'worker text, rows_loaded int, seconds_busy int', 'Independent batches; both measures nullable. Known row counts are nonnegative.')],
    sample: { batches: [['b', 5, 3], ['a', 20, 2], ['a', 90, 18], ['a', 100, 0], ['b', null, 9], ['c', 1, null]] },
    hidden: [
      ['Idle but valid batches and identical observations', { batches: [['x', 0, 7], ['x', 10, 1], ['x', 10, 1], ['y', 0, 4]] }],
      ['No usable denominator or measurement', { batches: [['w', null, 5], ['w', 70, -1], ['z', 5, 0], ['m', 12, null]] }],
    ],
    solution: `SELECT worker, COUNT(*) AS batches,
       ROUND(SUM(rows_loaded)::numeric / SUM(seconds_busy), 2) AS rows_per_second
FROM batches
WHERE rows_loaded IS NOT NULL AND seconds_busy > 0
GROUP BY worker
ORDER BY worker;`,
    mistake: ['mean-rates', 'Averaged per-batch speeds', 'SUM(rows_loaded)::numeric / SUM(seconds_busy)', 'AVG(rows_loaded::numeric / seconds_busy)', 'A brief fast run now has the same weight as a long slow one. Sum the work and the time independently before dividing.'],
    hints: ['Decide which measurements are usable before grouping.', 'Keep the elapsed time when a valid batch loads zero rows.', 'Divide the two group sums with a decimal operand and round only once.'],
    explanation: 'Discard invalid measurement pairs together. Sum rows and seconds over exactly that set and divide at worker grain. Every surviving group has a positive denominator, so no fabricated zero rate is needed.',
    performance: 'The sums and counts can be combined across partitions. Keep those additive components in rollups instead of storing only rounded rates.',
    followUps: ['How would overlapping batches affect a wall-clock rate?', 'How would you roll these totals up to a cluster?', 'Should discarded batches trigger an alert?'],
    rubric: ['Uses the same valid pairs for both sums', 'Weights by duration and rounds after division'],
    dialects: { snowflake: 'Use a fixed-point NUMBER for the numerator before rounding.', mysql: 'Use / for decimal division; DIV would discard the fraction.' },
  }),

  problem({
    id: 'sql-f13', title: 'Route parcels with tenant-local codes', domain: 'logistics', minutes: 10,
    concepts: ['joins', 'null-logic', 'case-buckets'],
    context: 'Each depot has its own destination codes. A global lookup silently assigned parcels to another depot’s conveyor.',
    prompt: "For each parcel return parcel_id, belt, routing, ordered by parcel_id ascending. Match both depot and code. No match (including NULL code): NULL belt and 'unknown'. A match with NULL belt means 'paused'; otherwise use 'ready'. Keep separate parcels sharing a code.",
    primer: 'A composite business key needs every component in the join. LEFT JOIN retains unmatched facts. To tell a missed match from a matched NULL attribute, test a lookup column that can never be NULL on a real match.',
    tables: [
      table('parcels', 'parcel_id int primary key, depot text, code int', 'Destination code may be NULL.'),
      table('routes', 'depot text, code int, belt text', 'Unique per depot and code. Only belt may be NULL.'),
    ],
    sample: { parcels: [[8, 'n', 2], [2, 's', 1], [1, 'n', 1], [4, 'n', null], [9, 's', 2]], routes: [['n', 1, 'A'], ['s', 1, 'C'], ['n', 2, null]] },
    hidden: [
      ['Known but paused versus missing everywhere', { parcels: [[5, 'd', 2], [1, 'd', 3]], routes: [['d', 2, null]] }],
      ['Repeated parcel destinations and a foreign depot', { parcels: [[9, 'a', 1], [2, 'a', 1], [4, 'b', 5]], routes: [['a', 1, 'X'], ['a', 5, 'Y'], ['z', 1, 'Z']] }],
    ],
    solution: `SELECT p.parcel_id, r.belt,
       CASE WHEN r.code IS NULL THEN 'unknown'
            WHEN r.belt IS NULL THEN 'paused'
            ELSE 'ready' END AS routing
FROM parcels p
LEFT JOIN routes r ON r.depot = p.depot AND r.code = p.code
ORDER BY p.parcel_id;`,
    mistake: ['partial-key', 'Used code outside its depot', 'r.depot = p.depot AND r.code = p.code', 'r.code = p.code', 'A code may be valid in several depots. A partial key duplicates parcels or assigns a belt even when no local route exists.'],
    hints: ['Which side must keep every row?', 'Code alone is not unique in routes.', 'Test the matched route key before testing its belt.'],
    explanation: 'Drive the lookup from parcels. Matching the full route key yields at most one row per parcel. A missing right-hand code identifies absence; only after that check does a missing belt mean a pause.',
    performance: 'A unique index on routes(depot, code) enforces the cardinality assumed by the query and supports both lookup predicates.',
    followUps: ['How would you audit duplicate route keys?', 'What if routes have effective dates?', 'Which column would you count to measure routing coverage?'],
    rubric: ['Uses both business key fields', 'Distinguishes no match from a nullable matched attribute'],
    dialects: { snowflake: 'The LEFT JOIN and CASE are portable; validate uniqueness explicitly on standard tables.', mysql: 'A composite unique index on non-null depot and code also protects this join.' },
  }),
  problem({
    id: 'sql-f14', title: 'Find conflicting file-size declarations', domain: 'ingestion', minutes: 11,
    concepts: ['aggregation', 'having', 'null-logic'],
    context: 'A producer may resend a manifest or publish a new revision. Only disagreement about the same revision is a blocking issue.',
    prompt: 'Return path, revision, reports, smallest_bytes, largest_bytes for revisions with at least two distinct known byte sizes. Count every report including identical retransmissions and NULL sizes; use only known sizes for extrema and disagreement. Sort by path, revision ascending.',
    primer: 'GROUP BY defines the identity being tested. COUNT(*) measures physical rows while COUNT(DISTINCT field) counts different known values. A HAVING condition screens the resulting groups without discarding rows needed by other aggregates.',
    tables: [table('manifest', 'path text, revision int, size_bytes int', 'One report per delivery. A missing size is NULL; zero is a known size.')],
    sample: { manifest: [['a', 1, 50], ['a', 1, 50], ['a', 2, 60], ['b', 1, 0], ['b', 1, 20], ['b', 1, null], ['b', 1, 20], ['c', 1, null]] },
    hidden: [
      ['Identical retries and entirely unknown sizes', { manifest: [['z', 2, 30], ['z', 2, 30], ['z', 3, null], ['z', 3, null], ['x', 1, null], ['x', 1, 5]] }],
      ['Two disputed revisions of one file', { manifest: [['q', 3, 9], ['q', 1, 1], ['q', 3, 4], ['q', 1, 3], ['q', 3, 7], ['a', 2, 7], ['a', 2, 9]] }],
    ],
    solution: `SELECT path, revision, COUNT(*) AS reports,
       MIN(size_bytes) AS smallest_bytes, MAX(size_bytes) AS largest_bytes
FROM manifest
GROUP BY path, revision
HAVING COUNT(DISTINCT size_bytes) > 1
ORDER BY path, revision;`,
    alternatives: [{
      title: 'Use the numeric extremes as the conflict test',
      sql: `SELECT path, revision, COUNT(*) AS reports,
       MIN(size_bytes) AS smallest_bytes, MAX(size_bytes) AS largest_bytes
FROM manifest
GROUP BY path, revision
HAVING MIN(size_bytes) < MAX(size_bytes)
ORDER BY path, revision;`,
      note: 'For ordered numbers, differing known values imply different extrema. All-NULL extrema do not satisfy the comparison.',
    }],
    mistake: ['count-retries', 'Mistook retries for conflicts', 'COUNT(DISTINCT size_bytes)', 'COUNT(size_bytes)', 'Two known reports can agree. Check distinct known sizes for conflict, but keep all physical reports in the output count.'],
    hints: ['Use both path and revision as the group key.', 'Do not filter away missing sizes before counting reports.', 'Compare the number of different known sizes to one in HAVING.'],
    explanation: 'Keep all reports in each revision group. Reject groups without disagreement using a distinct count. COUNT(*) still includes unknowns, while MIN and MAX ignore them.',
    performance: 'A distinct set per revision can be large. The extrema comparison needs only two running values per group.',
    followUps: ['What if agreement on size does not imply identical contents?', 'How would you return every offending report?', 'Can a revision change after publication?'],
    rubric: ['Separates revisions and detects true disagreement', 'Reports all deliveries without treating unknown as zero'],
    dialects: { snowflake: 'COUNT(DISTINCT size_bytes) ignores NULL; MIN and MAX do as well.', mysql: 'Use both key columns in GROUP BY under ONLY_FULL_GROUP_BY.' },
  }),

  problem({
    id: 'sql-f15', title: 'List missing region partitions before publish', domain: 'orchestration', minutes: 14,
    concepts: ['joins', 'anti-join', 'dates'],
    context: 'The scheduler knows which days to publish and which regions are enabled. Missing delivery records must be reported, not hidden by the absence of a row.',
    prompt: "Return day, region once per scheduled day and enabled region with no READY receipt for that exact pair. Retries, NULL receipt regions and other states never cancel a READY receipt. Order by day, region ascending.",
    primer: 'CROSS JOIN enumerates expected combinations, including ones absent from the feed. A correlated NOT EXISTS retains a combination when no qualifying receipt matches both its keys. Repeated matching receipts do not change existence.',
    tables: [
      table('release_days', 'day date primary key', 'Only these scheduled days matter.'),
      table('regions', 'region text primary key, enabled boolean', 'Current publishing scope.'),
      table('receipts', 'day date, region text, state text', 'Attempts can repeat; region may be NULL.'),
    ],
    sample: {
      release_days: [['2026-05-02'], ['2026-05-01']], regions: [['east', true], ['west', true], ['north', false]],
      receipts: [['2026-05-01', 'east', 'READY'], ['2026-05-01', 'east', 'FAILED'], ['2026-05-02', 'west', 'FAILED'], ['2026-05-02', null, 'READY']],
    },
    hidden: [
      ['No deliveries at all', { release_days: [['2026-06-01']], regions: [['b', true], ['a', true], ['z', false]], receipts: [] }],
      ['Repeated readiness on one day only', { release_days: [['2026-06-04'], ['2026-06-05']], regions: [['a', true]], receipts: [['2026-06-04', 'a', 'READY'], ['2026-06-04', 'a', 'READY'], ['2026-06-05', 'x', 'READY'], ['2026-06-05', 'a', 'STARTED']] }],
    ],
    solution: `SELECT d.day, r.region
FROM release_days d CROSS JOIN regions r
WHERE r.enabled AND NOT EXISTS (
  SELECT 1 FROM receipts x
  WHERE x.day = d.day AND x.region = r.region AND x.state = 'READY'
)
ORDER BY d.day, r.region;`,
    alternatives: [{
      title: 'Subtract ready keys from expected keys',
      sql: `SELECT d.day, r.region FROM release_days d CROSS JOIN regions r WHERE r.enabled
EXCEPT
SELECT day, region FROM receipts WHERE state = 'READY'
ORDER BY day, region;`,
      note: 'EXCEPT removes duplicates. That is safe here because the expected side already has one row per required key.',
    }],
    mistake: ['any-receipt', 'Treated an attempt as readiness', " AND x.state = 'READY'", '', 'A failed or started attempt proves activity, not completion. Exclude an expected pair only on a matching READY receipt.'],
    hints: ['Build expected pairs without using receipts.', 'Limit the grid to enabled regions.', 'Ask whether each pair lacks a receipt with the required state.'],
    explanation: 'Generate the publishing grid independently. Test readiness at its two-column grain. A positive match removes the pair just once; a NULL region cannot match a required region.',
    performance: 'Filter the schedule and enabled regions before expanding the grid. A partial index on (day, region) for READY receipts can narrow the anti-join.',
    followUps: ['How would regional activation dates change the grid?', 'What if a later failure invalidates earlier readiness?', 'How can you bound the size of a backfill check?'],
    rubric: ['Generates absent pairs from expected inputs', 'Uses state and both keys without multiplying retries'],
    dialects: { snowflake: 'Use the same NOT EXISTS or EXCEPT between distinct key sets.', mysql: 'NOT EXISTS works throughout MySQL 8; EXCEPT needs 8.0.31 or later.' },
  }),

  problem({
    id: 'sql-f16', title: 'Select destinations supported at both ends', domain: 'replication', minutes: 12,
    concepts: ['set-ops', 'null-logic'],
    context: 'A migration can copy a stream only if the exporter and importer both support its destination and operations has not frozen it.',
    prompt: 'Return each non-NULL destination present in both export_support and import_support but absent from freezes. Ignore duplicate declarations and NULLs in every list. Return just destination in ascending order. Compare labels exactly.',
    primer: 'INTERSECT finds common rows; EXCEPT subtracts a set. Both discard duplicates by default. Parentheses make the intended set algebra explicit and protect it from differing vendor precedence rules.',
    tables: [
      table('export_support', 'destination text', 'One exporter declaration; nullable.'),
      table('import_support', 'destination text', 'One importer declaration; nullable.'),
      table('freezes', 'destination text', 'One temporary exclusion; nullable.'),
    ],
    sample: { export_support: [['lake'], ['lake'], ['store'], ['cache'], [null]], import_support: [['lake'], ['store'], ['index'], [null]], freezes: [['store'], [null]] },
    hidden: [
      ['Common NULL label and no freezes', { export_support: [[null], ['b'], ['a'], ['b']], import_support: [['b'], [null], ['b'], ['a']], freezes: [] }],
      ['Different case and repeated holds', { export_support: [['A'], ['X'], ['B']], import_support: [['a'], ['X'], ['C']], freezes: [['X'], ['X']] }],
    ],
    solution: `(SELECT destination FROM export_support WHERE destination IS NOT NULL
 INTERSECT
 SELECT destination FROM import_support)
EXCEPT
SELECT destination FROM freezes
ORDER BY destination;`,
    mistake: ['either-side', 'Accepted support on only one side', 'INTERSECT', 'UNION', 'UNION lists anything either end supports. A copy path needs both ends; intersect the support sets before removing freezes.'],
    hints: ['Think of each list as a set, not a count.', 'Remove NULL from one side before taking common values.', 'Subtract freezes from the intersection and sort the final set.'],
    explanation: 'Exclude unknown exporters, then intersect the two support lists. A NULL can no longer survive that intersection. EXCEPT removes every frozen destination without being poisoned by a NULL in the exclusion list.',
    performance: 'Set operators may hash or sort their inputs. Project only the destination key, and consider indexed EXISTS probes when one side is small.',
    followUps: ['How would you return a reason for each rejected destination?', 'Why is NOT IN risky for these lists?', 'What changes if support depends on a format version?'],
    rubric: ['Requires mutual support and removes holds', 'Produces a unique list without NULL labels'],
    dialects: { snowflake: 'EXCEPT is also called MINUS. Keep the intersection parenthesized.', mysql: 'Use INTERSECT and EXCEPT on 8.0.31+ with a case-sensitive collation, or use DISTINCT with EXISTS and NOT EXISTS.' },
  }),

  problem({
    id: 'sql-f17', title: 'Unpivot failed validation counters', domain: 'quality', minutes: 12,
    concepts: ['set-ops', 'select-filter', 'null-logic'],
    context: 'An old loader emits one wide row per batch. The alerting service accepts a separate incident for each positive error counter.',
    prompt: "Return batch_id, issue, failures for each positive counter. Map bad_dates to 'date', bad_keys to 'key', and bad_types to 'type'. Omit zero and NULL counters. Equal positive counts for different issues still produce separate rows. Sort by batch_id, issue ascending.",
    primer: 'Unpivoting turns columns into rows. Each SELECT can attach a constant label to one measure. UNION ALL stacks those projections by column position; one final ORDER BY applies to the entire output.',
    tables: [table('validation', 'batch_id int primary key, bad_dates int, bad_keys int, bad_types int', 'Nullable nonnegative counters; NULL means not tested.')],
    sample: { validation: [[4, null, 0, 2], [1, 3, 3, 0], [5, 0, null, 0], [2, 0, 1, null]] },
    hidden: [
      ['All three issues in one batch', { validation: [[9, 4, 4, 4], [8, 1, null, 2]] }],
      ['Untested and clean counters only', { validation: [[7, null, null, null], [3, 0, 0, 0]] }],
    ],
    solution: `SELECT batch_id, 'date' AS issue, bad_dates AS failures FROM validation WHERE bad_dates > 0
UNION ALL
SELECT batch_id, 'key', bad_keys FROM validation WHERE bad_keys > 0
UNION ALL
SELECT batch_id, 'type', bad_types FROM validation WHERE bad_types > 0
ORDER BY batch_id, issue;`,
    alternatives: [{
      title: 'Expand each row with LATERAL VALUES',
      sql: `SELECT v.batch_id, c.issue, c.failures
FROM validation v
CROSS JOIN LATERAL (VALUES ('date', v.bad_dates), ('key', v.bad_keys), ('type', v.bad_types)) c(issue, failures)
WHERE c.failures > 0
ORDER BY v.batch_id, c.issue;`,
      note: 'A row constructor can turn the three columns into three candidate rows in one read of the source.',
    }],
    mistake: ['include-clean', 'Emitted zero key counts', 'WHERE bad_keys > 0', 'WHERE bad_keys IS NOT NULL', 'A known count can be zero. A positive test distinguishes actual incidents from clean checks and also skips unknown counts.'],
    hints: ['Write the output for a single counter first.', 'Give each counter its own literal issue label.', 'Stack the three filtered projections, then sort once.'],
    explanation: 'Each projection emits a row only if its counter is positive. Stacking the branches allows several incidents for one batch, unlike a CASE expression that chooses just one label.',
    performance: 'UNION ALL avoids a global de-duplication but can read the table three times. A lateral row constructor trades those scans for per-row expansion.',
    followUps: ['What would an inverse pivot require?', 'How might you record a missing test separately?', 'What schema would make adding a counter cheaper?'],
    rubric: ['Outputs one row per positive issue', 'Keeps labels aligned with counters and filters zeros'],
    dialects: { snowflake: 'UNPIVOT supports a fixed list of columns; use aliases for issue labels and filter positive counts.', mysql: 'Use the UNION ALL form; set aliases in the first SELECT.' },
  }),

  problem({
    id: 'sql-f18', title: 'Build a deterministic release-blocker digest', domain: 'quality', minutes: 13,
    concepts: ['aggregation', 'conditional-agg', 'null-logic'],
    context: 'A notifier posts one summary per release seen in the check log. Repeated failures of a rule must not create noisy or unstable messages.',
    prompt: "Return release_id, blocked_by for every release present in checks, ordered by release_id ascending. List distinct non-NULL rule names with any FAIL row, alphabetically, joined by ', ' (comma and space). Return 'clear' if none. PASS rows do not retract failures.",
    primer: 'A filtered aggregate takes only qualifying rows while preserving the surrounding group. STRING_AGG joins text values; ordering inside the aggregate controls the list, while ordering outside controls release rows.',
    tables: [table('checks', 'release_id int, rule text, outcome text', 'Retried check results; nullable lowercase rule names contain no commas.')],
    sample: { checks: [[3, 'shape', 'PASS'], [1, 'volume', 'FAIL'], [1, 'key', 'FAIL'], [2, null, 'FAIL'], [1, 'volume', 'PASS'], [1, 'key', 'FAIL']] },
    hidden: [
      ['Repeated failures and mixed outcomes', { checks: [[8, 'z', 'FAIL'], [8, 'a', 'FAIL'], [8, 'm', 'FAIL'], [8, 'a', 'FAIL'], [8, 'z', 'PASS']] }],
      ['No named blocker in either release', { checks: [[6, null, 'FAIL'], [6, 'parse', 'SKIP'], [2, 'parse', 'PASS']] }],
    ],
    solution: `SELECT release_id,
       COALESCE(STRING_AGG(DISTINCT rule, ', ' ORDER BY rule)
                FILTER (WHERE outcome = 'FAIL'), 'clear') AS blocked_by
FROM checks
GROUP BY release_id
ORDER BY release_id;`,
    mistake: ['repeated-rules', 'Repeated the same blocker for retries', 'STRING_AGG(DISTINCT rule', 'STRING_AGG(rule', 'A retried check is another observation of the same blocker. Deduplicate by rule inside the release, not by the entire check row.'],
    hints: ['Group all checks, including releases that passed.', 'Restrict only the list aggregate to failures.', 'Order names inside the aggregate and give an empty list a fallback.'],
    explanation: 'Keep every release by grouping before filtering the aggregate. Within each group, retain unique named failures and sort them inside STRING_AGG. If no value was collected, use the clear label.',
    performance: 'Distinct ordered lists require per-group sorting or duplicate tracking. Pre-aggregate release and rule pairs when retry logs dwarf the number of rules.',
    followUps: ['How would latest-result-wins change the first step?', 'What if rule names themselves contain commas?', 'How would you cap the list while showing the number omitted?'],
    rubric: ['Includes clear releases without inventing names', 'Deduplicates and sorts within each digest'],
    dialects: { snowflake: 'Use LISTAGG WITHIN GROUP on distinct failing pairs and join to releases; account for an empty-string aggregate.', mysql: "Use GROUP_CONCAT(DISTINCT CASE WHEN outcome = 'FAIL' THEN rule END ORDER BY rule SEPARATOR ', ') and check group_concat_max_len." },
  }),
]
