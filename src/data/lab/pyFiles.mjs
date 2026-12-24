import { example, hidden, errorName } from './pyExercise.mjs'

export const pyFiles = [
  {
    id: 'py-f15', title: 'Import quoted contact notes', domain: 'CSV ingestion',
    level: 'foundation', difficulty: 'Easy', minutes: 12, unit: 'py-08', concepts: ['py-strings', 'py-validation'],
    context: 'A CRM export has embedded commas and even line breaks in notes. Support needs reject numbers that match logical CSV records.',
    prompt: 'Read a headerless CSV text stream. Accept exactly two fields: a nonblank account ID (strip it) and a note (preserve it). Return (accepted pairs, rejected 1-based record numbers). Count a blank row as a rejected record. Use standard comma and double-quote CSV rules.',
    constraints: ['CSV quoting is well formed. Iterate the stream once without reading it all as a string. Do not close it.'],
    signature: 'def import_notes(stream):',
    setup: 'from io import StringIO',
    primer: 'csv.reader iterates logical records, not physical lines. enumerate(reader, 1) numbers those records even when one spans several lines.',
    tests: [
      example('Comma and missing note', String.raw`import_notes(StringIO(' a ,"x,y"\nb\nc,\n'))`, [[['a', 'x,y'], ['c', '']], [2]]),
      example('Blank account', String.raw`import_notes(StringIO('  ,note\nq,  keep  '))`, [[['q', '  keep  ']], [1]]),
      hidden('Embedded newline and quotes', String.raw`import_notes(StringIO('a,"line\n""two"""\nb,c,d\n\nz,last'))`, [[['a', 'line\n"two"'], ['z', 'last']], [2, 3]]),
      hidden('Line iterator only', String.raw`import_notes(iter(['x,"a,b"\r\n', 'y,\r\n']))`, [[['x', 'a,b'], ['y', '']], []]),
      hidden('Empty file', "import_notes(StringIO(''))", [[], []]),
    ],
    solution: `import csv

def import_notes(stream):
    accepted, rejected = [], []
    for number, row in enumerate(csv.reader(stream), 1):
        if len(row) != 2 or not row[0].strip():
            rejected.append(number)
        else:
            accepted.append((row[0].strip(), row[1]))
    return accepted, rejected`,
    bug: { id: 'split-csv', label: 'Split physical lines at commas', from: 'csv.reader(stream)', to: "(line.rstrip('\\r\\n').split(',') for line in stream)", explain: 'A delimiter inside quotes is data, and a newline may not end the record. Let csv.reader handle both before numbering.' },
    hints: ['A physical line is not necessarily a record.', 'Enumerate the CSV reader, not the input lines.', 'Check width before indexing and strip only the account ID.'],
    explanation: 'The reader resolves quoted fields first. Number its rows, reject invalid widths or IDs, and append valid pairs without touching the note. The scan is linear in file size; returned rows and rejects can also be linear.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Multiline notes', 'Blank row', 'Empty note'],
    followUps: ['What does reader.line_num measure?', 'How would you cap field size?', 'Where would you store the original rejected records?'],
    rubric: ['Parses quoted CSV correctly', 'Logical record numbers', 'Preserves note whitespace'],
  },
  {
    id: 'py-f16', title: 'Quarantine malformed JSON Lines', domain: 'file quality',
    level: 'foundation', difficulty: 'Easy', minutes: 13, unit: 'py-08', concepts: ['py-validation', 'py-strings'],
    context: 'A device occasionally writes a broken JSON line. The next device’s record should still load, with a reason available for every reject.',
    prompt: 'Process an iterable of text lines. Skip whitespace-only lines. Return (accepted objects, rejects) in input order. A reject is (1-based physical line number, "syntax") for a JSON decoding error or (number, "shape") for a decoded non-dict. Keep even empty objects.',
    constraints: ['Use the standard json.loads decoder with default options. Catch decoding errors, not errors reading the source.'],
    signature: 'def load_objects(lines):',
    setup: `from io import StringIO

def interrupted():
    yield '{}'
    raise OSError('read failed')

${errorName}`,
    primer: 'A try block inside a loop isolates a bad record. json.JSONDecodeError describes parsing failure; valid JSON may still be the wrong type.',
    tests: [
      example('Recover after error', String.raw`load_objects(StringIO('{"x":1}\n\nbad\n[]\n{}'))`, [[{ x: 1 }, {}], [[3, 'syntax'], [4, 'shape']]]),
      example('Valid scalar', "load_objects(['null'])", [[], [[1, 'shape']]]),
      hidden('Several wrong shapes', `load_objects(iter([' ', '0','true','"x"','{"x":null}', '{']))`, [[{ x: null }], [[2, 'shape'], [3, 'shape'], [4, 'shape'], [6, 'syntax']]]),
      hidden('Only blanks', String.raw`load_objects(['\r\n','\t'])`, [[], []]),
      hidden('Source errors propagate', 'error_name(lambda: load_objects(interrupted()))', 'OSError'),
    ],
    solution: `import json

def load_objects(lines):
    accepted, rejected = [], []
    for number, line in enumerate(lines, 1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            rejected.append((number, 'syntax'))
            continue
        if isinstance(row, dict):
            accepted.append(row)
        else:
            rejected.append((number, 'shape'))
    return accepted, rejected`,
    bug: { id: 'filtered-numbers', label: 'Renumbered after filtering', from: 'enumerate(lines, 1)', to: 'enumerate((s for s in lines if s.strip()), 1)', explain: 'An operator reopens the original file, not the filtered stream. Assign physical numbers before skipping blank lines.' },
    hints: ['Number lines before deciding which ones to ignore.', 'Wrap only the decoder in try/except.', 'After decoding, check the type rather than the truthiness of the result.'],
    explanation: 'Assign a line number at the source, skip blanks, then decode one line at a time. Syntax failures and successful non-object decodes take distinct paths. With ordinary bounded JSON tokens the work and retained output scale with total input size.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Empty object', 'Valid null', 'Interrupted read'],
    followUps: ['How would you stream rejects to a second writer?', 'How would you disallow nonstandard NaN?', 'Which metric would trigger a file-level quarantine?'],
    rubric: ['Continues after malformed JSON', 'Reports correct source lines and reasons', 'Does not swallow I/O failure'],
  },
  {
    id: 'py-f17', title: 'Assign the UTC settlement day', domain: 'finance',
    level: 'foundation', difficulty: 'Medium', minutes: 14, unit: 'py-08', concepts: ['py-strings', 'py-validation'],
    context: 'Banks submit local timestamps with offsets. A settlement day starts at a configured UTC hour, not at local midnight.',
    prompt: 'For an ISO timestamp, return the YYYY-MM-DD date on which its settlement day began in UTC. The cutoff hour is inclusive. Return None for invalid timestamps or ones with no timezone. Accept Z and numeric offsets supported by datetime.fromisoformat.',
    constraints: ['cutoff is an integer from 0 to 23. Valid stamps use years 2000–2099 and have bounded length.'],
    signature: 'def settlement_day(stamp, cutoff):',
    primer: 'datetime.fromisoformat parses an offset into an aware datetime. astimezone changes the representation while preserving the instant; replace(tzinfo=...) does not convert it.',
    tests: [
      example('Previous UTC day', "settlement_day('2024-03-01T05:30:00+05:30', 4)", '2024-02-29'),
      example('Exactly at opening', "settlement_day('2025-01-01T04:00:00Z', 4)", '2025-01-01'),
      hidden('Negative offset changes year', "settlement_day('2024-12-31T23:45:00-02:00', 1)", '2025-01-01'),
      hidden('Invalid or naive', "[settlement_day(x,0) for x in ['broken','2025-02-29T00:00:00Z','2024-01-01T12:00:00']]", [null, null, null]),
      hidden('One microsecond before cutoff', "settlement_day('2025-01-01T03:59:59.999999+00:00', 4)", '2024-12-31'),
    ],
    solution: `from datetime import datetime, timedelta, timezone

def settlement_day(stamp, cutoff):
    try:
        instant = datetime.fromisoformat(stamp)
    except ValueError:
        return None
    if instant.tzinfo is None:
        return None
    utc = instant.astimezone(timezone.utc)
    return (utc - timedelta(hours=cutoff)).date().isoformat()`,
    bug: { id: 'relabel-time', label: 'Relabeled local time as UTC', from: 'instant.astimezone(timezone.utc)', to: 'instant.replace(tzinfo=timezone.utc)', explain: 'Replacing a label leaves clock fields unchanged. Convert the instant before deciding which side of the cutoff it falls on.' },
    hints: ['A local date substring cannot decide the settlement date.', 'Reject naive datetimes before converting to UTC.', 'Subtract the cutoff duration so the business day starts at midnight, then take the date.'],
    explanation: 'Parse and require an offset, convert to UTC and shift the clock back by the cutoff. Taking the date now handles midnight, leap days and year changes automatically. One bounded stamp needs constant time and space.',
    complexity: { time: 'O(1)', space: 'O(1)' },
    edgeCases: ['Exactly at cutoff', 'Offset across a year boundary', 'Missing timezone'],
    followUps: ['What if cutoff is in a daylight-saving zone?', 'How would you handle a holiday calendar?', 'How would you test that two encodings of one instant agree?'],
    rubric: ['Converts rather than relabels', 'Inclusive cutoff', 'Rejects naive timestamps'],
  },
  {
    id: 'py-f18', title: 'Write a fixed-schema CSV stream', domain: 'exports',
    level: 'foundation', difficulty: 'Medium', minutes: 15, unit: 'py-08', concepts: ['py-strings', 'py-generators'],
    context: 'An importer expects a header and a fixed column order, even on days with no rows. Extra fields must not leak into the export.',
    prompt: 'Write a CSV header and then one row per dictionary to a text stream. Use columns in the supplied order, ignore extra keys, write missing keys as empty fields and explicit None as NULL. Use comma separators, minimal double quoting and LF line endings. Return the number of data rows written.',
    constraints: ['columns is a nonempty list. Values are strings without CR, numbers, bools or None. Consume rows once; leave the stream open.'],
    signature: 'def write_export(stream, columns, rows):',
    setup: `from io import StringIO

def render(columns, rows):
    dest = StringIO(newline='')
    n = write_export(dest, columns, iter(rows))
    return n, dest.getvalue()`,
    primer: 'csv.writer writes lists and handles quoting. dict.get(key, fallback) returns the fallback only if the key is missing, not when a present value is None.',
    tests: [
      example('Order and quoting', `render(['b','a'], [{'a':'x,y','b':0,'extra':3},{'a':None}])`, [2, 'b,a\n0,"x,y"\n,NULL\n']),
      example('Header only', "render(['id','note'], [])", [0, 'id,note\n']),
      hidden('Multiline and quotes', String.raw`render(['id','text'], [{'text':'a\n"b"','id':1}])`, [1, 'id,text\n1,"a\n""b"""\n']),
      hidden('Falsey and absent', "render(['x','y','z'], [{'x':False,'y':None},{'x':0,'y':''}])", [2, 'x,y,z\nFalse,NULL,\n0,,\n']),
      hidden('Single empty field', "render(['q'], [{}])", [1, 'q\n""\n']),
    ],
    solution: String.raw`import csv

def write_export(stream, columns, rows):
    writer = csv.writer(stream, lineterminator='\n')
    writer.writerow(columns)
    count = 0
    for row in rows:
        values = (row.get(key, '') for key in columns)
        writer.writerow('NULL' if v is None else v for v in values)
        count += 1
    return count`,
    bug: { id: 'null-default', label: 'Exported absent fields as explicit nulls', from: "row.get(key, '')", to: 'row.get(key)', explain: 'Using get without a fallback produces None for missing keys, so both cases become the same NULL marker.' },
    hints: ['Emit the header before the row loop.', 'Project by columns, not row.values().', 'Use an empty default for missing fields and replace only explicit None before writerow.'],
    explanation: 'Configure the writer once and emit the contract header. Project each row into that order, distinguishing absent from null, then count successful writes. For n projected characters and fields the work is linear; auxiliary space scales with the largest encoded row k.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['No rows', 'Quotes inside a note', 'False and zero'],
    followUps: ['How could you distinguish literal "NULL" from null?', 'What if schema names contain commas?', 'How would you publish only after the last write succeeds?'],
    rubric: ['Stable projection and escaping', 'Separates missing from null', 'Single pass without closing the destination'],
  },
  {
    id: 'py-i11', title: 'Reassemble UTF-8 lines across byte chunks', domain: 'stream decoding',
    level: 'intermediate', difficulty: 'Medium', minutes: 22, unit: 'py-08', concepts: ['py-generators', 'py-strings'],
    context: 'An object-store reader delivers arbitrary byte chunks. Chunk boundaries can split both Unicode characters and Windows line endings.',
    prompt: 'Yield decoded lines from an iterable of bytes. Split only at LF; remove one CR immediately before that LF. Preserve blank lines and lone CRs. Emit any nonempty unterminated tail, but no extra line after a final LF. Yield as soon as a line is complete.',
    constraints: ['The combined bytes are valid UTF-8. No joining the whole file. Keep at most the current line and chunk, of combined size k.'],
    signature: 'def utf8_lines(chunks):',
    setup: String.raw`def first_line():
    chunks = iter([b'a\r', b'\n', b'next'])
    first = next(utf8_lines(chunks))
    return first, next(chunks).decode()`,
    primer: 'UTF-8 continuation bytes cannot be the ASCII LF byte. You can accumulate bytes until LF and decode a full line, or use an incremental decoder.',
    tests: [
      example('Split character and CRLF', String.raw`list(utf8_lines([b'caf\xc3', b'\xa9\r', b'\nfin']))`, ['café', 'fin']),
      example('Empty lines', String.raw`list(utf8_lines([b'\n\n', b'']))`, ['', '']),
      hidden('No prefetch', 'first_line()', ['a', 'next']),
      hidden('Preserve lone CRs', String.raw`list(utf8_lines([b'a\rb\r\r\nb\r']))`, ['a\rb\r', 'b\r']),
      hidden('Byte at a time', String.raw`list(utf8_lines(bytes([b]) for b in '猫\n✓'.encode()))`, ['猫', '✓']),
      hidden('No content', 'list(utf8_lines(iter([])))', []),
    ],
    solution: String.raw`def utf8_lines(chunks):
    line = bytearray()
    for chunk in chunks:
        for byte in chunk:
            if byte == 10:
                if line.endswith(b'\r'):
                    line.pop()
                yield line.decode('utf-8')
                line.clear()
            else:
                line.append(byte)
    if line:
        yield line.decode('utf-8')`,
    alternatives: [{ title: 'Incremental text decoder', code: String.raw`import codecs

def utf8_lines(chunks):
    chars = []
    for text in codecs.iterdecode(chunks, 'utf-8'):
        for ch in text:
            if ch == '\n':
                yield ''.join(chars).removesuffix('\r')
                chars.clear()
            else:
                chars.append(ch)
    if chars:
        yield ''.join(chars)`, note: 'The codec carries partial characters; the application still owns the line boundary.' }],
    bug: { id: 'drop-tail', label: 'Required every line to end with LF', from: "    if line:\n        yield line.decode('utf-8')", to: '', explain: 'An EOF after data is a valid end to the last line. A final nonempty buffer must be emitted once.' },
    hints: ['Do not decode arbitrary partial byte strings.', 'Buffer bytes up to LF; remove at most one trailing CR there.', 'Decode on a delimiter and flush an unfinished nonempty line at EOF.'],
    explanation: 'Scan bytes once and decode only at safe boundaries. Remove CR only when followed by LF, and at EOF emit remaining bytes unchanged. Each byte is buffered and decoded once, so time is linear and memory follows k, not the file.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Split multibyte character', 'Split CRLF', 'Unterminated last line'],
    followUps: ['How would you reject an overlong line?', 'What if malformed UTF-8 must be quarantined by byte offset?', 'Why would UTF-16 need a different approach?'],
    rubric: ['Handles arbitrary chunk boundaries', 'No read ahead beyond a completed line', 'Preserves meaningful CRs and blank lines'],
  },
  {
    id: 'py-i12', title: 'Read length-prefixed binary frames', domain: 'binary ingestion',
    level: 'intermediate', difficulty: 'Hard', minutes: 24, unit: 'py-08', concepts: ['py-generators', 'py-validation'],
    context: 'A connector sends binary packets. Its blocking read(n) can return fewer than n bytes even when more data follows.',
    prompt: 'Yield each payload as bytes. A frame is a two-byte unsigned big-endian length followed by that many bytes. A zero-length payload is valid. Stop at EOF between frames; raise EOFError for a partial header or payload.',
    constraints: ['read(n) returns 1 to n bytes or b"" at EOF. No seek, unbounded reads or reading into the next frame.'],
    signature: 'def frames(stream):',
    setup: `from io import BytesIO

class ShortReads(BytesIO):
    def read(self, size):
        return super().read(min(1, size))

def unpack(data):
    return [payload.hex() for payload in frames(ShortReads(data))]

${errorName}`,
    primer: 'A read request is a maximum, not a promise. int.from_bytes(header, "big") decodes a length. bytearray.extend accumulates short reads without repeatedly copying the prefix.',
    tests: [
      example('Two payloads', String.raw`unpack(b'\x00\x02AB\x00\x01Z')`, ['4142', '5a']),
      example('Short payload', String.raw`error_name(lambda: unpack(b'\x00\x03ab'))`, 'EOFError'),
      hidden('Empty frame is data', String.raw`unpack(b'\0\0\0\1x')`, ['', '78']),
      hidden('Half header after a frame', String.raw`error_name(lambda: unpack(b'\0\1x\0'))`, 'EOFError'),
      hidden('Leave next header unread', String.raw`(lambda s: (next(frames(s)).hex(), s.tell()))(BytesIO(b'\0\2ab\0\1x'))`, ['6162', 4]),
      hidden('High length byte', String.raw`[len(v) for v in frames(ShortReads(b'\1\0' + b'x'*256))]`, [256]),
      hidden('Clean EOF', "unpack(b'')", []),
    ],
    solution: `def frames(stream):
    def exact(size, allow_eof=False):
        data = bytearray()
        while len(data) < size:
            chunk = stream.read(size - len(data))
            if not chunk:
                if allow_eof and not data:
                    return None
                raise EOFError('truncated frame')
            data.extend(chunk)
        return bytes(data)

    while True:
        header = exact(2, allow_eof=True)
        if header is None:
            return
        yield exact(int.from_bytes(header, 'big'))`,
    bug: { id: 'half-header', label: 'Treated a partial header as clean EOF', from: 'if allow_eof and not data:', to: 'if allow_eof:', explain: 'EOF is legal only before any header byte arrives. One byte of a two-byte length is evidence of truncation.' },
    hints: ['Use the same exact-read routine for headers and payloads.', 'Loop on the number of bytes still needed, not the requested size.', 'Use None for clean EOF before a header so b"" remains a valid payload.'],
    explanation: 'Accumulate just the missing bytes, permitting an initial EOF only for a fresh header. Decode its length and read exactly one payload before yielding. Each byte is consumed once; the largest frame k bounds buffer space.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['Empty payload', 'Partial header', 'One-byte reads'],
    followUps: ['How would nonblocking reads change the contract?', 'How would you impose a smaller payload limit?', 'Where would you report the byte offset of corruption?'],
    rubric: ['Retries short reads', 'Detects both truncations', 'Respects frame boundaries'],
  },
  {
    id: 'py-i13', title: 'Debug a destructive file preview', domain: 'file handling',
    level: 'intermediate', difficulty: 'Medium', minutes: 14, unit: 'py-07', concepts: ['py-validation'],
    context: 'An import wizard previews records before processing. If the parser raises, a retry currently resumes halfway through the preview.',
    prompt: 'Repair preview(stream, count, parse). Starting at the current position, call parse on at most count complete text lines, including their line endings, stopping at EOF. Return parsed results. Always restore the original position, even when a read or parse fails. Propagate the original error.',
    constraints: ['The stream is seekable and remains open. count is nonnegative. Do not read more lines than requested.'],
    signature: 'def preview(stream, count, parse):',
    debug: true,
    setup: String.raw`from io import StringIO

def inspect_preview(text, skip, count, bad=None):
    stream = StringIO(text)
    stream.seek(skip)
    seen = []
    def parse(line):
        seen.append(line)
        if line.strip() == bad:
            raise ValueError('bad row')
        return line.upper()
    try:
        result = preview(stream, count, parse)
    except Exception as exc:
        result = type(exc).__name__
    return result, stream.tell(), seen`,
    primer: 'tell() gives a position to pass back to seek(). A finally block runs after successful work, an early return or an exception.',
    tests: [
      example('Read from a nonzero position', String.raw`inspect_preview('x\na\nb', 2, 1)`, [['A\n'], 2, ['a\n']]),
      example('Bad first row', String.raw`inspect_preview('bad\nz', 0, 2, 'bad')`, ['ValueError', 0, ['bad\n']]),
      hidden('Second row fails after an offset', String.raw`inspect_preview('x\na\nb\nc', 2, 3, 'b')`, ['ValueError', 2, ['a\n', 'b\n']]),
      hidden('Blank line is not EOF', String.raw`inspect_preview('\nz', 0, 5)`, [['\n', 'Z'], 0, ['\n', 'z']]),
      hidden('No preview requested', "inspect_preview('abc', 1, 0)", [[], 1, []]),
    ],
    solution: `def preview(stream, count, parse):
    position = stream.tell()
    rows = []
    try:
        for _ in range(count):
            line = stream.readline()
            if line == '':
                break
            rows.append(parse(line))
        return rows
    finally:
        stream.seek(position)`,
    bug: { id: 'success-only', label: 'Restored position only on success', from: '        return rows\n    finally:\n        stream.seek(position)', to: '    except Exception:\n        raise\n    stream.seek(position)\n    return rows', explain: 'After raise, code below the exception handler is skipped. Put the seek in finally, without a return that suppresses errors.' },
    hints: ['Trace what executes after parse raises.', 'Cleanup must run on both return and failure.', 'Save tell() before the loop and seek in finally; return the preview inside try.'],
    explanation: 'Save the exact starting position and read only the requested prefix. Restore the position in finally so both returns and failures leave the stream untouched. For constant-cost parsing and repositioning, n previewed rows take linear work and result space.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Nonzero start', 'Parser exception', 'Short file'],
    followUps: ['How would you preview a non-seekable source?', 'What if the restore itself raises?', 'How could a context manager encapsulate this policy?'],
    rubric: ['Restores on all paths', 'No swallowed errors', 'Honors count and EOF'],
  },
  {
    id: 'py-i14', title: 'Find duplicate keys before JSON overwrites them', domain: 'schema audit',
    level: 'intermediate', difficulty: 'Medium', minutes: 18, unit: 'py-08', concepts: ['py-hashmap', 'py-validation'],
    context: 'A producer wrote two amounts in one JSON object. By the time the decoded dictionary was validated the first value had vanished.',
    prompt: 'Given valid JSON text, return a dict counting extra occurrences of each decoded key within individual objects, summed across the document. Count the second and every later occurrence in each object. Reusing a key in another object is not itself a duplicate. Inspect even branches later overwritten.',
    constraints: ['Standard JSON, at most 60 levels deep. Compare decoded key strings exactly. Do not use a regex to parse JSON.'],
    signature: 'def duplicate_keys(text):',
    primer: 'json.loads accepts object_pairs_hook, called with each object’s ordered pairs before they are collapsed into a dictionary. The function can update an outer counter.',
    tests: [
      example('Three entries', `duplicate_keys('{"n":1,"n":2,"n":3}')`, { n: 2 }),
      example('Different scopes', `duplicate_keys('[{"n":1},{"n":2}]')`, {}),
      hidden('Overwritten subtrees', `duplicate_keys('{"a":{"x":0,"x":1},"a":{"x":3,"x":4}}')`, { x: 2, a: 1 }),
      hidden('Escaped equivalent names', String.raw`duplicate_keys(r'{"a":1,"\u0061":2,"A":3}')`, { a: 1 }),
      hidden('Scalar root', `duplicate_keys('"name"')`, {}),
    ],
    solution: `import json
from collections import Counter

def duplicate_keys(text):
    duplicates = Counter()

    def inspect_pairs(pairs):
        seen = set()
        for key, _ in pairs:
            if key in seen:
                duplicates[key] += 1
            seen.add(key)

    json.loads(text, object_pairs_hook=inspect_pairs)
    return dict(duplicates)`,
    bug: { id: 'once-per-object', label: 'Only flagged a key once', from: 'duplicates[key] += 1', to: 'duplicates[key] = 1', explain: 'The report needs a count of excess occurrences across all objects, not just a flag indicating some duplicate exists.' },
    hints: ['A regular decoded dict no longer contains duplicate names.', 'Use the ordered pairs hook for each object.', 'Reset a local seen set for each hook call, but accumulate counts outside the hook.'],
    explanation: 'The decoder handles escapes and nested syntax. Each hook receives all pairs for one object, so a fresh set detects local repeats. Increment the shared count on every repeat; the decoded tree itself is unnecessary. Expected work and worst-case storage are linear in input size.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Three copies of a name', 'Sibling objects', 'Equivalent escaped key'],
    followUps: ['How could you report object paths as well?', 'Should a duplicate invalidate a whole file or one record?', 'What is the memory cost for one very wide object?'],
    rubric: ['Examines pairs before overwrite', 'Resets scope per object', 'Counts every excess occurrence'],
  },
  {
    id: 'py-i15', title: 'Capture bounded incident context', domain: 'operations',
    level: 'intermediate', difficulty: 'Medium', minutes: 16, unit: 'py-04', concepts: ['py-stack', 'py-generators'],
    context: 'An on-call tool receives an iterator over a long trace. It should show the first fault with nearby context and leave later lines for the next diagnostic step.',
    prompt: 'Return (1-based line number, text) pairs for the first line starting exactly with "ERROR " plus at most k lines before and k after it, all in order. Keep text unchanged. Return [] if no error occurs. Do not consume any later lines.',
    constraints: ['lines is a single-use iterator of bounded-size strings. k ≥ 0. Retain only the context window.'],
    signature: 'def incident_context(lines, k):',
    setup: `def inspect_tail(k):
    lines = iter(['a', 'b', 'ERROR x', 'c', 'd', 'e'])
    result = incident_context(lines, k)
    return result, next(lines, None)`,
    primer: 'A deque with maxlen automatically evicts its oldest entry. itertools.islice can take a bounded prefix of an iterator without pulling the following element.',
    tests: [
      example('One line on each side', 'inspect_tail(1)', [[[2, 'b'], [3, 'ERROR x'], [4, 'c']], 'd']),
      example('No match', "incident_context(iter(['INFO ERROR x','ERROR']), 1)", []),
      hidden('No surrounding lines', 'inspect_tail(0)', [[[3, 'ERROR x']], 'c']),
      hidden('Another error in context', "incident_context(iter(['ERROR first','ERROR second','ok']), 5)", [[1, 'ERROR first'], [2, 'ERROR second'], [3, 'ok']]),
      hidden('Fault at EOF', String.raw`incident_context(iter(['a\n','b\n','ERROR end']), 2)`, [[1, 'a\n'], [2, 'b\n'], [3, 'ERROR end']]),
    ],
    solution: `from collections import deque
from itertools import islice

def incident_context(lines, k):
    previous = deque(maxlen=k)
    numbered = enumerate(lines, 1)
    for number, text in numbered:
        if text.startswith('ERROR '):
            return [*previous, (number, text), *islice(numbered, k)]
        previous.append((number, text))
    return []`,
    bug: { id: 'context-lookahead', label: 'Read one extra context line', from: 'islice(numbered, k)', to: 'islice(numbered, k + 1)', explain: 'The error row is already included. Pull exactly k more lines or the next consumer loses a line.' },
    hints: ['Keep recent numbered lines rather than the entire prefix.', 'Check for the error before adding to the history.', 'Use islice on the same enumerate iterator for the suffix.'],
    explanation: 'Number rows once and keep the last k in a bounded queue. At the first error, concatenate that history, the matching row and at most k additional items. Worst case scans n lines; memory is bounded by the window (2k + 1).',
    complexity: { time: 'O(n)', space: 'O(k)' },
    edgeCases: ['k is zero', 'First or final line matches', 'Adjacent errors'],
    followUps: ['How would you merge overlapping windows for all errors?', 'Why can a for-loop with a late break overread?', 'What changes if the memory limit is in bytes?'],
    rubric: ['Bounded history', 'Exact match and numbering', 'Leaves later lines untouched'],
  },
  {
    id: 'py-a02', title: 'Validate control totals before publishing blocks', domain: 'settlement files',
    level: 'advanced', difficulty: 'Hard', minutes: 28, unit: 'py-08', concepts: ['py-validation', 'py-generators', 'py-ingestion'],
    context: 'A bank concatenates settlement blocks in one transfer. A truncated block must never produce a summary, but earlier verified blocks may be published immediately.',
    prompt: 'Yield (batch_id, count, total) for each complete block. H|id opens, zero or more D|signed_cents rows add details, and T|count|total closes. Both trailer numbers must match. Raise ValueError on an unexpected record, nested header, mismatched trailer or EOF inside a block. Stop at the first error.',
    constraints: ['Each input line is a well-formed H, D or T record, optionally ending in LF. IDs are nonempty. Use constant state and yield at the trailer before reading further.'],
    signature: 'def verified_blocks(lines):',
    setup: `def verify_log(lines):
    output = []
    try:
        output.extend(verified_blocks(iter(lines)))
    except ValueError:
        return output, 'invalid'
    return output, 'ok'`,
    primer: 'Track whether a block is open. Keep running counts in local variables, not a list of detail records. A yield acts as the publication boundary.',
    tests: [
      example('Credits and reversals', "verify_log(['H|a','D|20','D|-7','T|2|13','H|b','T|0|0'])", [[['a', 2, 13], ['b', 0, 0]], 'ok']),
      example('Wrong amount', "verify_log(['H|a','D|0','T|1|1'])", [[], 'invalid']),
      hidden('Partially transferred file', "verify_log(['H|a','T|0|0','H|b','D|4'])", [[['a', 0, 0]], 'invalid']),
      hidden('Balanced sum but wrong count', "verify_log(['H|x','D|5','D|-5','T|0|0'])", [[], 'invalid']),
      hidden('Invalid transitions', "[verify_log(xs)[1] for xs in [['T|0|0'], ['D|0'], ['H|a','H|b','T|0|0']]]", ['invalid', 'invalid', 'invalid']),
      hidden('No read past trailer', String.raw`(lambda src: (next(verified_blocks(src)), next(src)))(iter(['H|a\n','T|0|0\n','H|next']))`, [['a', 0, 0], 'H|next']),
      hidden('Empty transfer', 'verify_log([])', [[], 'ok']),
    ],
    solution: String.raw`def verified_blocks(lines):
    batch = None
    for line in lines:
        kind, *fields = line.rstrip('\n').split('|')
        if kind == 'H' and batch is None:
            batch = fields[0]
            count = total = 0
        elif kind == 'D' and batch is not None:
            count += 1
            total += int(fields[0])
        elif kind == 'T' and batch is not None:
            if (count, total) != tuple(map(int, fields)):
                raise ValueError('control totals disagree')
            yield batch, count, total
            batch = None
        else:
            raise ValueError('out-of-order record')
    if batch is not None:
        raise ValueError('missing trailer')`,
    bug: { id: 'sum-only', label: 'Verified the amount but not the count', from: '(count, total) != tuple(map(int, fields))', to: 'total != int(fields[1])', explain: 'An omitted debit and matching credit can cancel out. A matching sum alone cannot prove the detail count is correct.' },
    hints: ['Draw the allowed transitions for open and closed blocks.', 'Reset both totals at a valid header. Do not publish detail rows.', 'Check both numbers before yielding; after iteration verify that no block remains open.'],
    explanation: 'A missing batch ID represents the closed state. Only a header can enter a block; detail rows change two counters. A verified trailer permits one yield, while invalid transitions and open EOF fail immediately. With bounded records, n lines take linear work and constant auxiliary state.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    edgeCases: ['Empty block', 'Equal totals but wrong count', 'Truncated final block'],
    followUps: ['What extra staging is needed for all-or-nothing file publication?', 'How would you make replay of verified blocks safe?', 'Which checkpoint would let you resume after a failed trailer?'],
    rubric: ['Enforces block transitions', 'Checks both control totals', 'Emits only verified summaries without read ahead'],
  },
]
