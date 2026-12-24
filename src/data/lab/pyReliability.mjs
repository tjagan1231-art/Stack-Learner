import { example, hidden, errorName } from './pyExercise.mjs'

export const pyReliability = [
  {
    id: 'py-f24', title: 'Debug late-bound column extractors', domain: 'mapping',
    level: 'foundation', difficulty: 'Medium', minutes: 12, unit: 'py-05', concepts: ['py-hashmap'],
    context: 'A configurable loader compiles one extractor per requested column. In production every extractor reads the final column instead.',
    prompt: 'Repair make_extractors(fields, default=None). Return a list of functions in requested order, including repeated names. Each function takes a row dictionary and returns its own field value, or default only if absent. The caller runs the functions later on different rows.',
    constraints: ['fields may be a single-use iterable of strings. Bind the name at creation, not the row value. Do not mutate rows.'],
    signature: 'def make_extractors(fields, default=None):',
    debug: true,
    setup: `def project(fields, rows, default=None):
    getters = make_extractors(iter(fields), default)
    return [[get(row) for get in getters] for row in rows]`,
    primer: 'Loop iterations do not create separate scopes. A closure over a loop variable sees its later binding; default arguments are evaluated when the function is created.',
    tests: [
      example('Multiple columns', "project(['id','city'], [{'id':1,'city':'Pune'},{'id':2}], '-')", [[1, 'Pune'], [2, '-']]),
      example('Present null', "project(['x'], [{'x':None},{}], 0)", [[null], [0]]),
      hidden('Repeated names and zero', "project(['b','a','b'], [{'a':0,'b':''}], 9)", [['', 0, '']]),
      hidden('Functions see later row values', "(lambda fs: [fs[0]({'x':4}),fs[0]({'x':7})])(make_extractors(['x','y']))", [4, 7]),
      hidden('No columns', "project([], [{'x':1}])", [[]]),
    ],
    solution: `def make_extractors(fields, default=None):
    getters = []
    for field in fields:
        getters.append(lambda row, key=field: row.get(key, default))
    return getters`,
    alternatives: [{ title: 'Use a factory scope', code: `def make_extractors(fields, default=None):
    def bind(field):
        def extract(row):
            return row.get(field, default)
        return extract
    return [bind(field) for field in fields]`, note: 'Every call to bind creates its own local variable and the public extractor has one parameter.' }],
    bug: { id: 'late-bound-field', label: 'Captured one shared loop variable', from: 'lambda row, key=field: row.get(key, default)', to: 'lambda row: row.get(field, default)', explain: 'The lambdas look up field when invoked, after the loop has finished. Capture each name in a new scope or default argument.' },
    hints: ['Call two extractors after the loop and compare which name they see.', 'Separate when the name is bound from when the row is supplied.', 'Bind key=field in each lambda or call a small function factory per iteration.'],
    explanation: 'Bind each current name as its extractor is created. At execution, look up that fixed name in the new row and apply the fallback only for a missing key. Building n functions takes linear time and space; each lookup is expected constant time.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Repeated names', 'Zero and explicit null', 'Empty projection'],
    followUps: ['How would you support nested selectors?', 'Why is a mutable default dangerous in a different function?', 'When is operator.itemgetter appropriate instead?'],
    rubric: ['Names bound independently', 'Supports deferred calls', 'Missing is distinct from falsey'],
  },
  {
    id: 'py-i34', title: 'Instrument successful and failed calls', domain: 'observability',
    level: 'intermediate', difficulty: 'Medium', minutes: 19, unit: 'py-05', concepts: ['py-decorators', 'py-validation'],
    context: 'A timing metric recorded only successful jobs. Failures, often the slowest calls, were invisible in the dashboard.',
    prompt: 'Write a decorator factory measured(clock, record). On every call read clock() once before and once after the wrapped function. Call record(original_name, elapsed, outcome) exactly once with outcome "ok" or "error". Forward positional and keyword arguments, preserve name and docstring, and return the original result or propagate the same exception.',
    constraints: ['clock and record never raise. Use only the injected clock. Do not retry or convert errors.'],
    signature: 'def measured(clock, record):',
    setup: `def measure_run(fail=False):
    ticks = iter([10, 17])
    logged = []
    failure = ValueError('bad row')

    @measured(lambda: next(ticks), lambda *args: logged.append(args))
    def load(x, *, count):
        "Load a row"
        if fail:
            raise failure
        return x * count

    try:
        result = load(4, count=3)
    except ValueError as exc:
        result = 'same error' if exc is failure else 'different error'
    return result, logged, load.__name__, load.__doc__`,
    primer: 'functools.wraps preserves useful metadata. A finally block executes for both a normal return and an exception, without suppressing either unless you return from it.',
    tests: [
      example('Success', 'measure_run()[:2]', [12, [['load', 7, 'ok']]]),
      example('Failure identity', 'measure_run(True)[:2]', ['same error', [['load', 7, 'error']]]),
      hidden('Introspection metadata', 'measure_run()[2:]', ['load', 'Load a row']),
      hidden('Failure metadata', 'measure_run(True)[2:]', ['load', 'Load a row']),
      hidden('Independent timings for repeated calls', '(lambda f: (f(0),f(4)))(measured(iter([1,2,3,4]).__next__,lambda *args:None)(abs))', [0, 4]),
    ],
    solution: `from functools import wraps

def measured(clock, record):
    def decorate(fn):
        @wraps(fn)
        def wrapped(*args, **kwargs):
            start = clock()
            outcome = 'error'
            try:
                result = fn(*args, **kwargs)
                outcome = 'ok'
                return result
            finally:
                record(fn.__name__, clock() - start, outcome)
        return wrapped
    return decorate`,
    bug: { id: 'wrapper-metadata', label: 'Exposed the wrapper instead of the task', from: '        @wraps(fn)\n', to: '', explain: 'The return value and metric can look correct while introspection now reports wrapped. Preserve metadata with functools.wraps.' },
    hints: ['Separate the decorator factory, decorator and actual call wrapper.', 'Start each call in the failure state and switch to success only after the function returns.', 'Record in finally without a return there, and use wraps on the wrapper.'],
    explanation: 'Bind the injected callbacks in the factory. For each call capture its start and mark success only after a result exists. The finally block records both paths while leaving return or exception intact. Excluding the wrapped work and callbacks, a fixed-arity call adds constant time and space.',
    complexity: { time: 'O(1)', space: 'O(1)' },
    edgeCases: ['Keyword-only argument', 'Original exception object', 'Falsey result'],
    followUps: ['Should a broken metrics sink mask a business failure?', 'Where should this decorator sit relative to retries?', 'How would async functions change the wrapper?'],
    rubric: ['Times each invocation', 'Logs exactly once on either path', 'Preserves metadata and failure identity'],
  },
  {
    id: 'py-i35', title: 'Debug a transactional write context', domain: 'sink reliability',
    level: 'intermediate', difficulty: 'Medium', minutes: 18, unit: 'py-07', concepts: ['py-validation', 'py-ingestion'],
    context: 'A sink now rejects a commit when a deferred constraint fails. The starter rolls back body failures but leaves failed commits open.',
    prompt: 'Repair transaction(sink) so with transaction(sink) as active begins once, yields the same sink and commits once on success. Roll back exactly once if the body or commit raises, then propagate the original error. A failed begin must not trigger rollback.',
    constraints: ['Use a context manager. rollback() cannot fail. Never close the caller-owned sink.'],
    signature: 'def transaction(sink):',
    debug: true,
    setup: `def transaction_log(fail_at=None):
    calls = []
    failure = RuntimeError('sink failure')
    def step(name):
        calls.append(name)
        if name == fail_at:
            raise failure
    class Sink:
        def begin(self): step('begin')
        def commit(self): step('commit')
        def rollback(self): step('rollback')
    sink = Sink()
    try:
        with transaction(sink) as active:
            step('body' if active is sink else 'wrong sink')
    except RuntimeError as exc:
        return calls, exc is failure
    return calls, None`,
    primer: 'A contextlib.contextmanager generator runs up to yield on entry and resumes on exit. A body exception is raised at the yield point, but code in a try/else clause is outside its except handler.',
    tests: [
      example('Clean exit', 'transaction_log()', [['begin', 'body', 'commit'], null]),
      example('Body failure', "transaction_log('body')", [['begin', 'body', 'rollback'], true]),
      hidden('Commit failure', "transaction_log('commit')", [['begin', 'body', 'commit', 'rollback'], true]),
      hidden('Begin fails before a transaction exists', "transaction_log('begin')", [['begin'], true]),
    ],
    solution: `from contextlib import contextmanager

@contextmanager
def transaction(sink):
    sink.begin()
    try:
        yield sink
        sink.commit()
    except BaseException:
        sink.rollback()
        raise`,
    bug: { id: 'commit-outside', label: 'Left commit outside the rollback guard', from: '        sink.commit()\n    except BaseException:\n        sink.rollback()\n        raise', to: '    except BaseException:\n        sink.rollback()\n        raise\n    else:\n        sink.commit()', explain: 'An exception raised in else is not handled by the preceding except. Include the commit in the protected region after the yield.' },
    hints: ['Identify the instant the transaction becomes active.', 'The body and commit both need the same cleanup path.', 'Place begin before try, then yield and commit inside try. Roll back and use a bare raise.'],
    explanation: 'Begin before installing the rollback handler. Yield the caller’s sink, then commit only if the body returns normally. A failure in either operation rolls back and is re-raised. The context adds a fixed number of calls and constant state, excluding sink work.',
    complexity: { time: 'O(1)', space: 'O(1)' },
    edgeCases: ['Failed begin', 'Body raises', 'Deferred commit failure'],
    followUps: ['How would you preserve both errors if rollback also failed?', 'What changes for a nested savepoint?', 'How would you handle a timeout with unknown commit outcome?'],
    rubric: ['Correct lifecycle ordering', 'Cleans up failed commits', 'Original exception propagates'],
  },
  {
    id: 'py-i36', title: 'Write a contract test that catches regressions', domain: 'testing',
    level: 'intermediate', difficulty: 'Medium', minutes: 20, unit: 'py-11', concepts: ['py-validation', 'py-strings', 'py-hashmap'],
    context: 'Several implementations of a tag cleaner pass the happy path. Your task is to test the implementations, not to replace them.',
    prompt: 'Write check_cleaner(clean) using plain assert statements. A correct clean(labels) returns a list of stripped, casefolded, nonblank labels, deduplicated in first-seen order, without mutating the input list. Empty input returns []. Your check must return normally for correct code and raise AssertionError for each broken variant.',
    constraints: ['Use deterministic examples. Treat clean as a black box: call it with lists of strings; never inspect implementation details. No pytest import needed.'],
    signature: 'def check_cleaner(clean):',
    starter: `def check_cleaner(clean):
    assert clean(['one', 'two']) == ['one', 'two']
`,
    setup: `${errorName}

def verdict(variant):
    def clean(labels):
        if not labels and variant == 'empty':
            return ['unknown']
        values = [s.strip().lower() if variant == 'lower' else s.strip().casefold()
                  for s in labels]
        if variant != 'blanks':
            values = [s for s in values if s]
        if variant != 'duplicates':
            values = list(dict.fromkeys(values))
        if variant == 'sorted':
            values.sort()
        if variant == 'mutates':
            labels.clear()
        return values
    try:
        check_cleaner(clean)
    except AssertionError:
        return 'caught'
    return 'accepted'`,
    primer: 'A contract test compares observed behavior with independently chosen expected values. Preserve a copy of inputs to catch side effects, and choose examples where competing interpretations disagree.',
    tests: [
      example('Good cleaner', "verdict('correct')", 'accepted'),
      example('Incorrect sorting', "verdict('sorted')", 'caught'),
      hidden('Duplicates after normalization', "verdict('duplicates')", 'caught'),
      hidden('Non-ASCII case folding', "verdict('lower')", 'caught'),
      hidden('Blank retention', "verdict('blanks')", 'caught'),
      hidden('Changes caller input', "verdict('mutates')", 'caught'),
      hidden('Wrong empty result', "verdict('empty')", 'caught'),
      hidden('Independent valid cleaner', "error_name(lambda: check_cleaner(lambda xs:list(dict.fromkeys(s.strip().casefold() for s in xs if s.strip()))))", null),
    ],
    solution: `def check_cleaner(clean):
    labels = [' Z ', 'blue', 'z', '  ', 'Straße', 'STRASSE']
    before = labels.copy()
    assert clean(labels) == ['z', 'blue', 'strasse']
    assert labels == before
    assert clean([]) == []`,
    bug: { id: 'output-only', label: 'Tested values but not mutation', from: '    assert labels == before\n', to: '', explain: 'A cleaner can return the right values while clearing its argument. Compare the original list with a copy saved before calling it.' },
    hints: ['An already-clean sorted list cannot reveal unstable ordering or missed cleanup.', 'Include whitespace, nonadjacent duplicates and a word for which lower and casefold differ.', 'Save a separate copy before calling clean, assert exact output order, then check for mutation and test empty input.'],
    explanation: 'Choose one mixed fixture whose expected order is not sorted and whose duplicates appear only after normalization. Include Straße because casefold maps ß to ss. Compare the returned list and the untouched input, then check the empty case. Fixed small fixtures take constant test time and space apart from the candidate.',
    complexity: { time: 'O(1)', space: 'O(1)' },
    edgeCases: ['Input modified despite correct output', 'Casefold differs from lower', 'Empty input'],
    followUps: ['How would you express these cases with pytest parametrization?', 'What idempotence property should the cleaner satisfy?', 'Which additional mutation would expose trimming bugs?'],
    rubric: ['Rejects each broken implementation', 'Accepts valid implementations', 'Tests behavior rather than internals'],
  },
  {
    id: 'py-i37', title: 'Build a fault-injecting recording sink', domain: 'testing',
    level: 'intermediate', difficulty: 'Medium', minutes: 19, unit: 'py-11', concepts: ['py-oop', 'py-validation'],
    context: 'A loader reuses and clears its buffers after sending. A test spy that stores references reports empty historical batches and hides data-loss bugs.',
    prompt: 'Implement RecordingSink(fail_on=None) with write(batch), attempts and committed. Record a deep snapshot of every attempted batch, including failures. On the 1-based attempt equal to fail_on, raise OSError before committing. Otherwise append the snapshot to committed and return the number of rows. Later calls still work.',
    constraints: ['Batches are lists of JSON-like objects. Each instance owns its history. Subsequent caller mutations must not change recorded values.'],
    signature: 'class RecordingSink:',
    starter: `class RecordingSink:
    def __init__(self, fail_on=None):
        self.fail_on = fail_on

    def write(self, batch):
        pass
`,
    setup: `def send_batches(batches, fail_on=None):
    sink = RecordingSink(fail_on)
    results = []
    for batch in batches:
        try:
            results.append(sink.write(batch))
        except OSError:
            results.append('failed')
        batch.clear()
    return results, sink.attempts, sink.committed

def edit_nested():
    sink = RecordingSink()
    row = {'tags':['a']}
    sink.write([row])
    row['tags'].append('b')
    return sink.attempts, sink.committed, RecordingSink().attempts`,
    primer: 'A spy records observable calls; a fault injector also simulates failures. copy.deepcopy recursively snapshots nested mutable values, not just the outer list.',
    tests: [
      example('Second write fails', 'send_batches([[1],[2],[3,4]],2)', [[1, 'failed', 2], [[1], [2], [3, 4]], [[1], [3, 4]]]),
      example('Empty attempt counts', 'send_batches([[], [1]],1)', [['failed', 1], [[], [1]], [[1]]]),
      hidden('Nested values and instance isolation', 'edit_nested()', [[[{ tags: ['a'] }]], [[{ tags: ['a'] }]], []]),
      hidden('No writes', 'send_batches([])', [[], [], []]),
      hidden('Failure beyond end', 'send_batches([[None],[]],3)', [[1, 0], [[null], []], [[null], []]]),
    ],
    solution: `from copy import deepcopy

class RecordingSink:
    def __init__(self, fail_on=None):
        self.fail_on = fail_on
        self.attempts = []
        self.committed = []

    def write(self, batch):
        snapshot = deepcopy(batch)
        self.attempts.append(snapshot)
        if len(self.attempts) == self.fail_on:
            raise OSError('injected failure')
        self.committed.append(snapshot)
        return len(snapshot)`,
    bug: { id: 'shallow-spy', label: 'Recorded a shallow snapshot', from: 'snapshot = deepcopy(batch)', to: 'snapshot = list(batch)', explain: 'Copying the list protects against clear(), but nested dictionaries and lists still alias caller data. The history must record values as they were at write time.' },
    hints: ['Keep two lists on the instance, not the class.', 'Record a full copy before deciding whether to fail.', 'Use the length of attempts as the 1-based call number. Only successful attempts also enter committed.'],
    explanation: 'Create per-instance histories and deep-copy each attempted payload once. Append it before fault injection, so a failure increments the call number but never enters committed. For n total attempted payload elements and writes, copying and retained history are linear.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Nested mutation', 'An empty batch', 'Recovery after failure'],
    followUps: ['How would you inject failures on several call numbers?', 'How could you bound spy memory in a stress test?', 'How would you verify a retry never mutates the original batch?'],
    rubric: ['Deep snapshot at call time', 'Accurate attempts vs commits', 'Isolated instance histories'],
  },
  {
    id: 'py-i38', title: 'Debug checkpoint-before-write data loss', domain: 'incremental ingestion',
    level: 'intermediate', difficulty: 'Hard', minutes: 23, unit: 'py-12', concepts: ['py-ingestion', 'py-generators', 'py-validation'],
    context: 'A restart skipped records from a failed batch. The sink tolerates replay, but a checkpoint ahead of durable data causes permanent loss.',
    prompt: 'Repair load_offsets(records, after, size, write, save). Skip offsets already seen through after or earlier in this run. Require successive new integer offsets to be contiguous, otherwise raise ValueError without flushing the pending partial batch. For each full batch and the final nonempty remainder, call write(list_of_values) before save(last_offset). Return the last saved offset, or after if no work.',
    constraints: ['Input is a single-use stream of (offset, value) pairs. size ≥ 1. On any write or save error, propagate immediately without reading further.'],
    signature: 'def load_offsets(records, after, size, write, save):',
    debug: true,
    setup: `def run_loader(records, after, size, fail=None):
    calls, read = [], []
    def source():
        for offset, value in records:
            read.append(offset)
            yield offset, value
    def write(batch):
        calls.append(('write', list(batch)))
        if fail == 'write':
            raise OSError('sink unavailable')
    def save(offset):
        calls.append(('save', offset))
        if fail == 'save':
            raise OSError('checkpoint unavailable')
    try:
        result = load_offsets(source(), after, size, write, save)
    except (OSError, ValueError) as exc:
        result = type(exc).__name__
    return result, calls, read`,
    primer: 'A checkpoint is a promise that everything through that offset is durable. If the sink is idempotent, writing first trades possible replay for protection against skipped records.',
    tests: [
      example('Replay and remainder', "run_loader([(2,'old'),(3,'a'),(4,'b'),(5,'c')],2,2)", [5, [['write', ['a', 'b']], ['save', 4], ['write', ['c']], ['save', 5]], [2, 3, 4, 5]]),
      example('No progress', "run_loader([(1,'a')],1,2)", [1, [], [1]]),
      hidden('Stop on failed write', "run_loader([(1,'x'),(2,'y')],0,1,'write')", ['OSError', [['write', ['x']]], [1]]),
      hidden('Save fails after a durable batch', "run_loader([(2,8),(3,9)],1,1,'save')", ['OSError', [['write', [8]], ['save', 2]], [2]]),
      hidden('Gap before flush', "run_loader([(1,'x'),(3,'z')],0,3)", ['ValueError', [], [1, 3]]),
      hidden('Duplicate within a batch', "run_loader([(0,'a'),(0,'retry'),(1,'b')],-1,4)", [1, [['write', ['a', 'b']], ['save', 1]], [0, 0, 1]]),
    ],
    solution: `def load_offsets(records, after, size, write, save):
    def flush(batch, offset):
        write(batch)
        save(offset)

    high = after
    batch = []
    for offset, value in records:
        if offset <= high:
            continue
        if offset != high + 1:
            raise ValueError('missing offset')
        high = offset
        batch.append(value)
        if len(batch) == size:
            flush(batch, high)
            batch = []
    if batch:
        flush(batch, high)
    return high`,
    bug: { id: 'early-checkpoint', label: 'Advanced the checkpoint before writing', from: '        write(batch)\n        save(offset)', to: '        save(offset)\n        write(batch)', explain: 'A failed write after a successful save makes a restart skip undelivered data. Publish the watermark only after the sink confirms the batch.' },
    hints: ['Trace a crash between the two callbacks.', 'Which failure order permits a safe replay?', 'Have one flush helper write first, then save. Let either exception terminate the loop.'],
    explanation: 'Move the local frontier only for contiguous unseen offsets. Flush bounded batches by writing before saving and process a remainder once. A save failure can replay data but a failed write never advertises progress. This is at-least-once delivery, not an atomic commit. One pass costs O(n) with batch space k = size.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Replayed offset', 'Gap during a partial batch', 'Checkpoint failure after write'],
    followUps: ['Which idempotency key would you use for replay?', 'What would atomic sink and checkpoint storage buy you?', 'How would you manage independent partition frontiers?'],
    rubric: ['Never saves unconfirmed offsets', 'Rejects gaps and skips replays', 'Stops reading at failure'],
  },
  {
    id: 'py-i39', title: 'Isolate poison rows by bisecting failed writes', domain: 'fault isolation',
    level: 'intermediate', difficulty: 'Hard', minutes: 23, unit: 'py-07', concepts: ['py-recursion', 'py-validation', 'py-ingestion'],
    context: 'A legacy sink rejects a whole write if any row is invalid but does not identify which one. Sending every valid row separately is expensive.',
    prompt: 'Call write(rows) once for a nonempty batch. On BadBatch only, split the failed list at len(batch) // 2 and try left then right recursively. A failed singleton is quarantined. Return all quarantined values in input order. Never resubmit a successful batch or send an empty list.',
    constraints: ['write is atomic: BadBatch writes nothing. Propagate any other error immediately. Input is a list and must not be modified.'],
    signature: 'def isolate_rows(rows, write):',
    setup: `class BadBatch(Exception):
    pass

def ingest(rows, invalid, outage=None):
    attempts, saved = [], []
    def write(batch):
        attempts.append(list(batch))
        if outage is not None and outage in batch:
            raise OSError('offline')
        if any(item in invalid for item in batch):
            raise BadBatch()
        saved.extend(batch)
    try:
        rejects = isolate_rows(rows, write)
    except OSError:
        rejects = 'OSError'
    return rejects, saved, attempts`,
    primer: 'Divide and conquer applies only after a failed attempt. A singleton is the base case; successful subtrees need no further calls.',
    tests: [
      example('One bad row', 'ingest([1,2,3,4], {3})', [[3], [1, 2, 4], [[1, 2, 3, 4], [1, 2], [3, 4], [3], [4]]]),
      example('All good', 'ingest([7,8,9], set())', [[], [7, 8, 9], [[7, 8, 9]]]),
      hidden('Do not quarantine infrastructure failures', 'ingest([4,5], set(), 5)', ['OSError', [], [[4, 5]]]),
      hidden('Odd split with repeated poison', 'ingest([0,1,0], {0})', [[0, 0], [1], [[0, 1, 0], [0], [1, 0], [1], [0]]]),
      hidden('Empty input', 'ingest([], set())', [[], [], []]),
      hidden('One bad singleton', 'ingest([2], {2})', [[2], [], [[2]]]),
    ],
    solution: `def isolate_rows(rows, write):
    rejects = []

    def attempt(batch):
        try:
            write(batch)
        except BadBatch:
            if len(batch) == 1:
                rejects.append(batch[0])
                return
            middle = len(batch) // 2
            attempt(batch[:middle])
            attempt(batch[middle:])

    if rows:
        attempt(rows)
    return rejects`,
    bug: { id: 'split-all-errors', label: 'Mistook an outage for bad data', from: 'except BadBatch:', to: 'except Exception:', explain: 'Splitting cannot repair an outage. Treating every exception as a bad batch can quarantine healthy data and hide the original operational failure.' },
    hints: ['A successful write ends that branch.', 'Catch only the sink’s explicit data-quality exception.', 'Save failed singletons; otherwise visit the left slice before the right to preserve order.'],
    explanation: 'Attempt each batch atomically. Descend only on BadBatch and collect failing leaves in left-to-right order. In the worst case every level copies or checks n rows over O(log n) levels. Live slices form a geometric series and rejects add at most n entries.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    edgeCases: ['All good', 'Repeated invalid values', 'Transport error'],
    followUps: ['Why is atomic rejection essential?', 'How would you limit the number of split attempts?', 'How would the analysis change if the sink named each invalid row?'],
    rubric: ['Splits only rejected writes', 'No successful resubmission', 'Preserves error type and row order'],
  },
  {
    id: 'py-a10', title: 'Retry only unresolved bulk items', domain: 'API ingestion',
    level: 'advanced', difficulty: 'Hard', minutes: 25, unit: 'py-12', concepts: ['py-ingestion', 'py-hashmap', 'py-validation'],
    context: 'A bulk endpoint returns independent item outcomes. Replaying already accepted IDs can create duplicate work, while a missing status must never imply success.',
    prompt: 'send(ids) returns a dict with exactly one status per requested ID: "ok", "busy" or "invalid". Send all IDs once, then retry only busy ones in original order, with at most three calls total. Return (id, final_status) pairs for non-ok IDs in original order. Raise ValueError for any malformed response.',
    constraints: ['Input is a list of distinct strings. Do not send an empty request or retry callback exceptions. Do not mutate the input.'],
    signature: 'def bulk_failures(ids, send):',
    setup: `def bulk_run(ids, responses):
    calls = []
    script = iter(responses)
    def send(batch):
        calls.append(list(batch))
        reply = next(script)
        if isinstance(reply, Exception):
            raise reply
        return reply
    try:
        result = bulk_failures(ids, send)
    except (ValueError, OSError) as exc:
        result = type(exc).__name__
    return result, calls`,
    primer: 'Distinguish a request’s pending set from the final report. Validate all response keys and values before acting on a batch. Preserve the caller’s ordering rather than relying on response order.',
    tests: [
      example('Mixed statuses', "bulk_run(['a','b','c'], [{'c':'busy','a':'ok','b':'invalid'},{'c':'ok'}])", [[['b', 'invalid']], [['a', 'b', 'c'], ['c']]]),
      example('Missing status', "bulk_run(['x','y'], [{'x':'ok'}])", ['ValueError', [['x', 'y']]]),
      hidden('Exhaustion and failure ordering', "bulk_run(['c','a','b'], [{'b':'busy','c':'busy','a':'invalid'},{'b':'invalid','c':'busy'},{'c':'busy'}])", [[['c', 'busy'], ['a', 'invalid'], ['b', 'invalid']], [['c', 'a', 'b'], ['c', 'b'], ['c']]]),
      hidden('Unexpected ID, status or shape', "[bulk_run(['x'],[r])[0] for r in [{'y':'ok'}, {'x':'ok','z':'ok'}, {'x':'later'}, None]]", ['ValueError', 'ValueError', 'ValueError', 'ValueError']),
      hidden('No work', 'bulk_run([], [])', [[], []]),
      hidden('Callback exception', "bulk_run(['x'], [OSError('offline')])", ['OSError', [['x']]]),
      hidden('Only retry unresolved IDs', "bulk_run(['a','b'], [{'a':'ok','b':'busy'}, {'a':'ok','b':'ok'}])", ['ValueError', [['a', 'b'], ['b']]]),
    ],
    solution: `def bulk_failures(ids, send):
    pending = list(ids)
    final = {}
    for _ in range(3):
        if not pending:
            break
        reply = send(pending)
        if not isinstance(reply, dict) or reply.keys() != set(pending):
            raise ValueError('unexpected response keys')
        if any(s not in ('ok', 'busy', 'invalid') for s in reply.values()):
            raise ValueError('unknown status')
        final.update(reply)
        pending = [key for key in pending if reply[key] == 'busy']
    return [(key, final[key]) for key in ids if final[key] != 'ok']`,
    bug: { id: 'reply-order', label: 'Retried in response order', from: "pending = [key for key in pending if reply[key] == 'busy']", to: "pending = [key for key in reply if reply[key] == 'busy']", explain: 'A server can serialize statuses in arbitrary order. Filter the pending list to retain request order on subsequent attempts.' },
    hints: ['Hold an ordered pending list and a latest-status map.', 'Verify the type, exact set of keys and allowed status values before updating.', 'Filter the previous pending list to busy items only. Build the report from the original IDs.'],
    explanation: 'For each bounded round, validate the complete reply before recording any statuses. Remove successes and permanent failures from pending without reordering. Finally project failures in original order. Three passes are a constant bound, so expected work and storage are linear in IDs.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Missing or extra IDs', 'Permanent failures mixed with busy', 'Still busy after three calls'],
    followUps: ['How would you add a retry delay without sleeping in tests?', 'What if the service returns per-item retry times?', 'How would you preserve deduplication across restarts?'],
    rubric: ['Exact response validation', 'Bounded busy-only retries', 'Stable final report'],
  },
  {
    id: 'py-a11', title: 'Protect a failing connector with a circuit breaker', domain: 'service resilience',
    level: 'advanced', difficulty: 'Hard', minutes: 27, unit: 'py-06', concepts: ['py-oop', 'py-validation', 'py-ingestion'],
    context: 'Repeated connection failures waste worker slots. The connector should pause calls during an outage, then allow a probe after a cooldown.',
    prompt: 'Implement Breaker(limit, cooldown). call(now, fn, *args, **kwargs) invokes fn and returns its result. Consecutive TransientError failures open the breaker at limit. Until now reaches the opening time plus cooldown, raise CircuitOpen without calling fn or extending the deadline. A transient failure on the first allowed probe immediately reopens it. Success or any other exception clears the streak. Propagate every callback exception.',
    constraints: ['Positive integer limit and cooldown. Calls are sequential with nondecreasing integer times. Exceptions are defined for you. Keep state per instance and use no real clock.'],
    signature: 'class Breaker:',
    starter: `class Breaker:
    def __init__(self, limit, cooldown):
        self.limit = limit
        self.cooldown = cooldown

    def call(self, now, fn, *args, **kwargs):
        pass
`,
    setup: `class TransientError(Exception):
    pass

class CircuitOpen(Exception):
    pass

def simulate(limit, cooldown, script):
    breaker = Breaker(limit, cooldown)
    calls, outcomes = [], []
    def fetch(time, *, action):
        calls.append(time)
        if action == 'down':
            raise TransientError()
        if action == 'bad':
            raise ValueError()
        return action
    for time, action in script:
        try:
            outcomes.append(breaker.call(time, fetch, time, action=action))
        except (TransientError, CircuitOpen, ValueError) as exc:
            outcomes.append(type(exc).__name__)
    return outcomes, calls`,
    primer: 'Store a failure count and an open-until deadline. Rejected calls are not attempts. Retaining the failure streak through the cooldown makes a failed probe reopen immediately.',
    tests: [
      example('Pause and recover', "simulate(2,5,[(0,'down'),(1,'down'),(4,'ok'),(6,'ok')])", [['TransientError', 'TransientError', 'CircuitOpen', 'ok'], [0, 1, 6]]),
      example('Success resets', "simulate(2,8,[(1,'down'),(2,0),(3,'down'),(4,'ok')])", [['TransientError', 0, 'TransientError', 'ok'], [1, 2, 3, 4]]),
      hidden('Failed probe immediately reopens', "simulate(2,3,[(1,'down'),(2,'down'),(5,'down'),(6,'ok'),(8,'up')])", [['TransientError', 'TransientError', 'TransientError', 'CircuitOpen', 'up'], [1, 2, 5, 8]]),
      hidden('Nontransient resets the streak', "simulate(2,3,[(1,'down'),(2,'bad'),(3,'down'),(3,'ok')])", [['TransientError', 'ValueError', 'TransientError', 'ok'], [1, 2, 3, 3]]),
      hidden('Denied attempts cannot extend the deadline', "simulate(1,4,[(0,'down'),(1,'x'),(3,'y'),(4,'ok')])", [['TransientError', 'CircuitOpen', 'CircuitOpen', 'ok'], [0, 4]]),
      hidden('Instance isolation', "[simulate(1,5,[(0,'down')])[0], simulate(1,5,[(0,'ok')])[0]]", [['TransientError'], ['ok']]),
    ],
    solution: `class Breaker:
    def __init__(self, limit, cooldown):
        self.limit = limit
        self.cooldown = cooldown
        self.failures = 0
        self.until = 0

    def call(self, now, fn, *args, **kwargs):
        if now < self.until:
            raise CircuitOpen()
        try:
            result = fn(*args, **kwargs)
        except TransientError:
            self.failures += 1
            if self.failures >= self.limit:
                self.until = now + self.cooldown
            raise
        except Exception:
            self.failures = 0
            raise
        self.failures = 0
        return result`,
    bug: { id: 'threshold-equality', label: 'Opened only at the first threshold crossing', from: 'self.failures >= self.limit', to: 'self.failures == self.limit', explain: 'The first failed probe raises the count above the limit. Equality alone fails to reopen the circuit after the cooldown.' },
    hints: ['Check the deadline before invoking the callback.', 'Count only transient failures. Other outcomes break the streak.', 'Retain the streak through a cooldown and set a new deadline whenever a transient failure reaches or exceeds the limit.'],
    explanation: 'Reject early during the open interval without changing its deadline. Otherwise forward the call and extend the cooldown only for a transient failure at or above threshold. A successful or nontransient outcome resets the streak. For fixed-arity calls, the breaker adds constant time and state per instance.',
    complexity: { time: 'O(1)', space: 'O(1)' },
    edgeCases: ['Exact cooldown deadline', 'Failed probe', 'Falsey success and nontransient errors'],
    followUps: ['How would concurrent workers coordinate a single probe?', 'Why prefer a monotonic clock?', 'What metrics could distinguish blocked requests from failed calls?'],
    rubric: ['No call while open', 'Correct failure classification and recovery', 'No hidden timing dependency'],
  },
  {
    id: 'py-a12', title: 'Bound in-flight reads and restore input order', domain: 'concurrent ingestion',
    level: 'advanced', difficulty: 'Hard', minutes: 32, unit: 'py-12', concepts: ['py-ingestion', 'py-hashmap', 'py-generators'],
    context: 'An extractor can launch several independent reads. They finish out of order, but the join stage expects results in request order and abandoned reads consume capacity.',
    prompt: 'Write ordered_reads(items, limit, start, finish, cancel). Fill up to limit slots by calling start(item), which returns a unique hashable handle. When full, finish one read before pulling another item. finish(active_handles) returns an arbitrary completed (handle, value). Drain remaining reads at EOF and return values in input order. If iteration, start or finish raises, cancel all still-active handles in launch order and re-raise.',
    constraints: ['limit ≥ 1. Failed starts create no handle; failed finishes leave all active. cancel never raises. Pass an iterable of active handles. Use the supplied callbacks, not threads or real I/O.'],
    signature: 'def ordered_reads(items, limit, start, finish, cancel):',
    setup: `def schedule(keys, limit, failure=None):
    active, trace = {}, []
    serial = 0
    def source():
        for key in keys:
            if len(active) >= limit:
                raise AssertionError('read ahead while full')
            if key is None:
                raise OSError('source')
            yield key
    def start(key):
        nonlocal serial
        h = serial
        serial += 1
        trace.append(('start', h))
        if failure == ('start', h):
            raise OSError('launch')
        active[h] = key
        return h
    def finish(handles):
        assert set(handles) == set(active)
        h = max(active)
        trace.append(('finish', h))
        if failure == ('finish', h):
            raise OSError('read')
        return h, active.pop(h) + str(h)
    def cancel(h):
        trace.append(('cancel', h))
        del active[h]
    try:
        result = ordered_reads(source(), limit, start, finish, cancel)
    except OSError as exc:
        result = str(exc)
    return result, trace`,
    primer: 'Separate launch order from completion order. A dictionary from handle to result slot doubles as an insertion-ordered registry for cancellation.',
    tests: [
      example('Later reads complete first', "schedule(['a','b','c'],2)", [['a0', 'b1', 'c2'], [['start', 0], ['start', 1], ['finish', 1], ['start', 2], ['finish', 2], ['finish', 0]]]),
      example('Failed launch', "schedule(['a','b'],2,('start',1))", ['launch', [['start', 0], ['start', 1], ['cancel', 0]]]),
      hidden('Failed completion after a success', "schedule(['a','b','c'],2,('finish',2))", ['read', [['start', 0], ['start', 1], ['finish', 1], ['start', 2], ['finish', 2], ['cancel', 0], ['cancel', 2]]]),
      hidden('Source fails with active reads', "schedule(['a','b',None],3)", ['source', [['start', 0], ['start', 1], ['cancel', 0], ['cancel', 1]]]),
      hidden('Duplicate keys and one slot', "schedule(['x','x'],1)", [['x0', 'x1'], [['start', 0], ['finish', 0], ['start', 1], ['finish', 1]]]),
      hidden('Empty reader', 'schedule([],4)', [[], []]),
      hidden('Fewer inputs than slots', "schedule(['x','y'],5)", [['x0', 'y1'], [['start', 0], ['start', 1], ['finish', 1], ['finish', 0]]]),
    ],
    solution: `def ordered_reads(items, limit, start, finish, cancel):
    results, pending = [], {}

    def receive():
        handle, value = finish(pending.keys())
        results[pending.pop(handle)] = value

    try:
        for item in items:
            handle = start(item)
            pending[handle] = len(results)
            results.append(None)
            if len(pending) == limit:
                receive()
        while pending:
            receive()
    except Exception:
        for handle in pending:
            cancel(handle)
        raise
    return results`,
    bug: { id: 'abandon-reads', label: 'Abandoned active work after failure', from: '        for handle in pending:\n            cancel(handle)\n', to: '', explain: 'Propagating the failure is necessary but not sufficient. Cancel all and only unresolved handles before leaving; already completed reads must not be cancelled.' },
    hints: ['Reserve a result slot at each successful launch, even for repeated items.', 'Map each handle to its slot. Complete one read immediately when the pending count reaches limit.', 'Drain at EOF and wrap both launch and drain loops in the same cancellation guard.'],
    explanation: 'Reserve one ordered slot per launch and use the active map to fill that slot on completion. Releasing one slot before asking for another item bounds upstream consumption. On failure, the remaining insertion-ordered handles are the cancellation list. Excluding callbacks, bookkeeping is expected linear, with O(limit) active state and O(n) returned values.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Repeated input keys', 'Failed start vs failed finish', 'Source failure while reads are pending'],
    followUps: ['How would you stream results in order when the earliest read stalls?', 'What if cancellation itself raises?', 'How would you introduce deadlines while keeping the tests deterministic?'],
    rubric: ['Strict in-flight cap without overreading', 'Results in input rather than completion order', 'Deterministic cleanup and original failure'],
  },
]
