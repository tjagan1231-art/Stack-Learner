import { advancedExercise as problem, table } from './sqlExtensionKit.mjs'

export const productionMetrics = [
  problem({
    id: 'sql-a28', title: 'Allocate shared charges down to the last cent', domain: 'billing', minutes: 35,
    concepts: ['running-totals', 'ranking', 'aggregation', 'grain-fanout'],
    context: 'A platform invoice must be split among teams using measured consumption. Independent rounding can make the allocations fail to reconcile with the invoice.',
    prompt: 'Sum units per invoice and team. Allocate fee_cents proportionally to those totals; if all totals are zero give each participating team equal weight. Floor each exact share, then distribute leftover cents one per team by descending fractional remainder, smaller team_id first on ties. Return invoice_id, team_id, allocated_cents for every participant, including zero shares. Sort by invoice_id, team_id ascending.',
    primer: 'The largest-remainder method separates whole units from fractional claims. Within an invoice the denominator is common, so integer remainders of fee × weight divided by total weight rank the fractions exactly. The sum of floors determines the number of extra cents.',
    tables: [table('invoices', 'invoice_id int primary key, fee_cents int', 'Nonnegative fees. Each invoice has at least one participating team.'), table('usage_log', 'invoice_id int, team_id int, units int', 'Nonnegative usage; repeated lines add to team consumption.')],
    sample: { invoices: [[1, 10], [2, 5], [3, 7]], usage_log: [[1, 1, 1], [1, 2, 1], [1, 3, 1], [2, 9, 0], [2, 3, 0], [3, 5, 2], [3, 5, 1], [3, 6, 2], [3, 7, 0]] },
    hidden: [
      ['Multiple leftover cents and fewer cents than teams', { invoices: [[7, 2], [8, 0]], usage_log: [[7, 3, 0], [7, 2, 0], [7, 1, 0], [7, 3, 0], [8, 1, 100]] }],
      ['Nonuniform remainders and a single participant', { invoices: [[9, 19], [2, 13]], usage_log: [[9, 1, 1], [9, 4, 2], [9, 3, 4], [9, 3, 1], [2, 1, 0]] }],
    ],
    solution: `WITH teams AS (
  SELECT invoice_id, team_id, SUM(units) AS used
  FROM usage_log GROUP BY invoice_id, team_id
), weighted AS (
  SELECT *, CASE WHEN SUM(used) OVER (PARTITION BY invoice_id) = 0
                 THEN 1 ELSE used END AS weight
  FROM teams
), shares AS (
  SELECT *, i.fee_cents::numeric * w.weight AS numerator,
         SUM(w.weight) OVER (PARTITION BY invoice_id) AS denominator
  FROM weighted w JOIN invoices i USING (invoice_id)
), floors AS (
  SELECT *, DIV(numerator, denominator) AS base, MOD(numerator, denominator) AS rem
  FROM shares
), ranked AS (
  SELECT *, fee_cents - SUM(base) OVER (PARTITION BY invoice_id) AS leftover,
         ROW_NUMBER() OVER (PARTITION BY invoice_id ORDER BY rem DESC, team_id) AS pos
  FROM floors
)
SELECT invoice_id, team_id, base + CASE WHEN pos <= leftover THEN 1 ELSE 0 END AS allocated_cents
FROM ranked ORDER BY invoice_id, team_id;`,
    mistake: ['discarded-cents', 'Dropped all fractional cents', 'base + CASE WHEN pos <= leftover THEN 1 ELSE 0 END', 'base', 'Floors alone can sum below the invoice. Compute that exact deficit and give a cent to each of the highest-remainder teams until it is exhausted.'],
    hints: ['Aggregate to team grain before choosing fallback weights.', 'Use exact quotient and remainder rather than rounded percentages.', 'Rank remainders with a team-ID tie-breaker and compare the rank to the deficit.'],
    explanation: 'Collapse usage before weighting so extra log rows do not create extra participants. Replace all-zero weights with ones. Integer division gives each base allocation; its modulus orders residual claims. Assign one cent to the first deficit-many teams, restoring the exact invoice total.',
    performance: 'The expensive sort operates on invoice-team pairs, not usage events. Keep weights and numerators in exact numeric types so large products do not overflow or misorder near ties.',
    followUps: ['How would credits with negative fees be allocated?', 'How would you assert conservation per invoice?', 'Could the deterministic tie rule favor the same team every month?'],
    rubric: ['Aggregates weights and handles the all-zero invoice', 'Ranks exact remainders deterministically', 'Allocations sum to each invoice fee'],
    dialects: { snowflake: 'Use fixed-point NUMBER with FLOOR for nonnegative shares and MOD for exact remainder ranking.', mysql: 'Use the DIV operator and MOD on sufficiently wide exact numerics; MySQL 8 supplies ROW_NUMBER.' },
  }),

  problem({
    id: 'sql-a29', title: 'Price individual events across monthly usage tiers', domain: 'billing', minutes: 28,
    concepts: ['running-totals', 'lag-lead', 'dates', 'case-buckets'],
    context: 'A monthly quota resets for each workspace. Customers want a charge for every usage event even when one event crosses two pricing boundaries.',
    prompt: 'Within each workspace and UTC calendar month, consume events by used_at, event_id ascending. The first 100 units are free, units 101–300 cost 3 cents each, and every unit above 300 costs 1 cent. Return event_id, month_units (through this event), charge_cents (this event only). Keep zero-unit events. Order final rows by event_id ascending.',
    primer: 'Define a cumulative tariff F(total_units) for the month. A single event costs F(after) − F(before), even when it spans tiers. A physical ROWS frame plus a unique tie-breaker gives the exact running position.',
    tables: [table('usage_events', 'event_id int primary key, workspace text, used_at timestamp, units int', 'UTC times; nonnegative units. Simultaneous events are independent.')],
    sample: { usage_events: [[1, 'a', '2026-04-01', 80], [3, 'a', '2026-04-02', 220], [2, 'a', '2026-04-02', 40], [4, 'b', '2026-04-02', 301], [5, 'a', '2026-05-01', 100], [6, 'a', '2026-05-02', 0]] },
    hidden: [
      ['Exact tier boundaries and zero consumption after charging', { usage_events: [[10, 'q', '2026-01-01', 100], [11, 'q', '2026-01-02', 200], [12, 'q', '2026-01-03', 0], [13, 'q', '2026-01-03', 1]] }],
      ['Same numbered month in different years and nonchronological IDs', { usage_events: [[7, 'x', '2025-02-15', 350], [3, 'x', '2026-02-28', 12], [8, 'x', '2026-02-01', 96], [2, 'y', '2026-02-28', 0]] }],
    ],
    solution: `WITH running AS (
  SELECT *, DATE_TRUNC('month', used_at) AS month_start,
         SUM(units) OVER (PARTITION BY workspace, DATE_TRUNC('month', used_at)
                          ORDER BY used_at, event_id ROWS UNBOUNDED PRECEDING) AS month_units
  FROM usage_events
), priced AS (
  SELECT *, 3 * LEAST(GREATEST(month_units - 100, 0), 200)
            + GREATEST(month_units - 300, 0) AS bill
  FROM running
)
SELECT event_id, month_units,
       bill - LAG(bill, 1, 0) OVER (PARTITION BY workspace, month_start
                                    ORDER BY used_at, event_id) AS charge_cents
FROM priced ORDER BY event_id;`,
    mistake: ['marginal-all', 'Charged every event unit at the final tier', 'bill - LAG(bill, 1, 0) OVER (PARTITION BY workspace, month_start\n                                    ORDER BY used_at, event_id)', 'units * CASE WHEN month_units <= 100 THEN 0 WHEN month_units <= 300 THEN 3 ELSE 1 END', 'The ending tier prices only the final units, not the whole event. Compute the change in the cumulative bill to split crossing events correctly.'],
    hints: ['Reset the running total on workspace and full calendar month.', 'Cap the 3-cent segment at 200 units and price only the excess above 300 at 1 cent.', 'Subtract the previous cumulative bill, using zero for the first event.'],
    explanation: 'Number usage by its deterministic consumption order. Compute the cost of all units so far, clamping each tier to its extent. The difference from the preceding bill assigns only this event’s marginal cost, including zero when no charge changed.',
    performance: 'Both windows share the same per-workspace monthly order. Backdated usage can change charges for the rest of that month, so rebuild the affected suffix or partition.',
    followUps: ['How would you support configurable tiers?', 'What changes if credits can reduce cumulative usage?', 'How would you reconcile event charges to the invoice?'],
    rubric: ['Resets at the correct month and workspace with stable ties', 'Prices crossed tiers independently', 'Returns incremental rather than cumulative charges'],
    dialects: { snowflake: 'Use DATE_TRUNC, explicit ROWS and LAG with a zero default; clamp each tier with LEAST and GREATEST.', mysql: 'Partition by workspace, YEAR(used_at), MONTH(used_at) on MySQL 8 to avoid mixing years.' },
  }),

  problem({
    id: 'sql-a30', title: 'Match inventory picks to FIFO lots', domain: 'inventory', minutes: 35,
    concepts: ['running-totals', 'joins', 'grain-fanout'],
    context: 'A fulfillment system records receipts and picks separately. Cost accounting needs the exact lots consumed by each pick, including splits in either direction.',
    prompt: 'For each sku consume lots in received_at, lot_id order to fill picks in picked_at, pick_id order, all ascending. Stock is always sufficient at pick time and simultaneous receipts precede picks. Return pick_id, lot_id, allocated_units for each positive allocation; omit leftovers. Keep lots distinct even at equal times and quantities. Sort by pick_id, lot_id ascending.',
    primer: 'Imagine numbering all units of a SKU once in receipt order and again in consumption order. Each lot and pick spans a half-open interval on the same cumulative quantity axis. Their intersection length is the allocation, without generating a row per unit.',
    tables: [table('lots', 'lot_id int primary key, sku text, received_at timestamp, units int', 'Positive receipts; no opening stock.'), table('picks', 'pick_id int primary key, sku text, picked_at timestamp, units int', 'Positive withdrawals. No backorders or returns.')],
    sample: { lots: [[1, 'a', '2026-01-01', 5], [2, 'a', '2026-01-02', 8], [3, 'a', '2026-01-02', 4], [4, 'b', '2026-01-01', 8]], picks: [[1, 'a', '2026-01-01', 2], [2, 'a', '2026-01-03', 12], [3, 'a', '2026-01-05', 1], [4, 'b', '2026-01-01', 5]] },
    hidden: [
      ['An exact lot boundary has zero overlap with the next pick', { lots: [[9, 'x', '2026-02-01', 3], [3, 'x', '2026-02-01', 3]], picks: [[7, 'x', '2026-02-02', 3], [2, 'x', '2026-02-02', 3]] }],
      ['Receipt IDs out of time order and an untouched SKU', { lots: [[4, 'q', '2026-03-01', 2], [1, 'q', '2026-03-02', 4], [2, 'z', '2026-03-01', 3]], picks: [[8, 'q', '2026-03-03', 3], [6, 'q', '2026-03-04', 2]] }],
    ],
    solution: `WITH supply AS (
  SELECT *, SUM(units) OVER (PARTITION BY sku ORDER BY received_at, lot_id
                             ROWS UNBOUNDED PRECEDING) AS hi
  FROM lots
), demand AS (
  SELECT *, SUM(units) OVER (PARTITION BY sku ORDER BY picked_at, pick_id
                             ROWS UNBOUNDED PRECEDING) AS hi
  FROM picks
)
SELECT d.pick_id, s.lot_id,
       LEAST(d.hi, s.hi) - GREATEST(d.hi - d.units, s.hi - s.units) AS allocated_units
FROM supply s JOIN demand d ON d.sku = s.sku
  AND s.hi - s.units < d.hi AND d.hi - d.units < s.hi
ORDER BY d.pick_id, s.lot_id;`,
    mistake: ['whole-lot', 'Allocated against original quantities instead of residual positions', 'LEAST(d.hi, s.hi) - GREATEST(d.hi - d.units, s.hi - s.units)', 'LEAST(d.units, s.units)', 'A previous pick may have consumed part of a lot, and this pick may already be partly filled. Use overlap on the cumulative axis rather than the smaller original quantity.'],
    hints: ['Compute two independently ordered prefix sums per SKU.', 'Subtract the row’s units from its prefix to get the lower endpoint.', 'Join only strict overlaps; subtract the larger lower bound from the smaller upper bound.'],
    explanation: 'Each prefix sum is the end of a quantity range. FIFO pairs the same ordinal units on both sides, so only overlapping ranges of the same SKU contribute. Strict inequalities omit zero allocations at shared boundaries. Sufficient stock guarantees no future receipt is needed.',
    performance: 'An interval join avoids unit expansion but may compare many ranges within a hot SKU. For sustained loads persist the open-lot frontier or use a sorted merge of quantity boundaries.',
    followUps: ['How would you validate stock sufficiency over time?', 'How would lot cost produce cost of goods sold?', 'What happens when a return reopens an earlier lot?'],
    rubric: ['Orders both sides independently per SKU', 'Computes positive overlaps without double consumption', 'Handles split picks and partially used lots'],
    dialects: { snowflake: 'Use explicit ROWS frames with deterministic secondary IDs; the numeric overlap is portable.', mysql: 'MySQL 8 supports window sums and LEAST/GREATEST. Use signed arithmetic for quantity boundaries.' },
  }),

  problem({
    id: 'sql-a31', title: 'Attribute conversions without reusing an earlier journey', domain: 'analytics', minutes: 28,
    concepts: ['asof-join', 'lag-lead', 'time-window-join', 'ranking'],
    context: 'A campaign may receive credit only for the next conversion in a journey. Direct traffic does not override a recent eligible campaign.',
    prompt: "For every purchase select the latest touch for that user strictly after their preceding purchase, within [purchased_at − 7 days, purchased_at), excluding NULL channels and 'direct'. Break tied touch times by greatest touch_id. Return purchase_id, touch_id, channel (both touch fields NULL if unmatched), ordered by purchase_id ascending. A touch exactly at a purchase cannot count for that or the next purchase.",
    primer: 'A bounded as-of join can have two independent lower bounds: an attribution window and a reset event. Compute the previous purchase over the complete purchase stream before joining any touches. An indexed backward lookup can then stop at the best eligible row.',
    tables: [table('purchases', 'purchase_id int primary key, user_id int, purchased_at timestamp', 'UTC. Purchase times are unique per user.'), table('touches', 'touch_id int primary key, user_id int, touched_at timestamp, channel text', 'UTC. Channel may be NULL. Same-time touches have distinct IDs.')],
    sample: { purchases: [[1, 7, '2026-06-10'], [2, 7, '2026-06-12'], [3, 8, '2026-06-10']], touches: [[3, 7, '2026-06-08', 'video'], [5, 7, '2026-06-08', 'email'], [6, 7, '2026-06-09', 'direct'], [7, 7, '2026-06-10', 'search'], [8, 7, '2026-06-11', null], [2, 8, '2026-06-03', 'social']] },
    hidden: [
      ['A qualifying campaign followed by another purchase with no new touch', { purchases: [[6, 1, '2026-05-02'], [1, 1, '2026-05-03']], touches: [[3, 1, '2026-05-01', 'organic'], [4, 1, '2026-05-02 12:00', 'direct']] }],
      ['Too old, exactly simultaneous and wrong-user touches', { purchases: [[9, 2, '2026-07-08'], [7, 3, '2026-07-08']], touches: [[4, 2, '2026-06-30 23:59:59', 'social'], [5, 2, '2026-07-08', 'search'], [6, 3, '2026-07-07', 'video']] }],
    ],
    solution: `WITH journeys AS (
  SELECT *, LAG(purchased_at) OVER (PARTITION BY user_id ORDER BY purchased_at) AS prior_at
  FROM purchases
)
SELECT p.purchase_id, t.touch_id, t.channel
FROM journeys p LEFT JOIN LATERAL (
  SELECT touch_id, channel FROM touches x
  WHERE x.user_id = p.user_id AND x.channel <> 'direct'
    AND x.touched_at >= p.purchased_at - INTERVAL '7 days'
    AND x.touched_at < p.purchased_at
    AND (p.prior_at IS NULL OR x.touched_at > p.prior_at)
  ORDER BY x.touched_at DESC, x.touch_id DESC LIMIT 1
) t ON true
ORDER BY p.purchase_id;`,
    mistake: ['reuse-campaign', 'Reused a touch after a purchase', '    AND (p.prior_at IS NULL OR x.touched_at > p.prior_at)', '', 'A touch can be recent enough for two purchases but belongs only to the first journey. Treat the preceding purchase as a strict reset boundary.'],
    hints: ['Use LAG on purchases alone to find each journey reset.', 'Filter ineligible touches before choosing the latest candidate.', 'Preserve unmatched purchases via a left join and break tied times by touch ID.'],
    explanation: 'The prior purchase closes off all earlier touches. Apply that boundary with the inclusive seven-day floor and strict purchase-time ceiling. Only known non-direct touches compete; descending time and ID choose at most one. A left join keeps unattributed purchases.',
    performance: 'A partial index on (user_id, touched_at DESC, touch_id DESC) excluding direct and unknown channels can accelerate the top-one seek.',
    followUps: ['Should a canceled purchase reset attribution?', 'How would you split credit across distinct campaigns?', 'Which purchases could a late touch change?'],
    rubric: ['Calculates the reset over all purchases', 'Honors each boundary and channel exclusion', 'Preserves unmatched purchases with deterministic ties'],
    dialects: { snowflake: 'Use a bounded LEFT JOIN and QUALIFY ROW_NUMBER over purchase_id with explicit NULLS LAST.', mysql: 'Use DATE_SUB and a partitioned ROW_NUMBER over eligible touches on MySQL 8.' },
  }),
  problem({
    id: 'sql-a32', title: 'Build a maturity-aware cohort triangle', domain: 'analytics', minutes: 32,
    concepts: ['cohort-retention', 'dates', 'grain-fanout', 'aggregation'],
    context: 'A product team compares early retention across signup weeks. A partly observed week must not appear as a low-retention week.',
    prompt: 'Group users by the Monday starting their signup week. For week_no 0, 1, 2, report a cell only when its full Monday–Sunday interval has ended by 2026-06-17 inclusive. Count a user as active once in a cell with any activity on or after signup in that interval. Return cohort_day (Monday date), week_no, cohort_size, active_users, active_pct (100 × active / size, 1 decimal). Include mature zero-activity cells; sort by cohort_day, week_no ascending.',
    primer: 'Observation windows belong to the cohort, not the event stream. Generate the cohort-by-age grid independently of activity, filter on each cell’s exclusive end, then attach distinct active membership. The denominator is all users in a cohort.',
    tables: [table('members', 'user_id int primary key, joined_on date', 'One signup per user.'), table('visits', 'user_id int, day date', 'Repeated visits and events before signup can occur.')],
    sample: { members: [[1, '2026-05-25'], [2, '2026-05-31'], [3, '2026-06-05'], [4, '2026-06-10'], [5, '2026-06-16']], visits: [[1, '2026-05-25'], [1, '2026-05-25'], [2, '2026-05-30'], [2, '2026-06-01'], [1, '2026-06-07'], [3, '2026-06-08'], [4, '2026-06-17'], [5, '2026-06-16']] },
    hidden: [
      ['Only immature signups despite visible activity', { members: [[8, '2026-06-15'], [7, '2026-06-25']], visits: [[8, '2026-06-15'], [7, '2026-06-26']] }],
      ['Sunday signup, exact week boundaries and older visits beyond week two', { members: [[1, '2026-05-03'], [2, '2026-04-29'], [3, '2026-04-30']], visits: [[1, '2026-05-02'], [1, '2026-05-03'], [1, '2026-05-04'], [1, '2026-05-17'], [2, '2026-05-18'], [9, '2026-05-08']] }],
    ],
    solution: `WITH enrolled AS (
  SELECT *, DATE_TRUNC('week', joined_on::timestamp)::date AS cohort_day
  FROM members
), cells AS (
  SELECT e.*, w.week_no, e.cohort_day + 7 * w.week_no AS week_start
  FROM enrolled e CROSS JOIN (VALUES (0), (1), (2)) w(week_no)
  WHERE e.cohort_day + 7 * w.week_no + 6 <= DATE '2026-06-17'
), counts AS (
  SELECT c.cohort_day, c.week_no, COUNT(DISTINCT c.user_id) AS cohort_size,
         COUNT(DISTINCT v.user_id) AS active_users
  FROM cells c LEFT JOIN visits v ON v.user_id = c.user_id
    AND v.day >= c.joined_on AND v.day >= c.week_start AND v.day < c.week_start + 7
  GROUP BY c.cohort_day, c.week_no
)
SELECT *, ROUND(100.0 * active_users / cohort_size, 1) AS active_pct
FROM counts ORDER BY cohort_day, week_no;`,
    mistake: ['right-censored', 'Published a partially observed week', "w.week_no + 6 <= DATE '2026-06-17'", "w.week_no <= DATE '2026-06-17'", 'The week starting June 15 has not finished by June 17. Require the Sunday to be observed, not just the Monday.'],
    hints: ['Calculate the Monday of each signup week.', 'Cross each member with the three ages and remove cells whose Sunday is still future.', 'Use a left join and distinct member IDs to separate denominator from active membership.'],
    explanation: 'Derive each member’s cohort and construct mature age cells before joining events. Require both interval membership and activity no earlier than signup. Count distinct members on each side to absorb repeat visits while retaining inactive users. Divide only after aggregation.',
    performance: 'Pre-deduplicate activity by user and week after excluding pre-signup visits. The three-age grid is bounded; joining raw clickstreams without reducing them can be much larger.',
    followUps: ['How would rolling seven-day ages differ from calendar weeks?', 'What should happen when a signup date is corrected?', 'How would you compare only age cells common to every cohort?'],
    rubric: ['Excludes incomplete age cells rather than reporting zeros', 'Preserves mature inactive cells and the full denominator', 'Excludes pre-signup visits and duplicates'],
    dialects: { snowflake: 'Set Monday week semantics explicitly or derive the start with DAYOFWEEKISO and DATEADD.', mysql: 'Use DATE_SUB(joined_on, INTERVAL WEEKDAY(joined_on) DAY) for the Monday and DATE_ADD for age offsets.' },
  }),

  problem({
    id: 'sql-a33', title: 'Reset a checkout attempt on every new view', domain: 'analytics', minutes: 30,
    concepts: ['funnel', 'lag-lead', 'time-window-join', 'conditional-agg'],
    context: 'Product analytics needs attempt-level abandonment. A customer can restart checkout several times, and a later payment must not complete every earlier attempt.',
    prompt: "Each VIEW opens an attempt for that user. It ends just before their next VIEW or after 30 minutes from the start, whichever comes first (minute +30 included unless it is a new VIEW). Find the earliest CART strictly after the view and the earliest PAY strictly after that cart inside the same attempt. Return user_id, view_min, cart_min, pay_min for every view; missing steps NULL. Ignore repeated steps after their first eligible occurrence. Order by user_id, view_min ascending.",
    primer: 'LEAD over just the start events supplies a reset boundary. Within each bounded interval, find the earliest valid second step before looking for the third. Independent minima across all event types can select a payment that happened before its cart.',
    tables: [table('steps', 'user_id int, minute_no int, action text', 'Unique minute offsets within each user. Actions are VIEW, CART or PAY.')],
    sample: { steps: [[1, 0, 'VIEW'], [1, 3, 'CART'], [1, 5, 'VIEW'], [1, 7, 'PAY'], [1, 10, 'CART'], [1, 11, 'CART'], [1, 35, 'PAY'], [2, 2, 'VIEW'], [2, 33, 'CART'], [3, 7, 'PAY']] },
    hidden: [
      ['A reset at the deadline and a later successful attempt', { steps: [[5, 0, 'VIEW'], [5, 1, 'CART'], [5, 30, 'VIEW'], [5, 31, 'PAY'], [5, 32, 'CART'], [5, 33, 'PAY'], [5, 34, 'PAY']] }],
      ['Payment before cart and a cart exactly at the cutoff', { steps: [[1, 4, 'PAY'], [1, 10, 'CART'], [1, 0, 'VIEW'], [2, 8, 'VIEW'], [2, 38, 'CART'], [2, 39, 'PAY'], [3, 1, 'VIEW']] }],
    ],
    solution: `WITH starts AS (
  SELECT user_id, minute_no AS view_min,
         LEAD(minute_no) OVER (PARTITION BY user_id ORDER BY minute_no) AS next_view
  FROM steps WHERE action = 'VIEW'
), bounded AS (
  SELECT v.user_id, v.view_min, s.minute_no, s.action
  FROM starts v LEFT JOIN steps s ON s.user_id = v.user_id
    AND s.minute_no > v.view_min AND s.minute_no <= v.view_min + 30
    AND (v.next_view IS NULL OR s.minute_no < v.next_view)
), carts AS (
  SELECT *, MIN(minute_no) FILTER (WHERE action = 'CART')
            OVER (PARTITION BY user_id, view_min) AS cart_min
  FROM bounded
)
SELECT user_id, view_min, cart_min,
       MIN(minute_no) FILTER (WHERE action = 'PAY' AND minute_no > cart_min) AS pay_min
FROM carts GROUP BY user_id, view_min, cart_min
ORDER BY user_id, view_min;`,
    mistake: ['out-of-sequence', 'Matched a payment without its preceding cart', "WHERE action = 'PAY' AND minute_no > cart_min", "WHERE action = 'PAY'", 'A payment may be in the right time window but precede the first cart, or have no cart at all. Compare it with the selected cart inside that same attempt.'],
    hints: ['Find the next VIEW before joining any steps.', 'Limit candidates by the restart and the inclusive timeout.', 'Carry the first cart minute onto all candidates, then find the earliest later PAY.'],
    explanation: 'Create disjoint attempts from consecutive views and cap each at 30 minutes. A left join keeps abandoned views. Attach the earliest cart to each candidate, then take the minimum qualifying later payment. No cart means no payment can pass the comparison.',
    performance: 'An index on (user_id, minute_no) supports bounded event lookups. Reset windows prevent a single event from joining to many earlier attempts.',
    followUps: ['What if several events share a minute?', 'Should a cart restart the timeout?', 'How would you mark attempts that have not matured by the extract cutoff?'],
    rubric: ['Uses both reset and deadline boundaries', 'Requires the correct step order within each attempt', 'Keeps abandoned views and picks earliest valid steps'],
    dialects: { snowflake: 'Use MIN(IFF(action = ..., minute_no, NULL)) for conditional minima.', mysql: 'Use MIN(CASE WHEN ... THEN minute_no END) in the window and final aggregate on MySQL 8.' },
  }),

  problem({
    id: 'sql-a34', title: 'Calculate regional basket lift without duplicate items', domain: 'analytics', minutes: 32,
    concepts: ['grain-fanout', 'dedup', 'joins', 'aggregation'],
    context: 'A recommender needs item pairs that appear together more often than their standalone frequencies suggest. Repeated scans of the same product in a basket must not inflate support.',
    prompt: 'A basket is (region, basket_id). Within each region return pairs of non-NULL items co-occurring in at least two distinct baskets, using item_a < item_b. Return region, item_a, item_b, pair_baskets, lift rounded to 3 decimals: pair_baskets × all region baskets / (baskets with A × baskets with B). Count even NULL-only baskets in the regional total; count repeated items once per basket. Order by region, item_a, item_b ascending.',
    primer: 'Lift compares observed co-occurrence to the product of marginal probabilities. Build a distinct basket-item relation before a self-join. A strict item ordering yields one orientation and excludes self-pairs. Compute the overall basket universe separately.',
    tables: [table('basket_lines', 'region text, basket_id int, item text', 'Regional basket IDs can repeat across regions. A NULL item is unresolved. Each basket has at least one line.')],
    sample: { basket_lines: [['n', 1, 'a'], ['n', 1, 'a'], ['n', 1, 'b'], ['n', 1, 'c'], ['n', 2, 'b'], ['n', 2, 'a'], ['n', 3, 'a'], ['n', 4, null], ['n', 5, 'c'], ['s', 1, 'a'], ['s', 1, 'b']] },
    hidden: [
      ['A duplicate-heavy single basket cannot reach minimum support', { basket_lines: [['x', 1, 'a'], ['x', 1, 'a'], ['x', 1, 'b'], ['x', 1, 'b'], ['x', 2, 'a'], ['y', 1, 'b']] }],
      ['Multiple qualifying pairs and singleton baskets', { basket_lines: [['z', 1, 'a'], ['z', 1, 'b'], ['z', 1, 'c'], ['z', 2, 'a'], ['z', 2, 'b'], ['z', 2, 'c'], ['z', 3, 'a'], ['z', 3, 'c'], ['z', 4, 'b'], ['z', 5, 'x']] }],
    ],
    solution: `WITH population AS (
  SELECT region, COUNT(DISTINCT basket_id) AS baskets FROM basket_lines GROUP BY region
), items AS (
  SELECT DISTINCT region, basket_id, item FROM basket_lines WHERE item IS NOT NULL
), counted AS (
  SELECT *, COUNT(*) OVER (PARTITION BY region, item) AS support FROM items
)
SELECT a.region, a.item AS item_a, b.item AS item_b, COUNT(*) AS pair_baskets,
       ROUND(COUNT(*)::numeric * p.baskets / (a.support * b.support), 3) AS lift
FROM counted a JOIN counted b
  ON a.region = b.region AND a.basket_id = b.basket_id AND a.item < b.item
JOIN population p ON p.region = a.region
GROUP BY a.region, a.item, b.item, p.baskets, a.support, b.support
HAVING COUNT(*) >= 2 ORDER BY a.region, item_a, item_b;`,
    mistake: ['line-pairs', 'Paired physical lines instead of basket membership', 'SELECT DISTINCT region, basket_id, item', 'SELECT region, basket_id, item', 'Repeating an item creates extra pair combinations, even in one basket. Deduplicate membership before both marginal counts and pair generation.'],
    hints: ['Compute all regional baskets before dropping NULL items.', 'Count each distinct item’s basket support before generating pairs.', 'Join a basket to itself on strict item order and use decimal division for lift.'],
    explanation: 'Keep the complete population for each region. Deduplicate item membership and count marginal support on that relation. A self-join within the full basket key produces each unordered pair once per basket. Aggregate support, enforce the minimum and normalize by both margins.',
    performance: 'A basket with many distinct items creates quadratically many pairs. Prune items with support below two before joining; they cannot form a qualifying pair.',
    followUps: ['How does lift differ from conditional confidence?', 'What bias comes from excluding single-item baskets?', 'How would you control exceptionally large baskets?'],
    rubric: ['Uses distinct regional basket memberships and one pair orientation', 'Computes population and marginals before pairing', 'Applies support and lift at pair grain'],
    dialects: { snowflake: 'The DISTINCT stage and window count work as written with NUMBER instead of PostgreSQL casts.', mysql: 'Use MySQL 8 windows and a case-sensitive collation for comparable item ordering if labels differ only by case.' },
  }),

  problem({
    id: 'sql-a35', title: 'Measure conversion on uncontaminated experiment assignments', domain: 'experimentation', minutes: 30,
    concepts: ['cohort-retention', 'time-window-join', 'grain-fanout', 'having'],
    context: 'Assignment retries and users exposed to multiple variants can distort experiment metrics. The analysis requires a full observation window and includes eligible users who never convert.',
    prompt: 'Use assignments recorded before 2026-08-10 00:00 UTC. Exclude a user if more than one distinct variant is observed before that cut. Take their first exposure otherwise. Include only users whose 48-hour window ends at or before the cut. Count conversion once for any purchase in [first exposure, first exposure + 48 hours). Return variant, eligible, converted, rate_pct (100 × converted / eligible, 2 decimals) for variants with eligible users, ordered by variant ascending.',
    primer: 'Establish eligibility at user grain before joining outcome events. An exposure retry cannot move the window start, and an unmatched participant belongs in the denominator. A semi-join or EXISTS can reduce any number of qualifying purchases to one boolean.',
    tables: [table('assignments', 'user_id int, variant text, exposed_at timestamp', 'Repeated UTC exposure records; one experiment.'), table('purchases', 'user_id int, paid_at timestamp', 'Each row is a purchase at a UTC instant. Repeats may occur.')],
    sample: {
      assignments: [[1, 'a', '2026-08-01'], [1, 'a', '2026-08-02'], [2, 'a', '2026-08-03'], [3, 'b', '2026-08-08'], [4, 'b', '2026-08-01'], [4, 'a', '2026-08-04'], [5, 'b', '2026-08-09']],
      purchases: [[1, '2026-08-01'], [1, '2026-08-02'], [2, '2026-08-05'], [3, '2026-08-09'], [4, '2026-08-02'], [5, '2026-08-09']],
    },
    hidden: [
      ['A future crossover and a retry after the original window', { assignments: [[8, 'c', '2026-08-01'], [8, 'd', '2026-08-10'], [9, 'c', '2026-08-01'], [9, 'c', '2026-08-04']], purchases: [[8, '2026-08-02'], [9, '2026-08-04']] }],
      ['No buyers, pre-exposure purchases and a one-second short window', { assignments: [[1, 'a', '2026-08-08'], [2, 'b', '2026-08-08 00:00:01'], [3, 'b', '2026-08-01'], [3, 'c', '2026-08-09']], purchases: [[1, '2026-08-07 23:59:59']] }],
    ],
    solution: `WITH eligible AS (
  SELECT user_id, MIN(variant) AS variant, MIN(exposed_at) AS first_at
  FROM assignments WHERE exposed_at < TIMESTAMP '2026-08-10'
  GROUP BY user_id
  HAVING COUNT(DISTINCT variant) = 1
     AND MIN(exposed_at) + INTERVAL '48 hours' <= TIMESTAMP '2026-08-10'
), converted AS (
  SELECT DISTINCT e.user_id FROM eligible e JOIN purchases p ON p.user_id = e.user_id
    AND p.paid_at >= e.first_at AND p.paid_at < e.first_at + INTERVAL '48 hours'
)
SELECT e.variant, COUNT(*) AS eligible, COUNT(c.user_id) AS converted,
       ROUND(100.0 * COUNT(c.user_id) / COUNT(*), 2) AS rate_pct
FROM eligible e LEFT JOIN converted c USING (user_id)
GROUP BY e.variant ORDER BY e.variant;`,
    mistake: ['retry-exclusion', 'Rejected harmless assignment retries', 'COUNT(DISTINCT variant) = 1', 'COUNT(*) = 1', 'Multiple records can all name the same variant. Test distinct variants, then anchor the outcome window at the earliest exposure.'],
    hints: ['Filter exposures to the audit cut before screening for crossover.', 'Compute eligibility from one grouped row per user.', 'Join distinct converted users back to all eligible users and count matched IDs.'],
    explanation: 'Use the entire visible exposure history to reject contaminated assignments. The earliest remaining exposure anchors a complete 48-hour interval. Collapse purchases within it to a unique converted-user set. A left join preserves non-buyers and prevents repeated purchases from weighting the rate.',
    performance: 'An index on purchases(user_id, paid_at) supports bounded outcome searches. Materializing first exposure and crossover flags can simplify repeated analyses at a fixed audit cut.',
    followUps: ['What bias can arise from excluding crossovers?', 'How would intent-to-treat assignment differ?', 'What if exposure events arrive after the audit has closed?'],
    rubric: ['Rejects crossovers but keeps same-variant retries', 'Requires complete observation with a half-open outcome window', 'Counts outcomes at eligible-user grain'],
    dialects: { snowflake: 'Use DATEADD(hour, 48, first_at) and explicit timestamp types for the UTC cutoff.', mysql: 'Use DATE_ADD(first_at, INTERVAL 48 HOUR); COUNT(DISTINCT variant) obeys the variant collation.' },
  }),
  problem({
    id: 'sql-a36', title: 'Detect volume anomalies with a prior-run MAD baseline', domain: 'quality', minutes: 35,
    concepts: ['percentiles', 'moving-window', 'data-quality', 'null-logic'],
    context: 'A single unusually large load can distort a rolling mean. A monitor instead compares each completed load against the median and median absolute deviation (MAD) of recent known volumes.',
    prompt: 'Within each feed, ignore NULL row counts before ordering by run_no. For each known run with five earlier known runs use exactly those five most recent predecessors. Let m be their median and mad the median of their absolute deviations from m. Flag only if |row_count − m| > 3 × mad; when mad is zero any change qualifies. Return feed, run_no, row_count, baseline (m), mad for flags, ordered by feed, run_no ascending.',
    primer: 'Median absolute deviation is a second median, not the mean of deviations. Each historical row needs the median for its target run. Give known runs dense ordinals, form a five-row history per target and calculate the two ordered-set aggregates in separate stages.',
    tables: [table('loads', 'feed text, run_no int, row_count int', 'Unique run number per feed, possibly sparse. Counts are nullable nonnegative integers.')],
    sample: { loads: [['a', 1, 9], ['a', 2, 10], ['a', 3, null], ['a', 4, 11], ['a', 5, 10], ['a', 6, 12], ['a', 8, 30], ['a', 9, 11], ['b', 1, 50]] },
    hidden: [
      ['A flat baseline and gaps between run numbers', { loads: [['x', 4, 0], ['x', 8, 0], ['x', 9, 0], ['x', 20, 0], ['x', 21, 0], ['x', 22, 0], ['x', 30, 1]] }],
      ['Exact threshold, a later low anomaly and insufficient history', { loads: [['p', 1, 8], ['p', 2, 9], ['p', 3, 10], ['p', 4, 11], ['p', 5, 12], ['p', 6, 13], ['p', 7, 0], ['q', 1, 100], ['q', 2, 0]] }],
    ],
    solution: `WITH observed AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY feed ORDER BY run_no) AS n
  FROM loads WHERE row_count IS NOT NULL
), history AS (
  SELECT t.feed, t.run_no, t.row_count, h.row_count AS prior_count
  FROM observed t JOIN observed h ON h.feed = t.feed AND h.n BETWEEN t.n - 5 AND t.n - 1
  WHERE t.n > 5
), centers AS (
  SELECT feed, run_no, PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY prior_count) AS baseline
  FROM history GROUP BY feed, run_no
), spread AS (
  SELECT feed, run_no, row_count, baseline,
         PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY ABS(prior_count - baseline)) AS mad
  FROM history JOIN centers USING (feed, run_no)
  GROUP BY feed, run_no, row_count, baseline
)
SELECT feed, run_no, row_count, baseline, mad FROM spread
WHERE ABS(row_count - baseline) > 3::bigint * mad
ORDER BY feed, run_no;`,
    mistake: ['self-history', 'Trained the baseline on the run being tested', 'h.n BETWEEN t.n - 5 AND t.n - 1', 'h.n BETWEEN t.n - 4 AND t.n', 'The current observation can shift its own median and deviation threshold. Use the five prior known observations only, with no lookahead.'],
    hints: ['Number known readings rather than subtracting sparse run IDs.', 'Join each eligible target to its five immediate predecessors.', 'Calculate the historical median, then the median of distances to that same center.'],
    explanation: 'Filtering unknown counts before numbering gives each target exactly five past observations once it matures. The middle value of five is the baseline. Rejoin that center to the same history and take the middle absolute deviation. A strict comparison works even for zero spread.',
    performance: 'The intended history has five pairs per mature run, but a poorly planned ordinal self-join can examine many more candidates. For scale, index materialized (feed, n) or maintain a five-run state per feed.',
    followUps: ['What if weekday effects dominate the baseline?', 'How would you avoid alerts on tiny changes when MAD is zero?', 'Which later baselines change when a missing count arrives?'],
    rubric: ['Uses five prior known records only', 'Computes the median of deviations from the correct target baseline', 'Handles a strict threshold and zero MAD'],
    dialects: { snowflake: 'Use MEDIAN twice in separate grouped stages; the five-element sets have a unique middle position.', mysql: 'MySQL 8 lacks ordered-set medians. Rank each five-row set by value and then deviation, retaining position three each time.' },
  }),

  problem({
    id: 'sql-a37', title: 'Pool latency histograms without expanding samples', domain: 'observability', minutes: 25,
    concepts: ['percentiles', 'running-totals', 'aggregation', 'optimization'],
    context: 'Collectors send exact latency frequency tables rather than individual request records. Averaging collector percentiles loses the different sample sizes.',
    prompt: 'For each service with positive total hits, return service, requests, p50_ms, p95_ms across all its collectors, ordered by service ascending. Repeated rows contribute additional hits for that exact latency. The pth percentile is the smallest latency whose cumulative count reaches at least p% of total (nearest-rank, no interpolation). Zero-hit bins carry no weight. Work on bins, not one generated row per hit.',
    primer: 'The cumulative frequency at a latency is the number of observations no slower than it. Pool equal latency values before taking a prefix sum. Compare scaled integer counts to the target, then take the minimum qualifying latency.',
    tables: [table('histogram', 'service text, collector text, latency_ms int, hits int', 'Exact integer latencies, not range buckets. Counts are nonnegative and additive.')],
    sample: { histogram: [['a', 'east', 10, 9], ['a', 'west', 10, 1], ['a', 'east', 15, 9], ['a', 'west', 100, 1], ['b', 'east', 2, 0], ['b', 'west', 5, 7], ['c', 'west', 3, 0]] },
    hidden: [
      ['One slow collector with little traffic', { histogram: [['x', 'busy', 2, 98], ['x', 'quiet', 500, 2], ['x', 'busy', 1, 0]] }],
      ['Repeated bins and nonintegral rank positions', { histogram: [['y', 'n', 0, 3], ['y', 'n', 0, 2], ['y', 's', 1, 5], ['y', 's', 80, 1], ['a', 'n', 30, 1]] }],
    ],
    solution: `WITH bins AS (
  SELECT service, latency_ms, SUM(hits) AS weight
  FROM histogram WHERE hits > 0 GROUP BY service, latency_ms
), cdf AS (
  SELECT *, SUM(weight) OVER (PARTITION BY service) AS requests,
         SUM(weight) OVER (PARTITION BY service ORDER BY latency_ms ROWS UNBOUNDED PRECEDING) AS through
  FROM bins
)
SELECT service, requests,
       MIN(latency_ms) FILTER (WHERE 100 * through >= 50 * requests) AS p50_ms,
       MIN(latency_ms) FILTER (WHERE 100 * through >= 95 * requests) AS p95_ms
FROM cdf GROUP BY service, requests ORDER BY service;`,
    mistake: ['strict-rank', 'Skipped an exact percentile boundary', '100 * through >= 95 * requests', '100 * through > 95 * requests', 'When the cumulative count is exactly 95%, this latency already satisfies the nearest-rank definition. A strict comparison wrongly advances to a slower bin.'],
    hints: ['Pool collector frequencies at each exact latency.', 'Compute total weight and a prefix ordered by latency.', 'Find the first bin reaching each target with a conditional minimum.'],
    explanation: 'Remove empty bins and combine equal latencies. Prefix weights now reconstruct the empirical distribution without synthetic request rows. Integer cross-products avoid truncated ratios. The minimum bin meeting each inclusive threshold is the required discrete percentile.',
    performance: 'Sorting and storage depend on distinct service-latency pairs, not total requests. Store additive frequencies when regional reports must later be combined exactly.',
    followUps: ['How would interval buckets limit accuracy?', 'Why can’t you combine precomputed p95 values by averaging?', 'What state would you retain for a rolling histogram?'],
    rubric: ['Pools counts rather than percentile values', 'Uses cumulative weight with inclusive discrete cutoffs', 'Avoids request expansion and zero-only groups'],
    dialects: { snowflake: 'Use MIN(IFF(100 * through >= 95 * requests, latency_ms, NULL)) over the cumulative relation.', mysql: 'Use MIN(CASE WHEN ... THEN latency_ms END) for each threshold on MySQL 8.' },
  }),

  problem({
    id: 'sql-a38', title: 'Plan next-fit compaction without splitting files', domain: 'storage', minutes: 35,
    concepts: ['recursive-cte', 'ranking', 'aggregation'],
    context: 'A compactor reads files in a fixed partition sequence and writes groups up to 128 MiB. It cannot split files, reorder a partition or reopen a completed output.',
    prompt: 'Within each partition_id take files in ascending file_id order. Start group_no 1. Append each file to the current group if the total stays <= 128 MiB, otherwise start the next group. A file above 128 gets a group to itself. Return partition_id, group_no, first_file, last_file, total_mib for every group, ordered by partition_id, group_no ascending. Equal-sized files remain distinct.',
    primer: 'A next-fit decision depends on unused space in the current group, not on the global cumulative size. Number the input rows, then carry the group number and local occupancy from one row to the next in a recursive CTE.',
    tables: [table('files', 'partition_id int, file_id int, mib int', 'Unique file ID within partition. Sizes are positive whole MiB.')],
    sample: { files: [[1, 9, 68], [1, 1, 70], [1, 4, 60], [1, 11, 10], [2, 1, 140], [2, 2, 60], [2, 3, 68], [2, 9, 160]] },
    hidden: [
      ['Three files fit in total space but not in two sequential groups', { files: [[9, 3, 70], [9, 1, 70], [9, 2, 70], [9, 7, 58]] }],
      ['Adjacent oversized files and exact capacity at the boundary', { files: [[8, 4, 129], [8, 5, 140], [8, 7, 1], [7, 4, 100], [7, 9, 28], [7, 10, 1]] }],
    ],
    solution: `WITH RECURSIVE ordered AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY partition_id ORDER BY file_id) AS n
  FROM files
), packed(partition_id, n, file_id, mib, group_no, occupied) AS (
  SELECT partition_id, n, file_id, mib, 1, mib::bigint FROM ordered WHERE n = 1
  UNION ALL
  SELECT f.partition_id, f.n, f.file_id, f.mib,
         p.group_no + CASE WHEN p.occupied + f.mib > 128 THEN 1 ELSE 0 END,
         CASE WHEN p.occupied + f.mib > 128 THEN f.mib ELSE p.occupied + f.mib END
  FROM packed p JOIN ordered f ON f.partition_id = p.partition_id AND f.n = p.n + 1
)
SELECT partition_id, group_no, MIN(file_id) AS first_file, MAX(file_id) AS last_file,
       SUM(mib) AS total_mib
FROM packed GROUP BY partition_id, group_no ORDER BY partition_id, group_no;`,
    mistake: ['never-reset', 'Carried the previous group size into the next file', 'THEN f.mib ELSE p.occupied + f.mib END', 'THEN p.occupied + f.mib ELSE p.occupied + f.mib END', 'Opening a new group discards the unused space of the old one. Reset occupancy to the new file size or every later file appears to overflow.'],
    hints: ['Number files within each partition even when IDs have gaps.', 'Seed the first file per partition with group 1 and its own size.', 'Advance exactly one ordinal and reset the occupancy only on overflow.'],
    explanation: 'Assign a dense traversal order per partition. Each recursive step either appends to the current output or starts a new one containing the incoming file alone. Positive sizes force a new group after an oversized file. Finally summarize the assigned file ranges.',
    performance: 'The recursive chain is sequential within a partition. A streaming packer with partition-level parallelism may be more suitable for long manifests; SQL remains useful for checking the grouping policy.',
    followUps: ['Why does dividing a global running sum by 128 fail?', 'What if reordering files were allowed?', 'How would you persist open-group state across manifest pages?'],
    rubric: ['Maintains independent next-fit state per partition', 'Resets occupancy on overflow and allows exact fits', 'Handles sparse IDs and oversized singletons'],
    dialects: { snowflake: 'Compute ROW_NUMBER in a nonrecursive CTE before the recursive member and keep the carried types aligned.', mysql: 'Use a wide seed type and review cte_max_recursion_depth for long partitions on MySQL 8.' },
  }),

  problem({
    id: 'sql-a39', title: 'Forecast join fan-out from key frequencies', domain: 'optimization', minutes: 27,
    concepts: ['optimization', 'grain-fanout', 'joins', 'aggregation'],
    requireEfficiency: true,
    context: 'Two large staging relations are about to be left joined on tenant and code. Before materializing them, the warehouse needs a cardinality estimate that explains duplication and missing matches.',
    prompt: 'For each tenant present in events return tenant, event_rows, projected_rows (rows after events LEFT JOIN labels on equal tenant and code), unmatched_events, extra_rows (projected minus original). NULL codes never match. Preserve physical duplicates. Sort by tenant ascending. Derive the estimate from key counts, not the expanded join. The plan check allows at most one scan per input and no correlated subplans.',
    primer: 'For a key with L left rows and R right rows, a left join emits L × max(1, R) rows. Group both sides before joining their frequencies. A missing right key must contribute one output per left row, including a NULL left code.',
    tables: [table('events', 'tenant text, code int', 'One physical event; code may be NULL.'), table('labels', 'tenant text, code int', 'One label candidate per row. Codes are nullable and need not be unique.')],
    sample: { events: [['a', 1], ['a', 1], ['a', 2], ['a', null], ['b', 1], ['b', 5]], labels: [['a', 1], ['a', 1], ['a', 1], ['a', null], ['b', 1], ['b', 5], ['z', 9]] },
    hidden: [
      ['Only NULL keys and right-only tenants', { events: [['x', null], ['x', null], ['a', 2]], labels: [['x', null], ['x', null], ['z', 2]] }],
      ['Different multiplicities under the same code in two tenants', { events: [['a', 2], ['a', 2], ['b', 2], ['a', 3]], labels: [['b', 2], ['b', 2], ['a', 3], ['a', 3], ['a', 3]] }],
    ],
    solution: `WITH left_keys AS (
  SELECT tenant, code, COUNT(*) AS n FROM events GROUP BY tenant, code
), right_keys AS (
  SELECT tenant, code, COUNT(*) AS matches FROM labels GROUP BY tenant, code
), forecast AS (
  SELECT l.tenant, SUM(l.n) AS event_rows,
         SUM(l.n::numeric * COALESCE(r.matches, 1)) AS projected_rows,
         SUM(CASE WHEN r.matches IS NULL THEN l.n ELSE 0 END) AS unmatched_events
  FROM left_keys l LEFT JOIN right_keys r ON r.tenant = l.tenant AND r.code = l.code
  GROUP BY l.tenant
)
SELECT *, projected_rows - event_rows AS extra_rows
FROM forecast ORDER BY tenant;`,
    mistake: ['inner-size', 'Predicted inner-join cardinality', 'COALESCE(r.matches, 1)', 'COALESCE(r.matches, 0)', 'A missing right-hand match still produces a NULL-extended row for every left event. Use a factor of one for missing keys rather than zero.'],
    hints: ['Build left and right frequencies separately at tenant/code grain.', 'Join the frequency tables with ordinary equality, not NULL-safe equality.', 'Multiply left frequency by the effective right count and sum by tenant.'],
    explanation: 'Aggregate each input once. The frequency join is one-to-one per known composite key, while missing and NULL keys keep their left frequencies. Weight each key by its number of right matches, defaulting to one, and compare the result to the original count to isolate extra rows.',
    performance: 'Pre-aggregation avoids materializing a hot-key Cartesian product. Inspect EXPLAIN for one input scan each and compare aggregate memory to the number of distinct tenant-code pairs.',
    followUps: ['How would a NULL-safe join change the forecast?', 'Which keys contribute the most extra rows?', 'What would you measure in EXPLAIN ANALYZE beyond scan count?'],
    rubric: ['Models both left and right multiplicities without row explosion', 'Handles missing and NULL keys with left-join semantics', 'Reads each input once without correlated probes'],
    dialects: { snowflake: 'Use fixed-point NUMBER for the count product and inspect the query profile for intermediate row growth.', mysql: 'Use CAST(n AS DECIMAL(38,0)) before large multiplications and inspect the grouped join with EXPLAIN.' },
  }),
]
