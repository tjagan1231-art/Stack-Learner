import { example, hidden } from './pyExercise.mjs'

export const pyEvents = [
  {
    id: 'py-f22', title: 'Align fixed windows to a custom origin', domain: 'metering',
    level: 'foundation', difficulty: 'Easy', minutes: 12, unit: 'py-02', concepts: ['py-intervals', 'py-hashmap'],
    context: 'A metering contract starts at an offset from midnight. Some corrected measurements predate the nominal origin.',
    prompt: 'Given unordered (timestamp, amount) integer pairs, return a dict from window start to total amount. Windows have starts origin + i × width for any integer i and contain [start, start + width). Include windows with records totaling zero but omit empty windows.',
    constraints: ['width is a positive integer. Timestamps and amounts may be negative. Process the events once using integer arithmetic.'],
    signature: 'def window_totals(events, width, origin=0):',
    primer: 'Python // rounds down, including for a negative difference. Translating by the origin lets you use ordinary multiples of the width.',
    tests: [
      example('Boundary and cancellation', 'window_totals([(1,4),(10,3),(0,-4)],10)', { 0: 0, 10: 3 }),
      example('Before the origin', 'window_totals([(4,1),(5,2),(13,4)],8,5)', { '-3': 1, 5: 2, 13: 4 }),
      hidden('Negative exact and near boundaries', 'sorted(window_totals(iter([(-1,2),(-5,3),(-6,1)]),5).items())', [[-10, 1], [-5, 5]]),
      hidden('Sparse events only', 'window_totals([(1000002,2),(2,3)], 5, 2)', { 2: 3, 1000002: 2 }),
      hidden('Empty stream', 'window_totals([], 1)', {}),
    ],
    solution: `def window_totals(events, width, origin=0):
    totals = {}
    for time, amount in events:
        index = (time - origin) // width
        start = origin + index * width
        totals[start] = totals.get(start, 0) + amount
    return totals`,
    alternatives: [{ title: 'Subtract the remainder', code: `def window_totals(events, width, origin=0):
    totals = {}
    for time, amount in events:
        start = time - (time - origin) % width
        totals[start] = totals.get(start, 0) + amount
    return totals`, note: 'For a positive width the remainder is nonnegative, even before the origin.' }],
    bug: { id: 'truncate-toward-zero', label: 'Truncated a negative window index', from: '(time - origin) // width', to: 'int((time - origin) / width)', explain: 'Truncating −0.2 gives zero and puts an earlier event into a future window. Floor division gives −1.' },
    hints: ['Shift each timestamp relative to the origin.', 'Divide by width using floor, not truncation.', 'Convert the index back to a start time and accumulate by that key.'],
    explanation: 'Translate to origin-relative time, take the floor quotient and convert it back to the actual lower bound. Add into a sparse dictionary without filtering zero totals. Expected time is linear in events and space follows k occupied windows.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Before origin', 'Exact boundary', 'Zero net total'],
    followUps: ['How would you emit empty windows within a requested horizon?', 'Why avoid floating division for large integer timestamps?', 'What if calendar days have variable lengths?'],
    rubric: ['Floor-aligned half-open buckets', 'Correct sparse totals', 'One pass'],
  },
  {
    id: 'py-f23', title: 'Compress missing source offsets into ranges', domain: 'stream audit',
    level: 'foundation', difficulty: 'Medium', minutes: 15, unit: 'py-01', concepts: ['py-intervals', 'py-sliding-window'],
    context: 'A replay job accepts offset ranges, not millions of individual missing offsets. Its audit feed may repeat a delivered offset.',
    prompt: 'For the required integer offsets start ≤ x < stop, return sorted maximal missing ranges as (inclusive_start, exclusive_stop) pairs. seen is a nondecreasing iterable of received offsets. Ignore duplicates and offsets outside the required interval.',
    constraints: ['start ≤ stop. The range can span billions of offsets. Scan seen once, without expanding the required range.'],
    signature: 'def missing_ranges(start, stop, seen):',
    primer: 'A cursor can represent the first offset not yet accounted for. A received offset beyond that cursor exposes a whole gap at once.',
    tests: [
      example('Several gaps', 'missing_ranges(0,9,[1,2,5,6])', [[0, 1], [3, 5], [7, 9]]),
      example('No deliveries', 'missing_ranges(4,8,[])', [[4, 8]]),
      hidden('Clip and deduplicate', 'missing_ranges(3,9,iter([0,3,3,5,5,8,9,10]))', [[4, 5], [6, 8]]),
      hidden('Empty interval', 'missing_ranges(7,7,[7])', []),
      hidden('Large span', 'missing_ranges(0,10**10,[0,10**10-1])', [[1, 9999999999]]),
      hidden('Missing tail only', 'missing_ranges(1,5,[1,2,2,7])', [[3, 5]]),
    ],
    solution: `def missing_ranges(start, stop, seen):
    cursor = start
    gaps = []
    for offset in seen:
        if offset < cursor:
            continue
        if offset >= stop:
            break
        if offset > cursor:
            gaps.append((cursor, offset))
        cursor = offset + 1
    if cursor < stop:
        gaps.append((cursor, stop))
    return gaps`,
    bug: { id: 'missing-tail', label: 'Found only gaps followed by an arrival', from: '    if cursor < stop:\n        gaps.append((cursor, stop))\n', to: '', explain: 'There may be no later arrival to expose a missing suffix. Compare the final cursor to the requested stop explicitly.' },
    hints: ['Track the first offset not yet covered.', 'If an incoming offset is larger than the cursor, everything in between is missing.', 'Advance past each valid arrival and finish with the remaining suffix up to stop.'],
    explanation: 'Skip old or duplicate offsets, and stop once the sorted stream passes the requested interval. Each jump emits one compressed gap. Flush the remaining suffix at EOF. Work is linear in observed offsets, not the numeric span, and storage is the k output intervals.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Missing suffix', 'Duplicates below cursor', 'Very sparse range'],
    followUps: ['How would you split a large missing range into bounded replay jobs?', 'How would you reconcile two independently sorted delivery files?', 'Why is the upper endpoint exclusive?'],
    rubric: ['Maximal clipped gaps', 'No range expansion', 'Handles missing suffix'],
  },
  {
    id: 'py-i29', title: 'Debug a regressing event-time watermark', domain: 'event time',
    level: 'intermediate', difficulty: 'Medium', minutes: 16, unit: 'py-02', concepts: ['py-hashmap', 'py-ingestion'],
    context: 'A late event currently drags the watermark backward and lets even older events into a closed report. Partitions progress independently.',
    prompt: 'Fix the starter. Return zero-based arrival indices of late events in order. For each (partition, timestamp), late means strictly below the greatest timestamp previously seen in that partition minus lag. A partition’s first event is never late. Keep all repeats on the boundary.',
    constraints: ['Partition IDs are strings, timestamps are integers and lag ≥ 0. Do not sort arrival order.'],
    signature: 'def late_indices(events, lag):',
    debug: true,
    primer: 'An event-time watermark represents progress, not simply the last observed timestamp. Keeping a maximum makes that progress monotonic despite disorder.',
    tests: [
      example('Late events in succession', "late_indices([('p',20),('p',10),('p',12)], 5)", [1, 2]),
      example('Independent clocks', "late_indices([('a',50),('b',1),('a',45)], 5)", []),
      hidden('Accepted disorder cannot lower progress', "late_indices(iter([('x',9),('x',6),('x',4),('x',5)]), 3)", [2, 3]),
      hidden('Negative timestamps and zero tolerance', "late_indices([('a',-2),('a',-2),('a',-3),('b',-100)],0)", [2]),
      hidden('Advance high-water mark', "late_indices([('x',1),('x',20),('y',3),('x',18),('x',17)],2)", [4]),
    ],
    solution: `def late_indices(events, lag):
    high = {}
    late = []
    for index, (partition, time) in enumerate(events):
        previous = high.get(partition, time)
        if time < previous - lag:
            late.append(index)
        high[partition] = max(previous, time)
    return late`,
    bug: { id: 'last-not-high', label: 'Used the previous arrival as progress', from: 'high[partition] = max(previous, time)', to: 'high[partition] = time', explain: 'An out-of-order arrival, even one within tolerance, cannot undo progress. Retain the largest timestamp per partition.' },
    hints: ['Trace the threshold after the sequence 20, 10, 12.', 'A partition’s threshold must never move backward.', 'Compare with the old maximum minus lag, then store max(old, current).'],
    explanation: 'Initialize a new partition from its own timestamp. Compare each arrival with that partition’s previous threshold using a strict inequality. Update the maximum, never the last arrival. Expected work is linear; partition state plus returned indices can be linear.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['First negative timestamp', 'Exact tolerance boundary', 'Consecutive late rows'],
    followUps: ['How would an idle partition affect a global watermark?', 'How would you quarantine clock-skewed future events?', 'Which state must persist across restarts?'],
    rubric: ['Nondecreasing partition progress', 'Strict late boundary', 'Retains arrival order'],
  },
  {
    id: 'py-i30', title: 'Suppress duplicate alerts until expiry', domain: 'notifications',
    level: 'intermediate', difficulty: 'Medium', minutes: 19, unit: 'py-04', concepts: ['py-stack', 'py-hashmap', 'py-generators'],
    context: 'A noisy sensor sends repeat alerts. Suppressed retries must not keep extending the silence period, and old identifiers must leave memory.',
    prompt: 'Given (timestamp, alert_id) events in nondecreasing time order, yield accepted events unchanged. Accept an ID if it has not been accepted in the previous ttl seconds. A delivery at t blocks that ID on [t, t + ttl), not at the expiry itself. Suppressed events do not restart the timer.',
    constraints: ['ttl is a positive integer, IDs are strings. Evict expired state as events arrive. Process one pass without sorting.'],
    signature: 'def deliver_alerts(events, ttl):',
    primer: 'With a fixed lifetime and ordered arrivals, accepted alerts also expire in order. A queue manages expiry while a set handles membership.',
    tests: [
      example('Retry does not refresh', "list(deliver_alerts([(0,'a'),(4,'a'),(5,'a')], 5))", [[0, 'a'], [5, 'a']]),
      example('Independent alerts', "list(deliver_alerts([(1,'x'),(1,'y'),(1,'x')], 2))", [[1, 'x'], [1, 'y']]),
      hidden('Several expire together', "list(deliver_alerts(iter([(1,'a'),(1,'b'),(4,'b'),(4,'a')]),3))", [[1, 'a'], [1, 'b'], [4, 'b'], [4, 'a']]),
      hidden('Long gap and repeated suppressions', "list(deliver_alerts([(2,'x'),(3,'x'),(4,'x'),(5,'x'),(30,'x')],3))", [[2, 'x'], [5, 'x'], [30, 'x']]),
      hidden('Lazy first delivery', "(lambda it: (next(deliver_alerts(it,1)), next(it)))(iter([(2,'a'),(3,'a')]))", [[2, 'a'], [3, 'a']]),
    ],
    solution: `from collections import deque

def deliver_alerts(events, ttl):
    expiry = deque()
    active = set()
    for time, key in events:
        while expiry and expiry[0][0] <= time:
            _, old = expiry.popleft()
            active.remove(old)
        if key not in active:
            active.add(key)
            expiry.append((time + ttl, key))
            yield time, key`,
    bug: { id: 'ttl-inclusive', label: 'Blocked alerts at their exact expiry', from: 'expiry[0][0] <= time', to: 'expiry[0][0] < time', explain: 'Expiry is the first allowed timestamp. Retire all entries with expiry equal to the current time before checking membership.' },
    hints: ['Track accepted events only.', 'Fixed TTL makes expiration order identical to acceptance order.', 'Drain expired entries from a deque and set, then add the ID only if absent.'],
    explanation: 'Evict all expired IDs before making a decision. Each accepted alert enters both the active set and the expiry queue; a duplicate changes neither. Every queued entry is removed at most once, for expected linear time and space bounded by k concurrently active IDs.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Expiry equality', 'Simultaneous alerts', 'Long gap with many expirations'],
    followUps: ['What if each alert has a different TTL?', 'How would you clean state without new traffic?', 'Should failed deliveries start the timer?'],
    rubric: ['Only acceptance starts a timer', 'Expires all due entries', 'Memory follows active IDs'],
  },
  {
    id: 'py-i31', title: 'Enrich orders with an as-of price', domain: 'temporal joins',
    level: 'intermediate', difficulty: 'Hard', minutes: 24, unit: 'py-09', concepts: ['py-sorting', 'py-hashmap', 'py-intervals'],
    context: 'Applying today’s price to older orders introduced future information into a margin report. Price corrections may share an effective timestamp.',
    prompt: 'prices contains (sku, effective_time, cents); orders contains (sku, order_time). For each order in original order, return the price at the latest effective_time ≤ order_time. For equal effective times the last price in input order wins. Return None if no such price exists or it is older than max_age.',
    constraints: ['Both inputs may be unsorted. Times and prices are integers. max_age ≥ 0 and age exactly equal to it is valid. Avoid a full price scan per order.'],
    signature: 'def asof_prices(prices, orders, max_age):',
    primer: 'A stable sort by effective time keeps corrections in arrival order. bisect_right with a key function can search a sorted list of pairs by just their first field.',
    tests: [
      example('No future price', "asof_prices([('x',8,80),('x',3,30)], [('x',2),('x',7),('x',8)],5)", [null, 30, 80]),
      example('Correction lowers price', "asof_prices([('x',4,50),('x',4,20)], [('x',4)],0)", [20]),
      hidden('Age cutoff and absent SKU', "asof_prices([('a',1,0),('b',3,9)], [('a',4),('b',5),('c',1),('a',3)],2)", [null, 9, null, 0]),
      hidden('Later correction wins, not largest', "asof_prices([('x',3,100),('x',1,90),('x',3,25)], [('x',4),('x',1)],4)", [25, 90]),
      hidden('No prices', "asof_prices([], [('x',6)],10)", [null]),
    ],
    solution: `from bisect import bisect_right
from operator import itemgetter

def asof_prices(prices, orders, max_age):
    history = {}
    for sku, time, cents in prices:
        history.setdefault(sku, []).append((time, cents))
    for rows in history.values():
        rows.sort(key=itemgetter(0))
    result = []
    for sku, time in orders:
        rows = history.get(sku, [])
        pos = bisect_right(rows, time, key=itemgetter(0)) - 1
        if pos < 0 or time - rows[pos][0] > max_age:
            result.append(None)
        else:
            result.append(rows[pos][1])
    return result`,
    bug: { id: 'price-tie-sort', label: 'Sorted equal timestamps by price', from: 'rows.sort(key=itemgetter(0))', to: 'rows.sort()', explain: 'Tuple sorting uses cents as a secondary key. A lower correction can then be moved before the value it replaces.' },
    hints: ['Build a separate time-ordered history for each SKU.', 'Stable-sort only by time so the last correction remains last.', 'Find the right insertion position, step back one, then check for a missing or stale predecessor.'],
    explanation: 'Group by SKU and sort stably on time alone. An upper-bound search lands just after all eligible corrections. Its predecessor is the latest price; validate its age and append in order sequence. For n total rows, sorting and queries cost O(n log n) and storage is linear.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    edgeCases: ['Before the first price', 'Same-time lower correction', 'Zero price at the age limit'],
    followUps: ['How would you merge two streams already sorted by SKU and time?', 'How could late price corrections trigger targeted recomputation?', 'What if prices have explicit expiration dates?'],
    rubric: ['No future lookup', 'Stable correction ties', 'Inclusive freshness threshold'],
  },
  {
    id: 'py-i32', title: 'Integrate a changing meter rate', domain: 'usage billing',
    level: 'intermediate', difficulty: 'Medium', minutes: 19, unit: 'py-04', concepts: ['py-intervals', 'py-generators'],
    context: 'A meter reports a new per-second rate only when it changes. A billing period may start between two reports.',
    prompt: 'Return total usage in [start, stop) from ordered (timestamp, rate) changes. A rate applies from its timestamp until replaced. The initial rate before any report is zero; the last report at a tied timestamp wins. Include the rate already active at start.',
    constraints: ['Integer timestamps and nonnegative rates, start ≤ stop. One pass over nondecreasing changes without expanding time into seconds.'],
    signature: 'def usage(changes, start, stop):',
    primer: 'A constant rate earns rate × elapsed time over each interval. The final interval may end at the billing cutoff rather than another change.',
    tests: [
      example('Rate carried in', 'usage([(1,3),(7,5)], 4, 10)', 24),
      example('Starts before first reading', 'usage([(3,4)], 0, 5)', 8),
      hidden('Ties and cutoff', 'usage(iter([(0,1),(2,2),(2,5),(6,99)]),2,6)', 20),
      hidden('No in-period change', 'usage([(-9,4),(-2,7),(100,1)],0,10)', 70),
      hidden('Zero width and no data', '[usage([(0,9)],2,2), usage([],0,20)]', [0, 0]),
      hidden('Large span with a pause', 'usage([(0,2),(4,0),(8,1)],0,10**9)', 1000000000),
    ],
    solution: `def usage(changes, start, stop):
    cursor = start
    total = rate = 0
    for time, new_rate in changes:
        if time >= stop:
            break
        if time > cursor:
            total += (time - cursor) * rate
            cursor = time
        rate = new_rate
    return total + (stop - cursor) * rate`,
    bug: { id: 'ignore-carry', label: 'Discarded all pre-period readings', from: 'if time >= stop:', to: 'if time < start:\n            continue\n        if time >= stop:', explain: 'Older readings do not directly accrue charges here, but the latest one sets the rate at the start of the billing period.' },
    hints: ['Track the rate in force and the first unbilled instant.', 'Reports before start change the rate but not the billing cursor.', 'At each in-range change, charge the old rate first, then finish the last interval at stop.'],
    explanation: 'Begin the cursor at start and update the active rate for earlier reports. For later changes charge only the elapsed interval under the previous rate. Finish the tail up to stop. Each change is read at most once and three scalar accumulators suffice.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    edgeCases: ['Carry-in rate', 'Several changes at one time', 'No report at stop'],
    followUps: ['How would you calculate the time-weighted average?', 'How would you flag a missing initial reading instead of assuming zero?', 'How would you answer many billing periods efficiently?'],
    rubric: ['Carries prior rate', 'Uses old rate before each change', 'Includes final interval only up to cutoff'],
  },
  {
    id: 'py-i33', title: 'Audit pipeline run transitions', domain: 'orchestration',
    level: 'intermediate', difficulty: 'Medium', minutes: 18, unit: 'py-02', concepts: ['py-hashmap', 'py-validation'],
    context: 'An orchestration audit log interleaves runs. Invalid transitions must be visible to operators without corrupting the state used to evaluate later events.',
    prompt: 'Given (run_id, action) events, return (final_states, rejected 1-based event numbers). Only these transitions are legal: unseen + start → running; running + fail → failed; failed + retry → running; running + finish → done. Reject every other combination without changing state. Do not create a run for a rejected action.',
    constraints: ['Actions and run IDs are strings. Process in arrival order in one pass. A done run is terminal.'],
    signature: 'def audit_runs(events):',
    primer: 'A transition table maps a (current state, action) pair to the next state. A missing entry can represent rejection without many nested conditionals.',
    tests: [
      example('Retry after failure', "audit_runs([('a','start'),('a','fail'),('a','retry'),('a','finish')])", [{ a: 'done' }, []]),
      example('Invalid first action', "audit_runs([('x','finish'),('a','start'),('a','retry')])", [{ a: 'running' }, [1, 3]]),
      hidden('Reject without corrupting state', "audit_runs([('a','start'),('a','start'),('a','fail'),('a','finish'),('a','retry')])", [{ a: 'running' }, [2, 4]]),
      hidden('Terminal and unknown action', "audit_runs([('x','start'),('x','finish'),('x','start'),('y','wait')])", [{ x: 'done' }, [3, 4]]),
      hidden('Interleaved runs', "audit_runs(iter([('r','start'),('q','start'),('r','finish'),('q','fail'),('r','fail')]))", [{ r: 'done', q: 'failed' }, [5]]),
      hidden('No events', 'audit_runs([])', [{}, []]),
    ],
    solution: `def audit_runs(events):
    transitions = {
        (None, 'start'): 'running',
        ('running', 'fail'): 'failed',
        ('failed', 'retry'): 'running',
        ('running', 'finish'): 'done',
    }
    states, rejected = {}, []
    for line, (run, action) in enumerate(events, 1):
        new = transitions.get((states.get(run), action))
        if new is None:
            rejected.append(line)
        else:
            states[run] = new
    return states, rejected`,
    bug: { id: 'restart-done', label: 'Reopened a completed run', from: "(None, 'start'): 'running',", to: "(None, 'start'): 'running',\n        ('done', 'start'): 'running',", explain: 'A finished run ID is immutable. A new execution needs a new ID; a duplicate start is a reject.' },
    hints: ['Model one run first, then store its state by ID.', 'Encode only the four valid state/action pairs.', 'A lookup miss records the input number but must not write to the state map.'],
    explanation: 'Use None for an unseen run and define only legal transitions. Look up each arrival in the fixed table, recording either the next state or a rejection. Each event costs expected constant time; final states and rejected positions may grow linearly.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Unseen finish', 'Repeated start', 'Retry after successful completion'],
    followUps: ['How would an event ID affect duplicate handling?', 'Which states should be retained for a late audit?', 'How would you explain the failed transition to the operator?'],
    rubric: ['Strict transition rules', 'Isolated run state', 'Rejects do not overwrite valid state'],
  },
  {
    id: 'py-a07', title: 'Apply versioned patches and tombstones', domain: 'change capture',
    level: 'advanced', difficulty: 'Hard', minutes: 28, unit: 'py-02', concepts: ['py-ingestion', 'py-hashmap', 'py-sorting'],
    context: 'A customer feed delivers partial patches out of order. A stale retry after deletion must not resurrect old fields, even in a later batch.',
    prompt: 'snapshot maps each ID to (version, data) where data is a flat dict or None for a deletion. Apply unordered (id, version, patch) changes in ascending integer version order. Ignore versions ≤ the current version for that ID; the first arrival wins ties. A dict updates only supplied fields, including nulls. None deletes all data but retains the version. A newer dict after deletion starts fresh. Return a new snapshot.',
    constraints: ['Keys are strings and field values are scalars. Do not mutate or share data dictionaries with the inputs. Keep deleted IDs and their versions.'],
    signature: 'def apply_changes(snapshot, changes):',
    setup: `def check_copies():
    old = {'a': (2, {'x':1}), 'b': (1, {})}
    patch = {'y':3}
    result = apply_changes(old, [('a',3,patch), ('c',1,patch)])
    result['a'][1]['x'] = 9
    result['b'][1]['edit'] = 1
    result['c'][1]['y'] = 8
    return old, patch`,
    primer: 'A tombstone carries ordering information even without row data. Stable sorting preserves original order among equal versions; merging older patches first keeps fields omitted by later updates.',
    tests: [
      example('Partial patches out of order', "apply_changes({}, [('u',3,{'b':None}),('u',1,{'a':1,'b':2})])", { u: [3, { a: 1, b: null }] }),
      example('Deletion followed by recreation', "apply_changes({'u':(2,{'old':1})}, [('u',5,{'x':2}),('u',4,None)])", { u: [5, { x: 2 }] }),
      hidden('Deletion survives replay', "apply_changes(apply_changes({}, [('k',7,None)]), [('k',5,{'v':1}),('k',7,{})])", { k: [7, null] }),
      hidden('First tied patch wins', "apply_changes({'b':(1,None)}, [('a',2,{'x':1}), ('a',2,None), ('b',3,{})])", { a: [2, { x: 1 }], b: [3, {}] }),
      hidden('Untouched inputs and unshared outputs', 'check_copies()', [{ a: [2, { x: 1 }], b: [1, {}] }, { y: 3 }]),
      hidden('Stale snapshot patch ignored', "apply_changes({'k':(5,{'a':1})}, [('k',4,{'b':2}), ('k',6,None)])", { k: [6, null] }),
    ],
    solution: `def apply_changes(snapshot, changes):
    result = {key: (version, None if row is None else row.copy())
              for key, (version, row) in snapshot.items()}
    for key, version, patch in sorted(changes, key=lambda event: event[1]):
        if key in result and version <= result[key][0]:
            continue
        if patch is None:
            row = None
        else:
            row = result[key][1] if key in result else None
            if row is None:
                row = {}
            row.update(patch)
        result[key] = (version, row)
    return result`,
    bug: { id: 'overwrite-ties', label: 'Reapplied an already seen version', from: 'version <= result[key][0]', to: 'version < result[key][0]', explain: 'Equal versions are retries. Permitting a later tied patch to overwrite the first also allows same-version resurrection after deletion.' },
    hints: ['Copy all existing row dictionaries before applying changes.', 'Sort stably by version and skip versions already represented by that key.', 'Keep a version even for deletes; create a new empty row when patching a tombstone.'],
    explanation: 'Copy existing data once and sort changes stably by version. Ignore old and tied events. Delete by storing None with its version; otherwise update the result-owned row or start fresh. For n input rows and fields combined, sorting dominates the O(n log n) upper bound; working storage and output are linear.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    edgeCases: ['Stale event after deletion', 'Null field vs deleted row', 'Same-version conflict'],
    followUps: ['When can a tombstone be safely compacted?', 'How would you detect different payloads for a repeated version?', 'How would you process a feed already sorted per key?'],
    rubric: ['Stable per-ID version policy', 'Deletes prevent stale replay', 'No input aliases'],
  },
  {
    id: 'py-a08', title: 'Measure peak warehouse load and duration', domain: 'capacity planning',
    level: 'advanced', difficulty: 'Hard', minutes: 24, unit: 'py-09', concepts: ['py-intervals', 'py-sorting', 'py-hashmap'],
    context: 'A warehouse bills for peak concurrent compute units. Operations also needs to know how long the peak lasted across repeated bursts.',
    prompt: 'Each reservation is (start, end, units) on [start, end). Return (peak_units, total_time_at_peak, first_peak_start). Sum the durations of all peak spans, even disjoint ones. Treat all changes at one timestamp simultaneously. Return (0, 0, None) for no reservations.',
    constraints: ['Unsorted integer times with start < end and positive integer units. The time range may be large; do not expand to individual ticks.'],
    signature: 'def peak_load(reservations):',
    primer: 'A sweep line stores a positive change at each start and a negative change at each end. Between consecutive distinct endpoints the load cannot change.',
    tests: [
      example('Intersecting reservations', 'peak_load([(1,6,3),(3,5,4)])', [7, 2, 3]),
      example('Separated peaks', 'peak_load([(5,8,2),(0,1,2)])', [2, 4, 0]),
      hidden('Simultaneous handoff', 'peak_load([(0,4,3),(4,9,3),(2,6,1)])', [4, 4, 2]),
      hidden('New higher peak resets duration', 'peak_load([(-5,3,3),(6,8,4),(10,11,4)])', [4, 3, 6]),
      hidden('Coincident edges and large gaps', 'peak_load([(1,2,2),(1,2,5),(10**9,10**9+2,7)])', [7, 3, 1]),
      hidden('Empty schedule', 'peak_load([])', [0, 0, null]),
    ],
    solution: `from collections import Counter

def peak_load(reservations):
    delta = Counter()
    for start, end, units in reservations:
        delta[start] += units
        delta[end] -= units
    times = sorted(delta)
    current = peak = duration = 0
    first = None
    for start, end in zip(times, times[1:]):
        current += delta[start]
        if current > peak:
            peak, duration, first = current, end - start, start
        elif current == peak:
            duration += end - start
    return peak, duration, first`,
    bug: { id: 'last-peak-only', label: 'Overwrote the duration on a tie', from: 'duration += end - start', to: 'duration = end - start', explain: 'The question asks for total peak time across all spans. A tie extends that total, not just the last occurrence.' },
    hints: ['Record changes at endpoints, not every occupied second.', 'Add all changes sharing a timestamp before measuring the next span.', 'Reset duration and first start on a higher peak; only add duration on ties.'],
    explanation: 'Combine load deltas per endpoint. Sweep adjacent sorted endpoints and update the load for the entire next span. A new maximum replaces the old evidence; equal maxima contribute more duration while preserving the earliest start. Sorting O(n) endpoints costs O(n log n), and the event map is linear.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    edgeCases: ['Start and end at the same instant', 'Disjoint equal peaks', 'A higher later peak'],
    followUps: ['How would you return all maximal peak ranges?', 'What changes if each reservation ramps its load gradually?', 'How would you answer repeated threshold-duration queries?'],
    rubric: ['Aggregates tied endpoints', 'Accumulates every peak span', 'No time-domain expansion'],
  },
  {
    id: 'py-a09', title: 'Enforce per-tenant upload budgets', domain: 'rate limiting',
    level: 'advanced', difficulty: 'Hard', minutes: 25, unit: 'py-06', concepts: ['py-oop', 'py-hashmap', 'py-ingestion'],
    context: 'A shared uploader gives every tenant a separate burst allowance. Rejected requests must not consume tokens, and idle time cannot earn an unlimited balance.',
    prompt: 'Implement UploadBudget(capacity, period) with allow(tenant, time, cost) returning a bool. Each tenant starts full and earns one token at every positive multiple of period, capped at capacity. Apply refills before a request, including at its exact time. Deduct the full cost only if affordable. Keep instances independent.',
    constraints: ['Positive integer capacity, period and costs. Nonnegative integer timestamps are nondecreasing for each tenant. Use O(1) expected work per call, even over long idle gaps.'],
    signature: 'class UploadBudget:',
    starter: `class UploadBudget:
    def __init__(self, capacity, period):
        self.capacity = capacity
        self.period = period

    def allow(self, tenant, time, cost):
        pass
`,
    setup: `def decisions(capacity, period, requests):
    budget = UploadBudget(capacity, period)
    return [budget.allow(*request) for request in requests]

def independent():
    first = UploadBudget(1, 10)
    second = UploadBudget(1, 10)
    return first.allow('a', 0, 1), second.allow('a', 0, 1), first.allow('a', 0, 1)`,
    primer: 'Number the global refill boundaries with time // period. Store the last tick processed for each tenant as well as its token balance.',
    tests: [
      example('Exact tick', "decisions(2,5,[('a',4,2),('a',4,1),('a',5,1)])", [true, false, true]),
      example('No partial debit', "decisions(3,10,[('b',0,2),('b',1,2),('b',2,1)])", [true, false, true]),
      hidden('Idle balance capped', "decisions(2,3,[('p',0,2),('p',10**9,3),('p',10**9,2),('p',10**9,1)])", [true, false, true, false]),
      hidden('No repeated refill on denial', "decisions(4,2,[('x',0,4),('x',4,3),('x',4,3),('x',6,3)])", [true, false, false, true]),
      hidden('Isolated tenants and local clocks', "decisions(1,3,[('a',5,1),('b',0,1),('a',6,1),('b',1,1)])", [true, true, true, false]),
      hidden('Independent budget objects', 'independent()', [true, true, false]),
    ],
    solution: `class UploadBudget:
    def __init__(self, capacity, period):
        self.capacity = capacity
        self.period = period
        self.balances = {}

    def allow(self, tenant, time, cost):
        tick = time // self.period
        tokens, last = self.balances.get(tenant, (self.capacity, tick))
        tokens = min(self.capacity, tokens + tick - last)
        allowed = tokens >= cost
        if allowed:
            tokens -= cost
        self.balances[tenant] = tokens, tick
        return allowed`,
    bug: { id: 'uncapped-refill', label: 'Accumulated unlimited idle credits', from: 'min(self.capacity, tokens + tick - last)', to: 'tokens + tick - last', explain: 'Refill earns tokens only up to the burst capacity. A very long pause must not let an oversized request through.' },
    hints: ['Keep state on each instance, keyed by tenant.', 'Count crossed global boundaries by subtracting tick indices, not by dividing elapsed seconds between requests.', 'Clamp before comparing, deduct only on approval, and record the processed tick even on denial.'],
    explanation: 'Convert time to a refill tick. Add elapsed ticks to this tenant’s balance and cap it. Debit only a successful request, then remember the current tick so a retry cannot earn tokens twice. Each call needs expected constant work and the object stores k tenant balances.',
    complexity: { time: 'O(1)', space: 'O(k)' },
    edgeCases: ['At a global tick', 'Cost above capacity', 'Repeated denials at one time'],
    followUps: ['When can an idle balance be evicted safely?', 'How would you implement a continuous rather than discrete refill?', 'How would you keep updates atomic across multiple workers?'],
    rubric: ['Per-instance and per-tenant state', 'Accurate capped refills', 'No debit for denials'],
  },
]
