// Python Lab problems for data engineering interviews. Original problems written for Stack.
// Each test is a Python expression evaluated after `setup` and the learner's code; `expected` is plain JSON
// (tuples become lists, sets become sorted lists). Hidden tests are shown only by name until they fail.

import { extension } from './pyExercise.mjs'
import { pyQuality } from './pyQuality.mjs'
import { pyFiles } from './pyFiles.mjs'
import { pyStreams } from './pyStreams.mjs'
import { pyAlgorithms } from './pyAlgorithms.mjs'
import { pyEvents } from './pyEvents.mjs'
import { pyReliability } from './pyReliability.mjs'
import { pyPlatform } from './pyPlatform.mjs'

const t = (name, expr, expected, options = {}) => ({ name, expr, expected, hidden: false, ...options })
const h = (name, expr, expected, options = {}) => t(name, expr, expected, { hidden: true, ...options })

const DEFAULTS = {
  setup: '',
  alternatives: [],
  mistakes: [],
  hints: [],
  edgeCases: [],
  followUps: [],
  rubric: [],
  provenance: { class: 'simulation', note: 'Original practice problem written for Stack; not attributed to any company.' },
}
const pyProblem = (spec) => ({ ...DEFAULTS, ...spec, skill: 'python' })

export const COMPLEXITIES = ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)', 'O(n log k)', 'O(k)', 'O(n^2)']

