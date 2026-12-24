import { example, hidden, errorName } from './pyExercise.mjs'

export const pyAlgorithms = [
  {
    id: 'py-f21', title: 'Route a key through range partitions', domain: 'partitioning',
    level: 'foundation', difficulty: 'Easy', minutes: 12, unit: 'py-09', concepts: ['py-sorting', 'py-intervals'],
    context: 'An ordered routing table defines partition boundaries. A row exactly on a cut belongs to the partition on the right.',
    prompt: 'Return the zero-based partition number for an integer key: the count of sorted cuts less than or equal to it. Repeated cuts represent empty partitions and must all be passed. An empty table routes to partition zero.',
    constraints: ['cuts is a nondecreasing random-access sequence. Use logarithmic time and constant extra space.'],
    signature: 'def partition_for(cuts, key):',
    setup: `class ProbedCuts:
    def __init__(self):
        self.probes = 0
    def __len__(self):
        return 65536
    def __getitem__(self, index):
        self.probes += 1
        if self.probes > 40:
            raise AssertionError('too many probes')
        return range(0, 131072, 2)[index]`,
    primer: 'Binary search keeps a half-open search interval. bisect_right returns the insertion position after all equal values without modifying the input.',
    tests: [
      example('Boundary values', '[partition_for([10,20], x) for x in (9,10,19,20,22)]', [0, 1, 1, 2, 2]),
      example('No boundaries', 'partition_for([], 9)', 0),
      hidden('Equal cuts', 'partition_for([-3,1,1,1,7], 1)', 4),
      hidden('All cuts greater', 'partition_for((0,1,2), -5)', 0),
      hidden('Large virtual table', 'partition_for(ProbedCuts(), 100000)', 50001, 'Avoid a scan or a slice of the full routing table.'),
    ],
    solution: `import bisect

def partition_for(cuts, key):
    return bisect.bisect_right(cuts, key)`,
    alternatives: [{ title: 'Implement the upper bound', code: `def partition_for(cuts, key):
    low, high = 0, len(cuts)
    while low < high:
        mid = (low + high) // 2
        if cuts[mid] <= key:
            low = mid + 1
        else:
            high = mid
    return low`, note: 'Move the lower bound past equals; the first greater cut is the answer.' }],
    bug: { id: 'left-bound', label: 'Routed equal keys to the left', from: 'bisect.bisect_right', to: 'bisect.bisect_left', explain: 'A left insertion point precedes equal cuts. The routing rule requires the position after every equal cut.' },
    hints: ['Find the first boundary strictly greater than the key.', 'Discard half the remaining boundaries at each comparison.', 'On equality advance right, or use bisect_right.'],
    explanation: 'The sorted cuts form a prefix of satisfied boundaries and a suffix of larger ones. Locate the split after ties; its index equals the prefix length. The search halves n possibilities at each step without copying a slice.',
    complexity: { time: 'O(log n)', space: 'O(1)' },
    edgeCases: ['No cuts', 'Repeated boundary', 'Below or above all cuts'],
    followUps: ['How would you route sorted input keys in one scan?', 'What if equality belongs on the left?', 'Why check partition-table ordering at load time rather than per row?'],
    rubric: ['Upper bound semantics', 'Logarithmic probe count', 'No materialization'],
  },
  {
    id: 'py-i23', title: 'Co-locate two files under a byte cap', domain: 'storage planning',
    level: 'intermediate', difficulty: 'Medium', minutes: 16, unit: 'py-09', concepts: ['py-sliding-window', 'py-sorting'],
    context: 'A compactor can combine exactly two source files this turn. It should use as much target space as possible without spilling.',
    prompt: 'Return the maximum sum of sizes at two distinct input positions that does not exceed limit. Equal sizes are allowed. If no such pair exists, return None, not zero.',
    constraints: ['Up to 100,000 nonnegative integer sizes. Do not mutate the list or enumerate all pairs.'],
    signature: 'def best_pair(sizes, limit):',
    primer: 'After sorting, the smallest and largest remaining sizes are useful extremes. Each comparison lets you discard one extreme from further consideration.',
    tests: [
      example('Skip oversized pair', 'best_pair([8,1,4,6], 10)', 10),
      example('Nothing fits', 'best_pair([6,7,9], 10)', null),
      hidden('Cannot reuse one file', '[best_pair([4],8), best_pair([2,4,9],8)]', [null, 6]),
      hidden('Equal sizes and zero', '[best_pair([5,5,1],10), best_pair([0,0],0), best_pair([],0)]', [10, 0, null]),
      hidden('Input stays intact', '(lambda xs: (best_pair(xs,9),xs))([7,4,3,2])', [9, [7, 4, 3, 2]]),
    ],
    solution: `def best_pair(sizes, limit):
    ordered = sorted(sizes)
    left, right = 0, len(ordered) - 1
    best = None
    while left < right:
        total = ordered[left] + ordered[right]
        if total > limit:
            right -= 1
        else:
            best = total if best is None else max(best, total)
            left += 1
    return best`,
    bug: { id: 'same-position', label: 'Combined a file with itself', from: 'while left < right:', to: 'while left <= right:', explain: 'Once the pointers meet there is only one file left. Equal values are fine but equal positions are not.' },
    hints: ['Work on a sorted copy.', 'If even the smallest partner is too large, the largest file cannot participate.', 'When a pair fits it is the best remaining partner for the smaller file. Record it and advance that pointer.'],
    explanation: 'Sort a copy and compare the two extremes. If over budget, discard the largest; otherwise record the candidate and discard the smallest because no remaining partner improves it. The scan is linear after O(n log n) sorting, with a linear copy.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    edgeCases: ['One file', 'Equal sizes at distinct positions', 'Valid pair totaling zero'],
    followUps: ['How would you return original file IDs?', 'What tie-break would make multiple best pairs deterministic?', 'What changes if three files must be combined?'],
    rubric: ['Distinct positions', 'Preserves input', 'Justifies both pointer moves'],
  },
  {
    id: 'py-i24', title: 'Count matching ledger segments', domain: 'reconciliation',
    level: 'intermediate', difficulty: 'Medium', minutes: 18, unit: 'py-02', concepts: ['py-hashmap'],
    context: 'Finance wants to know how many contiguous stretches of a ledger could explain a discrepancy. Credits and reversals can cancel.',
    prompt: 'Count all nonempty contiguous segments whose sum equals target. Count overlapping segments and equal-valued segments at different positions separately. Return an integer count.',
    constraints: ['Signed integer entries, including zeros. One pass over a possibly single-use iterable; do not enumerate every segment.'],
    signature: 'def segment_count(entries, target):',
    primer: 'Subtracting two prefix sums gives the total between them. A frequency map remembers how many earlier prefixes had a particular value.',
    tests: [
      example('Overlapping matches', 'segment_count([1,-1,1],1)', 3),
      example('Zero-length is excluded', 'segment_count([],0)', 0),
      hidden('Repeated prefix totals', 'segment_count(iter([0,0,0,0]),0)', 10),
      hidden('Negative target', 'segment_count([2,-4,2,-2], -2)', 4),
      hidden('Starts at the first entry', 'segment_count([3,1,5],4)', 1),
    ],
    solution: `def segment_count(entries, target):
    counts = {0: 1}
    total = matches = 0
    for amount in entries:
        total += amount
        matches += counts.get(total - target, 0)
        counts[total] = counts.get(total, 0) + 1
    return matches`,
    bug: { id: 'prefix-presence', label: 'Tracked only whether a prefix existed', from: 'counts[total] = counts.get(total, 0) + 1', to: 'counts[total] = 1', explain: 'Different earlier offsets can have identical balances. Every matching offset contributes a separate segment.' },
    hints: ['Negative values break the usual expand-or-shrink sum window.', 'For prefix total s, look for earlier totals equal to s − target.', 'Seed the empty prefix once. Count matches before registering the current prefix.'],
    explanation: 'Seed a zero balance before the first entry. At each endpoint, add the frequency of total minus target, then register the current total. Querying first prevents empty matches when target is zero. Expected time is linear and there can be n + 1 distinct balances.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Negative target', 'Repeated zeros', 'Segment starts at offset zero'],
    followUps: ['How would you recover one matching pair of offsets?', 'Which prefixes should expire for a maximum segment length?', 'Why can emitting all segments be quadratic?'],
    rubric: ['Counts multiplicities', 'Includes the initial prefix', 'No empty segments'],
  },
  {
    id: 'py-i25', title: 'Trace the shortest lineage path', domain: 'lineage',
    level: 'intermediate', difficulty: 'Medium', minutes: 20, unit: 'py-02', concepts: ['py-stack', 'py-hashmap'],
    context: 'An upstream schema change affects a dashboard. An analyst needs a shortest chain of dependencies to explain the impact.',
    prompt: 'graph maps dataset names to ordered lists of direct downstream datasets. Return a shortest directed path from start to goal including both ends, or [] if unreachable. For ties, discover neighbors in listed order and keep the first path. Treat missing keys as having no children.',
    constraints: ['Names are strings. Cycles, duplicate edges and start == goal are allowed. Avoid recursion and copying paths into the queue.'],
    signature: 'def lineage_path(graph, start, goal):',
    primer: 'Breadth-first search explores all nodes at one edge distance before the next. Store the parent at first discovery to reconstruct the final path.',
    tests: [
      example('Direct route beats detour', "lineage_path({'a':['b','c'], 'b':['x'], 'x':['d'], 'c':['d']}, 'a','d')", ['a', 'c', 'd']),
      example('No route', "lineage_path({'a':['b'],'b':['a']}, 'a','z')", []),
      hidden('Nonalphabetical tie', "lineage_path({'s':['z','a'], 'a':['g'], 'z':['g']}, 's','g')", ['s', 'z', 'g']),
      hidden('Same missing node', "lineage_path({}, 'x','x')", ['x']),
      hidden('Cycle and shared child', "lineage_path({'a':['a','b','b'],'b':['a','c']}, 'a','c')", ['a', 'b', 'c']),
      hidden('Longer last neighbor path', "lineage_path({'s':['x','y'],'x':['g'],'y':['z'],'z':['g']}, 's','g')", ['s', 'x', 'g']),
    ],
    solution: `from collections import deque

def lineage_path(graph, start, goal):
    queue = deque([start])
    parent = {start: None}
    while queue:
        node = queue.popleft()
        if node == goal:
            path = []
            while node is not None:
                path.append(node)
                node = parent[node]
            return path[::-1]
        for child in graph.get(node, []):
            if child not in parent:
                parent[child] = node
                queue.append(child)
    return []`,
    bug: { id: 'depth-first', label: 'Used a stack instead of a queue', from: 'queue.popleft()', to: 'queue.pop()', explain: 'Processing the newest neighbor first can reach the goal through a longer branch, and it reverses the required tie order.' },
    hints: ['Explore by distance, not depth.', 'Use a FIFO queue and record parents when enqueuing.', 'Follow parent links backward from the goal and reverse once.'],
    explanation: 'Enqueue the start and mark it visited. FIFO expansion makes the first parent of each node a shortest predecessor; never reassign it. On reaching the goal reconstruct the path in reverse. Time is O(V + E), linear in graph size n, with at most one parent and queue entry per vertex.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Cycle', 'Same endpoint', 'Multiple shortest routes'],
    followUps: ['How could you list all shortest paths?', 'What if edges carry processing delays?', 'How would you answer upstream impact queries?'],
    rubric: ['Shortest directed path', 'Stable tie handling', 'Visits each vertex at most once'],
  },
  {
    id: 'py-i26', title: 'Stream rolling latency maxima', domain: 'monitoring',
    level: 'intermediate', difficulty: 'Hard', minutes: 22, unit: 'py-04', concepts: ['py-sliding-window', 'py-stack', 'py-generators'],
    context: 'A monitor reports the slowest response in each consecutive block of k samples, advancing one sample per report.',
    prompt: 'Yield the maximum of each full sliding window of width k in input order. Yield nothing for a stream shorter than k. Equal maxima and negative measurements are valid.',
    constraints: ['k ≥ 1. Use O(n) total time, O(k) auxiliary space and a single pass. Emit as soon as each window is full.'],
    signature: 'def rolling_max(samples, k):',
    primer: 'A monotone deque holds candidates from oldest to newest, largest value first. A newer item that is at least as large makes an older one permanently redundant.',
    tests: [
      example('Peak expires', 'list(rolling_max([9,2,2,3,1,0],3))', [9, 3, 3, 3]),
      example('Incomplete block', 'list(rolling_max(iter([7]),2))', []),
      hidden('Equal maxima then drop', 'list(rolling_max([5,5,2,1],2))', [5, 5, 2]),
      hidden('Width one and negative samples', 'list(rolling_max([-1,-3,-4],1))', [-1, -3, -4]),
      hidden('First output consumes k samples', '(lambda it: (next(rolling_max(it,2)),next(it)))(iter([2,1,9]))', [2, 9]),
    ],
    solution: `from collections import deque

def rolling_max(samples, k):
    candidates = deque()
    for i, value in enumerate(samples):
        while candidates and candidates[0][0] <= i - k:
            candidates.popleft()
        while candidates and candidates[-1][1] <= value:
            candidates.pop()
        candidates.append((i, value))
        if i >= k - 1:
            yield candidates[0][1]`,
    bug: { id: 'stale-maximum', label: 'Held the oldest sample one step too long', from: 'candidates[0][0] <= i - k', to: 'candidates[0][0] < i - k', explain: 'At index i the first live position is i−k+1. An entry at i−k already belongs to the previous window.' },
    hints: ['Recomputing max on each window repeats work.', 'Keep indices so expired values can be removed at the front.', 'Pop weaker candidates from the back before appending; the front now holds the maximum.'],
    explanation: 'Discard expired indices from the front. Remove candidates from the back that cannot beat the new value or outlast it. The front is now maximal for each complete window. Every sample enters once and leaves at most once, so total work is linear with at most k candidates.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Equal peaks', 'Decreasing sequence', 'Window of one'],
    followUps: ['How would you compute the minimum at the same time?', 'What changes for time-based rather than count-based windows?', 'Why is the update amortized constant time?'],
    rubric: ['Correct expiry boundary', 'Monotone candidate invariant', 'No rescanning windows'],
  },
  {
    id: 'py-i27', title: 'Attribute exclusive time in nested traces', domain: 'profiling',
    level: 'intermediate', difficulty: 'Hard', minutes: 22, unit: 'py-01', concepts: ['py-stack', 'py-hashmap', 'py-validation'],
    context: 'A pipeline calls substeps synchronously. Summing full span durations double-charges the time spent inside child steps.',
    prompt: 'Read (time, action, name) events in order. A start pauses the current step; an end must close the most recently started open step of the same name. Return total exclusive duration per name, including zero-duration steps. Raise ValueError for an unmatched, out-of-order or missing end.',
    constraints: ['Times are nondecreasing integers. Actions are "start" or "end". Intervals are half-open; idle time is not charged. Repeated names are allowed.'],
    signature: 'def exclusive_time(events):',
    setup: errorName,
    primer: 'On a single execution thread only the top stack frame owns the elapsed time between consecutive events. Account for that time before applying the next transition.',
    tests: [
      example('Nested step', "exclusive_time([(1,'start','A'),(3,'start','B'),(6,'end','B'),(8,'end','A')])", { A: 4, B: 3 }),
      example('Missing close', "error_name(lambda: exclusive_time([(3,'start','x')]))", 'ValueError'),
      hidden('Multiple depths and idle time', "exclusive_time([(0,'start','a'),(1,'start','b'),(2,'start','c'),(5,'end','c'),(5,'end','b'),(6,'end','a'),(9,'start','a'),(12,'end','a')])", { a: 5, b: 1, c: 3 }),
      hidden('Crossed names', "error_name(lambda: exclusive_time([(1,'start','x'),(2,'start','y'),(3,'end','x'),(4,'end','y')]))", 'ValueError'),
      hidden('Unmatched end', "error_name(lambda: exclusive_time([(1,'end','x')]))", 'ValueError'),
      hidden('Same-name recursion and zero span', "exclusive_time([(0,'start','a'),(1,'start','a'),(2,'end','a'),(2,'end','a'),(2,'start','z'),(2,'end','z')])", { a: 2, z: 0 }),
    ],
    solution: `def exclusive_time(events):
    stack, totals = [], {}
    previous = 0
    for time, action, name in events:
        if stack:
            totals[stack[-1]] += time - previous
        if action == 'start':
            stack.append(name)
            totals.setdefault(name, 0)
        elif not stack or stack.pop() != name:
            raise ValueError('unmatched end')
        previous = time
    if stack:
        raise ValueError('open steps')
    return totals`,
    bug: { id: 'inclusive-time', label: 'Charged parent and child simultaneously', from: 'totals[stack[-1]] += time - previous', to: 'for active in stack:\n                totals[active] += time - previous', explain: 'Only the active leaf runs. Ancestors are paused and must resume accruing time only after their child ends.' },
    hints: ['Represent open calls as a stack.', 'Before changing the stack, charge the gap to its current top only.', 'Validate every pop and require an empty stack at the end.'],
    explanation: 'Split the trace into gaps between events. The open top frame owns each gap; when no frame exists the gap is idle. Push starts and validate matching pops, accumulating by name. The scan is linear and storage grows with distinct names and nesting depth.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Idle gaps', 'Same-name recursion', 'Crossed spans'],
    followUps: ['How would you separate parallel threads?', 'What if timestamps mark inclusive final ticks?', 'How would you report both inclusive and exclusive totals?'],
    rubric: ['Attributes each interval once', 'Checks nesting', 'Aggregates repeated names'],
  },
  {
    id: 'py-i28', title: 'Assign the lowest available worker', domain: 'scheduling',
    level: 'intermediate', difficulty: 'Hard', minutes: 24, unit: 'py-09', concepts: ['py-heap', 'py-intervals', 'py-sorting'],
    context: 'A scheduler must replay historical reservations deterministically. Worker numbers are reused, preferring the smallest free number.',
    prompt: 'Given unsorted (start, end) jobs, process by start time then original index. A worker becomes free at its end time. Assign the smallest free nonnegative worker ID, creating the next consecutive ID if needed. Return worker IDs in the original job order.',
    constraints: ['Integer times with start < end. Up to 100,000 jobs; do not scan every worker on each assignment.'],
    signature: 'def assign_workers(jobs):',
    primer: 'Two priorities matter: the next worker to finish and the lowest free ID. One heap for each ordering lets you release all finished workers before choosing an ID.',
    tests: [
      example('Unsorted input', 'assign_workers([(3,4),(0,3),(1,5)])', [0, 0, 1]),
      example('Equal starts use input order', 'assign_workers([(1,9),(1,2),(2,4)])', [0, 1, 1]),
      hidden('All free before assignment', 'assign_workers([(0,5),(1,3),(2,4),(6,9)])', [0, 1, 2, 0]),
      hidden('Boundary reuse', 'assign_workers([(2,3),(0,1),(1,2),(3,4)])', [0, 0, 0, 0]),
      hidden('Release several at once', 'assign_workers([(0,4),(0,4),(1,7),(4,6),(4,5)])', [0, 1, 2, 0, 1]),
      hidden('No jobs', 'assign_workers([])', []),
    ],
    solution: `from heapq import heappop, heappush

def assign_workers(jobs):
    busy, free = [], []
    created = 0
    result = [None] * len(jobs)
    for i in sorted(range(len(jobs)), key=lambda i: jobs[i][0]):
        start, end = jobs[i]
        while busy and busy[0][0] <= start:
            _, worker = heappop(busy)
            heappush(free, worker)
        if free:
            worker = heappop(free)
        else:
            worker = created
            created += 1
        result[i] = worker
        heappush(busy, (end, worker))
    return result`,
    bug: { id: 'release-one', label: 'Released only the earliest finisher', from: 'while busy and', to: 'if busy and', explain: 'Several workers may be free by this start. The one who finished earliest is not necessarily the one with the lowest ID.' },
    hints: ['Sort indices stably by start time.', 'Release every job whose end is at or before this start.', 'Keep a heap of (end, id) and a separate min-heap of free IDs. Write answers at original indices.'],
    explanation: 'Stable start order gives deterministic arrival ties. Move every finished worker into the ID heap, then reuse its minimum or allocate the next ID. Each job enters and leaves a heap a constant number of times, for O(n log n) total work and linear storage.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    edgeCases: ['Simultaneous releases', 'Identical starts', 'Touching jobs'],
    followUps: ['How would you cap worker count and queue overflow?', 'How would a cleanup interval affect availability?', 'Why does this policy minimize the number created?'],
    rubric: ['Stable start ties', 'Releases all eligible workers', 'Returns assignments in input order'],
  },
  {
    id: 'py-a04', title: 'Choose the most valuable maintenance windows', domain: 'capacity planning',
    level: 'advanced', difficulty: 'Hard', minutes: 30, unit: 'py-09', concepts: ['py-intervals', 'py-sorting'],
    context: 'One warehouse can run only one rebuild at a time. Proposed windows have different estimated savings, so accepting the most jobs is not the objective.',
    prompt: 'Given unsorted (start, end, savings) proposals, return the maximum total savings achievable by a subset of nonoverlapping windows. An end can equal the next start. A proposal is indivisible and can be chosen once. Choosing none is allowed.',
    constraints: ['Integer values, start < end, possibly negative savings. Up to 100,000 proposals. Aim for O(n log n).'],
    signature: 'def max_savings(windows):',
    primer: 'After sorting by end time, all compatible predecessors form a prefix. Dynamic programming stores the best answer for each prefix, and binary search finds the relevant one.',
    tests: [
      example('Two jobs beat a long one', 'max_savings([(2,5,6),(0,5,10),(0,2,5)])', 11),
      example('Decline all', 'max_savings([(0,1,-5)])', 0),
      hidden('Skip an attractive middle window', 'max_savings([(1,3,7),(2,5,11),(3,4,6),(4,6,8)])', 21),
      hidden('Duplicate finish times', 'max_savings([(0,2,5),(1,2,9),(2,3,3),(2,3,4)])', 13),
      hidden('Single winner beats many', 'max_savings([(0,10,50),(0,1,2),(1,4,3),(5,8,4)])', 50),
      hidden('Empty planning horizon', 'max_savings([])', 0),
    ],
    solution: `from bisect import bisect_right

def max_savings(windows):
    ordered = sorted(windows, key=lambda job: job[1])
    ends = [end for _, end, _ in ordered]
    best = [0]
    for i, (start, _, value) in enumerate(ordered):
        compatible = bisect_right(ends, start, 0, i)
        best.append(max(best[-1], value + best[compatible]))
    return best[-1]`,
    bug: { id: 'strict-gap', label: 'Excluded touching windows', from: 'bisect_right(ends, start, 0, i)', to: 'bisect_right(ends, start - 1, 0, i)', explain: 'A rebuild ending at the exact start is compatible. Count all end times less than or equal to the start.' },
    hints: ['Compare taking the last job with skipping it.', 'Sort by end and store best[i] for the first i jobs.', 'Use bisect_right to count earlier ends ≤ start, then add that prefix optimum to the current savings.'],
    explanation: 'Sort by finish, and start the empty-prefix optimum at zero. For each window binary-search how many earlier windows could precede it. The optimum either skips it or adds its value to that compatible prefix. Sorting and n searches cost O(n log n); the tables are linear.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    edgeCases: ['Negative savings', 'Equal end times', 'Back-to-back windows'],
    followUps: ['How would you reconstruct the chosen windows?', 'What if every rebuild needs a cooldown?', 'Why is earliest-finish greedy insufficient here?'],
    rubric: ['Correct prefix recurrence', 'Inclusive compatibility bound', 'Logarithmic predecessor search'],
  },
  {
    id: 'py-a05', title: 'Plan a dependency-safe deployment', domain: 'orchestration',
    level: 'advanced', difficulty: 'Hard', minutes: 27, unit: 'py-09', concepts: ['py-heap', 'py-hashmap', 'py-validation'],
    context: 'A release can deploy one model at a time. Independent deployments must produce the same plan regardless of how dependency records were exported.',
    prompt: 'Given distinct model names and (prerequisite, dependent) pairs, return the lexicographically smallest valid deployment order. At every step choose the alphabetically smallest ready model, including newly unblocked ones. Ignore repeated edges. Return None if any cycle exists.',
    constraints: ['All edge endpoints are listed models. Names are bounded lowercase strings. Include disconnected and isolated models.'],
    signature: 'def deployment_order(models, edges):',
    primer: 'An indegree counts outstanding prerequisites. Removing a ready vertex decreases the indegree of its direct dependents. A min-heap chooses the smallest currently eligible name.',
    tests: [
      example('New model preempts old candidate', "deployment_order(['z','a','b'], [('a','b')])", ['a', 'b', 'z']),
      example('Cycle', "deployment_order(['a','b'], [('a','b'),('b','a')])", null),
      hidden('Duplicate prerequisites and isolated models', "deployment_order(['z','m','c','a','b'], [('a','c'),('a','c'),('b','c')])", ['a', 'b', 'c', 'm', 'z']),
      hidden('Partial ordering is not success', "deployment_order(['ok','bad'], [('bad','bad')])", null),
      hidden('Shared dependencies', "deployment_order(['d','b','a','c'], [('a','b'),('a','c'),('c','d'),('b','d')])", ['a', 'b', 'c', 'd']),
      hidden('No models', 'deployment_order([], [])', []),
    ],
    solution: `import heapq

def deployment_order(models, edges):
    children = {name: set() for name in models}
    degree = dict.fromkeys(children, 0)
    for source, target in edges:
        if target not in children[source]:
            children[source].add(target)
            degree[target] += 1
    ready = [key for key in degree if degree[key] == 0]
    heapq.heapify(ready)
    order = []
    while ready:
        name = heapq.heappop(ready)
        order.append(name)
        for child in children[name]:
            degree[child] -= 1
            if degree[child] == 0:
                heapq.heappush(ready, child)
    return order if len(order) == len(degree) else None`,
    bug: { id: 'partial-plan', label: 'Returned an incomplete deployment order', from: 'return order if len(order) == len(degree) else None', to: 'return order', explain: 'An empty ready queue does not prove completion. Any unprocessed model means a cycle prevents a full release.' },
    hints: ['Count distinct incoming edges, including zero for isolated models.', 'Keep all currently eligible models in a name-ordered heap.', 'Release dependents at zero prerequisites and reject if the result is shorter than the model list.'],
    explanation: 'Index distinct edges and their indegrees. Repeatedly take the smallest element that can legally come next, adding newly ready neighbors before the next choice. A short result exposes a cycle. With V models and E input edges, expected work is O(E + V log V), bounded by O(n log n) for n = V + E; storage is linear.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    edgeCases: ['Self-dependency', 'Duplicate edges', 'Newly eligible smaller name'],
    followUps: ['How would you identify one concrete cycle?', 'How would you compute parallel deployment waves?', 'Which part of the algorithm makes the plan deterministic?'],
    rubric: ['All distinct prerequisites honored', 'Smallest eligible name each turn', 'Detects even disconnected cycles'],
  },
  {
    id: 'py-a06', title: 'Minimize the busiest backfill worker', domain: 'work allocation',
    level: 'advanced', difficulty: 'Hard', minutes: 28, unit: 'py-09', concepts: ['py-intervals', 'py-sorting'],
    context: 'Time partitions must stay in order for sequential reads. Each worker receives one uninterrupted range, and the slowest worker determines completion time.',
    prompt: 'Split the ordered list of positive partition costs into at most workers nonempty contiguous groups. Return the smallest achievable maximum group sum. Each cost must be assigned exactly once, without sorting or splitting. Return 0 for no partitions.',
    constraints: ['workers ≥ 1. Up to 100,000 costs. Use constant extra space and binary search over possible loads.'],
    signature: 'def minimum_load(costs, workers):',
    primer: 'Feasibility is monotone: if a maximum load works, any larger one works too. For a proposed cap, count groups greedily by filling each until the next cost would overflow.',
    tests: [
      example('Two contiguous ranges', 'minimum_load([7,2,5,10,8], 2)', 18),
      example('Idle workers allowed', 'minimum_load([6,1], 5)', 6),
      hidden('Order cannot change', 'minimum_load([8,8,1,1], 2)', 10),
      hidden('Exact boundary', 'minimum_load([3,3,3,3], 2)', 6),
      hidden('One worker', 'minimum_load([1,9,2], 1)', 12),
      hidden('Empty and large costs', '[minimum_load([],3),minimum_load([10**10,2,3],2)]', [0, 10000000000]),
    ],
    solution: `def minimum_load(costs, workers):
    low, high = max(costs, default=0), sum(costs)
    while low < high:
        cap = (low + high) // 2
        groups, used = 1, 0
        for cost in costs:
            if used + cost > cap:
                groups += 1
                used = 0
            used += cost
        if groups <= workers:
            high = cap
        else:
            low = cap + 1
    return low`,
    bug: { id: 'equality-overflow', label: 'Split a group on an exact fit', from: 'used + cost > cap', to: 'used + cost >= cap', explain: 'Equality is legal at a maximum. Splitting early overestimates the number of workers and may incorrectly reject a feasible cap.' },
    hints: ['The largest item and the total bound the answer.', 'For a fixed cap, extend each group as far as possible and count groups.', 'If the count fits, search lower including this cap. Otherwise discard it and everything smaller.'],
    explanation: 'A cap below the largest item cannot work. For each candidate, the longest feasible first group leaves no more work than a shorter one, so greedy packing minimizes the group count. Binary-search the first feasible cap. For k candidate loads, scans cost O(n log k) overall (one scan when k = 1) with constant auxiliary state.',
    complexity: { time: 'O(n log k)', space: 'O(1)' },
    edgeCases: ['More workers than partitions', 'A dominant partition', 'Exact group fit'],
    followUps: ['How would you reconstruct the chosen ranges?', 'Why would negative costs invalidate the greedy check?', 'What changes if workers have different rates?'],
    rubric: ['Preserves contiguity', 'Correct feasibility test', 'Finds the first feasible load'],
  },
]
