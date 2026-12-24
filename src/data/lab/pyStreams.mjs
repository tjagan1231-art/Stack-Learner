import { example, hidden, errorName } from './pyExercise.mjs'

export const pyStreams = [
  {
    id: 'py-f19', title: 'Convert device counters to increments', domain: 'telemetry',
    level: 'foundation', difficulty: 'Medium', minutes: 14, unit: 'py-04', concepts: ['py-generators', 'py-hashmap'],
    context: 'Devices publish cumulative totals and reset to zero on restart. A negative usage charge should never result from a restart.',
    prompt: 'Consume (device, total) pairs in arrival order. The first reading for each device is its baseline: emit nothing. For later readings yield (device, increase), including zero. When the total drops, treat the current total as the increase since reset.',
    constraints: ['Totals are nonnegative integers and device IDs are strings. Emit lazily and keep only one total per device.'],
    signature: 'def increments(readings):',
    primer: 'A generator pauses at yield, keeping its local variables. A dictionary lets interleaved device histories share a single pass without sharing a baseline.',
    tests: [
      example('Restart', "list(increments([('a',8), ('a',13), ('a',2)]))", [['a', 5], ['a', 2]]),
      example('Baseline only', "list(increments([('a',1), ('b',2)]))", []),
      hidden('Interleaving and zero', "list(increments(iter([('b',0), ('a',5), ('b',0), ('a',1), ('a',4)])))", [['b', 0], ['a', 1], ['a', 3]]),
      hidden('Read only through first delta', "(lambda src: (next(increments(src)), next(src)))(iter([('a',1), ('a',2), ('z',8)]))", [['a', 1], ['z', 8]]),
      hidden('Several consecutive drops', "list(increments([('s',10), ('s',9), ('s',8), ('s',0)]))", [['s', 9], ['s', 8], ['s', 0]]),
    ],
    solution: `def increments(readings):
    previous = {}
    for device, total in readings:
        if device in previous:
            old = previous[device]
            yield device, total - old if total >= old else total
        previous[device] = total`,
    bug: { id: 'clamp-reset', label: 'Clamped negative deltas to zero', from: 'total - old if total >= old else total', to: 'max(0, total - old)', explain: 'On reset the counter may already have accrued new usage. Zero discards that amount.' },
    hints: ['Separate a first reading from a previous total of zero.', 'Store the last value by device ID.', 'Compute either a difference or the new total, then replace the baseline even after a reset.'],
    explanation: 'Look up the device before updating it. Emit a normal difference or a post-reset total only when a baseline exists. Expected work is constant per reading and storage is one entry for each of k devices.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Baseline of zero', 'Repeated total', 'Interleaved resets'],
    followUps: ['What if the counter wraps at a known maximum?', 'How would out-of-order readings change the contract?', 'How would you resume from a checkpoint?'],
    rubric: ['Independent baselines', 'Handles resets without losing usage', 'Produces results on demand'],
  },
  {
    id: 'py-f20', title: 'Find the first replica divergence', domain: 'reconciliation',
    level: 'foundation', difficulty: 'Easy', minutes: 12, unit: 'py-04', concepts: ['py-generators', 'py-validation'],
    context: 'Two ordered replicas should be identical. Operators want the first bad offset without fetching the rest of either export.',
    prompt: 'Return the zero-based index of the first unequal pair or the first unmatched item when lengths differ. Return None if both iterables are identical. None is itself a valid item. Stop as soon as the answer is known.',
    constraints: ['Inputs may be single-use iterators of scalar values. Use constant extra space.'],
    signature: 'def first_difference(left, right):',
    primer: 'zip stops at the shorter input. itertools.zip_longest continues with a fill value; a fresh object() cannot be confused with actual input data.',
    tests: [
      example('Unequal item', "first_difference(['a','b'], ['a','c'])", 1),
      example('Extra null', 'first_difference([1], [1,None])', 1),
      hidden('Shorter right side', 'first_difference(iter([None,2,None]), iter([None,2]))', 2),
      hidden('No mismatch', '[first_difference([], []), first_difference([None,0], [None,0])]', [null, null]),
      hidden('Stop on first mismatch', "(lambda a,b: (first_difference(a,b), next(a), next(b)))(iter([2,3]), iter([5,6]))", [0, 3, 6]),
    ],
    solution: `from itertools import zip_longest

def first_difference(left, right):
    missing = object()
    for index, (a, b) in enumerate(zip_longest(left, right, fillvalue=missing)):
        if a != b:
            return index
    return None`,
    alternatives: [{ title: 'Advance both iterators explicitly', code: `def first_difference(left, right):
    a, b = iter(left), iter(right)
    end = object()
    index = 0
    while True:
        x, y = next(a, end), next(b, end)
        if x is end and y is end:
            return None
        if x != y:
            return index
        index += 1`, note: 'The unique sentinel distinguishes equal exhaustion from a trailing null.' }],
    bug: { id: 'null-sentinel', label: 'Used None to mark exhaustion', from: 'missing = object()', to: 'missing = None', explain: 'A real null at the end of the longer replica then looks equal to a missing item on the other side.' },
    hints: ['Unequal lengths are mismatches too.', 'Pair until both sides end, not just the shorter one.', 'Use a private fill object and return on the first unequal pair.'],
    explanation: 'Pair items lazily, padding an exhausted side with a unique object. Enumerate to identify the first mismatch, including an extra null. Only one pair and an index are needed; matching inputs require a full linear scan.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    edgeCases: ['Trailing null', 'Both empty', 'Mismatch at offset zero'],
    followUps: ['How would you report both differing values?', 'What if floating measurements have a tolerance?', 'When can order-independent comparison avoid sorting?'],
    rubric: ['Detects length differences', 'No collision with real nulls', 'Short-circuits'],
  },
  {
    id: 'py-i16', title: 'Pack uploads by UTF-8 byte budget', domain: 'batch delivery',
    level: 'intermediate', difficulty: 'Medium', minutes: 20, unit: 'py-04', concepts: ['py-generators', 'py-strings', 'py-validation'],
    context: 'A bulk endpoint limits payload bytes rather than record count. Every transmitted line includes an LF terminator.',
    prompt: 'Yield nonempty lists of input strings, greedily packing as many successive lines as fit. Charge len(line.encode("utf-8")) + 1 bytes per line. Preserve order. Flush an exact fit immediately. Raise ValueError when a line alone exceeds the limit, before emitting any pending partial batch.',
    constraints: ['limit is positive; lines do not contain line breaks. Buffer only the current batch and at most one incoming line.'],
    signature: 'def upload_batches(lines, limit):',
    setup: errorName,
    primer: 'len(str) counts Unicode code points; len(str.encode()) counts UTF-8 bytes. A running byte total avoids recomputing the size of a batch after each append.',
    tests: [
      example('Non-ASCII records', "list(upload_batches(['é','ab','','x'], 5))", [['é'], ['ab', ''], ['x']]),
      example('Over limit', "error_name(lambda: list(upload_batches(['猫'], 3)))", 'ValueError'),
      hidden('Multibyte boundary', "list(upload_batches(iter(['✓','x','y','']), 5))", [['✓'], ['x', 'y', '']]),
      hidden('Exact fit does not prefetch', "(lambda s: (next(upload_batches(s,4)), next(s)))(iter(['a','b','c']))", [['a', 'b'], 'c']),
      hidden('Oversized after a partial batch', "error_name(lambda: next(upload_batches(['', 'éé'], 4)))", 'ValueError'),
      hidden('Empty source and empty records', "[list(upload_batches([],1)), list(upload_batches(['',''],1))]", [[], [[''], ['']]]),
    ],
    solution: `def upload_batches(lines, limit):
    batch, used = [], 0
    for line in lines:
        cost = len(line.encode('utf-8')) + 1
        if cost > limit:
            raise ValueError('record too large')
        if used + cost > limit:
            yield batch
            batch, used = [], 0
        batch.append(line)
        used += cost
        if used == limit:
            yield batch
            batch, used = [], 0
    if batch:
        yield batch`,
    bug: { id: 'character-limit', label: 'Charged characters instead of bytes', from: "len(line.encode('utf-8'))", to: 'len(line)', explain: 'An accented character or emoji can require several bytes. Counting characters can produce a request larger than the endpoint accepts.' },
    hints: ['Include the terminator even for an empty line.', 'Reject an oversized row before considering a flush.', 'Flush before an overflow, immediately on equality, and once more at EOF only if nonempty.'],
    explanation: 'Measure each record once, validating it before changing the batch. Flush before an overflow, append the record, then emit exact fits without looking ahead. Time scales with total encoded bytes n and memory with batch plus largest candidate size k.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Multibyte code points', 'Empty records', 'Oversized candidate after a partial batch'],
    followUps: ['How would you add a row-count ceiling?', 'What changes if payloads are compressed?', 'How would you quarantine oversize records while continuing?'],
    rubric: ['Bytes plus delimiters', 'Greedy stable packing', 'Immediate exact-fit flush'],
  },
  {
    id: 'py-i17', title: 'Summarize contiguous machine states', domain: 'industrial logs',
    level: 'intermediate', difficulty: 'Medium', minutes: 15, unit: 'py-04', concepts: ['py-generators'],
    context: 'A production line logs (state, seconds) slices. Operators need distinct runs, not a daily total per state.',
    prompt: 'Yield one (state, slice_count, total_seconds) triple for each maximal contiguous run of the same state. If a state reappears later it begins a new run. Keep zero-duration slices in the count.',
    constraints: ['Input is a one-pass iterable of string states and nonnegative integer durations. Read at most one slice beyond the run being emitted.'],
    signature: 'def state_runs(slices):',
    primer: 'itertools.groupby groups adjacent equal keys. Each group shares the underlying iterator and should be consumed before moving to the next one.',
    tests: [
      example('A state returns', "list(state_runs([('on',2),('on',3),('off',1),('on',4)]))", [['on', 2, 5], ['off', 1, 1], ['on', 1, 4]]),
      example('Single zero', "list(state_runs([('idle',0)]))", [['idle', 1, 0]]),
      hidden('Unsorted transitions', "list(state_runs(iter([('z',2), ('a',0), ('z',0)])))", [['z', 1, 2], ['a', 1, 0], ['z', 1, 0]]),
      hidden('Bounded lookahead', "(lambda it: (next(state_runs(it)), next(it,None)))(iter([('a',2),('b',1),('c',0)]))", [['a', 1, 2], ['c', 0]]),
      hidden('Empty input', 'list(state_runs([]))', []),
    ],
    solution: `from itertools import groupby

def state_runs(slices):
    for state, group in groupby(slices, key=lambda pair: pair[0]):
        count = total = 0
        for _, seconds in group:
            count += 1
            total += seconds
        yield state, count, total`,
    alternatives: [{ title: 'Track the current run explicitly', code: `def state_runs(slices):
    count = total = 0
    current = None
    for state, seconds in slices:
        if count and state != current:
            yield current, count, total
            count = total = 0
        current = state
        count += 1
        total += seconds
    if count:
        yield current, count, total`, note: 'An explicit state machine is useful if the boundary depends on more than key equality.' }],
    bug: { id: 'sorted-runs', label: 'Sorted away state transitions', from: 'groupby(slices,', to: 'groupby(sorted(slices),', explain: 'Sorting merges unrelated visits to the same state. The order itself contains the run boundaries.' },
    hints: ['Do not reorder the slices.', 'Group adjacent values on the state field only.', 'Consume each group once, updating count and sum together.'],
    explanation: 'Use the first field as the adjacent grouping key. Reset counters on each new group, consume the group exactly once and yield its summary. Every slice contributes once and the iterator retains only counters and one lookahead item.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    edgeCases: ['Zero seconds', 'A repeated nonadjacent state', 'Run ends at EOF'],
    followUps: ['How could you also break runs on gaps?', 'What changes for a never-ending run?', 'How would you reconcile runs across file boundaries?'],
    rubric: ['Preserves chronology', 'One pass per group', 'Constant auxiliary state'],
  },
  {
    id: 'py-i18', title: 'Drain shard iterators fairly', domain: 'work queues',
    level: 'intermediate', difficulty: 'Medium', minutes: 18, unit: 'py-04', concepts: ['py-stack', 'py-generators'],
    context: 'One large shard monopolizes a loader while smaller shards wait. The loader should rotate among non-exhausted readers.',
    prompt: 'Yield one item from each source in input order, then repeat in that order until all end. Remove exhausted sources permanently. None is data. An exception other than StopIteration must propagate.',
    constraints: ['There are k finite or long-running iterables. Do not pull an item before its turn or materialize the rows.'],
    signature: 'def round_robin(sources):',
    setup: `def broken_source():
    yield 'ok'
    raise OSError('shard failed')

${errorName}`,
    primer: 'A deque supports constant-time removal from the left and append at the right. Convert each input to an iterator just once so its position survives a rotation.',
    tests: [
      example('Different lengths', "list(round_robin(['abc','X','12']))", ['a', 'X', '1', 'b', '2', 'c']),
      example('Empty shard', "list(round_robin([[], [None,1]]))", [null, 1]),
      hidden('Mixed iterators and empty tails', "list(round_robin(iter([iter([0]), iter([]), iter([3,4,5])])))", [0, 3, 4, 5]),
      hidden('No speculative reads', "(lambda b: (next(round_robin([[1], b])), next(b)))(iter([2,3]))", [1, 2]),
      hidden('No readers', 'list(round_robin([]))', []),
      hidden('Do not suppress source failure', 'error_name(lambda: list(round_robin([broken_source()])))', 'OSError'),
    ],
    solution: `from collections import deque

def round_robin(sources):
    active = deque(map(iter, sources))
    while active:
        reader = active.popleft()
        try:
            item = next(reader)
        except StopIteration:
            continue
        active.append(reader)
        yield item`,
    bug: { id: 'first-empty', label: 'Stopped on the first exhausted shard', from: 'except StopIteration:\n            continue', to: 'except StopIteration:\n            return', explain: 'Only this reader is done. Other queued readers can still supply rows.' },
    hints: ['Keep positions, not copies of the data.', 'An active reader gets exactly one attempt per turn.', 'Pop from the left, discard on exhaustion, otherwise append back and yield its item.'],
    explanation: 'Enqueue iterators in source order. A successful pull rotates that reader to the back; an exhausted reader leaves the rotation. Each row is pulled once plus one exhaustion check per source. With n counting rows and sources, time is linear and the queue holds at most k readers.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Empty first shard', 'Real null items', 'Reader fails mid-stream'],
    followUps: ['How would you give one shard twice the weight?', 'What if a blocking reader stalls the rotation?', 'Who owns closing the underlying readers on early termination?'],
    rubric: ['Fair order', 'No prefetch', 'Retires only exhausted readers'],
  },
  {
    id: 'py-i19', title: 'Flush independent destination buffers', domain: 'partitioned writes',
    level: 'intermediate', difficulty: 'Medium', minutes: 19, unit: 'py-04', concepts: ['py-generators', 'py-hashmap'],
    context: 'A writer receives interleaved partitions. A busy partition should flush independently, but older pending buffers should get priority when the source ends.',
    prompt: 'For each (destination, row) append the row to its destination buffer. Yield (destination, list_of_rows) immediately when a buffer reaches size, then retire that buffer. At EOF yield remaining nonempty buffers in order of their first currently pending row. Never change an already emitted list.',
    constraints: ['size ≥ 1. Destinations are strings, rows are arbitrary JSON values. Only keep pending buffers.'],
    signature: 'def route_batches(records, size):',
    primer: 'Dictionaries preserve insertion order. Removing a completed entry and later adding that key again gives its new buffer a fresh position.',
    tests: [
      example('Independent flush', "list(route_batches([('x',1),('y',2),('x',3),('x',4)], 2))", [['x', [1, 3]], ['y', [2]], ['x', [4]]]),
      example('Empty reader', 'list(route_batches([], 2))', []),
      hidden('Buffer reopened later', "list(route_batches(iter(zip('abaca',range(5))), 2))", [['a', [0, 2]], ['b', [1]], ['c', [3]], ['a', [4]]]),
      hidden('A separate list each time', "list(route_batches([('s',None), ('s',0), ('s',1)], 1))", [['s', [null]], ['s', [0]], ['s', [1]]]),
      hidden('No read ahead', "(lambda it: (next(route_batches(it,2)), next(it)))(iter(zip('aab',range(3))))", [['a', [0, 1]], ['b', 2]]),
    ],
    solution: `def route_batches(records, size):
    pending = {}
    for dest, row in records:
        buffer = pending.setdefault(dest, [])
        buffer.append(row)
        if len(buffer) == size:
            yield dest, pending.pop(dest)
    yield from pending.items()`,
    bug: { id: 'old-priority', label: 'Kept the original destination priority', from: 'yield dest, pending.pop(dest)', to: 'yield dest, buffer\n            pending[dest] = []', explain: 'Replacing a list in place preserves the old dictionary position and may leave an empty buffer. Remove the entry so the next pending row sets its priority.' },
    hints: ['Track one list per active destination.', 'At capacity, remove the entry rather than clearing its list.', 'The remaining dictionary order now represents the first unflushed row per destination.'],
    explanation: 'Append into a destination-specific list, popping the entire entry at capacity. The caller keeps that list unchanged, and a reopened destination obtains a new position. Emit remaining entries in insertion order. With k buffered rows, expected time is linear and space is O(k).',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Destination reopens', 'Capacity one', 'Many partial buffers'],
    followUps: ['How would you cap the total number of buffers?', 'How could you flush an idle partition by age?', 'Which state is needed to retry one failed destination?'],
    rubric: ['Independent capacity checks', 'Stable emitted lists', 'Correct pending order at EOF'],
  },
  {
    id: 'py-i20', title: 'Sample a stream of unknown length', domain: 'quality sampling',
    level: 'intermediate', difficulty: 'Hard', minutes: 22, unit: 'py-04', concepts: ['py-generators'],
    context: 'A reviewer needs a uniform sample without counting or rereading the input. An injected random draw makes every decision reproducible in tests.',
    prompt: 'Fill k sample slots with the first k items. For item number i after that (1-based), call draw(i) once; it returns an integer j in [0, i). If j < k replace slot j, otherwise skip. Return slots in their current order. For k = 0 consume nothing and return [].',
    constraints: ['k ≥ 0. The source is single-use. Do not call draw while filling initial slots.'],
    signature: 'def reservoir(items, k, draw):',
    setup: `def replay(items, k, choices):
    calls = []
    choices = iter(choices)
    def draw(limit):
        calls.append(limit)
        return next(choices)
    return reservoir(iter(items), k, draw), calls`,
    primer: 'Reservoir sampling assigns every item the same final inclusion probability. Passing a draw function as a parameter makes the algorithm testable without global random state.',
    tests: [
      example('Replace and skip', "replay('abcde', 2, [1,3,0])", [['e', 'c'], [3, 4, 5]]),
      example('Small source', 'replay([1,2], 5, [])', [[1, 2], []]),
      hidden('Boundary belongs to skip', "replay('xyz', 1, [1,0])", [['z'], [2, 3]]),
      hidden('Zero requests no data', "(lambda it: (reservoir(it,0,lambda n:0), next(it)))(iter([7,8]))", [[], 7]),
      hidden('Null is a sample item', 'replay([0,1,None,3], 2, [0,2])', [[null, 1], [3, 4]]),
    ],
    solution: `def reservoir(items, k, draw):
    sample = []
    if k == 0:
        return sample
    for i, item in enumerate(items, 1):
        if i <= k:
            sample.append(item)
        else:
            slot = draw(i)
            if slot < k:
                sample[slot] = item
    return sample`,
    bug: { id: 'biased-draw', label: 'Excluded the incoming item from the draw range', from: 'slot = draw(i)', to: 'slot = draw(i - 1)', explain: 'At position i the replacement probability must be k/i, not k/(i−1). The call bounds are part of the contract even when scripted choices happen to yield the same slots.' },
    hints: ['Keep the first k items without randomness.', 'Number the stream from 1, not 0.', 'Draw against all items seen so far; only the first k outcomes replace a slot.'],
    explanation: 'Fill k slots. Under uniform draws, item i enters with probability k/i. A previously retained item survives with probability (i−1)/i, so its inclusion probability also becomes k/i. Each record needs constant work and at most k items are stored.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Fewer than k items', 'Draw equals k', 'Zero-sized sample'],
    followUps: ['How would you preserve original order after sampling?', 'Why is sampling a fixed prefix biased?', 'How could you sample independently within each region?'],
    rubric: ['Correct draw bounds and timing', 'No repeated passes', 'Bounded sample size'],
  },
  {
    id: 'py-i21', title: 'Merge ordered log shards lazily', domain: 'log aggregation',
    level: 'intermediate', difficulty: 'Hard', minutes: 22, unit: 'py-09', concepts: ['py-heap', 'py-generators', 'py-sorting'],
    context: 'Each collector writes an ordered file. A replay service needs one deterministic stream without first materializing every log.',
    prompt: 'Yield all (timestamp, payload) rows sorted by ascending integer timestamp. Each input shard is already sorted. Break equal timestamps by lower shard index, preserving order within a shard. Payloads can be dictionaries and must never be compared.',
    constraints: ['Use at most one lookahead row per shard. Do not fetch the successor of an emitted row until the next output is requested.'],
    signature: 'def merge_shards(shards):',
    setup: `def heads_only():
    seen = []
    def shard(key):
        for t in [1, 3, 5]:
            seen.append(key)
            yield t, key
    first = next(merge_shards([shard('a'), shard('b')]))
    return first, sorted(seen)`,
    primer: 'The global minimum is always among the current heads. A heap entry can contain timestamp and shard index before any unorderable payload.',
    tests: [
      example('Equal timestamps', "list(merge_shards([[(2,'a'),(2,'b')], [(1,'x'),(2,'y')]]))", [[1, 'x'], [2, 'a'], [2, 'b'], [2, 'y']]),
      example('Empty shards', 'list(merge_shards([[], []]))', []),
      hidden('Opaque payloads', "list(merge_shards([[(0,{'x':2})], [], [(0,{'x':1})]]))", [[0, { x: 2 }], [0, { x: 1 }]]),
      hidden('Read only heads', 'heads_only()', [[1, 'a'], ['a', 'b']]),
      hidden('One-shot readers', "list(merge_shards([iter([(1,'z'),(4,'x')]),iter([(1,'a'),(3,'y')])]))", [[1, 'z'], [1, 'a'], [3, 'y'], [4, 'x']]),
    ],
    solution: `import heapq

def merge_shards(shards):
    heads = []
    for index, shard in enumerate(shards):
        source = iter(shard)
        row = next(source, None)
        if row is not None:
            heads.append((row[0], index, row, source))
    heapq.heapify(heads)
    while heads:
        _, index, row, source = heapq.heappop(heads)
        yield row
        row = next(source, None)
        if row is not None:
            heapq.heappush(heads, (row[0], index, row, source))`,
    alternatives: [{ title: 'Stable standard-library merge', code: `from heapq import merge

def merge_shards(shards):
    yield from merge(*shards, key=lambda row: row[0])`, note: 'The key excludes payloads, and equal keys preserve source order.' }],
    bug: { id: 'pre-sort-shard', label: 'Materialized each shard before merging', from: 'source = iter(shard)', to: 'source = iter(list(shard))', explain: 'The output order can be right while memory usage is wrong. Pull only a single head from each already sorted shard.' },
    hints: ['Only current heads can win the next comparison.', 'Place shard index before row and iterator in a heap entry.', 'After yielding the winner, advance only its iterator and push the new head if it exists.'],
    explanation: 'Seed a heap with nonempty heads. Pop by time then index, yield the original row and replace just its head. Unique active indices keep payloads out of comparisons. With k shards, initialization takes O(k), then n rows cost O(n log k) for k ≥ 2 with O(k) live state.',
    complexity: { time: 'O(n log k)', space: 'O(k)' },
    edgeCases: ['Equal keys within and across shards', 'Unorderable payloads', 'Empty shard'],
    followUps: ['How would you detect a shard that breaks its sort order?', 'What if k exceeds the open file limit?', 'How would a replay resume from a stored position per shard?'],
    rubric: ['Deterministic tie order', 'Only one head per shard', 'Heap or equivalent merge'],
  },
  {
    id: 'py-i22', title: 'Subtract sorted acknowledgement files', domain: 'delivery audit',
    level: 'intermediate', difficulty: 'Medium', minutes: 20, unit: 'py-04', concepts: ['py-sliding-window', 'py-generators'],
    context: 'An upstream job emits one ticket per send. The receipt file can contain old, duplicate or unexpected tickets. Neither file fits in memory.',
    prompt: 'Given two nondecreasing iterables of integer IDs, yield each sent ID that lacks a receipt. One receipt can cover only one send of the same ID. Ignore unused receipts. Preserve sorted order and remaining duplicates.',
    constraints: ['Single pass over both inputs. Keep constant state, do not build counts, and stop when sends end.'],
    signature: 'def unconfirmed(sent, received):',
    primer: 'Two ordered streams can be compared using one cursor on each. Once the receipt ID falls below the current sent ID, no later send can use it.',
    tests: [
      example('One of three acknowledged', 'list(unconfirmed([1,2,2,2,4], [0,1,2,3,4]))', [2, 2]),
      example('Empty receipt file', 'list(unconfirmed([0,0], []))', [0, 0]),
      hidden('A receipt is not reusable', 'list(unconfirmed(iter([2,2,2,3,5]), iter([2,2,4,5])))', [2, 3]),
      hidden('Extra receipts before and after', 'list(unconfirmed([1,4,6], [-1,1,1,2,3,6,9]))', [4]),
      hidden('Head only for first missing', '(lambda r: (next(unconfirmed([1,2],r)), next(r)))(iter([2,3,4]))', [1, 3]),
      hidden('Nothing sent', 'list(unconfirmed([], [5]))', []),
    ],
    solution: `def unconfirmed(sent, received):
    receipts = iter(received)
    receipt = None
    for ticket in sent:
        if receipt is None:
            receipt = next(receipts, None)
        while receipt is not None and receipt < ticket:
            receipt = next(receipts, None)
        if receipt == ticket:
            receipt = None
        else:
            yield ticket`,
    bug: { id: 'reuse-receipt', label: 'Reused the same receipt', from: 'if receipt == ticket:\n            receipt = None', to: 'if receipt == ticket:\n            continue', explain: 'On a match the receipt must be consumed. Otherwise a single receipt hides every duplicate send of the same ID.' },
    hints: ['Compare the current send with the smallest available receipt.', 'Discard receipts that are strictly smaller, never larger.', 'On equality consume one receipt; otherwise yield the send and hold the receipt for later.'],
    explanation: 'Advance the receipt cursor past obsolete IDs. Equal IDs cancel one occurrence each; a larger receipt must wait for another send. Since neither cursor moves backward, combined work is linear and only one pending receipt is needed.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    edgeCases: ['Repeated sends', 'Stale receipts', 'No receipts'],
    followUps: ['How would you also report unused receipts?', 'What fails if one file is unsorted?', 'Can you compute counts by partition without splitting equal IDs?'],
    rubric: ['One-to-one cancellation', 'Skips stale receipts', 'Constant-space merge scan'],
  },
  {
    id: 'py-a03', title: 'Resequence out-of-order worker results', domain: 'parallel ingestion',
    level: 'advanced', difficulty: 'Hard', minutes: 26, unit: 'py-04', concepts: ['py-generators', 'py-hashmap', 'py-validation'],
    context: 'Parallel parsers finish chunks out of order. The writer requires contiguous results and a hard cap on outstanding buffered chunks.',
    prompt: 'Given (index, value) arrivals with nonnegative integer indices, yield values in sequence from index 0. Immediately drain every newly contiguous result before reading again. Reject repeated indices and unresolved gaps at EOF with ValueError. Raise BufferError if storing a future result would exceed limit pending items.',
    constraints: ['limit ≥ 0. An arrival at the next required index does not occupy a pending slot. Values may be None. No sorting or retaining emitted history.'],
    signature: 'def resequence(arrivals, limit):',
    setup: `from itertools import islice

def consume(arrivals, limit):
    output = []
    try:
        output.extend(resequence(iter(arrivals), limit))
    except (ValueError, BufferError) as exc:
        return output, type(exc).__name__
    return output, None`,
    primer: 'The next required index summarizes the entire committed prefix. A map holds only future results and serves as both an index and a duplicate detector.',
    tests: [
      example('Unblock several results', "consume([(2,'c'),(1,'b'),(0,'a')], 2)", [['a', 'b', 'c'], null]),
      example('Gap at EOF', "consume([(0,1),(2,3)], 1)", [[1], 'ValueError']),
      hidden('Earlier and buffered duplicates', '[consume([(0,1),(0,2)],1), consume([(2,4),(2,5)],1)]', [[[1], 'ValueError'], [[], 'ValueError']]),
      hidden('Over capacity', "consume([(2,'b'),(1,'a')], 1)", [[], 'BufferError']),
      hidden('No waiting room', "consume([(0,None),(1,0)], 0)", [[null, 0], null]),
      hidden('Read no further after gap closes', "(lambda it: (list(islice(resequence(it,1),2)), next(it)))(iter([(1,'b'),(0,'a'),(2,'c')]))", [['a', 'b'], [2, 'c']]),
    ],
    solution: `def resequence(arrivals, limit):
    pending = {}
    needed = 0
    for index, value in arrivals:
        if index < needed or index in pending:
            raise ValueError('duplicate result')
        if index > needed:
            if len(pending) == limit:
                raise BufferError('too many future results')
            pending[index] = value
            continue
        yield value
        needed += 1
        while needed in pending:
            yield pending.pop(needed)
            needed += 1
    if pending:
        raise ValueError('missing result')`,
    bug: { id: 'buffer-duplicates', label: 'Detected only previously emitted duplicates', from: 'index < needed or index in pending', to: 'index < needed', explain: 'An index can repeat before its predecessor has arrived. Check the pending map before the capacity check or an overwrite.' },
    hints: ['Track the first missing index, not every emitted index.', 'Future results need one map entry each; an on-time result can bypass the buffer.', 'After each on-time arrival, pop successive indices until another gap appears. A nonempty buffer at EOF is invalid.'],
    explanation: 'Use the next required index to reject old results and the map to reject waiting duplicates. Buffer only future arrivals. Emit an on-time value and drain all successors without another read. Each item enters and leaves the map at most once, for expected linear time and at most k = limit pending items.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Zero capacity', 'Duplicate while buffered', 'Missing final predecessor'],
    followUps: ['How would you apply backpressure instead of raising?', 'Which state must survive a writer restart?', 'Can you detect a missing last chunk without a declared total?'],
    rubric: ['Immediate contiguous output', 'Detects both duplicate types and EOF gaps', 'Bounds future results'],
  },
]