export const pyProblems = [
  pyProblem({
    id: 'py-f01',
    title: 'Daily active users',
    level: 'foundation',
    difficulty: 'Easy',
    domain: 'clickstream',
    concepts: ['py-hashmap'],
    unit: 'py-02',
    minutes: 10,
    context: 'A product dashboard needs daily active users (DAU) from raw app events.',
    prompt: 'Write daily_active_users(events) where events is a list of (user_id, timestamp) tuples and timestamp is an ISO string such as "2026-11-01T09:00:00". Return a dict mapping each date ("YYYY-MM-DD") to the number of distinct users active that day.',
    signature: 'def daily_active_users(events: list[tuple[str, str]]) -> dict[str, int]:',
    starter: 'def daily_active_users(events):\n    # Return {date: number_of_distinct_users}\n    pass\n',
    primer: 'A dict of sets groups and de-duplicates in one pass: groups.setdefault(key, set()).add(value). len() of each set is the distinct count. The first 10 characters of an ISO timestamp are its date.',
    tests: [
      t('Sample', "daily_active_users([('u1', '2026-11-01T09:00:00'), ('u1', '2026-11-01T18:00:00'), ('u2', '2026-11-01T10:00:00'), ('u1', '2026-11-02T00:00:00'), ('u3', '2026-11-02T23:59:59')])", { '2026-11-01': 2, '2026-11-02': 2 }),
      t('No events', 'daily_active_users([])', {}),
      h('One user, many events', "daily_active_users([('u9', '2026-11-05T01:00:00')] * 50)", { '2026-11-05': 1 }),
    ],
    solution: `def daily_active_users(events):
    users_by_day = {}
    for user_id, timestamp in events:
        users_by_day.setdefault(timestamp[:10], set()).add(user_id)
    return {day: len(users) for day, users in users_by_day.items()}`,
    explanation: 'One pass builds a set of users per day, so repeated events by the same user count once. The dict comprehension turns each set into its size.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    alternatives: [{ title: 'defaultdict(set)', code: `from collections import defaultdict

def daily_active_users(events):
    users_by_day = defaultdict(set)
    for user_id, timestamp in events:
        users_by_day[timestamp[:10]].add(user_id)
    return {day: len(users) for day, users in users_by_day.items()}`, note: 'Same idea with less ceremony.' }],
    mistakes: [{ id: 'counts-events', label: 'Counted events instead of distinct users', code: `def daily_active_users(events):
    counts = {}
    for user_id, timestamp in events:
        counts[timestamp[:10]] = counts.get(timestamp[:10], 0) + 1
    return counts`, explain: 'Active users means distinct users. A user who opens the app ten times is one active user.' }],
    hints: ['You need to group by date and remove duplicates within each group.', 'Which built-in collection removes duplicates automatically?', 'timestamp[:10] is the date part of an ISO timestamp.'],
    edgeCases: ['Same user many times a day', 'Midnight timestamps', 'No events'],
    followUps: ['Timestamps are UTC but the business day is IST. What changes?', 'The event file is 50 GB. How do you compute DAU without loading it into memory?', 'How would you compute weekly active users without double counting?'],
    rubric: ['Distinct users per day', 'Single pass', 'Explains memory use of the sets'],
  }),

  pyProblem({
    id: 'py-f02',
    title: 'Count events from pipe-delimited logs',
    level: 'foundation',
    difficulty: 'Easy',
    domain: 'logs',
    concepts: ['py-strings', 'py-hashmap', 'py-validation'],
    unit: 'py-03',
    minutes: 15,
    context: 'A playback service writes lines like "2026-01-01T20:00:00Z|user=101|event=play|title=1". Some lines are corrupt and must be skipped, not crash the job.',
    prompt: 'Write count_events(lines) returning {user: {event: count}}. Strip each line. Skip a line unless it has exactly 4 "|"-separated fields. Fields 2-4 are key=value pairs (split on the first "=" only). Skip the line if user, event or title is missing or empty.',
    signature: 'def count_events(lines: list[str]) -> dict[str, dict[str, int]]:',
    starter: 'def count_events(lines):\n    pass\n',
    primer: 'str.split("|") splits on every separator; str.partition("=") splits on the first one and tells you whether the separator was found. Validate early and use continue to skip bad input.',
    tests: [
      t('Sample', "count_events(['2026-01-01T20:00:00Z|user=101|event=play|title=1', '2026-01-01T20:50:00Z|user=101|event=stop|title=1', 'garbage line', '2026-01-01T21:00:00Z|user=102|event=play|title=4', '2026-01-01T21:05:00Z|user=102|event=pause|title=4', '2026-01-01T21:06:00Z|user=102|event=play|title=4', '2026-01-01T21:07:00Z|user=|event=play|title=4', '2026-01-01T21:08:00Z|user=103|event=play'])", { 101: { play: 1, stop: 1 }, 102: { play: 2, pause: 1 } }),
      t('No lines', 'count_events([])', {}),
      h('Value contains "="', "count_events(['t|user=7|event=play|title=a=b'])", { 7: { play: 1 } }, { note: 'Split on the first "=" only.' }),
      h('Five fields', "count_events(['t|user=7|event=play|title=1|extra=x', 't|user=8|event=stop|title=2'])", { 8: { stop: 1 } }),
      h('Trailing newline', "count_events(['t|user=9|event=play|title=1\\n'])", { 9: { play: 1 } }),
    ],
    solution: `def count_events(lines):
    counts = {}
    for line in lines:
        parts = line.strip().split('|')
        if len(parts) != 4:
            continue
        fields = {}
        for part in parts[1:]:
            key, sep, value = part.partition('=')
            if sep:
                fields[key] = value
        user, event, title = fields.get('user'), fields.get('event'), fields.get('title')
        if not user or not event or not title:
            continue
        per_user = counts.setdefault(user, {})
        per_user[event] = per_user.get(event, 0) + 1
    return counts`,
    explanation: 'Validation happens before counting: field count first, then required keys. partition() handles values that contain "=" and never raises. Bad lines are skipped, which is what a resilient parser does (a production job would also count and log them).',
    complexity: { time: 'O(n)', space: 'O(n)' },
    mistakes: [
      { id: 'no-empty-check', label: 'Accepted an empty user', code: `def count_events(lines):
    counts = {}
    for line in lines:
        parts = line.strip().split('|')
        if len(parts) != 4:
            continue
        fields = dict(part.split('=', 1) for part in parts[1:] if '=' in part)
        if 'user' not in fields or 'event' not in fields or 'title' not in fields:
            continue
        per_user = counts.setdefault(fields['user'], {})
        per_user[fields['event']] = per_user.get(fields['event'], 0) + 1
    return counts`, explain: '"user=" is present but empty. Check for empty values, not just missing keys.' },
      { id: 'split-every-equals', label: 'Split on every "="', code: `def count_events(lines):
    counts = {}
    for line in lines:
        parts = line.strip().split('|')
        if len(parts) != 4:
            continue
        fields = {}
        for part in parts[1:]:
            key, value = part.split('=')
            fields[key] = value
        if not fields.get('user') or not fields.get('event') or not fields.get('title'):
            continue
        per_user = counts.setdefault(fields['user'], {})
        per_user[fields['event']] = per_user.get(fields['event'], 0) + 1
    return counts`, explain: 'A value containing "=" makes unpacking fail with ValueError and crashes the whole job. Use split("=", 1) or partition.' },
      { id: 'no-field-count', label: 'Did not check the number of fields', code: `def count_events(lines):
    counts = {}
    for line in lines:
        fields = {}
        for part in line.strip().split('|')[1:]:
            key, sep, value = part.partition('=')
            if sep:
                fields[key] = value
        if not fields.get('user') or not fields.get('event') or not fields.get('title'):
            continue
        per_user = counts.setdefault(fields['user'], {})
        per_user[fields['event']] = per_user.get(fields['event'], 0) + 1
    return counts`, explain: 'The format says exactly four fields. A line with extra fields is corrupt and must be skipped.' },
    ],
    hints: ['Split the stripped line on "|" and check the length first.', 'Turn the key=value parts into a dict. What happens with "title=a=b"?', 'Use a nested dict: counts[user][event] += 1, creating inner dicts as needed.'],
    edgeCases: ['Garbage lines', 'Empty values', 'Values containing "="', 'Extra fields', 'Trailing newline'],
    followUps: ['How would you report how many lines were rejected and why, without slowing the parser?', 'The log is 200 GB. How do you parallelise this (multiprocessing or Spark)?', 'Write two pytest tests you would add for this function.'],
    rubric: ['Validates before counting', 'Never crashes on bad input', 'Clear nested-dict update'],
  }),

  pyProblem({
    id: 'py-f03',
    title: 'Latest record per key from a CDC feed',
    level: 'foundation',
    difficulty: 'Easy',
    domain: 'payments',
    concepts: ['py-hashmap', 'py-sorting'],
    unit: 'py-02',
    minutes: 12,
    context: 'Records from a change feed arrive out of order and with retries. Each has id, status, updated_at and ingested_at (ISO strings that sort correctly as text).',
    prompt: 'Write latest_records(records) returning one record per id: the greatest updated_at wins; if updated_at ties, the greatest ingested_at wins. Return the records sorted by id.',
    signature: 'def latest_records(records: list[dict]) -> list[dict]:',
    starter: 'def latest_records(records):\n    pass\n',
    primer: 'Keep the best record per key in a dict. Compare tuples: (updated_at, ingested_at) > (other_updated_at, other_ingested_at) compares the first element, then the second on ties.',
    setup: `def statuses(records):
    return [(r['id'], r['status']) for r in records]`,
    tests: [
      t('Sample', "statuses(latest_records([{'id': 'p1', 'status': 'CREATED', 'updated_at': '2026-11-01T10:00:00', 'ingested_at': '2026-11-01T10:00:05'}, {'id': 'p1', 'status': 'CAPTURED', 'updated_at': '2026-11-01T10:05:00', 'ingested_at': '2026-11-01T10:05:01'}, {'id': 'p2', 'status': 'FAILED', 'updated_at': '2026-11-01T11:00:30', 'ingested_at': '2026-11-01T11:00:31'}, {'id': 'p1', 'status': 'CREATED', 'updated_at': '2026-11-01T10:00:00', 'ingested_at': '2026-11-01T12:00:00'}]))", [['p1', 'CAPTURED'], ['p2', 'FAILED']]),
      t('Correction with the same updated_at', "statuses(latest_records([{'id': 'p3', 'status': 'AUTHORIZED', 'updated_at': '2026-11-01T12:01:00', 'ingested_at': '2026-11-01T12:01:05'}, {'id': 'p3', 'status': 'DECLINED', 'updated_at': '2026-11-01T12:01:00', 'ingested_at': '2026-11-01T12:20:00'}]))", [['p3', 'DECLINED']]),
      h('No records', 'latest_records([])', []),
      h('Sorted by id', "statuses(latest_records([{'id': 'b', 'status': 'X', 'updated_at': '1', 'ingested_at': '1'}, {'id': 'a', 'status': 'Y', 'updated_at': '1', 'ingested_at': '1'}, {'id': 'c', 'status': 'Z', 'updated_at': '1', 'ingested_at': '1'}]))", [['a', 'Y'], ['b', 'X'], ['c', 'Z']]),
    ],
    solution: `def latest_records(records):
    best = {}
    for record in records:
        key = (record['updated_at'], record['ingested_at'])
        current = best.get(record['id'])
        if current is None or key > (current['updated_at'], current['ingested_at']):
            best[record['id']] = record
    return [best[record_id] for record_id in sorted(best)]`,
    explanation: 'The dict holds the winner so far per id; tuple comparison encodes the business rule and the tie-breaker in one expression. Sorting the keys at the end gives a deterministic output.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    mistakes: [
      { id: 'last-wins', label: 'Last record in the list wins', code: `def latest_records(records):
    best = {}
    for record in records:
        best[record['id']] = record
    return [best[record_id] for record_id in sorted(best)]`, explain: 'List order is arrival order, not business order. A late duplicate of an old event overwrote the newer state.' },
      { id: 'no-tiebreak', label: 'Ignored ingested_at on ties', code: `def latest_records(records):
    best = {}
    for record in records:
        current = best.get(record['id'])
        if current is None or record['updated_at'] > current['updated_at']:
            best[record['id']] = record
    return [best[record_id] for record_id in sorted(best)]`, explain: 'With equal updated_at the first record seen stays. The rule says the later ingestion is a correction and must win.' },
    ],
    hints: ['Keep a dict from id to the best record seen so far.', 'How do you compare by updated_at and then by ingested_at in one comparison?', 'Return the values sorted by id.'],
    edgeCases: ['Late duplicate of an old event', 'Tie on updated_at', 'No records'],
    followUps: ['The feed has 500 million records and does not fit in memory. How do you do this in Spark?', 'What if updated_at strings come in mixed formats ("2026-11-01 10:00" and "2026-11-01T10:00:00Z")?', 'How would you make this incremental across daily batches?'],
    rubric: ['Business time before arrival order', 'Deterministic tie-break', 'Single pass'],
  }),

  pyProblem({
    id: 'py-f04',
    title: 'Match refunds to payments',
    level: 'foundation',
    difficulty: 'Medium',
    domain: 'reconciliation',
    concepts: ['py-hashmap', 'py-sorting'],
    unit: 'py-02',
    minutes: 15,
    context: 'Refund records carry the card and amount but not the payment they reverse. Finance matches each refund to an open payment.',
    prompt: 'Write match_refunds(payments, refunds). payments: list of (payment_id, card, amount); refunds: list of (refund_id, card, amount). Process refunds in the given order; each matches the not-yet-matched payment with the same card and amount and the smallest payment_id. A payment matches at most one refund. Return a list of (refund_id, payment_id or None).',
    signature: 'def match_refunds(payments: list[tuple], refunds: list[tuple]) -> list[tuple]:',
    starter: 'def match_refunds(payments, refunds):\n    pass\n',
    primer: 'Index the payments by the matching key (card, amount). For "smallest id first, use each once", keep a queue (collections.deque) of ids per key sorted ascending and popleft() when matched.',
    tests: [
      t('Sample', "match_refunds([(3, 'C1', 100), (1, 'C1', 100), (2, 'C2', 50)], [('R1', 'C1', 100), ('R2', 'C1', 100), ('R3', 'C1', 100), ('R4', 'C2', 75)])", [['R1', 1], ['R2', 3], ['R3', null], ['R4', null]]),
      h('Nothing to match', 'match_refunds([], [])', []),
      h('Amounts must match exactly', "match_refunds([(1, 'C1', 100.0)], [('R1', 'C1', 100.01)])", [['R1', null]]),
      h('Different card', "match_refunds([(1, 'C1', 10)], [('R1', 'C2', 10)])", [['R1', null]]),
    ],
    solution: `from collections import defaultdict, deque

def match_refunds(payments, refunds):
    open_payments = defaultdict(deque)
    for payment_id, card, amount in sorted(payments):
        open_payments[(card, amount)].append(payment_id)
    matches = []
    for refund_id, card, amount in refunds:
        queue = open_payments.get((card, amount))
        matches.append((refund_id, queue.popleft() if queue else None))
    return matches`,
    explanation: 'Sorting payments by id fills each queue smallest-first. Each refund is an O(1) dict lookup plus popleft, and popping guarantees a payment is used once.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    mistakes: [
      { id: 'reuses-payment', label: 'Matched one payment twice', code: `def match_refunds(payments, refunds):
    matches = []
    for refund_id, card, amount in refunds:
        candidates = sorted(p for p, c, a in payments if c == card and a == amount)
        matches.append((refund_id, candidates[0] if candidates else None))
    return matches`, explain: 'Matched payments must leave the pool. Also note this version rescans all payments for every refund: O(n × m).' },
      { id: 'input-order', label: 'Used input order instead of the smallest id', code: `from collections import defaultdict, deque

def match_refunds(payments, refunds):
    open_payments = defaultdict(deque)
    for payment_id, card, amount in payments:
        open_payments[(card, amount)].append(payment_id)
    matches = []
    for refund_id, card, amount in refunds:
        queue = open_payments.get((card, amount))
        matches.append((refund_id, queue.popleft() if queue else None))
    return matches`, explain: 'The rule is "smallest payment_id first". Sort before queueing.' },
    ],
    hints: ['Which key do a refund and its payment share?', 'Build a dict from that key to the payment ids, smallest first.', 'Remove a payment from its queue once it is matched.'],
    edgeCases: ['More refunds than payments', 'Float amounts', 'Different card, same amount'],
    followUps: ['Amounts are floats like 100.1 and 100.10000001. How do you match money safely? (Decimal or integer paise)', 'Refunds can be partial. How does the algorithm change?', 'How would you do this in SQL? (ROW_NUMBER on both sides, then join)'],
    rubric: ['Hash map keyed by the match key', 'Each payment used once', 'Avoids O(n × m) scans'],
  }),

  pyProblem({
    id: 'py-f05',
    title: 'Balanced brackets in templated SQL',
    level: 'foundation',
    difficulty: 'Easy',
    domain: 'tooling',
    concepts: ['py-stack', 'py-strings'],
    unit: 'py-01',
    minutes: 15,
    context: 'A CI check rejects generated SQL with unbalanced brackets before it reaches the warehouse. Brackets inside single-quoted string literals do not count; inside a literal, two single quotes ( \'\' ) are an escaped quote.',
    prompt: 'Write is_balanced(text) that returns True when (), [] and {} are balanced and correctly nested outside string literals, and every string literal is closed.',
    signature: 'def is_balanced(text: str) -> bool:',
    starter: 'def is_balanced(text):\n    pass\n',
    primer: 'A stack checks nesting: push opening brackets, and on a closing bracket pop and compare. Track a flag for "inside a string literal" and skip brackets while it is set.',
    tests: [
      t('Balanced query', 'is_balanced("SELECT COUNT(*) FROM t WHERE id IN (1, 2)")', true),
      t('Crossed brackets', 'is_balanced("SELECT (a + [b)]")', false),
      h('Bracket inside a string', "is_balanced(\"SELECT ')' AS x\")", true),
      h('Escaped quote inside a string', "is_balanced(\"SELECT 'it''s (' AS x\")", true),
      h('Unclosed bracket', 'is_balanced("SELECT (1")', false),
      h('Unclosed string', "is_balanced(\"SELECT 'abc\")", false),
      h('Empty text', 'is_balanced("")', true),
      h('Closing before opening', 'is_balanced(")(")', false),
    ],
    solution: `def is_balanced(text):
    pairs = {')': '(', ']': '[', '}': '{'}
    stack = []
    in_string = False
    i = 0
    while i < len(text):
        ch = text[i]
        if in_string:
            if ch == "'":
                if i + 1 < len(text) and text[i + 1] == "'":
                    i += 1
                else:
                    in_string = False
        elif ch == "'":
            in_string = True
        elif ch in '([{':
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
        i += 1
    return not stack and not in_string`,
    explanation: 'The stack enforces nesting order, which counters cannot. The in_string flag ignores brackets inside literals, and a doubled quote is skipped as one escaped character.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    mistakes: [
      { id: 'counts-only', label: 'Counted brackets instead of using a stack', code: `def is_balanced(text):
    return text.count('(') == text.count(')') and text.count('[') == text.count(']') and text.count('{') == text.count('}')`, explain: '"([)]" has equal counts but is not nested correctly. Order matters, which is what a stack captures.' },
      { id: 'ignores-strings', label: 'Counted brackets inside string literals', code: `def is_balanced(text):
    pairs = {')': '(', ']': '[', '}': '{'}
    stack = []
    for ch in text:
        if ch in '([{':
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
    return not stack`, explain: 'SQL literals like \')\' are data, not syntax.' },
    ],
    hints: ['Which data structure remembers the most recent unclosed bracket?', 'Add a flag that is True while you are inside a quoted string.', "Inside a string, what does '' mean?"],
    edgeCases: ['Crossed brackets', 'Brackets in literals', 'Escaped quotes', 'Unclosed string', 'Empty text'],
    followUps: ['Also ignore -- line comments and /* block comments */. What new states do you need?', 'Why is a regex not enough to check nesting?', 'Where would you run this check: pre-commit hook, CI, or at query time?'],
    rubric: ['Stack-based nesting check', 'String-literal state machine', 'Handles all end states'],
  }),

  pyProblem({
    id: 'py-f06',
    title: 'Flatten nested JSON records',
    level: 'foundation',
    difficulty: 'Medium',
    domain: 'ingestion',
    concepts: ['py-recursion'],
    unit: 'py-05',
    minutes: 20,
    context: 'An API returns nested order JSON. The warehouse loader needs flat column names like customer.address.city and items.0.sku.',
    prompt: 'Write flatten(record, sep=".") returning a flat dict. Nested dict keys are joined with sep; list elements use their index as the key part. Empty dicts and empty lists are kept as values under their key. Scalars (including None) are kept as-is.',
    signature: 'def flatten(record: dict, sep: str = ".") -> dict:',
    starter: 'def flatten(record, sep="."):\n    pass\n',
    primer: 'Recursion fits nested data: a helper walk(value, path) either recurses into a dict or list (extending the path) or stores a leaf value. The base case is "not a non-empty container".',
    tests: [
      t('Sample order', "flatten({'id': 7, 'customer': {'name': 'Asha', 'address': {'city': 'Pune', 'pin': '411001'}}, 'items': [{'sku': 'A1', 'qty': 2}, {'sku': 'B2', 'qty': 1}], 'tags': []})", { id: 7, 'customer.name': 'Asha', 'customer.address.city': 'Pune', 'customer.address.pin': '411001', 'items.0.sku': 'A1', 'items.0.qty': 2, 'items.1.sku': 'B2', 'items.1.qty': 1, tags: [] }),
      t('Custom separator', "flatten({'a': {'b': 1}}, sep='__')", { a__b: 1 }),
      h('Empty dict kept', "flatten({'meta': {}, 'x': None})", { meta: {}, x: null }),
      h('List of scalars', "flatten({'ids': [3, 4]})", { 'ids.0': 3, 'ids.1': 4 }),
      h('Deep nesting', "flatten({'a': {'b': {'c': {'d': {'e': 5}}}}})", { 'a.b.c.d.e': 5 }),
      h('Empty record', 'flatten({})', {}),
    ],
    solution: `def flatten(record, sep='.'):
    flat = {}

    def walk(value, path):
        if isinstance(value, dict) and value:
            for key, child in value.items():
                walk(child, f'{path}{sep}{key}')
        elif isinstance(value, list) and value:
            for index, child in enumerate(value):
                walk(child, f'{path}{sep}{index}')
        else:
            flat[path] = value

    for key, value in record.items():
        walk(value, str(key))
    return flat`,
    explanation: 'The helper recurses into non-empty containers and writes everything else as a leaf, so empty containers survive as values. Starting from the top-level keys avoids a leading separator.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    mistakes: [
      { id: 'lists-as-values', label: 'Did not expand lists', code: `def flatten(record, sep='.'):
    flat = {}

    def walk(value, path):
        if isinstance(value, dict) and value:
            for key, child in value.items():
                walk(child, f'{path}{sep}{key}')
        else:
            flat[path] = value

    for key, value in record.items():
        walk(value, str(key))
    return flat`, explain: 'Lists of dicts are common in APIs (order items). The loader needs one column per element field.' },
      { id: 'drops-empty', label: 'Dropped empty containers', code: `def flatten(record, sep='.'):
    flat = {}

    def walk(value, path):
        if isinstance(value, dict):
            for key, child in value.items():
                walk(child, f'{path}{sep}{key}')
        elif isinstance(value, list):
            for index, child in enumerate(value):
                walk(child, f'{path}{sep}{index}')
        else:
            flat[path] = value

    for key, value in record.items():
        walk(value, str(key))
    return flat`, explain: 'An empty list is information ("no tags"), and losing the key changes the schema between records.' },
    ],
    hints: ['Write a helper that takes a value and the path so far.', 'If the value is a non-empty dict or list, recurse with a longer path; otherwise store it.', 'Start the recursion from each top-level key so paths do not begin with the separator.'],
    edgeCases: ['Empty containers', 'Lists of scalars', 'Deep nesting', 'Custom separator'],
    followUps: ['A record nests 5,000 levels deep (malicious input). What happens, and how do you write this iteratively?', 'Different records produce different keys. How do you build a stable table schema from them?', 'pandas.json_normalize and Spark explode/inline solve related problems. When would you use each?'],
    rubric: ['Recursion with a clear base case', 'Lists handled', 'Schema-stable output for empties'],
  }),

  pyProblem({
    id: 'py-f07',
    title: 'Validate and split incoming rows',
    level: 'foundation',
    difficulty: 'Medium',
    domain: 'data-quality',
    concepts: ['py-validation'],
    unit: 'py-07',
    minutes: 20,
    context: 'An ingestion job must never drop data silently: valid rows go on, invalid rows go to a reject table with every reason they failed.',
    prompt: 'Write validate(rows) returning (valid, rejected). Check each row dict in this order and collect every failing reason: "missing_id" (id missing or blank after strip), "bad_amount" (amount is not a finite number ≥ 0; numeric strings are allowed), "bad_date" (date is not a real calendar date written exactly as YYYY-MM-DD). A valid row becomes {"id": stripped id, "amount": float, "date": "YYYY-MM-DD"}. A rejected row is the original row plus "errors": [reasons].',
    signature: 'def validate(rows: list[dict]) -> tuple[list[dict], list[dict]]:',
    starter: 'def validate(rows):\n    valid, rejected = [], []\n    return valid, rejected\n',
    primer: 'Try to convert and catch the specific exceptions (ValueError, TypeError). Collect errors in a list instead of returning at the first one, so a bad row reports everything wrong with it. math.isfinite rejects nan and inf; date.fromisoformat checks the calendar.',
    setup: `def summary(result):
    valid, rejected = result
    return [valid, [row['errors'] for row in rejected]]`,
    tests: [
      t('Sample', "summary(validate([{'id': ' A1 ', 'amount': '120.50', 'date': '2026-11-01'}, {'id': '', 'amount': '10', 'date': '2026-11-02'}, {'id': 'A3', 'amount': '-5', 'date': '2026-11-31'}, {'id': 'A4', 'amount': 'abc', 'date': '2026-11-03'}, {'id': 'A5', 'amount': 7, 'date': '2026-11-04'}]))", [[{ id: 'A1', amount: 120.5, date: '2026-11-01' }, { id: 'A5', amount: 7, date: '2026-11-04' }], [['missing_id'], ['bad_amount', 'bad_date'], ['bad_amount']]]),
      t('All valid', "summary(validate([{'id': 'X', 'amount': '0', 'date': '2024-02-29'}]))", [[{ id: 'X', amount: 0, date: '2024-02-29' }], []]),
      h('Impossible date', "summary(validate([{'id': 'X', 'amount': '1', 'date': '2026-02-30'}]))", [[], [['bad_date']]]),
      h('Empty row', 'summary(validate([{}]))', [[], [['missing_id', 'bad_amount', 'bad_date']]]),
      h('Comma decimal, NaN and short date', "summary(validate([{'id': 'Y', 'amount': '12,50', 'date': '2026-11-01'}, {'id': 'Z', 'amount': 'nan', 'date': '2026-1-5'}]))", [[], [['bad_amount'], ['bad_amount', 'bad_date']]]),
    ],
    solution: `import math
import re
from datetime import date

DATE_PATTERN = re.compile(r'\\d{4}-\\d{2}-\\d{2}')

def validate(rows):
    valid, rejected = [], []
    for row in rows:
        errors = []
        row_id = str(row.get('id') or '').strip()
        if not row_id:
            errors.append('missing_id')
        amount = None
        try:
            amount = float(row.get('amount'))
            if not math.isfinite(amount) or amount < 0:
                raise ValueError('amount out of range')
        except (TypeError, ValueError):
            errors.append('bad_amount')
        text = str(row.get('date'))
        try:
            if not DATE_PATTERN.fullmatch(text):
                raise ValueError('format')
            day = date.fromisoformat(text)
        except ValueError:
            errors.append('bad_date')
        if errors:
            rejected.append({**row, 'errors': errors})
        else:
            valid.append({'id': row_id, 'amount': amount, 'date': day.isoformat()})
    return valid, rejected`,
    explanation: 'Each check is independent and appends its reason, so one row can fail several checks. Catching only TypeError and ValueError avoids hiding real bugs. The regex enforces the exact format and fromisoformat enforces the calendar (no 31 November).',
    complexity: { time: 'O(n)', space: 'O(n)' },
    mistakes: [
      { id: 'regex-only-date', label: 'Checked the date format but not the calendar', code: `import math
import re

def validate(rows):
    valid, rejected = [], []
    for row in rows:
        errors = []
        row_id = str(row.get('id') or '').strip()
        if not row_id:
            errors.append('missing_id')
        amount = None
        try:
            amount = float(row.get('amount'))
            if not math.isfinite(amount) or amount < 0:
                raise ValueError
        except (TypeError, ValueError):
            errors.append('bad_amount')
        if not re.fullmatch(r'\\d{4}-\\d{2}-\\d{2}', str(row.get('date'))):
            errors.append('bad_date')
        if errors:
            rejected.append({**row, 'errors': errors})
        else:
            valid.append({'id': row_id, 'amount': amount, 'date': row['date']})
    return valid, rejected`, explain: '2026-11-31 matches the pattern but does not exist. Parse dates with a real date parser.' },
      { id: 'first-error-only', label: 'Reported only the first error', code: `import math
import re
from datetime import date

def validate(rows):
    valid, rejected = [], []
    for row in rows:
        row_id = str(row.get('id') or '').strip()
        error = None
        try:
            amount = float(row.get('amount'))
            ok_amount = math.isfinite(amount) and amount >= 0
        except (TypeError, ValueError):
            ok_amount = False
        try:
            text = str(row.get('date'))
            day = date.fromisoformat(text) if re.fullmatch(r'\\d{4}-\\d{2}-\\d{2}', text) else None
        except ValueError:
            day = None
        if not row_id:
            error = 'missing_id'
        elif not ok_amount:
            error = 'bad_amount'
        elif day is None:
            error = 'bad_date'
        if error:
            rejected.append({**row, 'errors': [error]})
        else:
            valid.append({'id': row_id, 'amount': amount, 'date': day.isoformat()})
    return valid, rejected`, explain: 'Stopping at the first problem means a fixed row bounces back again with the next problem. Report every reason at once.' },
    ],
    hints: ['Give each check its own try/except and append a reason when it fails.', 'float("nan") succeeds. How do you reject it?', 'A pattern match is not a calendar check: try date.fromisoformat("2026-02-30").'],
    edgeCases: ['Several errors in one row', 'Impossible dates', 'NaN and comma decimals', 'Missing keys', 'Numeric amounts as numbers or strings'],
    followUps: ['How would you express these rules as configuration instead of code?', 'Where do rejected rows go in a lakehouse, and who is alerted?', 'The reject rate jumps from 0.1% to 30% one morning. What does your pipeline do?'],
    rubric: ['Collects all errors', 'Narrow exception handling', 'Real calendar validation', 'Normalises valid rows'],
  }),

  pyProblem({
    id: 'py-i01',
    title: 'Merge overlapping intervals',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'streaming',
    concepts: ['py-intervals', 'py-sorting'],
    unit: 'py-09',
    minutes: 15,
    context: 'A viewer watched on several devices at once. To bill unique watch time, overlapping (start, end) intervals must be merged.',
    prompt: 'Write merge_intervals(intervals) that returns the merged intervals as [start, end] lists sorted by start. Intervals that touch (end == next start) merge.',
    signature: 'def merge_intervals(intervals: list[tuple[int, int]]) -> list[list[int]]:',
    starter: 'def merge_intervals(intervals):\n    pass\n',
    primer: 'Sort by start. Then one pass: if the next interval starts at or before the end of the last merged one, extend that end with max(); otherwise start a new merged interval.',
    tests: [
      t('Sample', 'merge_intervals([(10, 12), (1, 5), (2, 8), (11, 15), (20, 21), (3, 4)])', [[1, 8], [10, 15], [20, 21]]),
      t('No intervals', 'merge_intervals([])', []),
      h('Touching intervals', 'merge_intervals([(1, 3), (3, 5)])', [[1, 5]]),
      h('Nested intervals', 'merge_intervals([(1, 10), (2, 3), (4, 5)])', [[1, 10]]),
      h('Single point', 'merge_intervals([(5, 5)])', [[5, 5]]),
      h('Duplicates out of order', 'merge_intervals([(4, 6), (4, 6), (1, 2)])', [[1, 2], [4, 6]]),
    ],
    solution: `def merge_intervals(intervals):
    merged = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged`,
    explanation: 'After sorting, an interval can only overlap the last merged interval. max() handles nested intervals whose end is smaller.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    mistakes: [
      { id: 'no-sort', label: 'Did not sort first', code: `def merge_intervals(intervals):
    merged = []
    for start, end in intervals:
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged`, explain: 'Without sorting, an interval can overlap one that is not the last merged interval.' },
      { id: 'touching-separate', label: 'Kept touching intervals apart', code: `def merge_intervals(intervals):
    merged = []
    for start, end in sorted(intervals):
        if merged and start < merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged`, explain: 'The requirement merges intervals where one ends exactly when the next starts.' },
    ],
    hints: ['Sort the intervals by start.', 'Compare each interval only with the last merged one.', 'Use max() when extending: the new interval may sit inside the last one.'],
    edgeCases: ['Unsorted input', 'Touching', 'Nested', 'Empty'],
    followUps: ['Return the total unique minutes instead. What is the complexity?', 'Intervals stream in one at a time. How would you keep the merged set up to date?', 'How would you do this per user in SQL? (gaps and islands)'],
    rubric: ['Sorts first', 'Correct merge condition', 'O(n log n) and explained'],
  }),

  pyProblem({
    id: 'py-i02',
    title: 'Count sessions per user',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'clickstream',
    concepts: ['py-sorting', 'py-hashmap'],
    unit: 'py-09',
    minutes: 15,
    context: 'A session ends after more than 30 minutes of inactivity. Events arrive unsorted.',
    prompt: 'Write count_sessions(events, gap=1800) where events is a list of (user_id, epoch_seconds). Return {user_id: number_of_sessions}. A new session starts when the time since the user\'s previous event is greater than gap.',
    signature: 'def count_sessions(events: list[tuple[str, int]], gap: int = 1800) -> dict[str, int]:',
    starter: 'def count_sessions(events, gap=1800):\n    pass\n',
    primer: 'Group by user (dict of lists), sort each user\'s times, then walk consecutive pairs with zip(times, times[1:]) and count the large gaps.',
    tests: [
      t('Sample', "count_sessions([('u1', 0), ('u1', 600), ('u1', 2400), ('u1', 4800), ('u2', 100), ('u2', 9000)])", { u1: 2, u2: 2 }),
      t('No events', 'count_sessions([])', {}),
      h('Unsorted input', "count_sessions([('a', 5000), ('a', 0), ('a', 100)])", { a: 2 }),
      h('Gap exactly 30 minutes', "count_sessions([('b', 0), ('b', 1800), ('b', 3600)])", { b: 1 }),
      h('Custom gap', "count_sessions([('c', 0), ('c', 61)], gap=60)", { c: 2 }),
    ],
    solution: `def count_sessions(events, gap=1800):
    times_by_user = {}
    for user_id, ts in events:
        times_by_user.setdefault(user_id, []).append(ts)
    sessions = {}
    for user_id, times in times_by_user.items():
        times.sort()
        sessions[user_id] = 1 + sum(1 for prev, cur in zip(times, times[1:]) if cur - prev > gap)
    return sessions`,
    explanation: 'Every user has at least one session; each gap larger than the threshold adds one. Sorting per user is required because input order is arbitrary.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    mistakes: [
      { id: 'gte-gap', label: 'Split at exactly the gap', code: `def count_sessions(events, gap=1800):
    times_by_user = {}
    for user_id, ts in events:
        times_by_user.setdefault(user_id, []).append(ts)
    return {u: 1 + sum(1 for a, b in zip(sorted(t), sorted(t)[1:]) if b - a >= gap) for u, t in times_by_user.items()}`, explain: '"More than 30 minutes" means a gap of exactly 1800 seconds continues the session.' },
      { id: 'no-sort', label: 'Did not sort each user\'s events', code: `def count_sessions(events, gap=1800):
    times_by_user = {}
    for user_id, ts in events:
        times_by_user.setdefault(user_id, []).append(ts)
    return {u: 1 + sum(1 for a, b in zip(t, t[1:]) if b - a > gap) for u, t in times_by_user.items()}`, explain: 'Gaps are only meaningful between consecutive events in time order.' },
    ],
    hints: ['Group timestamps by user first.', 'Sort each user\'s timestamps.', 'Count gaps strictly greater than the threshold and add 1.'],
    edgeCases: ['Exact threshold', 'Unsorted input', 'Single event', 'Custom gap'],
    followUps: ['Return session start and end times too.', 'Events for one user can arrive hours late in a stream. How do you avoid closing sessions too early?', 'Compare this with the SQL LAG + running SUM approach.'],
    rubric: ['Groups and sorts per user', 'Correct boundary', 'Clear complexity'],
  }),

  pyProblem({
    id: 'py-i03',
    title: 'Top K titles by distinct viewers',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'streaming',
    concepts: ['py-heap', 'py-hashmap'],
    unit: 'py-09',
    minutes: 15,
    context: 'A "Top 10" row ranks titles by how many different people watched them, not by total plays.',
    prompt: 'Write top_k(events, k) where events is a list of (user_id, title). Return the k titles with the most distinct viewers as (title, viewers) pairs, most viewers first; break ties by title (A to Z).',
    signature: 'def top_k(events: list[tuple], k: int) -> list[tuple[str, int]]:',
    starter: 'import heapq\n\ndef top_k(events, k):\n    pass\n',
    primer: 'Distinct viewers: dict of sets. Top k: heapq.nsmallest(k, items) with key (-count, title) sorts by count descending, then title ascending, in O(m log k) instead of sorting all m titles.',
    tests: [
      t('Sample', "top_k([(1, 'A'), (2, 'A'), (1, 'A'), (3, 'B'), (4, 'B'), (5, 'C'), (1, 'B'), (2, 'C'), (3, 'C')], 2)", [['B', 3], ['C', 3]]),
      t('k larger than the number of titles', "top_k([(1, 'A'), (2, 'A'), (1, 'A'), (3, 'B'), (4, 'B'), (5, 'C'), (1, 'B'), (2, 'C'), (3, 'C')], 5)", [['B', 3], ['C', 3], ['A', 2]]),
      h('k is 0', "top_k([(1, 'A')], 0)", []),
      h('No events', 'top_k([], 3)', []),
      h('All tied', "top_k([(1, 'z'), (1, 'y'), (1, 'x')], 2)", [['x', 1], ['y', 1]]),
    ],
    solution: `import heapq
from collections import defaultdict

def top_k(events, k):
    viewers = defaultdict(set)
    for user_id, title in events:
        viewers[title].add(user_id)
    best = heapq.nsmallest(k, viewers.items(), key=lambda item: (-len(item[1]), item[0]))
    return [(title, len(users)) for title, users in best]`,
    explanation: 'Sets give distinct viewers per title. nsmallest with the key (-viewers, title) keeps only k candidates in a heap, which matters when there are millions of titles and k is 10.',
    complexity: { time: 'O(n log k)', space: 'O(n)' },
    alternatives: [{ title: 'Sort everything', code: `def top_k(events, k):
    viewers = {}
    for user_id, title in events:
        viewers.setdefault(title, set()).add(user_id)
    ranked = sorted(viewers.items(), key=lambda item: (-len(item[1]), item[0]))
    return [(title, len(users)) for title, users in ranked[:k]]`, note: 'Simpler and fine for small inputs; O(m log m) instead of O(m log k).' }],
    mistakes: [
      { id: 'counts-plays', label: 'Counted plays instead of distinct viewers', code: `from collections import Counter

def top_k(events, k):
    plays = Counter(title for _, title in events)
    return sorted(plays.items(), key=lambda item: (-item[1], item[0]))[:k]`, explain: 'User 1 watched A twice; that is still one viewer.' },
      { id: 'tie-descending', label: 'Broke ties Z to A', code: `def top_k(events, k):
    viewers = {}
    for user_id, title in events:
        viewers.setdefault(title, set()).add(user_id)
    ranked = sorted(viewers.items(), key=lambda item: (len(item[1]), item[0]), reverse=True)
    return [(title, len(users)) for title, users in ranked[:k]]`, explain: 'reverse=True flips both parts of the key. Negate the count instead and keep the title ascending.' },
    ],
    hints: ['Count distinct users per title with a dict of sets.', 'How do you sort by count descending but title ascending in one key?', 'heapq.nsmallest(k, iterable, key=...) avoids sorting everything.'],
    edgeCases: ['Ties', 'k larger than titles', 'k = 0', 'Repeat views'],
    followUps: ['Why is a heap better than sorting when there are 10 million titles and k = 10?', 'The events do not fit in memory. How would you compute distinct viewers at scale? (HyperLogLog)', 'How would you produce this per country every hour?'],
    rubric: ['Distinct counting', 'Correct composite ordering', 'Explains heap complexity'],
  }),

  pyProblem({
    id: 'py-i04',
    title: 'Peak transactions in a sliding window',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'fraud',
    concepts: ['py-sliding-window', 'py-sorting'],
    unit: 'py-09',
    minutes: 15,
    context: 'Risk measures the peak velocity of a card: the most transactions within any window of W seconds.',
    prompt: 'Write peak_rate(timestamps, window) returning the maximum number of timestamps that fall within [t, t + window] (inclusive) for some t. timestamps are integers in seconds, unsorted, possibly repeated.',
    signature: 'def peak_rate(timestamps: list[int], window: int) -> int:',
    starter: 'def peak_rate(timestamps, window):\n    pass\n',
    primer: 'Two pointers on sorted data: move right one step at a time; while times[right] - times[left] > window, move left forward. The window between them is valid, so right - left + 1 is a candidate.',
    tests: [
      t('Sample', 'peak_rate([100, 110, 130, 160, 161, 220, 400], 60)', 4),
      t('No transactions', 'peak_rate([], 60)', 0),
      h('Unsorted input', 'peak_rate([50, 10, 30, 20, 40], 20)', 3),
      h('Same second', 'peak_rate([5, 5, 5, 5], 0)', 4),
      h('Exactly the window apart', 'peak_rate([0, 60], 60)', 2),
    ],
    solution: `def peak_rate(timestamps, window):
    times = sorted(timestamps)
    best = 0
    left = 0
    for right, ts in enumerate(times):
        while ts - times[left] > window:
            left += 1
        best = max(best, right - left + 1)
    return best`,
    explanation: 'Each pointer moves forward at most n times, so after the sort the scan is linear. The condition > window keeps both ends inclusive.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    mistakes: [
      { id: 'exclusive-end', label: 'Treated the window end as exclusive', code: `def peak_rate(timestamps, window):
    times = sorted(timestamps)
    best = 0
    left = 0
    for right, ts in enumerate(times):
        while ts - times[left] >= window and left < right:
            left += 1
        best = max(best, right - left + 1)
    return best`, explain: 'Two transactions exactly 60 seconds apart are inside a 60-second inclusive window.' },
      { id: 'no-sort', label: 'Assumed the input was sorted', code: `def peak_rate(timestamps, window):
    best = 0
    left = 0
    for right, ts in enumerate(timestamps):
        while left < right and ts - timestamps[left] > window:
            left += 1
        best = max(best, right - left + 1)
    return best`, explain: 'Two pointers only work on ordered data.' },
    ],
    hints: ['Sort the timestamps.', 'Keep a left pointer: shrink the window from the left while it spans more than the allowed seconds.', 'The window size right - left + 1 is a candidate answer.'],
    edgeCases: ['Unsorted', 'Duplicates', 'Exact boundary', 'Empty'],
    followUps: ['Do this per card for 100 million transactions. What changes?', 'In a stream, how would you keep a rolling count without storing all timestamps forever?', 'What is the brute-force complexity and why is it too slow?'],
    rubric: ['Two pointers after sorting', 'Inclusive boundary', 'Linear scan argument'],
  }),

  pyProblem({
    id: 'py-i05',
    title: 'Lazy batches with a generator',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'ingestion',
    concepts: ['py-generators'],
    unit: 'py-04',
    minutes: 15,
    context: 'A loader sends rows to an API in batches. The source can be a 50 GB file, so batching must be lazy: never read more rows than the batch being sent.',
    prompt: 'Write a generator batched(iterable, size) that yields lists of up to size items in order, reading the iterable lazily. Raise ValueError if size < 1 (raising when iteration starts is fine).',
    signature: 'def batched(iterable, size: int):',
    starter: 'def batched(iterable, size):\n    pass\n',
    primer: 'A function containing yield returns a generator: its body runs only as the caller asks for items. Collect items into a list, yield it when full, and yield the final partial batch after the loop.',
    setup: `import inspect

def raises(exc_type, fn):
    try:
        fn()
    except exc_type:
        return True
    except Exception as other:
        return type(other).__name__
    return False

def consumed_after_first(size):
    seen = []
    def source():
        for i in range(100000):
            seen.append(i)
            yield i
    first = next(iter(batched(source(), size)))
    return [first, len(seen)]`,
    tests: [
      t('Batches of two', 'list(batched([1, 2, 3, 4, 5], 2))', [[1, 2], [3, 4], [5]]),
      t('Empty input', 'list(batched([], 3))', []),
      t('Reads lazily', 'consumed_after_first(3)', [[0, 1, 2], 3], { note: 'Only the first batch may be read from a 100,000-row source.' }),
      h('Returns a generator', 'inspect.isgenerator(batched([1], 1))', true),
      h('Size 0 raises ValueError', 'raises(ValueError, lambda: list(batched([1], 0)))', true),
      h('Exact multiple', "list(batched('abcdef', 3))", [['a', 'b', 'c'], ['d', 'e', 'f']]),
      h('Generator input', 'list(batched((x for x in range(3)), 5))', [[0, 1, 2]]),
    ],
    solution: `def batched(iterable, size):
    if size < 1:
        raise ValueError('size must be at least 1')
    batch = []
    for item in iterable:
        batch.append(item)
        if len(batch) == size:
            yield batch
            batch = []
    if batch:
        yield batch`,
    explanation: 'The loop pulls one item at a time from the source and yields as soon as a batch is full, so memory stays O(size) regardless of input size. The trailing partial batch is yielded after the loop.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    alternatives: [{ title: 'itertools.islice', code: `from itertools import islice

def batched(iterable, size):
    if size < 1:
        raise ValueError('size must be at least 1')
    iterator = iter(iterable)
    while batch := list(islice(iterator, size)):
        yield batch`, note: 'Python 3.12 also ships itertools.batched, which yields tuples.' }],
    mistakes: [
      { id: 'builds-list', label: 'Materialised everything first', code: `def batched(iterable, size):
    if size < 1:
        raise ValueError('size must be at least 1')
    items = list(iterable)
    return [items[i:i + size] for i in range(0, len(items), size)]`, explain: 'list(iterable) reads the whole 50 GB source before the first batch. That is exactly what batching is supposed to avoid.' },
      { id: 'drops-last', label: 'Dropped the final partial batch', code: `def batched(iterable, size):
    if size < 1:
        raise ValueError('size must be at least 1')
    batch = []
    for item in iterable:
        batch.append(item)
        if len(batch) == size:
            yield batch
            batch = []`, explain: 'Rows after the last full batch were lost: silent data loss.' },
    ],
    hints: ['Use yield, not return.', 'Accumulate into a list and yield when it reaches size.', 'What happens to the items left in the list after the loop ends?'],
    edgeCases: ['Partial last batch', 'Empty input', 'Infinite or huge source', 'Invalid size'],
    followUps: ['How would you add a timeout so a slow source still flushes a partial batch every 5 seconds?', 'Explain how this relates to Spark lazy evaluation.', 'A batch fails to send. How do you retry it without re-reading the source?'],
    rubric: ['Truly lazy', 'No data loss at the end', 'Validates size'],
  }),

  pyProblem({
    id: 'py-i06',
    title: 'Retry decorator with exponential backoff',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'ingestion',
    concepts: ['py-decorators'],
    unit: 'py-05',
    minutes: 20,
    context: 'API calls fail transiently. Pipelines wrap them in a retry decorator with exponential backoff, and only retry errors that are worth retrying.',
    prompt: 'Write retry(times, base_delay, sleep=time.sleep, retry_on=(Exception,)) returning a decorator. The wrapped function is attempted at most `times` times. After a failed attempt number i (0-based) that is not the last, call sleep(base_delay * 2 ** i). Exceptions not in retry_on propagate immediately. After the last failed attempt, re-raise. The wrapper keeps the original function\'s __name__.',
    signature: 'def retry(times: int, base_delay: float, sleep=time.sleep, retry_on=(Exception,)):',
    starter: 'import functools\nimport time\n\ndef retry(times, base_delay, sleep=time.sleep, retry_on=(Exception,)):\n    pass\n',
    primer: 'A decorator factory has three layers: retry(...) returns decorate(fn), which returns wrapper(*args, **kwargs). functools.wraps(fn) copies the name and docstring. Injecting sleep makes the function testable without waiting.',
    setup: `def run_flaky(fail_times, times, retry_on=(Exception,)):
    delays = []
    calls = {'n': 0}

    @retry(times=times, base_delay=1, sleep=delays.append, retry_on=retry_on)
    def flaky():
        calls['n'] += 1
        if calls['n'] <= fail_times:
            raise ValueError('boom')
        return 'ok'

    try:
        result = flaky()
    except Exception as exc:
        result = type(exc).__name__
    return [result, delays, calls['n']]

def named():
    return 1`,
    tests: [
      t('Succeeds on the third attempt', 'run_flaky(2, 3)', ['ok', [1, 2], 3]),
      t('Gives up after the last attempt', 'run_flaky(5, 3)', ['ValueError', [1, 2], 3]),
      h('First attempt works', 'run_flaky(0, 3)', ['ok', [], 1]),
      h('Only retries listed exceptions', 'run_flaky(1, 3, retry_on=(KeyError,))', ['ValueError', [], 1]),
      h('Keeps the function name', 'retry(times=2, base_delay=1)(named).__name__', 'named'),
      h('Single attempt', 'run_flaky(1, 1)', ['ValueError', [], 1]),
    ],
    solution: `import functools
import time

def retry(times, base_delay, sleep=time.sleep, retry_on=(Exception,)):
    def decorate(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            for attempt in range(times):
                try:
                    return fn(*args, **kwargs)
                except retry_on:
                    if attempt == times - 1:
                        raise
                    sleep(base_delay * 2 ** attempt)
        return wrapper
    return decorate`,
    explanation: 'Only exceptions in retry_on are caught, so programming errors surface immediately. There is no sleep after the final failure, and the bare raise preserves the original traceback.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    mistakes: [
      { id: 'sleeps-after-last', label: 'Slept after the final failure', code: `import functools
import time

def retry(times, base_delay, sleep=time.sleep, retry_on=(Exception,)):
    def decorate(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            for attempt in range(times):
                try:
                    return fn(*args, **kwargs)
                except retry_on as exc:
                    sleep(base_delay * 2 ** attempt)
                    last = exc
            raise last
        return wrapper
    return decorate`, explain: 'Waiting after the last attempt only delays the failure (by the longest backoff).' },
      { id: 'no-wraps', label: 'Lost the function name', code: `import time

def retry(times, base_delay, sleep=time.sleep, retry_on=(Exception,)):
    def decorate(fn):
        def wrapper(*args, **kwargs):
            for attempt in range(times):
                try:
                    return fn(*args, **kwargs)
                except retry_on:
                    if attempt == times - 1:
                        raise
                    sleep(base_delay * 2 ** attempt)
        return wrapper
    return decorate`, explain: 'Without functools.wraps every decorated function is called "wrapper" in logs, metrics and Airflow task names.' },
      { id: 'retries-everything', label: 'Retried every exception', code: `import functools
import time

def retry(times, base_delay, sleep=time.sleep, retry_on=(Exception,)):
    def decorate(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            for attempt in range(times):
                try:
                    return fn(*args, **kwargs)
                except Exception:
                    if attempt == times - 1:
                        raise
                    sleep(base_delay * 2 ** attempt)
        return wrapper
    return decorate`, explain: 'Retrying a bug (KeyError, bad credentials) just burns time and API quota. Retry only transient errors.' },
    ],
    hints: ['You need three nested functions: the factory, the decorator, the wrapper.', 'Loop over attempts; return on success; on a matching exception, sleep unless it was the last attempt.', 'Use functools.wraps(fn) on the wrapper.'],
    edgeCases: ['Success first time', 'Exhausted attempts', 'Non-retryable exception', 'times = 1'],
    followUps: ['Why add random jitter to the backoff, and how?', 'Which HTTP status codes would you retry, and which never?', 'How does this interact with Airflow task retries? Could you end up with 3 × 3 = 9 attempts?'],
    rubric: ['Correct decorator layering', 'Backoff schedule', 'Selective retries', 'Testable via injected sleep'],
  }),

  pyProblem({
    id: 'py-i07',
    title: 'LRU cache for profile lookups',
    level: 'intermediate',
    difficulty: 'Medium',
    domain: 'systems',
    concepts: ['py-oop', 'py-hashmap'],
    unit: 'py-06',
    minutes: 20,
    context: 'A lookup service caches customer profiles in memory and evicts the least recently used entry when full.',
    prompt: 'Implement class LRUCache(capacity) with get(key) returning the value or -1, and put(key, value). Both get and put of an existing key make it the most recently used. When a put exceeds capacity, evict the least recently used key. Both operations must be O(1).',
    signature: 'class LRUCache:\n    def __init__(self, capacity: int): ...\n    def get(self, key) -> int: ...\n    def put(self, key, value) -> None: ...',
    starter: 'class LRUCache:\n    def __init__(self, capacity):\n        pass\n\n    def get(self, key):\n        pass\n\n    def put(self, key, value):\n        pass\n',
    primer: 'collections.OrderedDict remembers insertion order and supports move_to_end(key) and popitem(last=False) in O(1), which is exactly an LRU list plus a hash map.',
    setup: `def run_ops(capacity, ops):
    cache = LRUCache(capacity)
    out = []
    for op in ops:
        if op[0] == 'put':
            out.append(cache.put(op[1], op[2]))
        else:
            out.append(cache.get(op[1]))
    return out`,
    tests: [
      t('Classic sequence', "run_ops(2, [('put', 1, 1), ('put', 2, 2), ('get', 1), ('put', 3, 3), ('get', 2), ('put', 4, 4), ('get', 1), ('get', 3), ('get', 4)])", [null, null, 1, null, -1, null, -1, 3, 4]),
      h('Updating a key refreshes it', "run_ops(2, [('put', 'a', 1), ('put', 'b', 2), ('put', 'a', 10), ('put', 'c', 3), ('get', 'a'), ('get', 'b')])", [null, null, null, null, 10, -1]),
      h('Capacity of one', "run_ops(1, [('put', 1, 1), ('put', 2, 2), ('get', 1), ('get', 2)])", [null, null, -1, 2]),
      h('Reading a key refreshes it', "run_ops(2, [('put', 1, 1), ('put', 2, 2), ('get', 1), ('put', 3, 3), ('get', 1), ('get', 2)])", [null, null, 1, null, 1, -1]),
    ],
    solution: `from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.items = OrderedDict()

    def get(self, key):
        if key not in self.items:
            return -1
        self.items.move_to_end(key)
        return self.items[key]

    def put(self, key, value):
        if key in self.items:
            self.items.move_to_end(key)
        self.items[key] = value
        if len(self.items) > self.capacity:
            self.items.popitem(last=False)`,
    explanation: 'The OrderedDict keeps keys from least to most recently used. Every access moves the key to the end; eviction pops from the front. All operations are O(1).',
    complexity: { time: 'O(1)', space: 'O(n)' },
    mistakes: [
      { id: 'get-no-refresh', label: 'get() did not refresh recency', code: `from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.items = OrderedDict()

    def get(self, key):
        return self.items.get(key, -1)

    def put(self, key, value):
        if key in self.items:
            self.items.move_to_end(key)
        self.items[key] = value
        if len(self.items) > self.capacity:
            self.items.popitem(last=False)`, explain: 'Reads count as use. Without move_to_end on get, a hot key can be evicted.' },
      { id: 'update-no-refresh', label: 'Updating a key did not refresh it', code: `from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.items = OrderedDict()

    def get(self, key):
        if key not in self.items:
            return -1
        self.items.move_to_end(key)
        return self.items[key]

    def put(self, key, value):
        self.items[key] = value
        if len(self.items) > self.capacity:
            self.items.popitem(last=False)`, explain: 'Assigning to an existing OrderedDict key keeps its old position. Move it to the end.' },
    ],
    hints: ['You need fast lookup and a recency order. Which standard-library class gives both?', 'On every get or put of an existing key, move it to the most-recent end.', 'Evict from the least-recent end when over capacity.'],
    edgeCases: ['Update existing key', 'Capacity 1', 'Reads refresh recency'],
    followUps: ['Implement it without OrderedDict (dict + doubly linked list).', 'Make it safe for multiple threads.', 'When would you choose LFU or TTL eviction instead of LRU for a data platform cache?'],
    rubric: ['O(1) operations', 'Correct recency on get and update', 'Can explain the underlying structure'],
  }),

  pyProblem({
    id: 'py-a01',
    title: 'Paginated API ingestion with rate limits',
    level: 'advanced',
    difficulty: 'Hard',
    domain: 'ingestion',
    concepts: ['py-ingestion', 'py-hashmap', 'py-validation'],
    unit: 'py-12',
    minutes: 30,
    context: 'An incremental job pulls changed records from a cursor-paginated API. The API sometimes raises RateLimited (defined for you), sometimes returns the same record on two pages, and once returned a cursor loop that ran a job for 9 hours.',
    prompt: 'Write fetch_all(fetch_page, since). Start with cursor None; fetch_page(cursor) returns {"items": [...], "next_cursor": str or None}. On RateLimited, call again with the same cursor; give up after 3 failed attempts on one page by re-raising. If a cursor is about to be requested a second time, raise RuntimeError. Keep only items with updated_at > since (ISO strings); de-duplicate by id keeping the greatest updated_at. Stop when next_cursor is None and return the items sorted by id.',
    signature: 'def fetch_all(fetch_page, since: str) -> list[dict]:',
    starter: 'def fetch_all(fetch_page, since):\n    pass\n',
    setup: `class RateLimited(Exception):
    pass

def make_api(pages, failures=None):
    failures = dict(failures or {})
    calls = []
    def fetch_page(cursor):
        calls.append(cursor)
        if failures.get(cursor, 0) > 0:
            failures[cursor] -= 1
            raise RateLimited(cursor)
        items, next_cursor = pages[cursor]
        return {'items': [dict(item) for item in items], 'next_cursor': next_cursor}
    return fetch_page, calls

def run(pages, failures, since):
    fetch_page, calls = make_api(pages, failures)
    try:
        return [[(i['id'], i['updated_at']) for i in fetch_all(fetch_page, since)], calls]
    except Exception as exc:
        return [type(exc).__name__, calls]

PAGES = {
    None: ([{'id': 'a', 'updated_at': '2026-11-02'}, {'id': 'b', 'updated_at': '2026-10-30'}], 'c2'),
    'c2': ([{'id': 'c', 'updated_at': '2026-11-03'}, {'id': 'a', 'updated_at': '2026-11-05'}], 'c3'),
    'c3': ([{'id': 'd', 'updated_at': '2026-11-01'}], None),
}`,
    tests: [
      t('Three pages', "run(PAGES, {}, '2026-11-01')", [[['a', '2026-11-05'], ['c', '2026-11-03']], [null, 'c2', 'c3']]),
      t('Rate limited twice, then succeeds', "run(PAGES, {'c2': 2}, '2026-11-01')", [[['a', '2026-11-05'], ['c', '2026-11-03']], [null, 'c2', 'c2', 'c2', 'c3']]),
      h('Gives up after three failures', "run(PAGES, {'c2': 3}, '2026-11-01')", ['RateLimited', [null, 'c2', 'c2', 'c2']]),
      h('Cursor loop', "run({None: ([], 'x'), 'x': ([], 'y'), 'y': ([], 'x')}, {}, '')", ['RuntimeError', [null, 'x', 'y']]),
      h('Single empty page', "run({None: ([], None)}, {}, '')", [[], [null]]),
      h('Older duplicate after newer', "run({None: ([{'id': 'z', 'updated_at': '2026-11-09'}], 'p'), 'p': ([{'id': 'z', 'updated_at': '2026-11-04'}], None)}, {}, '2026-01-01')", [[['z', '2026-11-09']], [null, 'p']]),
    ],
    solution: `def fetch_all(fetch_page, since):
    latest = {}
    requested = set()
    cursor = None
    while True:
        if cursor in requested:
            raise RuntimeError(f'cursor {cursor!r} requested twice')
        requested.add(cursor)
        for attempt in range(3):
            try:
                page = fetch_page(cursor)
                break
            except RateLimited:
                if attempt == 2:
                    raise
        for item in page['items']:
            if item['updated_at'] <= since:
                continue
            current = latest.get(item['id'])
            if current is None or item['updated_at'] > current['updated_at']:
                latest[item['id']] = item
        cursor = page['next_cursor']
        if cursor is None:
            return [latest[key] for key in sorted(latest)]`,
    explanation: 'The requested-cursor set turns an infinite loop into a loud failure. Retries are bounded and per page. The newest-wins dict makes duplicates across pages harmless, and the since filter makes the job incremental.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    mistakes: [
      { id: 'no-dedupe', label: 'Kept duplicates across pages', code: `def fetch_all(fetch_page, since):
    items = []
    requested = set()
    cursor = None
    while True:
        if cursor in requested:
            raise RuntimeError('loop')
        requested.add(cursor)
        for attempt in range(3):
            try:
                page = fetch_page(cursor)
                break
            except RateLimited:
                if attempt == 2:
                    raise
        items.extend(i for i in page['items'] if i['updated_at'] > since)
        cursor = page['next_cursor']
        if cursor is None:
            return sorted(items, key=lambda i: i['id'])`, explain: 'Paginated APIs return the same record twice when it changes between page requests. Downstream counts double.' },
      { id: 'no-retry', label: 'Failed on the first rate limit', code: `def fetch_all(fetch_page, since):
    latest = {}
    requested = set()
    cursor = None
    while True:
        if cursor in requested:
            raise RuntimeError('loop')
        requested.add(cursor)
        page = fetch_page(cursor)
        for item in page['items']:
            if item['updated_at'] > since and (item['id'] not in latest or item['updated_at'] > latest[item['id']]['updated_at']):
                latest[item['id']] = item
        cursor = page['next_cursor']
        if cursor is None:
            return [latest[key] for key in sorted(latest)]`, explain: 'Rate limits are expected, transient errors. Retry them with a bound.' },
      { id: 'last-wins', label: 'Last page wins on duplicates', code: `def fetch_all(fetch_page, since):
    latest = {}
    requested = set()
    cursor = None
    while True:
        if cursor in requested:
            raise RuntimeError('loop')
        requested.add(cursor)
        for attempt in range(3):
            try:
                page = fetch_page(cursor)
                break
            except RateLimited:
                if attempt == 2:
                    raise
        for item in page['items']:
            if item['updated_at'] > since:
                latest[item['id']] = item
        cursor = page['next_cursor']
        if cursor is None:
            return [latest[key] for key in sorted(latest)]`, explain: 'Page order is not time order. Compare updated_at.' },
    ],
    hints: ['Write the loop for the happy path first: fetch, collect, follow next_cursor.', 'Wrap the fetch in a bounded retry loop for RateLimited only.', 'Use a dict for newest-wins de-duplication and a set of requested cursors to detect loops.'],
    edgeCases: ['Duplicates across pages', 'Rate limits', 'Cursor loop', 'Empty pages', 'Older duplicate after newer'],
    followUps: ['The job dies on page 4,000 of 10,000. How do you resume without starting over? (checkpoint the cursor)', 'How do you choose `since` for the next run so late updates are not missed? (high-watermark minus a safety window)', 'Where would you add structured logging and metrics?', 'How would you test this against a real API without hitting production?'],
    rubric: ['Bounded per-page retries', 'Loop detection', 'Newest-wins de-duplication', 'Incremental filter', 'Discusses checkpoints'],
  }),

  ...[pyQuality, pyFiles, pyStreams, pyAlgorithms, pyEvents, pyReliability, pyPlatform].flat().map((spec) => pyProblem(extension(spec))),
]

export const pyProblemById = Object.fromEntries(pyProblems.map((problem) => [problem.id, problem]))
