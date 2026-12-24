import { example, hidden, errorName } from './pyExercise.mjs'

export const pyQuality = [
  {
    id: 'py-f08', title: 'Allocate collision-free column names', domain: 'schema',
    level: 'foundation', difficulty: 'Medium', minutes: 16, unit: 'py-03', concepts: ['py-strings', 'py-hashmap'],
    context: 'A partner spreadsheet has punctuation, blanks and repeated column names. Dropping a duplicate would discard a column.',
    prompt: 'Return one name per header, in order. Lowercase, replace each run outside a–z and 0–9 with one underscore, trim outer underscores and use "field" if empty. If that name is taken, append _2, _3, … until unused. Only earlier outputs reserve names.',
    constraints: ['Up to 100,000 ASCII headers of at most 64 characters. Avoid rescanning all previous suffixes.'],
    signature: 'def column_names(headers):',
    primer: 're.sub(pattern, replacement, text) can replace an entire run using +. A set can answer whether a proposed name has already been issued.',
    tests: [
      example('Punctuation and blanks', "column_names([' Order-ID ', 'order id', '!!!'])", ['order_id', 'order_id_2', 'field']),
      example('A literal suffix', "column_names(['x', 'x_2', 'x'])", ['x', 'x_2', 'x_3']),
      hidden('Suffix after allocation', "column_names(['A', 'a', 'A_2', 'a', 'a_4', 'A'])", ['a', 'a_2', 'a_2_2', 'a_3', 'a_4', 'a_5']),
      hidden('Reserved fallback', "column_names(['', 'Field_2', '__', ' 5...x '])", ['field', 'field_2', 'field_3', '5_x']),
      hidden('Repeated import headings', "column_names(['SKU'] * 2000)[-2:]", ['sku_1999', 'sku_2000']),
      hidden('No columns', 'column_names([])', []),
    ],
    solution: `import re

def column_names(headers):
    names, used, next_suffix = [], set(), {}
    for header in headers:
        base = re.sub('[^a-z0-9]+', '_', header.lower()).strip('_') or 'field'
        name = base
        suffix = next_suffix.get(base, 2)
        while name in used:
            name = f'{base}_{suffix}'
            suffix += 1
        next_suffix[base] = suffix
        used.add(name)
        names.append(name)
    return names`,
    bug: { id: 'one-suffix', label: 'Assumed a suffix was available', from: 'while name in used:', to: 'if name in used:', explain: 'A literal header like x_2 can occupy the first fallback. Check candidates against all emitted names.' },
    hints: ['Normalize before checking uniqueness.', 'Track emitted strings, not just duplicate counts.', 'Remember the next suffix to try for each base and advance it even across collisions.'],
    explanation: 'Normalize each header, then probe the global set until the first free candidate. Save the next suffix for that base. With bounded names, each skipped suffix is charged once to a previous output, so the expected total probes and storage are linear.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Blank and literal field', 'Already suffixed headers', 'Long duplicate runs'],
    followUps: ['What if literal headers have priority even when they appear later?', 'How would you cap identifiers at 63 bytes?', 'How would you persist the original-to-output mapping for duplicate labels?'],
    rubric: ['One unique output per position', 'Honors naturally occurring suffixes', 'Avoids quadratic retries'],
  },
  {
    id: 'py-f09', title: 'Parse invoice amounts without floating point', domain: 'billing',
    level: 'foundation', difficulty: 'Easy', minutes: 12, unit: 'py-03', concepts: ['py-strings', 'py-validation'],
    context: 'Invoice totals differ by a cent after conversion from text. Finance wants exact integers and no implicit rounding.',
    prompt: 'Return signed integer cents or None for invalid text. Allow outer whitespace, an optional + or -, one to thirteen ASCII digits and an optional decimal point followed by one or two ASCII digits. No commas, exponent or currency symbol.',
    constraints: ['Input is a string. Never use float or silently drop extra decimals.'],
    signature: 'def parse_cents(text):',
    primer: 're.fullmatch requires the whole input to match. Capturing groups separate the sign and digits; str.ljust can pad missing decimal places on the right.',
    tests: [
      example('Tenths and signs', "list(map(parse_cents, [' +007.4 ', '-0.03', '12']))", [740, -3, 1200]),
      example('No rounding', "parse_cents('1.234')", null),
      hidden('Zero has an integer type', "(parse_cents('-0.00'), type(parse_cents('0')).__name__)", [0, 'int']),
      hidden('Only ASCII, with a whole part', "list(map(parse_cents, ['.5', '1.', '٢', '', '1e2', '1,000', '+ 1']))", [null, null, null, null, null, null, null]),
      hidden('Precision and length', "list(map(parse_cents, ['0.29', '-9999999999999.9', '10000000000000']))", [29, -999999999999990, null]),
    ],
    solution: String.raw`import re

def parse_cents(text):
    match = re.fullmatch(r'\s*([+-]?)([0-9]{1,13})(?:\.([0-9]{1,2}))?\s*', text)
    if not match:
        return None
    sign, whole, fraction = match.groups()
    cents = int(whole) * 100 + int((fraction or '').ljust(2, '0'))
    return -cents if sign == '-' else cents`,
    bug: { id: 'tenths-as-cents', label: 'Read a tenth as a cent', from: "ljust(2, '0')", to: "rjust(2, '0')", explain: 'The first digit after the decimal represents tens of cents: 7.4 means 7.40, not 7.04.' },
    hints: ['Separate validation from conversion.', 'Use [0-9] rather than a Unicode digit class.', 'Right-pad the fractional part to two places, then apply the sign to the entire amount.'],
    explanation: 'Match the full grammar before converting. Scale the whole part by 100, add the normalized fraction, then apply the sign once. The scan is linear in text length; the digit groups and intermediate integers are bounded.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    edgeCases: ['Negative sub-unit amounts', 'Single decimal digit', 'Non-ASCII digits'],
    followUps: ['How would you handle a currency with three decimal places?', 'Where would Decimal be preferable?', 'What rejection reason would distinguish a scale error from malformed input?'],
    rubric: ['Exact signed integer arithmetic', 'Rejects the entire malformed token'],
  },
  {
    id: 'py-f10', title: 'Debug a nullable snapshot diff', domain: 'change capture',
    level: 'foundation', difficulty: 'Easy', minutes: 12, unit: 'py-02', concepts: ['py-hashmap', 'py-validation'],
    context: 'A diff job misses the deletion of a key whose last recorded value was null. Inserting a null is also a real change.',
    prompt: 'Repair the starter. Given before and after dictionaries, return (operation, key, value) triples. In before order emit deletes with the old value and updates with the new value, omitting unchanged keys. Then emit inserts in after order. Use the operation names below.',
    constraints: ['Keys are strings and values are strings or None. Do not mutate either snapshot.'],
    signature: 'def snapshot_diff(before, after):',
    debug: true,
    primer: 'dict.get returns None for an absent key by default. Membership tests check existence independently of the stored value. Dictionaries preserve insertion order.',
    tests: [
      example('Three operations', "snapshot_diff({'b':'x','a':'y'}, {'a':'z','c':None})", [['delete', 'b', 'x'], ['update', 'a', 'z'], ['insert', 'c', null]]),
      example('Null is a value', "snapshot_diff({'a':None}, {})", [['delete', 'a', null]]),
      hidden('Different key, same null', "snapshot_diff({'z':None,'a':None}, {'b':None,'z':None})", [['delete', 'a', null], ['insert', 'b', null]]),
      hidden('Before order then insertion order', "snapshot_diff({'b':None,'a':'v','c':''}, {'z':'q','a':None,'b':'x','d':''})", [['update', 'b', 'x'], ['update', 'a', null], ['delete', 'c', ''], ['insert', 'z', 'q'], ['insert', 'd', '']]),
      hidden('Idempotent replay', "snapshot_diff({'x':None,'y':''}, {'y':'','x':None})", []),
    ],
    solution: `def snapshot_diff(before, after):
    changes = []
    for key, old in before.items():
        if key not in after:
            changes.append(('delete', key, old))
        elif old != after[key]:
            changes.append(('update', key, after[key]))
    for key, new in after.items():
        if key not in before:
            changes.append(('insert', key, new))
    return changes`,
    bug: { id: 'null-delete', label: 'Confused missing with unchanged null', from: 'if key not in after:', to: 'if old == after.get(key):\n            continue\n        if key not in after:', explain: 'get returns None for both absence and a stored null. Test membership before deciding whether a value is unchanged.' },
    hints: ['Trace a missing key that previously held None.', 'Compare membership with equality: which must come first?', 'Drop the early skip and compare values only when the key exists in both snapshots.'],
    explanation: 'Walk the old keys to distinguish absence from a changed value. A second pass over the new keys finds only inserts and preserves their source order. Expected time is linear in both snapshots combined, with space for the emitted changes.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Delete a null', 'Update to null', 'Reordered but identical data'],
    followUps: ['How would you encode deletes in JSON Lines?', 'Could you stream this diff from two key-sorted files?', 'Which precondition would detect a concurrent write?'],
    rubric: ['Separates absent and null', 'Deterministic operation order', 'Leaves both inputs intact'],
  },
  {
    id: 'py-f11', title: 'Decode escaped routing labels', domain: 'text protocols',
    level: 'foundation', difficulty: 'Medium', minutes: 15, unit: 'py-03', concepts: ['py-strings', 'py-validation'],
    context: 'A legacy exporter joins labels with semicolons. Labels themselves can contain semicolons and backslashes.',
    prompt: 'Split on unescaped semicolons. A backslash must escape exactly a semicolon or another backslash; include that character literally. Preserve whitespace and empty labels, including a trailing one. Raise ValueError on any other escape or a dangling backslash.',
    constraints: ['Read left to right in linear time. Even an empty string encodes one label.'],
    signature: 'def decode_labels(text):',
    setup: errorName,
    primer: 'An escape changes how you interpret exactly the next character. Appending characters to a list and joining once avoids repeatedly copying long strings.',
    tests: [
      example('Literal delimiter', String.raw`decode_labels(r'north\;west; qa;')`, ['north;west', ' qa', '']),
      example('Invalid escape', String.raw`error_name(lambda: decode_labels(r'a\q'))`, 'ValueError'),
      hidden('Escaped backslash before separator', String.raw`decode_labels(r'a\\;b;;')`, ['a\\', 'b', '', '']),
      hidden('Unfinished escape', String.raw`error_name(lambda: decode_labels('tag;abc\\'))`, 'ValueError'),
      hidden('Empty payload', "decode_labels('')", ['']),
      hidden('Several escaped characters', String.raw`decode_labels(r'\;\;x\\y;\;')`, [';;x\\y', ';']),
    ],
    solution: String.raw`def decode_labels(text):
    labels, chars = [], []
    escaped = False
    for ch in text:
        if escaped:
            if ch not in (';', '\\'):
                raise ValueError('invalid escape')
            chars.append(ch)
            escaped = False
        elif ch == '\\':
            escaped = True
        elif ch == ';':
            labels.append(''.join(chars))
            chars = []
        else:
            chars.append(ch)
    if escaped:
        raise ValueError('unfinished escape')
    labels.append(''.join(chars))
    return labels`,
    bug: { id: 'lost-empty', label: 'Lost the last empty field', from: "    labels.append(''.join(chars))\n    return labels", to: "    if chars:\n        labels.append(''.join(chars))\n    return labels", explain: 'The last separator starts another field even when no character follows it. Empty fields carry positional meaning.' },
    hints: ['Splitting first loses the difference between literal and structural delimiters.', 'Carry one Boolean across characters and test it before checking the delimiter.', 'At end of input reject an open escape, then flush even an empty buffer.'],
    explanation: 'Consume an escaped character as data and immediately reset the flag. Otherwise a separator closes a field, while a backslash arms the flag. Finish the last field after validation. Each character is handled and copied a bounded number of times.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Double backslash', 'Adjacent separators', 'Dangling escape'],
    followUps: ['How would you carry the flag between network chunks?', 'What is the inverse encoder?', 'What round-trip property would you test?'],
    rubric: ['Correct escape precedence', 'Preserves field positions', 'Rejects malformed escapes'],
  },
  {
    id: 'py-f12', title: 'Reconcile duplicate parcel scans', domain: 'logistics',
    level: 'foundation', difficulty: 'Easy', minutes: 12, unit: 'py-02', concepts: ['py-hashmap'],
    context: 'A shipment can legitimately contain several parcels with the same SKU. The dock needs both shortages and unexpected extras.',
    prompt: 'Given two iterables of SKU strings, return (sku, scanned count minus expected count) pairs for nonzero differences. Use first appearance order across expected followed by scanned. Include SKUs found on only one side.',
    constraints: ['Each input may be a single-use iterator. Use space proportional to the number k of distinct SKUs.'],
    signature: 'def parcel_delta(expected, scanned):',
    primer: 'collections.Counter.subtract updates counts in place and preserves negatives, unlike the - operator. Counters also remember when a key first appeared.',
    tests: [
      example('Missing and extra', "parcel_delta(['b','b','a'], ['a','b','c','c'])", [['b', -1], ['c', 2]]),
      example('All accounted for', "parcel_delta('pqp', 'qpp')", []),
      hidden('Only shortages', "parcel_delta(iter(['z','a','z']), iter([]))", [['z', -2], ['a', -1]]),
      hidden('Only unexpected', "parcel_delta([], iter(['m','k','m']))", [['m', 2], ['k', 1]]),
      hidden('Manifest order wins', "parcel_delta(iter('bac'), iter('caabbzyy'))", [['b', 1], ['a', 1], ['z', 1], ['y', 2]]),
    ],
    solution: `from collections import Counter

def parcel_delta(expected, scanned):
    remaining = Counter(expected)
    remaining.subtract(scanned)
    return [(sku, -count) for sku, count in remaining.items() if count]`,
    alternatives: [{ title: 'Accumulate signed deltas directly', code: `def parcel_delta(expected, scanned):
    delta = {}
    for items, sign in ((expected, -1), (scanned, 1)):
        for sku in items:
            delta[sku] = delta.get(sku, 0) + sign
    return [(sku, value) for sku, value in delta.items() if value]`, note: 'The first insertion fixes each position, even if the count later reaches zero.' }],
    bug: { id: 'positive-only', label: 'Discarded surplus items', from: 'remaining.subtract(scanned)', to: 'remaining -= Counter(scanned)', explain: 'Counter subtraction with -= removes zero and negative counts. A negative remaining count is precisely an over-delivery.' },
    hints: ['A set loses multiplicities.', 'Seed the counts from the manifest so key order is correct.', 'Subtract scans without pruning negative counts, then negate nonzero balances.'],
    explanation: 'Count requested quantities first. Subtract scans, extending the key order only for new SKUs. Negate remaining quantities to express actual minus expected. Each of n entries makes one expected constant-time update, and k balances are stored.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Unexpected SKU', 'Repeated identifiers', 'Zero net difference'],
    followUps: ['Can you reconcile quantities supplied as weighted records?', 'How would you merge counts across docks?', 'How could you distinguish duplicate messages from duplicate parcels?'],
    rubric: ['Retains negative and positive differences', 'First appearance order', 'One pass per input'],
  },
  {
    id: 'py-f13', title: 'Read a typed path through JSON', domain: 'mapping',
    level: 'foundation', difficulty: 'Easy', minutes: 12, unit: 'py-01', concepts: ['py-validation', 'py-hashmap'],
    context: 'A column mapping service must distinguish an absent nested field from an explicitly null value.',
    prompt: 'Follow a list of path segments through a JSON value. Strings address dictionary keys; integers address nonnegative list positions. Return the supplied fallback on a missing key, invalid index or wrong container type. Return the actual value, even None, on success. An empty path selects the root.',
    constraints: ['Paths contain only strings and integers (not bools). Never interpret a numeric string as an index or index into text.'],
    signature: 'def at_path(value, path, fallback):',
    primer: 'isinstance checks the container before lookup. Python indexes lists from the end with negative values, which is not part of this mapping format.',
    tests: [
      example('Nested item', "at_path({'items':[{'qty':0}]}, ['items',0,'qty'], -1)", 0),
      example('Missing index', "at_path([2], [3], 'missing')", 'missing'),
      hidden('Negative index', "at_path(['last'], [-1], 'missing')", 'missing'),
      hidden('Null vs missing', "[at_path({'0':None}, [p], 'absent') for p in ['0',0,'no']]", [null, 'absent', 'absent']),
      hidden('Strings are leaves', "[at_path('abc',[0],'-'), at_path([9],['0'],'-'), at_path(7,[],0)]", ['-', '-', 7]),
    ],
    solution: `def at_path(value, path, fallback):
    for part in path:
        if isinstance(value, dict) and isinstance(part, str) and part in value:
            value = value[part]
        elif isinstance(value, list) and isinstance(part, int) and 0 <= part < len(value):
            value = value[part]
        else:
            return fallback
    return value`,
    bug: { id: 'wraparound', label: 'Allowed Python negative indexing', from: '0 <= part < len(value)', to: 'part < len(value)', explain: 'The mapping language does not allow offsets from the end. Guard the lower bound as well as the upper one.' },
    hints: ['Carry a cursor pointing to the current value.', 'Check both the segment type and the container type.', 'Return early on the first failed step; return the cursor itself at the end.'],
    explanation: 'Start at the root, then validate and advance one segment at a time. A real null is returned only if reached at the end. With bounded keys, n path segments need expected linear time and only a cursor.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    edgeCases: ['Empty path', 'Negative index', 'Null vs missing'],
    followUps: ['How would you report the first failing segment?', 'What if keys contain dots in a string path?', 'How could many mappings share work on a common prefix?'],
    rubric: ['Typed navigation', 'Rejects out-of-bounds indices', 'Preserves falsey results'],
  },
  {
    id: 'py-f14', title: 'Audit tenant-scoped foreign keys', domain: 'data quality',
    level: 'foundation', difficulty: 'Easy', minutes: 12, unit: 'py-02', concepts: ['py-hashmap', 'py-validation'],
    context: 'Two tenants can reuse the same customer identifier. A global ID lookup has been masking broken order references.',
    prompt: 'Given (tenant, customer) parent pairs and (tenant, order_id, customer) orders, return a dictionary mapping each missing customer’s tenant to its affected order IDs in input order. Ignore an order with customer None (guest). Include every affected order, but no empty groups.',
    constraints: ['Tenant and order IDs are strings. Customer IDs are nonnegative integers, including zero. Do not perform a parent scan per order.'],
    signature: 'def orphan_orders(parents, orders):',
    primer: 'A pair of hashable values is itself a valid set member. Use a set for lookup and a separate dictionary of lists to retain evidence.',
    tests: [
      example('Wrong tenant', "orphan_orders([('east',3)], [('west','o1',3), ('east','o2',3)])", { west: ['o1'] }),
      example('Guest checkout', "orphan_orders([], [('a','o1',None)])", {}),
      hidden('Zero is a real customer', "orphan_orders([('b',0)], [('a','z',0), ('b','x',0), ('a','y',0)])", { a: ['z', 'y'] }),
      hidden('Repeated parent', "orphan_orders([('t',2)]*2, [('t','k',2), ('b','x',4), ('t','j',5)])", { b: ['x'], t: ['j'] }),
      hidden('Single-use feeds', "orphan_orders(iter([('s',2)]), iter([('s','1',2), ('s','2',2)]))", {}),
    ],
    solution: `def orphan_orders(parents, orders):
    known = set(parents)
    broken = {}
    for tenant, order, customer in orders:
        if customer is not None and (tenant, customer) not in known:
            broken.setdefault(tenant, []).append(order)
    return broken`,
    bug: { id: 'zero-as-guest', label: 'Exempted customer zero', from: 'customer is not None', to: 'customer', explain: 'Zero is falsey but identifies a customer. Only the explicit None marker exempts a reference from the check.' },
    hints: ['What uniquely identifies a parent across tenants?', 'Build a set of entire pairs before checking orders.', 'Skip only None, and create an output group on the first violation.'],
    explanation: 'Index all parent pairs and stream the children. For each non-guest miss, append its order ID to the tenant list. Expected time is linear in total rows; the index and the audit output can both grow linearly.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['ID reused by another tenant', 'Guest vs ID zero', 'Repeated violations'],
    followUps: ['How would a grace period for late parents work?', 'How would you audit with sorted files and limited memory?', 'Which row counts belong in the quality report?'],
    rubric: ['Tenant is part of the lookup key', 'Only guests are exempt', 'Preserves the input sequence'],
  },
  {
    id: 'py-i08', title: 'Decode repeated campaign parameters', domain: 'attribution',
    level: 'intermediate', difficulty: 'Medium', minutes: 15, unit: 'py-03', concepts: ['py-strings', 'py-hashmap'],
    context: 'A tracking link may include several campaign tags. A conversion to a plain dictionary dropped all but the final tag.',
    prompt: 'Given a raw form-encoded query string without the leading ?, return {lowercase_key: [decoded values]} for keys starting with utm_ after decoding and lowercasing. Retain repeated and blank values in original order, including bare flags. Decode + as space and percent escapes exactly once.',
    constraints: ['Input uses valid UTF-8 form encoding with & separators and ASCII parameter names. Do not trim values.'],
    signature: 'def campaign_fields(query):',
    primer: 'urllib.parse.parse_qsl returns ordered key-value pairs. Unlike parse_qs, it preserves interleaving between keys that may become equal after normalization.',
    tests: [
      example('Repeated tag', "campaign_fields('utm_id=7&x=4&UTM_ID=8&utm_src=a+b')", { utm_id: ['7', '8'], utm_src: ['a b'] }),
      example('Bare flags', "campaign_fields('utm_x&utm_y=')", { utm_x: [''], utm_y: [''] }),
      hidden('Decoded delimiters and Unicode', "campaign_fields('%75tm_a=%26x%3D1&utm_a=%2B&utm_a=%C3%A9')", { utm_a: ['&x=1', '+', 'é'] }),
      hidden('Blank in the middle', "campaign_fields('utm_t=z&UTM_t=&utm_t=%2520&not_utm_t=bad')", { utm_t: ['z', '', '%20'] }),
      hidden('No campaign fields', "campaign_fields('x=1&foo=2')", {}),
    ],
    solution: `from urllib.parse import parse_qsl

def campaign_fields(query):
    tags = {}
    for key, value in parse_qsl(query, keep_blank_values=True):
        key = key.lower()
        if key.startswith('utm_'):
            tags.setdefault(key, []).append(value)
    return tags`,
    bug: { id: 'blank-flags', label: 'Lost empty values', from: ', keep_blank_values=True', to: '', explain: 'The default parser skips empty values. An empty attribution tag and an absent tag are different observations.' },
    hints: ['Decoding before splitting can create spurious separators.', 'Use a parser that returns ordered pairs and keeps blanks.', 'Normalize each decoded key, then append to its list rather than overwriting.'],
    explanation: 'Parse once so encoded delimiters remain part of their values. Lowercase keys individually, filter by prefix and append in encounter order. Parsing and grouping use time and space proportional to query length.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Mixed case interleaving', 'Blank flags', 'Encoded plus and ampersand'],
    followUps: ['What if malformed percent escapes must reject the entire event?', 'How would you cap the parameter count?', 'How would you encode repeated values back into a query?'],
    rubric: ['Decodes once', 'Keeps all values in order', 'Handles bare flags'],
  },
  {
    id: 'py-i09', title: 'Mask nested fields without aliasing', domain: 'support exports',
    level: 'intermediate', difficulty: 'Medium', minutes: 18, unit: 'py-05', concepts: ['py-recursion', 'py-hashmap'],
    context: 'Support needs a copy of an event with selected fields masked. Their annotations must never modify the live event.',
    prompt: 'Return a fresh JSON tree replacing the entire value of each matching dictionary key with "***". Match whole keys case-insensitively using casefold(). Copy every surviving list and dictionary, even an empty one. Do not alter keys, scalar values or the input.',
    constraints: ['Input is an acyclic JSON tree up to 60 levels deep. fields is an iterable of names.'],
    signature: 'def mask_fields(event, fields):',
    setup: `def edit_copy():
    original = {'rows': [{'name':'A', 'meta':[]}]}
    copy = mask_fields(original, ['name'])
    copy['rows'][0]['meta'].append(1)
    return original, copy`,
    primer: 'Recursion works when each child has the same shape choices as its parent. Rebuilding containers recursively avoids sharing mutable children with the original.',
    tests: [
      example('List of actors', "mask_fields({'actors':[{'Email':'x','email_ok':True}]}, ['EMAIL'])", { actors: [{ Email: '***', email_ok: true }] }),
      example('Mask a whole branch', "mask_fields({'user':{'id':7}}, ['user'])", { user: '***' }),
      hidden('Fresh nested lists', 'edit_copy()', [{ rows: [{ name: 'A', meta: [] }] }, { rows: [{ name: '***', meta: [1] }] }]),
      hidden('Case folding and null', "mask_fields([{'Straße':None}, None, [], {}], iter(['STRASSE']))", [{ Straße: '***' }, null, [], {}]),
      hidden('Root scalar', "mask_fields(0, ['id'])", 0),
    ],
    solution: `def mask_fields(event, fields):
    blocked = {name.casefold() for name in fields}

    def visit(node):
        if isinstance(node, dict):
            return {k: '***' if k.casefold() in blocked else visit(v)
                    for k, v in node.items()}
        if isinstance(node, list):
            return [visit(item) for item in node]
        return node

    return visit(event)`,
    bug: { id: 'list-blind', label: 'Did not descend into arrays', from: '[visit(item) for item in node]', to: 'list(node)', explain: 'A shallow list copy keeps the original dictionaries inside it. Their selected fields remain visible and their children remain shared.' },
    hints: ['Classify nodes into dictionaries, lists and scalar leaves.', 'Normalize the blocked names once, outside the recursive helper.', 'At a dictionary entry, choose between replacing the entire branch and visiting its value.'],
    explanation: 'Build a folded lookup set. Rebuild each container, skipping traversal below masked keys, and reuse only immutable scalars. Total work and storage including the result are linear in the tree and field names; stack depth follows nesting.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Array at the root', 'Blocked key with null', 'Empty nested containers'],
    followUps: ['How would you mask only specific paths?', 'How would you handle thousands of nesting levels?', 'How would you test that no mutable objects are shared?'],
    rubric: ['Exact case-folded matches', 'No mutable aliases', 'Works at any allowed depth'],
  },
  {
    id: 'py-i10', title: 'Resolve retired product aliases', domain: 'catalog',
    level: 'intermediate', difficulty: 'Hard', minutes: 25, unit: 'py-02', concepts: ['py-hashmap', 'py-stack'],
    context: 'Catalog merges redirect old product IDs to replacements. Some merge histories contain loops or long chains shared by many products.',
    prompt: 'Given a dict old_id → next_id, return a dict for every old_id. Follow redirects to the first ID with no outgoing link and store it as the result. Store None for any ID that enters a cycle, including IDs leading into that cycle.',
    constraints: ['Up to 100,000 links between string IDs. Use expected linear time, avoid recursion and do not rewrite the input.'],
    signature: 'def resolve_aliases(links):',
    primer: 'Each node has at most one successor. A set for the current walk detects loops; a separate cache of finished nodes lets other walks reuse known results.',
    tests: [
      example('Converging chains', "resolve_aliases({'a':'b','b':'c','x':'b'})", { a: 'c', b: 'c', x: 'c' }),
      example('Cycle and feeder', "resolve_aliases({'p':'a','a':'b','b':'a'})", { p: null, a: null, b: null }),
      hidden('Self-link and unrelated chain', "resolve_aliases({'k':'k','q':'k','z':'y'})", { k: null, q: null, z: 'y' }),
      hidden('Long chain', "resolve_aliases({str(i):str(i+1) for i in range(2500)})['0']", '2500'),
      hidden('No redirects', 'resolve_aliases({})', {}),
    ],
    solution: `def resolve_aliases(links):
    resolved = {}
    for start in links:
        node = start
        path = set()
        while node in links and node not in resolved and node not in path:
            path.add(node)
            node = links[node]
        target = None if node in path else resolved.get(node, node)
        for item in path:
            resolved[item] = target
    return resolved`,
    bug: { id: 'cycle-as-terminal', label: 'Used a repeated node as a destination', from: 'None if node in path else resolved.get(node, node)', to: 'resolved.get(node, node)', explain: 'A node already on this walk means no terminal ID exists. Mark the whole walk invalid, not just the repeated node.' },
    hints: ['A walk can reach a terminal, a known answer or a repeated node.', 'Keep the current walk separate from previously resolved IDs.', 'When the walk stops, assign its single outcome to every newly visited ID.'],
    explanation: 'Follow each unseen chain iteratively and detect repeats within that walk. Select the terminal, a cached result (possibly None), or None for a loop. Cache the outcome along the entire path. Each link is followed once, so total expected work and storage are linear.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Self-loop', 'Path feeding a cycle', 'Long shared tail'],
    followUps: ['Which cache entries become invalid when a redirect changes?', 'How would you report an actual loop?', 'How does the solution change with multiple successors?'],
    rubric: ['Separates active from finished nodes', 'Propagates cycle failure', 'No repeated long walks'],
  },
]
