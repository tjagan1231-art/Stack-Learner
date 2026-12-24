import { advancedExercise as problem, table } from './sqlExtensionKit.mjs'

export const temporalOps = [
  problem({
    id: 'sql-a08', title: 'Coalesce nested maintenance windows after clipping', domain: 'reliability', minutes: 28,
    concepts: ['gaps-islands', 'running-totals', 'null-logic'],
    context: 'A reliability dashboard must not add downtime twice when maintenance tickets overlap. A long ticket can contain several shorter tickets.',
    prompt: 'For each service clip maintenance to the audit day [0, 1440) in minutes; a NULL end continues past the day. Discard empty intersections. Merge overlapping or touching intervals, including duplicates. Return service, start_min, end_min, duration_min once per maximal merged interval, ordered by service, start_min ascending.',
    primer: 'For interval islands, the previous row’s end may not be the farthest end reached. Sort by start and compare each start with the maximum end over all earlier rows. A running count of genuine gaps becomes the island key.',
    tables: [table('maintenance', 'ticket int primary key, service text, start_min int, end_min int', 'Half-open intervals relative to midnight. A known end is after its start; NULL means still open.')],
    sample: { maintenance: [[1, 'api', -10, 100], [2, 'api', 10, 20], [3, 'api', 80, 120], [4, 'api', 120, 125], [5, 'api', 1400, null], [6, 'db', 30, 60], [7, 'db', 30, 60], [8, 'db', 1440, 1500]] },
    hidden: [
      ['No positive overlap with the audit day', { maintenance: [[9, 'x', -70, 0], [1, 'x', 1500, null], [5, 'y', 1440, 1441]] }],
      ['Equal starts, a contained gap illusion and a real gap', { maintenance: [[4, 'x', 2, 90], [1, 'x', 2, 12], [3, 'x', 21, 30], [6, 'x', 80, 99], [7, 'x', 100, 1700], [2, 'y', -1, null]] }],
    ],
    solution: `WITH clipped AS (
  SELECT ticket, service, GREATEST(start_min, 0) AS lo,
         LEAST(COALESCE(end_min, 1440), 1440) AS hi
  FROM maintenance
), frontier AS (
  SELECT *, MAX(hi) OVER (PARTITION BY service ORDER BY lo, ticket
                          ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prior_end
  FROM clipped WHERE lo < hi
), grouped AS (
  SELECT *, SUM(CASE WHEN prior_end IS NULL OR lo > prior_end THEN 1 ELSE 0 END)
            OVER (PARTITION BY service ORDER BY lo, ticket ROWS UNBOUNDED PRECEDING) AS island
  FROM frontier
)
SELECT service, MIN(lo) AS start_min, MAX(hi) AS end_min, MAX(hi) - MIN(lo) AS duration_min
FROM grouped GROUP BY service, island
ORDER BY service, start_min;`,
    mistake: ['previous-end', 'Used only the previous ticket end', 'MAX(hi) OVER (PARTITION BY service ORDER BY lo, ticket\n                          ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)', 'LAG(hi) OVER (PARTITION BY service ORDER BY lo, ticket)', 'A short nested ticket can end before the next start while an older ticket still covers it. Compare with the farthest end reached before the row.'],
    hints: ['Clip to the day before looking for gaps.', 'Compute the prior maximum end excluding the current row.', 'Start an island only on a strict gap, then collapse by its running ID.'],
    explanation: 'Clip first to eliminate off-day tickets. In start order the prior maximum end summarizes all earlier coverage. Only a start beyond it breaks continuity. Number those breaks and reduce each island to its extreme endpoints; a repeated ticket cannot add minutes.',
    performance: 'Two windows share the same deterministic order. Prune intervals outside the day before sorting in a large archive; avoid generating one row per minute.',
    followUps: ['How would touching intervals remain separate?', 'What does summing ticket durations overstate?', 'How could a late ticket merge two previously settled islands?'],
    rubric: ['Clips positive intersections and handles open ends', 'Uses a running frontier for nesting and adjacency', 'Returns maximal disjoint spans'],
    dialects: { snowflake: 'Use the same explicit ROWS frames and COALESCE the open end before LEAST.', mysql: 'MySQL 8 supports both windows. GREATEST and LEAST propagate NULL, so normalize open ends first.' },
  }),

  problem({
    id: 'sql-a09', title: 'Measure peak concurrency and time at peak', domain: 'capacity', minutes: 30,
    concepts: ['set-ops', 'running-totals', 'lag-lead', 'dates'],
    context: 'A compute pool is billed on peak simultaneous jobs. Operators also need to distinguish a short spike from a sustained peak.',
    prompt: 'Jobs run on [started_at, stopped_at); a NULL stop means running through 2026-07-01 12:00 UTC. Truncate later stops at that cutoff and ignore jobs starting at or after it. Per pool with a positive run interval return pool, peak_jobs, first_peak_at, peak_seconds (total seconds across all spans at peak). Treat simultaneous stops and starts as one boundary. Count distinct jobs even with identical times. Order by pool ascending.',
    primer: 'Sweep a timeline by emitting +1 at each start and −1 at each end. Combine simultaneous deltas first. The prefix sum at a timestamp then describes the entire half-open interval from that timestamp to the next boundary.',
    tables: [table('jobs', 'job_id int primary key, pool text, started_at timestamp, stopped_at timestamp', 'UTC seconds. Non-NULL stops are strictly later than starts.')],
    sample: { jobs: [[1, 'a', '2026-07-01 09:00', '2026-07-01 10:00'], [2, 'a', '2026-07-01 09:30', '2026-07-01 10:30'], [3, 'a', '2026-07-01 10:00', '2026-07-01 10:15'], [4, 'a', '2026-07-01 10:20', '2026-07-01 10:40'], [5, 'b', '2026-07-01 11:55', null], [6, 'b', '2026-07-01 12:00', null]] },
    hidden: [
      ['Coincident jobs and a handoff without overlap', { jobs: [[1, 'x', '2026-07-01 11:00', '2026-07-01 11:30'], [2, 'x', '2026-07-01 11:00', '2026-07-01 11:30'], [3, 'x', '2026-07-01 11:30', '2026-07-01 13:00']] }],
      ['Separated equal peaks and a future-only pool', { jobs: [[8, 'a', '2026-07-01 11:00', '2026-07-01 11:00:05'], [9, 'a', '2026-07-01 11:59:57', null], [7, 'b', '2026-07-01 13:00', null]] }],
    ],
    solution: `WITH runs AS (
  SELECT pool, started_at,
         LEAST(COALESCE(stopped_at, TIMESTAMP '2026-07-01 12:00'),
               TIMESTAMP '2026-07-01 12:00') AS finish
  FROM jobs WHERE started_at < TIMESTAMP '2026-07-01 12:00'
), changes AS (
  SELECT pool, started_at AS t, 1 AS delta FROM runs
  UNION ALL
  SELECT pool, finish, -1 FROM runs
), spans AS (
  SELECT pool, t, LEAD(t) OVER w AS next_t,
         SUM(SUM(delta)) OVER w AS running
  FROM changes GROUP BY pool, t
  WINDOW w AS (PARTITION BY pool ORDER BY t)
), scored AS (
  SELECT *, MAX(running) OVER (PARTITION BY pool) AS peak_jobs
  FROM spans WHERE next_t IS NOT NULL
)
SELECT pool, peak_jobs, MIN(t) AS first_peak_at,
       SUM(EXTRACT(EPOCH FROM next_t - t))::bigint AS peak_seconds
FROM scored WHERE running = peak_jobs
GROUP BY pool, peak_jobs ORDER BY pool;`,
    mistake: ['collapsed-starts', 'Collapsed simultaneous job boundaries', 'UNION ALL', 'UNION', 'Two distinct jobs can contribute identical +1 rows. Preserve both events, then sum their deltas per instant. Removing duplicates first loses concurrency.'],
    hints: ['Cap stops and emit two changes per included job.', 'Group deltas by pool and timestamp before the running total.', 'Compute each span’s length with LEAD, then aggregate all spans at the pool maximum.'],
    explanation: 'After clipping, stack starts and stops without deduplication. The inner sum nets simultaneous changes; its window sum gives the active count until the next change. Find the maximum over those positive-length spans and sum all matching durations, retaining the first start.',
    performance: 'A sweep sorts two endpoints per job rather than joining every overlapping pair. Aggregate equal timestamps before windowing when schedules are highly synchronized.',
    followUps: ['How would you report time over a pool limit?', 'How would capacity units rather than job counts change the deltas?', 'How would you seed a lower observation bound?'],
    rubric: ['Nets half-open boundaries without losing simultaneous jobs', 'Clips at the cutoff and sums all peak spans'],
    dialects: { snowflake: 'Use DATEDIFF(second, t, next_t) and explicit OVER clauses.', mysql: 'Use TIMESTAMPDIFF(SECOND, t, next_t) on MySQL 8; keep the grouped change stage.' },
  }),

  problem({
    id: 'sql-a10', title: 'Stop the SLA clock outside staffed shifts', domain: 'support', minutes: 26,
    concepts: ['time-window-join', 'dates', 'aggregation', 'null-logic'],
    context: 'A support team promises resolution in staffed minutes. Tickets can cross several shifts, and unresolved tickets must be measured at the same audit instant.',
    prompt: 'For every ticket measure [opened_at, resolved_at) capped at 2026-09-03 12:00 UTC (use the cap for NULL). Count only minutes inside its queue’s non-overlapping staffed shifts [on_at, off_at). Future or uncovered tickets get 0. Return ticket_id, staffed_minutes, breached (boolean: strictly more than budget_min), ordered by ticket_id ascending.',
    primer: 'Two half-open intervals overlap if each starts before the other ends. The intersection starts at the later start and ends at the earlier end. Sum these lengths only when the shift intervals are disjoint; otherwise merge shifts first.',
    tables: [
      table('tickets', 'ticket_id int primary key, queue text, opened_at timestamp, resolved_at timestamp, budget_min int', 'Whole UTC minutes; nullable resolution after opening. Budgets are nonnegative.'),
      table('shifts', 'queue text, on_at timestamp, off_at timestamp', 'Positive, disjoint whole-minute UTC intervals per queue. Touching shifts allowed.'),
    ],
    sample: {
      tickets: [[1, 'a', '2026-09-02 16:30', '2026-09-03 09:30', 60], [2, 'a', '2026-09-03 11:00', null, 45], [3, 'b', '2026-09-03 10:00', null, 10], [4, 'a', '2026-09-02 17:00', '2026-09-03 09:00', 0]],
      shifts: [['a', '2026-09-02 09:00', '2026-09-02 17:00'], ['a', '2026-09-03 09:00', '2026-09-03 17:00']],
    },
    hidden: [
      ['Ticket opens after cutoff within a shift', { tickets: [[7, 'q', '2026-09-03 13:00', null, 0], [9, 'q', '2026-09-03 11:40', '2026-09-03 13:30', 20]], shifts: [['q', '2026-09-03 09:00', '2026-09-03 18:00']] }],
      ['Adjacent shifts and a different queue at the same time', { tickets: [[2, 'x', '2026-09-01 10:15', '2026-09-01 11:45', 89], [4, 'y', '2026-09-01 10:00', '2026-09-01 10:30', 31]], shifts: [['x', '2026-09-01 10:00', '2026-09-01 11:00'], ['x', '2026-09-01 11:00', '2026-09-01 12:00'], ['y', '2026-09-01 09:00', '2026-09-01 17:00']] }],
    ],
    solution: `WITH bounded AS (
  SELECT *, LEAST(COALESCE(resolved_at, TIMESTAMP '2026-09-03 12:00'),
                  TIMESTAMP '2026-09-03 12:00') AS stop_at
  FROM tickets
), usage AS (
  SELECT t.ticket_id, t.budget_min,
         COALESCE(SUM(EXTRACT(EPOCH FROM LEAST(t.stop_at, s.off_at)
                             - GREATEST(t.opened_at, s.on_at)) / 60)
                  FILTER (WHERE s.queue IS NOT NULL), 0)::bigint AS staffed_minutes
  FROM bounded t LEFT JOIN shifts s
    ON s.queue = t.queue AND t.opened_at < t.stop_at
   AND s.on_at < t.stop_at AND s.off_at > t.opened_at
  GROUP BY t.ticket_id, t.budget_min
)
SELECT ticket_id, staffed_minutes, staffed_minutes > budget_min AS breached
FROM usage ORDER BY ticket_id;`,
    mistake: ['entire-shift', 'Charged the entire overlapping shift', 'LEAST(t.stop_at, s.off_at)\n                             - GREATEST(t.opened_at, s.on_at)', 's.off_at - s.on_at', 'The shift only supplies availability. Clip the overlap to the ticket edges and audit cutoff before measuring elapsed time.'],
    hints: ['Cap every ticket at the same audit time.', 'Use a left join with strict overlap and a positive ticket interval.', 'Only sum actual matches; PostgreSQL LEAST and GREATEST can ignore NULL arguments.'],
    explanation: 'First bound the ticket interval. Join same-queue shifts that overlap it and compute each intersection, not its whole shift. Exclude synthetic left-join rows from the sum and default to zero. An exact budget match remains compliant.',
    performance: 'Filter shifts by the reporting horizon and queue. A range index can accelerate overlap searches; generating a minute grid is unnecessary.',
    followUps: ['How would overlapping shift records affect billing?', 'How would you subtract customer-paused periods?', 'Should a reopened ticket share the old budget?'],
    rubric: ['Clips every shift and excludes synthetic matches', 'Preserves unresolved, future and uncovered tickets', 'Uses a strict breach threshold'],
    dialects: { snowflake: 'Use DATEDIFF(minute, GREATEST(...), LEAST(...)) inside a conditional SUM.', mysql: 'Use TIMESTAMPDIFF(MINUTE, overlap_start, overlap_end) and CASE instead of aggregate FILTER.' },
  }),

  problem({
    id: 'sql-a11', title: 'Subtract planned maintenance from outage timelines', domain: 'reliability', minutes: 32,
    concepts: ['time-window-join', 'lag-lead', 'anti-join', 'set-ops'],
    context: 'Only unplanned parts of each outage count against availability. Planned windows may overlap one another, so subtracting their individual durations can give negative results.',
    prompt: 'For each outage independently, remove every portion covered by at least one planned window for the same service. All intervals are half-open minute offsets [lo, hi). Return outage_id, unplanned_from, unplanned_to for each remaining maximal positive interval, ordered by outage_id, unplanned_from ascending. Duplicate plans have no extra effect; omit fully covered outages.',
    primer: 'Coverage can change only at an endpoint. Cut an outage at all interior plan boundaries, use LEAD to form elementary intervals, then test coverage at each left endpoint. Working with boundaries avoids expanding a long interval into individual minutes.',
    tables: [table('outages', 'outage_id int primary key, service text, lo int, hi int', 'Each outage has lo < hi.'), table('planned', 'service text, lo int, hi int', 'Positive intervals in the same minute coordinate system; may repeat or overlap.')],
    sample: { outages: [[1, 'api', 5, 50], [2, 'api', 11, 13], [3, 'db', 0, 10]], planned: [['api', 0, 8], ['api', 10, 16], ['api', 14, 20], ['api', 25, 30], ['api', 44, 80], ['db', 10, 11]] },
    hidden: [
      ['Duplicate plans, adjacency and a nested exclusion', { outages: [[8, 'a', 0, 100]], planned: [['a', 10, 40], ['a', 10, 40], ['a', 40, 70], ['a', 50, 60], ['b', 0, 100]] }],
      ['Independent outages with no applicable boundaries', { outages: [[3, 'a', 2, 6], [4, 'b', 2, 6], [9, 'b', 4, 9]], planned: [['a', 0, 20], ['b', 0, 2], ['b', 9, 11]] }],
    ],
    solution: `WITH cuts AS (
  SELECT outage_id, service, lo AS t FROM outages
  UNION
  SELECT outage_id, service, hi FROM outages
  UNION
  SELECT o.outage_id, o.service, b.t
  FROM outages o JOIN planned p ON p.service = o.service
  CROSS JOIN LATERAL (VALUES (p.lo), (p.hi)) b(t)
  WHERE b.t > o.lo AND b.t < o.hi
), segments AS (
  SELECT *, LEAD(t) OVER (PARTITION BY outage_id ORDER BY t) AS next_t
  FROM cuts
)
SELECT outage_id, t AS unplanned_from, next_t AS unplanned_to
FROM segments s
WHERE next_t IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM planned p
  WHERE p.service = s.service AND p.lo <= s.t AND s.t < p.hi
)
ORDER BY outage_id, unplanned_from;`,
    mistake: ['inclusive-plan-end', 'Made the plan end inclusive', 's.t < p.hi', 's.t <= p.hi', 'At a plan end coverage has already stopped. Including that endpoint drops the entire following segment even when no other plan covers it.'],
    hints: ['Start with both outage endpoints even when there are no plans.', 'Add distinct plan edges strictly inside each outage and order them.', 'Test the start of each positive segment with a half-open NOT EXISTS check.'],
    explanation: 'Union the two outage endpoints with interior plan boundaries. Adjacent distinct cuts define segments of constant coverage. A segment survives exactly when its left endpoint is outside every plan. Every internal cut bounds a plan on at least one side, so surviving segments are already maximal.',
    performance: 'This scales with relevant endpoints rather than outage duration. Add an overlap predicate or range index to restrict the plan candidates for services with extensive history.',
    followUps: ['How could PostgreSQL multiranges simplify subtraction?', 'What if touching windows must be audited separately?', 'How would you combine overlapping outage tickets for fleet-wide availability?'],
    rubric: ['Splits at distinct relevant boundaries', 'Handles nested, duplicate and outside plans without double subtraction', 'Uses half-open semantics and drops empty output'],
    dialects: { snowflake: 'Use separate UNION branches for plan starts and ends, then LEAD over the cuts.', mysql: 'MySQL 8 can union the four endpoint projections and apply a window plus NOT EXISTS.' },
  }),
  problem({
    id: 'sql-a12', title: 'Replay a price as it was known at quote time', domain: 'warehousing', minutes: 32,
    concepts: ['asof-join', 'dedup', 'ranking', 'dim-lookup'],
    context: 'A backdated price correction must not leak into an earlier audit. A retraction cancels one effective date, so a previous price can become applicable again.',
    prompt: "For every quote, consider edits for its sku with effective_on <= service_day and recorded_at <= known_at. Within each effective_on keep the latest recorded_at, then greatest edit_id. A winning VOID cancels that date, not the entire sku. Of surviving SET dates choose the latest. Return quote_id, effective_on, cents in quote_id order ascending; no price means two NULLs.",
    primer: 'Business time determines which dates could apply. Knowledge time determines which edits were visible. Reduce revisions within each eligible effective date before choosing among dates. Filtering voids before that reduction can resurrect a canceled version.',
    tables: [
      table('quotes', 'quote_id int primary key, sku text, service_day date, known_at timestamp', 'Audit requests; known_at is UTC.'),
      table('edits', 'edit_id int primary key, sku text, effective_on date, recorded_at timestamp, op text, cents int', 'SET has a known price including zero; VOID has NULL cents. UTC recording time.'),
    ],
    sample: {
      quotes: [[1, 'a', '2026-05-20', '2026-05-10'], [2, 'a', '2026-05-20', '2026-05-15'], [3, 'a', '2026-05-20', '2026-06-01'], [4, 'b', '2026-05-20', '2026-06-01']],
      edits: [[1, 'a', '2026-05-01', '2026-04-01', 'SET', 100], [2, 'a', '2026-05-15', '2026-05-02', 'SET', 130], [3, 'a', '2026-05-15', '2026-05-15', 'SET', 125], [4, 'a', '2026-05-15', '2026-05-30', 'VOID', null], [5, 'a', '2026-06-01', '2026-05-01', 'SET', 90]],
    },
    hidden: [
      ['Tied edit times and reinstatement after a void', { quotes: [[7, 'p', '2026-01-01', '2026-01-03'], [2, 'p', '2026-01-01', '2026-01-04']], edits: [[3, 'p', '2026-01-01', '2026-01-03', 'VOID', null], [2, 'p', '2026-01-01', '2026-01-03', 'SET', 4], [4, 'p', '2026-01-01', '2026-01-04', 'SET', 0]] }],
      ['A newer recording revises an older business date', { quotes: [[8, 'p', '2026-02-01', '2026-03-01'], [5, 'p', '2026-01-31', '2026-03-01']], edits: [[1, 'p', '2026-02-01', '2026-01-05', 'SET', 7], [2, 'p', '2026-01-01', '2026-02-20', 'SET', 3]] }],
    ],
    solution: `WITH visible AS (
  SELECT q.quote_id, e.effective_on, e.op, e.cents,
         ROW_NUMBER() OVER (PARTITION BY q.quote_id, e.effective_on
                            ORDER BY e.recorded_at DESC, e.edit_id DESC) AS rev
  FROM quotes q JOIN edits e ON e.sku = q.sku
    AND e.effective_on <= q.service_day AND e.recorded_at <= q.known_at
), options AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY quote_id ORDER BY effective_on DESC) AS choice
  FROM visible WHERE rev = 1 AND op = 'SET'
)
SELECT q.quote_id, p.effective_on, p.cents
FROM quotes q LEFT JOIN options p ON p.quote_id = q.quote_id AND p.choice = 1
ORDER BY q.quote_id;`,
    mistake: ['future-edit', 'Used information recorded after the audit', ' AND e.recorded_at <= q.known_at', '', 'A backdated correction can be effective for the service day but still unknown to the quoting system. Apply both time limits before ranking any edit.'],
    hints: ['Filter on business date and knowledge time independently.', 'Choose the visible revision for each quote and effective date, then discard VOID winners.', 'Rank surviving dates and join the best option back to all quotes.'],
    explanation: 'The first ranking reconstructs the revision history each request could see. Remove effective dates whose winning edit retracts them. The second ranking finds the latest remaining business date, not the most recently recorded edit. A left join preserves unmatched quotes.',
    performance: 'History can fan out per request. Restrict edits by SKU and both cutoffs, and consider indexing (sku, effective_on, recorded_at, edit_id) or materializing common audit cuts.',
    followUps: ['How is this different from a current-price join?', 'What if VOID instead means no service from that date?', 'How would you store the winning edit for audit reproducibility?'],
    rubric: ['Applies both clocks before choosing revisions', 'Cancels only the affected date and falls back correctly', 'Preserves ties and missing prices deterministically'],
    dialects: { snowflake: 'Use two separate QUALIFY stages so retractions take effect between the two rankings.', mysql: 'MySQL 8 supports both ROW_NUMBER stages in CTEs; use a left join for quotes with no price.' },
  }),

  problem({
    id: 'sql-a13', title: 'Compress corrected snapshots into validity periods', domain: 'warehousing', minutes: 30,
    concepts: ['scd2', 'dedup', 'lag-lead', 'null-logic'],
    context: 'Nightly plan extracts contain unchanged accounts and same-day corrections. Reporting needs a compact history, not a new dimension row for every extract.',
    prompt: 'Per account_id and day keep the highest revision (exact replays agree). Starting with the first observation, emit a version only when plan differs from the preceding observed day, treating NULL as a real state. Missing days imply no change. Return account_id, plan, valid_from, valid_to (exclusive next change day, NULL for current) sorted by account_id, valid_from ascending.',
    primer: 'Version construction has three distinct grains: raw revisions, one snapshot per observed day, then true change points. Applying LEAD at the snapshot grain ends a version on the next extract instead of the next change.',
    tables: [table('snapshots', 'account_id int, day date, revision int, plan text', 'A day/revision identifies one nullable plan within an account. Replay rows can repeat.')],
    sample: { snapshots: [[1, '2026-02-01', 1, 'trial'], [1, '2026-02-02', 1, 'paid'], [1, '2026-02-02', 2, 'trial'], [1, '2026-02-10', 1, 'paid'], [1, '2026-02-12', 1, 'paid'], [1, '2026-02-15', 1, 'trial'], [2, '2026-02-03', 1, null], [2, '2026-02-04', 1, 'free']] },
    hidden: [
      ['Unknown to unknown, then a change back to unknown', { snapshots: [[3, '2026-03-01', 1, null], [3, '2026-03-04', 1, null], [3, '2026-03-10', 1, 'p'], [3, '2026-03-11', 1, null]] }],
      ['Replayed corrected first day with an unchanged final extract', { snapshots: [[9, '2026-04-01', 3, 'b'], [9, '2026-04-01', 1, 'a'], [9, '2026-04-01', 3, 'b'], [9, '2026-05-01', 1, 'b'], [2, '2026-04-01', 1, null]] }],
    ],
    solution: `WITH daily AS (
  SELECT DISTINCT ON (account_id, day) account_id, day, plan
  FROM snapshots ORDER BY account_id, day, revision DESC
), marked AS (
  SELECT *, LAG(day) OVER w AS prev_day, LAG(plan) OVER w AS prev_plan
  FROM daily WINDOW w AS (PARTITION BY account_id ORDER BY day)
), changes AS (
  SELECT account_id, day, plan FROM marked
  WHERE prev_day IS NULL OR plan IS DISTINCT FROM prev_plan
)
SELECT account_id, plan, day AS valid_from,
       LEAD(day) OVER (PARTITION BY account_id ORDER BY day) AS valid_to
FROM changes ORDER BY account_id, valid_from;`,
    mistake: ['all-snapshots', 'Versioned every observed day', 'WHERE prev_day IS NULL OR plan IS DISTINCT FROM prev_plan', '', 'The next snapshot does not necessarily end a version. Remove consecutive repeats before computing the exclusive next change date.'],
    hints: ['Apply same-day corrections first.', 'Detect the first row using a non-NULL day, not a possibly NULL plan.', 'Compute LEAD only after retaining actual change points.'],
    explanation: 'Choose the highest revision for each observed day. Compare adjacent winners with a NULL-safe predicate, keeping the first even when its plan is unknown. LEAD across only these changes supplies contiguous exclusive bounds, naturally leaving the last version open.',
    performance: 'An index ordered by (account_id, day, revision DESC) supports daily selection. A backdated correction may alter neighboring versions, so refresh the affected account timeline, not just the corrected date.',
    followUps: ['How would you assign stable surrogate keys?', 'How could a backfill erase an existing change point?', 'What if absence from a full extract means deletion?'],
    rubric: ['Resolves revisions before comparing states', 'Compresses consecutive repeats but retains returns and NULL changes', 'Ends periods at the next actual change'],
    dialects: { snowflake: 'Replace DISTINCT ON with QUALIFY ROW_NUMBER over account and day ordered by revision descending.', mysql: 'Use ROW_NUMBER in a CTE and NOT (plan <=> prev_plan) for NULL-safe change detection.' },
  }),

  problem({
    id: 'sql-a14', title: 'Split metered runs across rate changes', domain: 'billing', minutes: 30,
    concepts: ['asof-join', 'time-window-join', 'lag-lead', 'aggregation'],
    context: 'A compute run may cross several pricing periods. Finance accepts a bill only if every minute has a known rate; free service is not the same as missing pricing.',
    prompt: 'Rates apply from effective_at inclusive until the next rate for the pool, with the last rate open-ended. For each run [started_at, stopped_at) return run_id, unpriced_minutes, bill_cents (sum of minutes × applicable cents_per_min, or NULL if any minute lacks a rate). Zero is a valid rate. Order by run_id ascending. All boundaries are whole UTC minutes.',
    primer: 'Convert effective-dated rates into non-overlapping intervals with LEAD. Join runs to all intersecting rate periods rather than looking up one rate at the start. Comparing priced duration with total duration exposes missing coverage.',
    tables: [table('runs', 'run_id int primary key, pool text, started_at timestamp, stopped_at timestamp', 'Each run has positive duration; overlapping runs are billed independently.'), table('rates', 'pool text, effective_at timestamp, cents_per_min int', 'Unique (pool, effective_at), nonnegative rates.')],
    sample: { runs: [[1, 'a', '2026-06-01 09:10', '2026-06-01 10:15'], [2, 'a', '2026-06-01 08:45', '2026-06-01 09:30'], [3, 'b', '2026-06-01 12:00', '2026-06-01 12:20']], rates: [['a', '2026-06-01 09:00', 2], ['a', '2026-06-01 09:30', 5], ['a', '2026-06-01 10:00', 0]] },
    hidden: [
      ['Run touches a rate change at each edge', { runs: [[4, 'x', '2026-08-01 00:00', '2026-08-01 00:30'], [7, 'x', '2026-08-01 00:30', '2026-08-01 00:32']], rates: [['x', '2026-07-01', 11], ['x', '2026-08-01', 0], ['x', '2026-08-01 00:30', 7]] }],
      ['No price until after a run and an independent pool', { runs: [[8, 'x', '2026-05-31 23:00', '2026-06-01'], [2, 'y', '2026-05-31 23:50', '2026-06-01 00:10']], rates: [['x', '2026-06-01', 9], ['y', '2026-01-01', 2]] }],
    ],
    solution: `WITH periods AS (
  SELECT *, LEAD(effective_at) OVER (PARTITION BY pool ORDER BY effective_at) AS until_at
  FROM rates
), pieces AS (
  SELECT r.run_id, p.cents_per_min,
         EXTRACT(EPOCH FROM LEAST(r.stopped_at, COALESCE(p.until_at, r.stopped_at))
                            - GREATEST(r.started_at, p.effective_at)) / 60 AS mins
  FROM runs r JOIN periods p ON p.pool = r.pool
    AND p.effective_at < r.stopped_at AND (p.until_at IS NULL OR p.until_at > r.started_at)
), totals AS (
  SELECT r.run_id, EXTRACT(EPOCH FROM r.stopped_at - r.started_at) / 60
                   - COALESCE(SUM(p.mins), 0) AS uncovered,
         SUM(p.mins * p.cents_per_min) AS cost
  FROM runs r LEFT JOIN pieces p USING (run_id)
  GROUP BY r.run_id, r.started_at, r.stopped_at
)
SELECT run_id, uncovered::bigint AS unpriced_minutes,
       CASE WHEN uncovered = 0 THEN cost::bigint END AS bill_cents
FROM totals ORDER BY run_id;`,
    mistake: ['partial-bill', 'Published a partial charge', 'CASE WHEN uncovered = 0 THEN cost::bigint END', 'COALESCE(cost, 0)::bigint', 'A non-NULL sum may cover only part of a run. Compare covered minutes to run duration before issuing a bill, and never turn a missing tariff into free service.'],
    hints: ['Compute each price’s exclusive end within its pool.', 'Intersect runs with all matching periods and calculate minutes per piece.', 'Compare total run time to the sum of priced pieces before emitting cost.'],
    explanation: 'LEAD makes the rate history disjoint. Intersect each run with those periods and weight each slice by its own rate. Left joining the slices back retains runs before the first price. An uncovered duration invalidates the entire bill, while a zero rate still covers time.',
    performance: 'Materialize tariff intervals if the same rate history serves many reports. Restrict by pool and overlap rather than generating one record per minute.',
    followUps: ['How would you prorate partial minutes?', 'What if rates can be explicitly suspended?', 'How should backdated tariff changes trigger rebilling?'],
    rubric: ['Splits runs at all applicable rate boundaries', 'Separates free minutes from missing coverage', 'Reconciles total duration before publishing a cost'],
    dialects: { snowflake: 'Use DATEDIFF(minute, start_time, end_time) on the clipped endpoints.', mysql: 'Use TIMESTAMPDIFF(MINUTE, start_time, end_time) with explicit open-end handling in LEAST.' },
  }),
  problem({
    id: 'sql-a15', title: 'Audit late events against the prior watermark', domain: 'streaming', minutes: 25,
    concepts: ['running-totals', 'dates', 'null-logic', 'data-quality'],
    context: 'An ingestion service allows ten minutes of disorder per stream. An audit must reconstruct what the service knew before each arrival, not use the final event maximum.',
    prompt: "For every event in arrival_no order within stream, watermark is the largest known event_at among strictly earlier arrivals minus 10 minutes, or NULL without history. Return stream, arrival_no, watermark, decision: 'invalid' for NULL event_at, 'late' if strictly before watermark, otherwise 'accept'. Repeated event times are separate arrivals. Order by stream, arrival_no ascending.",
    primer: 'Event time and arrival order are different axes. A window ordered by arrival can track a maximum event time without looking ahead. End the frame at 1 PRECEDING so the row being classified cannot set its own prior boundary.',
    tables: [table('events', 'stream text, arrival_no int, event_at timestamp', 'Unique arrival_no per stream; nullable UTC event time. Sequence numbers can have gaps.')],
    sample: { events: [['a', 1, '2026-06-01 09:30'], ['a', 3, '2026-06-01 09:20'], ['a', 4, '2026-06-01 09:19:59'], ['a', 6, null], ['a', 8, '2026-06-01 11:00'], ['b', 1, null], ['b', 2, '2026-06-01 08:00']] },
    hidden: [
      ['Late arrivals do not move the frontier backward', { events: [['x', 7, '2026-01-01 09:55'], ['x', 3, '2026-01-01 10:10'], ['x', 4, '2026-01-01 09:40'], ['x', 8, '2026-01-01 10:00']] }],
      ['Repeated times, unknowns and a midnight boundary', { events: [['p', 2, '2026-05-02 00:05'], ['p', 3, '2026-05-02 00:05'], ['p', 4, null], ['p', 5, '2026-05-01 23:54'], ['q', 1, null]] }],
    ],
    solution: `WITH prior AS (
  SELECT *, MAX(event_at) OVER (
    PARTITION BY stream ORDER BY arrival_no
    ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
  ) - INTERVAL '10 minutes' AS watermark
  FROM events
)
SELECT stream, arrival_no, watermark,
       CASE WHEN event_at IS NULL THEN 'invalid'
            WHEN event_at < watermark THEN 'late'
            ELSE 'accept' END AS decision
FROM prior ORDER BY stream, arrival_no;`,
    mistake: ['last-arrival', 'Let an old event lower the watermark', 'MAX(event_at) OVER (\n    PARTITION BY stream ORDER BY arrival_no\n    ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING\n  )', 'LAG(event_at) OVER (PARTITION BY stream ORDER BY arrival_no)', 'The previous arrival may be late or NULL. A high-water event time cannot move backward; use the maximum over all prior known times.'],
    hints: ['Sort by arrival, not by event time.', 'Look for the greatest known event timestamp before the current row.', 'Subtract the allowance, then test invalid input before the strict lateness test.'],
    explanation: 'An arrival-ordered prefix maximum retains the furthest event time and ignores unknowns. Subtracting the allowance yields the pre-arrival boundary. Classify invalid timestamps separately; a first known timestamp or exact-boundary arrival is accepted.',
    performance: 'An ordered stream needs only the current maximum timestamp per stream between batches. Persist that state with the input checkpoint so replay reproduces the same decisions.',
    followUps: ['What happens after a bad timestamp far in the future?', 'How would idle streams affect a global watermark?', 'Which state must be restored after a replay?'],
    rubric: ['Uses strictly prior arrivals and a monotone event maximum', 'Distinguishes invalid, boundary and genuinely late events'],
    dialects: { snowflake: 'Use DATEADD(minute, -10, prior_max) after the explicit ROWS frame.', mysql: 'Use DATE_SUB(prior_max, INTERVAL 10 MINUTE) and the same preceding-row frame on MySQL 8.' },
  }),

  problem({
    id: 'sql-a16', title: 'Recover counter deltas across wraps and reboots', domain: 'telemetry', minutes: 27,
    concepts: ['lag-lead', 'conditional-agg', 'null-logic', 'data-quality'],
    context: 'An appliance exposes a counter from 0 to 999. It wraps at 1000, resets to zero on reboot and occasionally misses a reading. Negative usage is not meaningful.',
    prompt: 'Ignore NULL readings. Within each device in seq order use the first known reading as baseline (no usage). On a boot_id change, add the new reading only and count one reboot. Otherwise add the difference from the previous known reading, adding 1000 and counting one wrap if it fell. Return device, usage_units, wraps, reboots for devices with a known reading; singletons yield zeros. Sort by device ascending.',
    primer: 'Filter missing observations before computing LAG if a gap means “no observation”. Classify resets using the independent boot identifier before interpreting a negative difference as rollover. Each adjacent known pair contributes once.',
    tables: [table('meter', 'device text, seq int, boot_id int, reading int', 'Unique seq per device. A nullable reading is 0–999. Between known readings on one boot, usage is less than 1000. Only observable boot changes count.')],
    sample: { meter: [['a', 1, 4, 990], ['a', 2, 4, null], ['a', 3, 4, 7], ['a', 4, 5, 3], ['a', 5, 5, 13], ['b', 1, 8, 11], ['c', 1, 2, null]] },
    hidden: [
      ['Reboot to a higher value, then no movement', { meter: [['d', 8, 2, 70], ['d', 1, 1, 2], ['d', 11, 2, 70], ['d', 14, 3, 0]] }],
      ['A missed boot reading and an exact wrap to zero', { meter: [['x', 1, 2, null], ['x', 2, 2, 999], ['x', 3, 2, 0], ['x', 4, 3, null], ['x', 5, 3, 12], ['q', 2, 1, 0]] }],
    ],
    solution: `WITH pairs AS (
  SELECT *, LAG(boot_id) OVER w AS prior_boot, LAG(reading) OVER w AS prior_value
  FROM meter WHERE reading IS NOT NULL
  WINDOW w AS (PARTITION BY device ORDER BY seq)
)
SELECT device,
       SUM(CASE WHEN prior_value IS NULL THEN 0
                WHEN boot_id <> prior_boot THEN reading
                WHEN reading < prior_value THEN 1000 + reading - prior_value
                ELSE reading - prior_value END) AS usage_units,
       COUNT(*) FILTER (WHERE boot_id = prior_boot AND reading < prior_value) AS wraps,
       COUNT(*) FILTER (WHERE boot_id <> prior_boot) AS reboots
FROM pairs GROUP BY device ORDER BY device;`,
    mistake: ['missed-gap', 'Compared against a missing reading', 'FROM meter WHERE reading IS NOT NULL', 'FROM meter', 'LAG sees physical rows. A missing reading turns the next valid sample into a false baseline and may hide a wrap. Drop unknown readings before defining neighbors.'],
    hints: ['Work only with observed counter values.', 'Compare both boot ID and reading with their previous known values.', 'Branch on baseline and reboot before testing for a same-boot decrease.'],
    explanation: 'Partition observed samples by device. A first observation supplies no delta. A new boot supplies a fresh counter measured from zero, regardless of its relation to the old value. Only same-boot drops imply modulo rollover. Sum classified deltas and count the two exception types separately.',
    performance: 'The two LAG functions share a sort. An incremental pipeline must retain both the prior boot ID and the last non-missing counter, not merely the last physical record.',
    followUps: ['What cannot be inferred when multiple wraps can occur?', 'How would you validate an impossible counter value?', 'What happens if a late sample arrives between two known ones?'],
    rubric: ['Carries known neighbors across missing data', 'Distinguishes boot changes from modulo rollover', 'Produces zero for a baseline-only device'],
    dialects: { snowflake: 'Use conditional SUMs for event counts or COALESCE(COUNT_IF(...), 0).', mysql: 'Replace aggregate FILTER with SUM(CASE WHEN ... THEN 1 ELSE 0 END) on MySQL 8.' },
  }),

  problem({
    id: 'sql-a17', title: 'Interpolate sensor values only across safe gaps', domain: 'telemetry', minutes: 30,
    concepts: ['asof-join', 'time-window-join', 'null-logic', 'dates'],
    context: 'A resampling job needs readings at requested instants. An exact measurement is authoritative; interpolating across an outage or extrapolating would invent evidence.',
    prompt: 'Return request_id, estimate rounded to 2 decimals in request_id order ascending. Ignore NULL samples. Use an exact sensor/time match first. Otherwise linearly interpolate between the closest earlier and later known values for that sensor, only when their total separation is at most 30 minutes. Missing side or wider gap: NULL. Repeated requests remain separate.',
    primer: 'Two ordered lookups give a left and a right bracket. The fraction of elapsed time is (target − left time) / (right time − left time). Multiply that fraction by the value change and add the left value. Exact matches need no division.',
    tables: [table('requests', 'request_id int primary key, sensor text, wanted_at timestamp', 'One UTC instant to estimate per request.'), table('samples', 'sensor text, at_utc timestamp, reading numeric', 'Unique sensor and timestamp; nullable numeric reading.')],
    sample: { requests: [[1, 'x', '2026-03-01 10:10'], [2, 'x', '2026-03-01 10:30'], [3, 'x', '2026-03-01 10:50'], [4, 'y', '2026-03-01 10:00']], samples: [['x', '2026-03-01 10:00', 5], ['x', '2026-03-01 10:10', null], ['x', '2026-03-01 10:30', 15], ['x', '2026-03-01 11:01', 30], ['y', '2026-03-01 10:10', 100]] },
    hidden: [
      ['Single exact sample, repeated request and no future point', { requests: [[8, 'a', '2026-01-01'], [2, 'a', '2026-01-01'], [3, 'a', '2026-01-01 00:01'], [7, 'z', '2026-01-01']], samples: [['a', '2026-01-01', 0]] }],
      ['Descending values and a closer bracket across midnight', { requests: [[8, 'a', '2026-03-01 00:02']], samples: [['a', '2026-02-28 23:32', 13], ['a', '2026-02-28 23:59', 6], ['a', '2026-03-01 00:03', -1], ['a', '2026-03-01 00:16', 40]] }],
    ],
    solution: `SELECT r.request_id,
       ROUND(CASE WHEN l.at_utc = r.wanted_at THEN l.reading
                  WHEN h.at_utc - l.at_utc <= INTERVAL '30 minutes'
                  THEN l.reading + (h.reading - l.reading)
                       * EXTRACT(EPOCH FROM r.wanted_at - l.at_utc)
                       / EXTRACT(EPOCH FROM h.at_utc - l.at_utc)
             END, 2) AS estimate
FROM requests r
LEFT JOIN LATERAL (
  SELECT at_utc, reading FROM samples
  WHERE sensor = r.sensor AND reading IS NOT NULL AND at_utc <= r.wanted_at
  ORDER BY at_utc DESC LIMIT 1
) l ON true
LEFT JOIN LATERAL (
  SELECT at_utc, reading FROM samples
  WHERE sensor = r.sensor AND reading IS NOT NULL AND at_utc > r.wanted_at
  ORDER BY at_utc LIMIT 1
) h ON true
ORDER BY r.request_id;`,
    mistake: ['midpoint', 'Assumed the requested instant is the midpoint', 'l.reading + (h.reading - l.reading)\n                       * EXTRACT(EPOCH FROM r.wanted_at - l.at_utc)\n                       / EXTRACT(EPOCH FROM h.at_utc - l.at_utc)', '(l.reading + h.reading) / 2', 'An ordinary average only works halfway between readings. Weight the change by elapsed time divided by the full bracket length.'],
    hints: ['Find the nearest known sample at or before the request and the nearest strictly later one.', 'An exact left match needs no right sample.', 'Measure the full gap, then use the elapsed fraction to interpolate.'],
    explanation: 'Seek the two closest known values without dropping the request. Return an exact match immediately. For a safe nonzero bracket compute the time-weighted value; if either side is missing or the gap exceeds the limit, CASE yields NULL.',
    performance: 'A partial (sensor, at_utc) index on known readings supports forward and backward seeks. For very dense request grids, precompute adjacent valid brackets with LEAD.',
    followUps: ['Should estimates be marked as synthetic?', 'What if timestamps have subsecond precision?', 'How would you invalidate estimates after a late measurement?'],
    rubric: ['Finds the nearest known brackets and respects exact matches', 'Applies the full-gap safety limit without extrapolating', 'Uses elapsed-time weighting and final rounding'],
    dialects: { snowflake: 'Build brackets with LEAD and a range join; use DATEDIFF at the source precision.', mysql: 'Use two LATERAL lookups on MySQL 8.0.14+ and TIMESTAMPDIFF in microseconds for precise ratios.' },
  }),
]
