import { problemRows } from './problems.mjs'

// LeetCode Premium problems are excluded on purpose (271, 252, 253, 261, 269, 286, 323).
export const PREMIUM = [271, 252, 253, 261, 269, 286, 323]

export const problems = Object.fromEntries(
  problemRows.map(([num, title, slug, diff, pattern, video, nc150]) => [
    num,
    {
      id: `lc-${num}`,
      num,
      title,
      slug,
      diff,
      pattern,
      nc150: Boolean(nc150),
      url: `https://leetcode.com/problems/${slug}/`,
      video: video ? `https://www.youtube.com/watch?v=${video}` : null,
    },
  ]),
)

// Importance is for Data Engineering interviews, which test DSA less deeply than SWE loops.
// High = asked often in DE coding rounds; Medium = sometimes; Low = rarely (Optional tier).
const day = (topic, easy, medium, hard, outcome, importance, why) => ({
  topic,
  easy,
  medium,
  hard,
  outcome,
  importance,
  tier: importance === 'High' ? 'must' : importance === 'Medium' ? 'good' : 'optional',
  why,
})

const raw = [
  day('Hash sets', [217, 242], [], [], 'Use a set or Counter for O(1) membership and counting.', 'High', 'Dedup and frequency are the core of most DE coding rounds.'),
  day('Hash maps: value to index', [1, 1929], [49], [], 'Can solve HashMap lookup questions and group by a computed key.', 'High', 'Same idea as GROUP BY and hash joins.'),
  day('Frequency counting', [205, 290], [347], [], 'Can build a frequency map and return top-k with a heap or buckets.', 'High', 'Top-N per key is asked in both SQL and Python.'),
  day('Prefix and suffix passes', [169, 14], [238], [], 'Can replace nested loops with two linear passes.', 'High', 'Running totals mirror window functions.'),
  day('Prefix sums with a hash map', [724], [560], [], 'Can count subarrays with a target sum in O(n).', 'High', 'Cumulative sums are a daily DE pattern.'),
  day('Sets for sequences and validation', [27], [128, 36], [], 'Can validate a grid and find consecutive runs with sets.', 'High', 'Consecutive-run logic matches gaps-and-islands SQL.'),
  day('Design with hash maps', [13], [380], [], 'Can design an O(1) structure from a dict plus a list.', 'Medium', 'Shows data-structure trade-off reasoning.'),
  day('Two pointers: opposite ends', [125, 88], [167], [], 'Can merge or scan sorted input with two indexes.', 'High', 'Merge step of sort-merge joins.'),
  day('Two pointers: in-place writes', [283, 26], [15], [], 'Can dedupe sorted data in place and solve 3Sum without duplicates.', 'High', 'Dedup of sorted data is a classic DE question.'),
  day('Two pointers: area and water', [], [11], [42], 'Can justify which pointer to move.', 'Medium', 'Greedy pointer reasoning.'),
  day('Sliding window: fixed and growing', [121], [3], [], 'Can maintain a window with a set or map.', 'High', 'Rolling metrics and sessionization.'),
  day('Sliding window: counts', [], [424, 567], [76], 'Can shrink a window when a count rule breaks.', 'High', 'Windowed counts appear in streaming questions.'),
  day('Stack basics', [20], [155, 150], [239], 'Can use a stack for matching and evaluation.', 'Medium', 'Parsing and nested structures (JSON, SQL).'),
  day('Stack: generation and next greater', [], [22, 739], [], 'Can apply a monotonic stack to next-greater questions.', 'Medium', 'Next-greater is a common follow-up.'),
  day('Monotonic stack', [], [853], [84], 'Can explain why each element is pushed and popped once.', 'Low', 'Rare in DE rounds.'),
  day('Binary search basics', [704], [74], [], 'Can write a bug-free binary search with clear bounds.', 'High', 'Searching sorted partitions and files.'),
  day('Binary search on the answer', [], [875, 153], [], 'Can binary search a value range with a feasibility check.', 'Medium', 'Capacity-planning style questions.'),
  day('Rotated arrays and timestamps', [], [33, 981], [4], 'Can binary search versioned data by timestamp.', 'Medium', '981 is a time-travel lookup, like Delta versions.'),
  day('Linked list basics', [206, 21], [], [], 'Can reverse and merge lists iteratively.', 'Medium', 'Pointer handling shows care with state.'),
  day('Fast and slow pointers', [141], [143, 19], [], 'Can find cycles and middles with two pointers.', 'Medium', 'Common warm-up question.'),
  day('Linked list copying and arithmetic', [], [138, 2], [], 'Can copy structures with a hash map from old to new.', 'Low', 'Rare in DE rounds.'),
  day('LRU cache and cycle detection', [], [287, 146], [23, 25], 'Can implement an LRU cache with OrderedDict or a dict plus a list.', 'Medium', 'Caching design comes up in system questions.'),
  day('Tree DFS', [226, 104], [], [], 'Can write recursive DFS with a base case.', 'Medium', 'Recursion fluency.'),
  day('Tree DFS with return values', [543, 110], [], [], 'Can return two facts from a DFS call.', 'Medium', 'Hierarchy rollups (org charts, BOMs).'),
  day('Comparing trees', [100, 572], [], [], 'Can compare structures recursively.', 'Low', 'Rare in DE rounds.'),
  day('Binary search trees', [], [235, 98], [], 'Can use BST bounds to prune search.', 'Medium', 'Index intuition.'),
  day('Tree BFS', [], [102, 199], [], 'Can do level-order traversal with a deque.', 'Medium', 'Level-by-level processing mirrors recursive CTEs.'),
  day('Tree paths and order', [], [1448, 230], [], 'Can carry state down a DFS.', 'Low', 'Rare in DE rounds.'),
  day('Tree construction', [], [105], [124, 297], 'Can rebuild a tree from traversals.', 'Low', 'Serialization concepts.'),
  day('Heaps basics', [703, 1046], [], [], 'Can use heapq for k-th largest.', 'High', 'Top-k per stream is a frequent DE question.'),
  day('Heaps for top-k', [], [973, 215], [], 'Can choose heap vs sort for top-k and explain O(n log k).', 'High', 'Leaderboards and top products.'),
  day('Heaps for scheduling', [], [621, 355], [295], 'Can merge k sorted feeds with a heap.', 'Medium', 'Merging sorted files and feeds.'),
  day('Tries', [], [208, 211], [212], 'Can implement insert and search in a trie.', 'Low', 'Prefix search; rare in DE.'),
  day('Graphs: grid DFS', [], [200, 695], [], 'Can count connected regions with DFS or BFS.', 'Medium', 'Connected components.'),
  day('Graphs: BFS', [], [133, 994], [], 'Can run multi-source BFS and track levels.', 'Medium', 'Lineage and propagation.'),
  day('Graphs: reverse search', [], [417, 130], [], 'Can search from borders instead of every cell.', 'Low', 'Rare in DE rounds.'),
  day('Topological sort', [], [207, 210], [], 'Can order tasks with dependencies (Kahn or DFS).', 'High', 'This is how Airflow and dbt order a DAG.'),
  day('Union find', [], [684], [127], 'Can detect cycles with union find.', 'Medium', 'Entity resolution and dependency cycles.'),
  day('Shortest paths', [], [743, 787], [], 'Can explain Dijkstra with a heap.', 'Low', 'Rare in DE rounds.'),
  day('Minimum spanning tree', [], [1584], [332, 778], 'Can explain Prim or Kruskal.', 'Low', 'Rare in DE rounds.'),
  day('Intervals: merge and insert', [], [56, 57], [], 'Can sort by start and merge overlaps.', 'High', 'Sessionization and SCD2 validity ranges.'),
  day('Intervals: removal', [], [435], [1851], 'Can choose intervals greedily by end time.', 'Medium', 'Scheduling and overlap checks.'),
  day('Greedy: Kadane and reach', [], [53, 55], [], 'Can apply Kadane for best subarray.', 'Medium', 'Max streaks and best periods.'),
  day('Greedy: jumps and stations', [], [45, 134], [], 'Can prove a greedy choice with an exchange argument.', 'Low', 'Rare in DE rounds.'),
  day('Greedy: grouping', [], [846, 763], [], 'Can group with counts and last-seen indexes.', 'Medium', 'Partitioning logic.'),
  day('Greedy: feasibility', [], [1899, 678], [], 'Can track a range of feasible states.', 'Low', 'Rare in DE rounds.'),
  day('1-D DP: recurrences', [70, 746], [], [], 'Can write a recurrence and convert it to O(1) space.', 'Medium', 'Shows structured thinking.'),
  day('1-D DP: choose or skip', [], [198, 213], [], 'Can define state as best result up to i.', 'Medium', 'Common medium.'),
  day('1-D DP: palindromes', [], [5, 647], [], 'Can expand around centers.', 'Low', 'Rare in DE rounds.'),
  day('1-D DP: counting and coins', [], [91, 322], [], 'Can build a bottom-up table for min coins.', 'Medium', 'Classic medium.'),
  day('1-D DP: products and words', [], [152, 139], [], 'Can track min and max together.', 'Low', 'Rare in DE rounds.'),
  day('1-D DP: subsequences', [], [300, 416], [], 'Can explain the O(n log n) LIS idea.', 'Low', 'Rare in DE rounds.'),
  day('2-D DP: grids and LCS', [], [62, 1143], [], 'Can fill a 2-D table and explain each cell.', 'Low', 'Diffing and matching ideas.'),
  day('2-D DP: counting ways', [], [518, 494], [], 'Can distinguish combinations from permutations in DP.', 'Low', 'Rare in DE rounds.'),
  day('2-D DP: states and edits', [], [309, 72], [329], 'Can model edit distance.', 'Low', 'Fuzzy matching in data quality.'),
  day('2-D DP: stretch', [], [97], [115, 312, 10], 'Optional stretch only.', 'Low', 'Skip unless ahead of plan.'),
  day('Backtracking: subsets', [], [78, 90], [], 'Can write choose / explore / unchoose.', 'Low', 'Rare in DE rounds.'),
  day('Backtracking: combinations', [], [39, 40], [], 'Can prune duplicate combinations.', 'Low', 'Rare in DE rounds.'),
  day('Backtracking: permutations', [], [46, 17], [], 'Can generate permutations and mappings.', 'Low', 'Rare in DE rounds.'),
  day('Backtracking: grids', [], [79, 131], [51], 'Can backtrack on a grid with visited marks.', 'Low', 'Rare in DE rounds.'),
  day('Matrix manipulation', [], [48, 54, 73], [], 'Can transform a matrix in place.', 'Medium', 'Pivot and transpose logic.'),
  day('Math', [202, 66], [50, 43], [], 'Can handle digit and overflow logic.', 'Low', 'Rare in DE rounds.'),
  day('Bit manipulation basics', [136, 191, 338], [], [], 'Can use XOR and masks.', 'Low', 'Rare in DE rounds; hashing intuition.'),
  day('Bit manipulation II', [190, 268], [371, 7], [], 'Can reason about integer bounds.', 'Low', 'Rare in DE rounds.'),
  day('Design with counters', [], [2013], [], 'Can design a counting structure.', 'Low', 'Rare in DE rounds.'),
]

export const dsaDays = raw.map((item, index) => {
  const all = [...item.easy, ...item.medium, ...item.hard]
  for (const num of all) {
    if (!problems[num]) throw new Error(`Unknown DSA problem ${num}`)
    if (PREMIUM.includes(num)) throw new Error(`Premium problem scheduled: ${num}`)
  }
  const anchor = problems[item.medium[0] ?? item.easy[0] ?? item.hard[0]]
  return {
    id: `dsa-${String(index + 1).padStart(2, '0')}`,
    skill: 'dsa',
    ...item,
    watch: anchor.video
      ? { kind: 'YouTube', title: `NeetCode: ${anchor.title}`, url: anchor.video, note: 'Video id from neetcode-gh/leetcode data.', unverified: true }
      : null,
    minutes: item.medium.length + item.easy.length > 2 ? 45 : 35,
  }
})

export const problemList = (dayItem) => [
  ...dayItem.easy.map((num) => ({ ...problems[num], level: 'Easy' })),
  ...dayItem.medium.map((num) => ({ ...problems[num], level: 'Medium' })),
  ...dayItem.hard.map((num) => ({ ...problems[num], level: 'Hard', optional: true })),
]
