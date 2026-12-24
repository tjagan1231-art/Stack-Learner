import { intermediateExercise as problem, table } from './sqlExtensionKit.mjs'

export const reportingPatterns = [
  problem({
    id: 'sql-i25', title: 'Publish storage subtotals without losing unknown regions', domain: 'capacity', minutes: 20,
    concepts: ['aggregation', 'null-logic', 'set-ops'],
    context: 'A storage report needs detail, regional subtotals and a fleet total. Real NULL regions must remain distinguishable from the total across all regions.',
    prompt: 'Return level_no, region, tier, bytes_used (sum of bytes) for levels 0 = each observed region/tier, 1 = each region with tier NULL, 2 = grand total with both keys NULL. Real NULL regions form a group. Include duplicate measurements and always emit a grand total (0 on empty input). Sort by level_no, region NULLS FIRST, tier ascending.',
    primer: 'GROUPING SETS runs several groupings over one input. GROUPING(column) returns 1 if the current grouping omits that column, even when a real input NULL looks identical in the displayed key. The empty grouping () gives one total.',
    tables: [table('objects', 'region text, tier text, bytes int', 'One measurement per object. Region may be NULL. Tier and byte size are known.')],
    sample: { objects: [['west', 'hot', 5], [null, 'cold', 7], ['east', 'hot', 12], ['west', 'cold', 1], ['west', 'hot', 5], [null, 'hot', 4]] },
    hidden: [
      ['Empty fleet still needs a zero grand total', { objects: [] }],
      ['Only an unassigned region with repeated sizes', { objects: [[null, 'cold', 8], [null, 'cold', 8], [null, 'hot', 0]] }],
    ],
    solution: `SELECT GROUPING(region) + GROUPING(tier) AS level_no,
       region, tier, COALESCE(SUM(bytes), 0) AS bytes_used
FROM objects
GROUP BY GROUPING SETS ((region, tier), (region), ())
ORDER BY level_no, region NULLS FIRST, tier;`,
    alternatives: [{
      title: 'Express the same prefix hierarchy with ROLLUP',
      sql: `SELECT GROUPING(region) + GROUPING(tier) AS level_no, region, tier,
       COALESCE(SUM(bytes), 0) AS bytes_used
FROM objects GROUP BY ROLLUP (region, tier)
ORDER BY level_no, region NULLS FIRST, tier;`,
      note: 'ROLLUP emits prefixes in the given order. Reversing the dimensions would produce tier totals, not region totals.',
    }],
    mistake: ['null-means-total', 'Misclassified the unknown region', 'GROUPING(region) + GROUPING(tier)', 'CASE WHEN region IS NULL THEN 2 WHEN tier IS NULL THEN 1 ELSE 0 END', 'A NULL region may be a real key or an omitted key. Use grouping metadata, not data values, to determine the level.'],
    hints: ['Write down exactly which keys each level retains.', 'A real NULL does not mean a dimension was omitted.', 'Add the two GROUPING flags and default an empty SUM to zero.'],
    explanation: 'Compute the two-key, one-key and zero-key groups. The number of omitted keys yields the requested level, distinguishing even an unknown-region subtotal from a grand total. COALESCE handles the empty fleet.',
    performance: 'Grouping sets let PostgreSQL reuse the input instead of running three independent scans. Check memory use when detail cardinality is high.',
    followUps: ['What would CUBE add?', 'How would you compute each tier’s share of its region?', 'Why must a consumer filter the level before summing this report?'],
    rubric: ['Produces exactly three grouping levels', 'Distinguishes unknown keys and totals, including empty input'],
    dialects: { snowflake: 'GROUPING SETS and GROUPING are supported. Specify NULLS FIRST to stabilize the output.', mysql: 'Use GROUP BY region, tier WITH ROLLUP on MySQL 8; sort in an outer query and handle empty input explicitly.' },
  }),

  problem({
    id: 'sql-i26', title: 'Find the shards behind the first 80% of traffic', domain: 'capacity', minutes: 23,
    concepts: ['running-totals', 'ranking', 'aggregation'],
    context: 'Capacity engineers migrate the largest shards first. They need the smallest set of whole size tiers covering at least 80% of each cluster’s traffic.',
    prompt: 'Sum bytes per cluster and shard. For each cluster, take size tiers from largest down through the first tier where cumulative bytes reach or exceed 80% of total. Include all ties at the boundary. Skip zero-total clusters. Return cluster_id, shard, shard_bytes, through_tier (cumulative bytes including all ties), ordered by cluster_id ascending, shard_bytes descending, shard ascending.',
    primer: 'A RANGE frame ending at CURRENT ROW includes all equal sort values. To decide whether a whole tier belongs, compare the cumulative total just before that tier with the target, not the total after it.',
    tables: [table('traffic', 'cluster_id int, shard text, bytes int', 'Each row is an additional nonnegative byte count, even when repeated.')],
    sample: { traffic: [[1, 'a', 30], [1, 'a', 30], [1, 'b', 15], [1, 'c', 15], [1, 'd', 10], [2, 'b', 20], [2, 'a', 80], [3, 'a', 0]] },
    hidden: [
      ['One shard alone exceeds the threshold', { traffic: [[7, 'x', 91], [7, 'a', 9], [7, 'b', 0], [8, 'a', 0]] }],
      ['Top tie lands exactly on the target', { traffic: [[2, 'c', 2], [2, 'b', 4], [2, 'a', 1], [2, 'a', 3], [1, 'z', 5], [1, 'x', 5]] }],
    ],
    solution: `WITH sizes AS (
  SELECT cluster_id, shard, SUM(bytes) AS shard_bytes
  FROM traffic GROUP BY cluster_id, shard
), tiers AS (
  SELECT *,
         SUM(shard_bytes) OVER (PARTITION BY cluster_id) AS total,
         SUM(shard_bytes) OVER (PARTITION BY cluster_id, shard_bytes) AS tier_bytes,
         SUM(shard_bytes) OVER (PARTITION BY cluster_id ORDER BY shard_bytes DESC
                                RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS through_tier
  FROM sizes
)
SELECT cluster_id, shard, shard_bytes, through_tier FROM tiers
WHERE through_tier - tier_bytes < total * 0.8
ORDER BY cluster_id, shard_bytes DESC, shard;`,
    mistake: ['stop-too-soon', 'Excluded the tier that crosses 80%', 'through_tier - tier_bytes < total * 0.8', 'through_tier <= total * 0.8 AND total > 0', 'Testing the after-tier sum drops a tier that overshoots, leaving the selected shards below target. Test whether more traffic was needed before the tier.'],
    hints: ['Compute one size per shard first.', 'Use only size in the cumulative window order so peers stay together.', 'Subtract the complete tied tier before comparing with 80%.'],
    explanation: 'Aggregate measurements, then calculate cluster total, tied-tier total and peer-aware prefix. Subtracting the tier leaves exactly the bytes in larger shards. A strict comparison includes the crossing tier, excludes the next after an exact hit, and naturally drops zero totals.',
    performance: 'Aggregate to shard grain before sorting. For highly repeated sizes, compute the prefix on grouped tiers and join it back to shard sizes.',
    followUps: ['How would a hard limit on the count of moved shards change the tie rule?', 'Why is a row-count percentile not enough?', 'What if a cluster has only zero-byte shards?'],
    rubric: ['Aggregates before ranking and handles each cluster separately', 'Keeps all peers at the threshold without an extra tier'],
    dialects: { snowflake: 'An explicit cumulative RANGE frame includes equal sizes. Filter window results with QUALIFY if desired.', mysql: 'MySQL 8 supports the unbounded RANGE frame; filter its output in a CTE or derived table.' },
  }),

  problem({
    id: 'sql-i27', title: 'Carry the last observed quota across sparse probes', domain: 'telemetry', minutes: 20,
    concepts: ['running-totals', 'null-logic'],
    context: 'Agents only send the current quota on refresh. Between refreshes, their heartbeat contains NULL. A refresh may lower the quota all the way to zero.',
    prompt: 'Return agent, seq, effective_quota for every heartbeat, ordered by agent, seq ascending. Use the most recent non-NULL quota at or before the row within that agent. Before the first refresh return NULL. Zero is a real refresh. Do not synthesize missing sequence numbers.',
    primer: 'In PostgreSQL, a running COUNT(value) advances only for a non-NULL value. Each count identifies a group starting at a real reading and continuing through the NULLs after it. An aggregate inside that group recovers the one known value.',
    tables: [table('heartbeats', 'agent text, seq int, quota int', 'Unique per agent and seq. Quota is nullable and may move in either direction.')],
    sample: { heartbeats: [['a', 2, 12], ['a', 1, null], ['a', 3, null], ['a', 4, 4], ['a', 8, null], ['b', 1, 0], ['b', 2, null]] },
    hidden: [
      ['Agent with no refresh and another beginning late', { heartbeats: [['x', 1, null], ['x', 2, null], ['y', 1, null], ['y', 3, 8]] }],
      ['Quota falls to zero and then rises', { heartbeats: [['q', 3, 90], ['q', 6, 0], ['q', 7, null], ['q', 9, 5], ['q', 10, null], ['q', 11, null]] }],
    ],
    solution: `WITH numbered AS (
  SELECT *, COUNT(quota) OVER (
    PARTITION BY agent ORDER BY seq ROWS UNBOUNDED PRECEDING
  ) AS refresh
  FROM heartbeats
)
SELECT agent, seq, MAX(quota) OVER (PARTITION BY agent, refresh) AS effective_quota
FROM numbered ORDER BY agent, seq;`,
    mistake: ['historical-max', 'Kept the largest quota ever seen', 'PARTITION BY agent, refresh', 'PARTITION BY agent ORDER BY seq ROWS UNBOUNDED PRECEDING', 'MAX over the full past cannot decrease. First isolate the group since the latest non-NULL observation, then take its sole known value.'],
    hints: ['Mark only rows with an actual refresh.', 'A cumulative count of known quotas identifies runs.', 'Take MAX within agent and run, not across the entire history.'],
    explanation: 'The non-NULL count labels the first reading and its following gaps with one group. Every positive group has one known quota. Group zero contains no known value, so MAX leaves leading NULLs intact.',
    performance: 'This avoids one history lookup per heartbeat. An ordered agent/sequence index can help the first window; the derived group may require another sort.',
    followUps: ['How would you expire values after a timeout?', 'How would you represent an explicit reset to unknown?', 'Which seed value is needed for a bounded daily refresh?'],
    rubric: ['Handles decreases and zero refreshes', 'Keeps leading NULLs and separates agents'],
    dialects: { snowflake: 'LAST_VALUE(quota) IGNORE NULLS works with an explicit frame ending at CURRENT ROW, not the partition end.', mysql: 'MySQL 8 does not implement IGNORE NULLS for LAST_VALUE; use the two-window grouping method.' },
  }),

  problem({
    id: 'sql-i28', title: 'Count distinct writers across overlapping report windows', domain: 'analytics', minutes: 19,
    concepts: ['moving-window', 'time-window-join', 'aggregation'],
    context: 'A warehouse adoption report is published only on selected dates. Adding daily user counts overstates adoption when a writer is active on several days.',
    prompt: "For every report_day return report_day, active_writers (distinct non-NULL writers with a 'WRITE' on that date or the two preceding calendar dates). Include days with zero writers. Ignore reads; repeated writes anywhere in the window count once per writer. Order by report_day ascending.",
    primer: 'A three-row frame is not a three-day window on a sparse calendar. Join each report date to its date range, then count unique writers inside that whole range. Keep activity predicates in the join so empty dates survive.',
    tables: [table('reports', 'report_day date primary key', 'Requested dates need not be consecutive.'), table('activity', 'day date, writer text, action text', 'One operation; writer may be NULL.')],
    sample: { reports: [['2026-06-08'], ['2026-06-03'], ['2026-06-04']], activity: [['2026-06-01', 'a', 'WRITE'], ['2026-06-02', 'a', 'WRITE'], ['2026-06-03', 'b', 'WRITE'], ['2026-06-04', 'c', 'WRITE'], ['2026-06-04', 'd', 'READ'], ['2026-06-08', null, 'WRITE']] },
    hidden: [
      ['Leap day, both edges and a future write', { reports: [['2024-03-01']], activity: [['2024-02-27', 'w', 'WRITE'], ['2024-02-28', 'x', 'WRITE'], ['2024-02-29', 'y', 'WRITE'], ['2024-03-01', 'x', 'WRITE'], ['2024-03-02', 'z', 'WRITE']] }],
      ['No activity and a discontinuous reporting calendar', { reports: [['2026-01-01'], ['2026-01-14']], activity: [] }],
    ],
    solution: `SELECT r.report_day, COUNT(DISTINCT a.writer) AS active_writers
FROM reports r
LEFT JOIN activity a ON a.day BETWEEN r.report_day - 2 AND r.report_day
                    AND a.action = 'WRITE'
GROUP BY r.report_day
ORDER BY r.report_day;`,
    mistake: ['count-events', 'Counted each writer once per event', 'COUNT(DISTINCT a.writer)', 'COUNT(a.writer)', 'A writer can appear many times on a single day or across adjacent days. Apply distinctness over the whole report window.'],
    hints: ['Use the report dates as the preserved side.', 'Join writes in an inclusive calendar interval.', 'Count non-NULL distinct writer keys per anchor date.'],
    explanation: 'The report calendar supplies exactly the required anchors. A left range join finds qualifying writes even on non-report days. COUNT(DISTINCT writer) removes repeats and ignores NULL, including the synthetic row for an empty window.',
    performance: 'Pre-deduplicating day-writer pairs can shrink the range join. Do not roll all the way up to daily counts, which lose cross-day membership.',
    followUps: ['How would this work over a trailing 72 hours?', 'Why can’t daily distinct counts simply be added?', 'Would a mergeable approximate sketch be acceptable here?'],
    rubric: ['Uses three calendar dates per requested anchor', 'Deduplicates across days while preserving empty anchors'],
    dialects: { snowflake: 'Use DATEADD(day, -2, report_day) for the lower bound.', mysql: 'Use DATE_SUB(report_day, INTERVAL 2 DAY) to avoid numeric date arithmetic.' },
  }),
  problem({
    id: 'sql-i29', title: 'Resolve due dates on regional work calendars', domain: 'support', minutes: 18,
    concepts: ['dates', 'ranking', 'joins'],
    context: 'Ticket deadlines are measured in local working days after intake. Calendars differ by region and are sometimes loaded only through month end.',
    prompt: 'Return ticket_id, due_day ordered by ticket_id ascending. Select the work_days-th open date for that region strictly after opened_on. Only dates marked is_open count. If the calendar has too few future open dates, return NULL. Multiple tickets may share a deadline.',
    primer: 'ROW_NUMBER can number candidate days independently for each ticket. The requested ordinal is input data, not a constant. Join the selected result back to the ticket list to retain deadlines that cannot yet be computed.',
    tables: [table('tickets', 'ticket_id int primary key, region text, opened_on date, work_days int', 'Positive number of working days promised.'), table('calendar', 'region text, day date, is_open boolean', 'Unique per region and date. Only recorded open days count.')],
    sample: { tickets: [[1, 'n', '2026-04-03', 2], [3, 's', '2026-04-03', 1], [2, 'n', '2026-04-06', 2]], calendar: [['n', '2026-04-03', true], ['n', '2026-04-04', false], ['n', '2026-04-06', true], ['n', '2026-04-07', true], ['s', '2026-04-04', true]] },
    hidden: [
      ['No region calendar or no later open day', { tickets: [[9, 'x', '2026-01-01', 1], [1, 'z', '2026-01-01', 1]], calendar: [['x', '2026-01-01', true], ['x', '2026-01-02', false]] }],
      ['Same opening date with distinct commitments', { tickets: [[8, 'd', '2025-12-30', 1], [7, 'd', '2025-12-30', 2], [6, 'd', '2025-12-31', 1]], calendar: [['d', '2026-01-02', true], ['d', '2025-12-31', true], ['d', '2026-01-01', false]] }],
    ],
    solution: `WITH candidates AS (
  SELECT t.ticket_id, c.day,
         ROW_NUMBER() OVER (PARTITION BY t.ticket_id ORDER BY c.day) AS n
  FROM tickets t JOIN calendar c
    ON c.region = t.region AND c.day > t.opened_on AND c.is_open
)
SELECT t.ticket_id, c.day AS due_day
FROM tickets t LEFT JOIN candidates c ON c.ticket_id = t.ticket_id AND c.n = t.work_days
ORDER BY t.ticket_id;`,
    alternatives: [{
      title: 'Seek a ticket-specific ordinal with LATERAL',
      sql: `SELECT t.ticket_id, d.day AS due_day
FROM tickets t
LEFT JOIN LATERAL (
  SELECT day FROM calendar
  WHERE region = t.region AND is_open AND day > t.opened_on
  ORDER BY day OFFSET (t.work_days - 1) LIMIT 1
) d ON true ORDER BY t.ticket_id;`,
      note: 'With a suitable partial calendar index, this can stop after a small number of open dates per ticket.',
    }],
    mistake: ['count-opening', 'Counted intake as the first work day', 'c.day > t.opened_on', 'c.day >= t.opened_on', 'The contract starts after intake even if the office was open that day. Make the lower bound strict.'],
    hints: ['Find open dates strictly after intake in the matching region.', 'Number those dates separately for each ticket.', 'Look up the requested ordinal with a left join.'],
    explanation: 'Create a timeline of eligible open days per ticket, excluding intake. Sort and number dates starting at one. Join the requested ordinal back to all tickets so an incomplete calendar produces NULL rather than a missing ticket.',
    performance: 'A broad range join can materialize many future dates. A calendar with an indexed business-day ordinal can replace repeated ranking with point lookups.',
    followUps: ['How would you handle half days?', 'How would you flag incomplete calendars separately?', 'How would a cutoff hour affect the first eligible day?'],
    rubric: ['Ranks future open dates per ticket and region', 'Preserves tickets with insufficient coverage'],
    dialects: { snowflake: 'A ROW_NUMBER CTE and a LEFT JOIN implement ticket-specific ordinals without correlated LIMIT.', mysql: 'Use the window version on MySQL 8; OFFSET generally expects a constant or parameter rather than a column.' },
  }),

  problem({
    id: 'sql-i30', title: 'Pair repeated handoffs by occurrence', domain: 'replication', minutes: 22,
    concepts: ['reconciliation', 'ranking', 'grain-fanout'],
    context: 'Each file can be sent several times without a common transfer ID. The receiving system guarantees FIFO within a file, but either log may be incomplete at the tail.',
    prompt: 'Within each file_name, pair the nth send in ascending send_id order with the nth receipt in ascending receipt_id order, numbering from 1. Return file_name, occurrence, send_id, receipt_id for all slots, using NULL for a missing partner. Keep every occurrence even if file names repeat. Order by file_name, occurrence ascending.',
    primer: 'Joining two repeated keys directly gives every combination. Assign an independent ROW_NUMBER on each side in business order. The original key and the ordinal together form a one-to-one join key; a FULL JOIN also preserves unmatched tails.',
    tables: [table('sent', 'send_id int primary key, file_name text', 'One row per send in source sequence.'), table('received', 'receipt_id int primary key, file_name text', 'Receipt sequence is independent of send IDs.')],
    sample: { sent: [[8, 'x'], [1, 'x'], [2, 'y'], [9, 'x']], received: [[4, 'x'], [3, 'z'], [7, 'x'], [5, 'y'], [9, 'y']] },
    hidden: [
      ['Receiver-only files and sparse IDs', { sent: [], received: [[22, 'a'], [1, 'b'], [10, 'a']] }],
      ['Equal ID values across unrelated files', { sent: [[18, 'a'], [7, 'b'], [2, 'a'], [11, 'a']], received: [[18, 'b'], [7, 'a'], [2, 'b'], [11, 'a']] }],
    ],
    solution: `WITH outbound AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY file_name ORDER BY send_id) AS occurrence
  FROM sent
), inbound AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY file_name ORDER BY receipt_id) AS occurrence
  FROM received
)
SELECT file_name, occurrence, send_id, receipt_id
FROM outbound FULL JOIN inbound USING (file_name, occurrence)
ORDER BY file_name, occurrence;`,
    mistake: ['lost-receipts', 'Dropped unmatched receipts', 'outbound FULL JOIN inbound', 'outbound LEFT JOIN inbound', 'A left join preserves only sends. An extra receipt or a file seen only at the receiver needs its own slot as well.'],
    hints: ['Number the two logs independently within each file.', 'Pair on file name plus the two ordinal positions.', 'Use a join that can preserve missing partners on either side.'],
    explanation: 'Ranking turns repeated names into unique file-slot keys in both logs. The full join pairs equal slots exactly once and supplies NULLs at either unmatched tail. USING exposes a common key even for receiver-only files.',
    performance: 'Indexes on (file_name, send_id) and (file_name, receipt_id) support ordered scans. Pairing after ranking avoids the quadratic combinations of a raw file-name join.',
    followUps: ['What if a receipt disappears in the middle?', 'Which durable identifier could remove the FIFO assumption?', 'How would you measure delay once timestamps are available?'],
    rubric: ['Ranks both logs in the specified order per file', 'Preserves every unmatched occurrence on both sides'],
    dialects: { snowflake: 'Use ROW_NUMBER and FULL OUTER JOIN on the composite occurrence key.', mysql: 'On MySQL 8 combine a left join with receiver-only rows via UNION ALL and an anti-join.' },
  }),

  problem({
    id: 'sql-i31', title: 'Trace downstream rebuilds through a cyclic catalog', domain: 'lineage', minutes: 23,
    concepts: ['recursive-cte', 'set-ops', 'dedup'],
    context: 'A scheduler receives a list of changed datasets and needs to invalidate their downstream outputs. Duplicate dependency edges, diamonds and catalog cycles are possible.',
    prompt: 'Return source_name, dependent once per distinct changed source and reachable downstream dataset (one or more upstream-to-downstream edges). Exclude each source from its own results even through a cycle. Another changed source may be its dependent. Sort by source_name, dependent ascending. Labels are case-sensitive.',
    primer: 'In PostgreSQL, recursive UNION removes previously seen rows, unlike UNION ALL. If the recursive state is just (source, node), a finite graph has a finite number of states. Adding an increasing depth to that state would defeat cycle termination.',
    tables: [table('changed', 'source_name text', 'Changes may repeat.'), table('lineage', 'upstream text, downstream text', 'Directed dependencies, including possible self-edges.')],
    sample: { changed: [['raw'], ['dim'], ['unused']], lineage: [['raw', 'dim'], ['raw', 'facts'], ['facts', 'mart'], ['dim', 'mart'], ['mart', 'dim'], ['raw', 'dim']] },
    hidden: [
      ['A self-edge and a cycle through the seed', { changed: [['a'], ['a'], ['z']], lineage: [['a', 'b'], ['b', 'a'], ['b', 'c'], ['z', 'z']] }],
      ['Independent roots share a downstream chain', { changed: [['x'], ['z']], lineage: [['x', 'j'], ['z', 'j'], ['j', 'm'], ['m', 'n'], ['other', 'x']] }],
    ],
    solution: `WITH RECURSIVE reach(source_name, dependent) AS (
  SELECT source_name, source_name FROM changed
  UNION
  SELECT r.source_name, l.downstream
  FROM reach r JOIN lineage l ON l.upstream = r.dependent
)
SELECT source_name, dependent FROM reach
WHERE source_name <> dependent
ORDER BY source_name, dependent;`,
    mistake: ['reverse-edge', 'Traced producers instead of consumers', 'l.downstream\n  FROM reach r JOIN lineage l ON l.upstream', 'l.upstream\n  FROM reach r JOIN lineage l ON l.downstream', 'For impact analysis follow edges out of the current node. Following incoming edges instead finds predecessors that do not need rebuilding.'],
    hints: ['Seed a pair for each changed source and itself.', 'Extend the current node to downstream neighbors, but retain the original source.', 'Deduplicate states during recursion and exclude the source itself only at output.'],
    explanation: 'The anchor places every source at its own node. Each iteration discovers a new source-dependent pair through an outgoing edge. UNION suppresses duplicate discoveries before the next iteration, so cycles stop and shared descendants appear once per source.',
    performance: 'Index outgoing edges by upstream. The visited-pair set can grow with sources times reachable nodes; batch the source list when the catalog is large.',
    followUps: ['How would you include the shortest hop count safely?', 'What if invalidation only follows materialized edges?', 'How could you precompute closure for frequent impact checks?'],
    rubric: ['Follows the correct edge direction for each root', 'Terminates on cycles and deduplicates multipath results'],
    dialects: { snowflake: 'Use recursive UNION ALL with a visited-path guard and deduplicate outputs; do not assume recursive UNION behavior.', mysql: 'MySQL 8 supports recursive UNION DISTINCT; ensure compatible seed and recursive column widths.' },
  }),

  problem({
    id: 'sql-i32', title: 'Compare a worker with its peers, not itself', domain: 'observability', minutes: 18,
    concepts: ['aggregation', 'null-logic', 'moving-window'],
    context: 'The stage monitor flags stragglers. A very slow task can raise its own group average enough to hide the problem.',
    prompt: 'For each measured worker compare elapsed_ms to the mean of the other measured workers in its stage. Return stage_id, worker_id, peer_avg_ms rounded to 2 decimals only when at least two other measurements exist and elapsed_ms is strictly greater than twice the unrounded peer mean. Ignore NULL readings; equal readings from distinct workers each count. Sort by stage_id, worker_id ascending.',
    primer: 'An explicit full-partition frame with EXCLUDE CURRENT ROW can calculate a peer statistic for each row. It excludes exactly one worker, not all equal-valued peers. COUNT(column) and AVG(column) both ignore NULL measurements.',
    tables: [table('workers', 'stage_id int, worker_id int, elapsed_ms int', 'One row per stage/worker. Elapsed time is nullable and nonnegative.')],
    sample: { workers: [[1, 1, 10], [1, 2, 10], [1, 3, 25], [1, 4, null], [2, 1, 100], [2, 2, 2], [3, 1, 20], [3, 2, 10], [3, 3, 10]] },
    hidden: [
      ['Missing workers cannot satisfy minimum support', { workers: [[4, 7, 100], [4, 4, 1], [4, 2, null], [4, 3, null]] }],
      ['Zero and fractional peer means', { workers: [[2, 7, 1], [2, 4, 0], [2, 2, 0], [1, 5, 5], [1, 1, 2], [1, 3, 2], [1, 6, 3]] }],
    ],
    solution: `WITH peers AS (
  SELECT *, AVG(elapsed_ms) OVER w AS peer_mean, COUNT(elapsed_ms) OVER w AS peer_n
  FROM workers
  WINDOW w AS (PARTITION BY stage_id ROWS BETWEEN UNBOUNDED PRECEDING
               AND UNBOUNDED FOLLOWING EXCLUDE CURRENT ROW)
)
SELECT stage_id, worker_id, ROUND(peer_mean, 2) AS peer_avg_ms
FROM peers
WHERE peer_n >= 2 AND elapsed_ms > 2 * peer_mean
ORDER BY stage_id, worker_id;`,
    alternatives: [{
      title: 'Subtract one observation from stage totals',
      sql: `WITH measured AS (
  SELECT *, (SUM(elapsed_ms) OVER w - elapsed_ms)::numeric AS other_ms,
         COUNT(*) OVER w - 1 AS other_n
  FROM workers WHERE elapsed_ms IS NOT NULL
  WINDOW w AS (PARTITION BY stage_id)
)
SELECT stage_id, worker_id, ROUND(other_ms / NULLIF(other_n, 0), 2) AS peer_avg_ms
FROM measured WHERE other_n >= 2 AND elapsed_ms * other_n > 2 * other_ms
ORDER BY stage_id, worker_id;`,
      note: 'Subtracting one count and its duration gives the same leave-one-out mean without re-evaluating excluded frames.',
    }],
    mistake: ['self-baseline', 'Included the worker in its own benchmark', ' EXCLUDE CURRENT ROW', '', 'The candidate raises its own threshold and supplies one of the required peers. Exclude only that row before counting and averaging.'],
    hints: ['Partition comparisons by stage, not by duration.', 'Use a full frame excluding only the current row or subtract it from totals.', 'Check minimum peer count and the strict comparison before rounding.'],
    explanation: 'Compute the average and support from the same peer frame. Missing durations cannot increase support or pass the comparison. The strict test uses full precision; only the displayed peer average is rounded.',
    performance: 'Exclusion frames can be expensive for large stages. For additive measures, partition totals minus the current row avoid repeatedly traversing the frame.',
    followUps: ['How would a peer median change the calculation?', 'Why might tasks in one stage be incomparable?', 'Should missing measurements generate their own alert?'],
    rubric: ['Excludes exactly one worker and requires two known peers', 'Applies the strict threshold before rounding'],
    dialects: { snowflake: 'Use partition SUM and COUNT minus the current non-NULL reading rather than EXCLUDE CURRENT ROW.', mysql: 'MySQL 8 has no frame exclusion; subtract one measured value and one count from partition totals.' },
  }),

  problem({
    id: 'sql-i33', title: 'Sample a fair round-robin review queue', domain: 'quality', minutes: 17,
    concepts: ['ranking', 'select-filter', 'null-logic'],
    context: 'Reviewers have room for only five rejected files. A busy source should not fill the whole queue while other sources wait.',
    prompt: 'Only unreviewed files are eligible. Within each source, number eligible files from 1 by severity descending (NULL last), then file_id ascending. Return at most five rows of file_id, source, turn_no by taking turn 1 across sources, then turn 2, and so on; within each turn use source ascending. Keep separate files even at the same severity.',
    primer: 'There are two distinct orders: a window order that assigns each source its local queue positions, and a final order that interleaves those positions. A global LIMIT applies after interleaving, not per source.',
    tables: [table('rejections', 'file_id int primary key, source text, severity int, reviewed boolean', 'A NULL severity is lower priority than any known severity.')],
    sample: { rejections: [[1, 'a', 8, false], [2, 'a', 8, false], [3, 'a', 7, false], [4, 'a', 10, true], [5, 'b', null, false], [6, 'b', 1, false], [7, 'c', 3, false]] },
    hidden: [
      ['More sources than review slots', { rejections: [[1, 'z', 100, false], [2, 'b', 9, false], [3, 'a', null, false], [4, 'y', 0, false], [5, 'd', 2, false], [6, 'c', 3, false]] }],
      ['Fewer than five eligible files with tied unknown severities', { rejections: [[5, 'q', null, false], [2, 'q', null, false], [4, 'q', -1, false], [7, 'r', 9, true]] }],
    ],
    solution: `SELECT file_id, source,
       ROW_NUMBER() OVER (PARTITION BY source ORDER BY severity DESC NULLS LAST, file_id) AS turn_no
FROM rejections
WHERE NOT reviewed
ORDER BY turn_no, source
LIMIT 5;`,
    mistake: ['queue-by-source', 'Drained one source before the next', 'ORDER BY turn_no, source', 'ORDER BY source, turn_no', 'Putting source first undoes the rotation and allows one producer to dominate the global limit. Sort primarily by local turn.'],
    hints: ['Filter reviewed files before assigning positions.', 'Break severity ties with the unique file ID.', 'Interleave local positions before taking the global limit.'],
    explanation: 'Remove already reviewed files, then assign consecutive positions within each source. Sorting on position first gives every source one chance before any gets a second. Source order determines which files fit in a partial final round.',
    performance: 'A partial index on (source, severity DESC NULLS LAST, file_id) for unreviewed files can supply the window order. The final interleave still needs its own ordering.',
    followUps: ['How could the starting source rotate between polls?', 'How would you implement weighted fairness?', 'What if a file becomes reviewed while the page is open?'],
    rubric: ['Ranks only pending files with deterministic local ties', 'Interleaves sources before applying the global capacity'],
    dialects: { snowflake: 'ROW_NUMBER supports NULLS LAST in the window order; use a final ORDER BY and LIMIT.', mysql: 'Sort by severity IS NULL, severity DESC, file_id inside the MySQL 8 window.' },
  }),
]
