import { example, hidden } from './pyExercise.mjs'

export const pyPlatform = [
  {
    id: 'py-i40', title: 'Replay CDC without resurrecting deletes', domain: 'managed ingestion',
    level: 'intermediate', difficulty: 'Medium', minutes: 18, unit: 'py-12', concepts: ['py-hashmap', 'py-ingestion'],
    context: 'A connector catches up after an outage. A delayed update must not bring a deleted order back into the live view.',
    prompt: 'Implement live_orders(events). Each event is (order_id, version, amount); None is a delete. Return a dictionary of live order IDs to the amount at the greatest version for that ID. Process input once. Zero is a valid amount.',
    constraints: ['Input may be a generator. IDs are strings, versions nonnegative integers. Repeated versions for the same ID have identical payloads.'],
    signature: 'def live_orders(events):',
    primer: 'A delete is a versioned fact. Keep enough information to compare delayed events even when the key is no longer visible to a reader.',
    tests: [
      example('Correction', "live_orders([('A',1,8),('A',2,9),('B',1,4)])", { A: 9, B: 4 }),
      example('Delete', "live_orders([('A',1,8),('A',3,None)])", {}),
      hidden('Delayed update after delete', "live_orders(iter([('A',3,None),('A',2,20),('B',1,0)]))", { B: 0 }),
      hidden('Older delete after recreation', "live_orders([('B',3,5),('B',2,None),('B',3,5),('B',2,None)])", { B: 5 }),
      hidden('Replay and version zero', "live_orders([('X',0,0),('Y',2,9),('Y',1,6)]*2)", { X: 0, Y: 9 }),
      hidden('No changes', 'live_orders(iter([]))', {}),
    ],
    solution: `def live_orders(events):
    latest = {}
    for key, version, amount in events:
        if key not in latest or version > latest[key][0]:
            latest[key] = (version, amount)
    return {key: value for key, (_, value) in latest.items() if value is not None}`,
    bug: { id: 'cdc-arrival-order', label: 'Arrival order replaced source order', from: 'key not in latest or version > latest[key][0]', to: 'True', explain: 'An older delivery can arrive last. Keep the highest version even when its payload is a delete.' },
    hints: ['Compare only versions of the same key.', 'Store a pair even for deletes.', 'Remove None values from the final projection, not the ledger.'],
    explanation: 'Keep the maximum version and its payload per key. The retained tombstone stops older changes; only a newer version can recreate an order. The map uses at most one entry per input event.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    edgeCases: ['Delete before older put', 'Zero amount', 'Recreation'],
    followUps: ['How would you quarantine conflicting versions?', 'When can a tombstone expire?', 'How would you detect a missing source interval?'],
    rubric: ['Single pass', 'Highest version per key', 'Deletes differ from zero'],
  },
  {
    id: 'py-i41', title: 'Rank authorised vector search results', domain: 'RAG retrieval',
    level: 'intermediate', difficulty: 'Medium', minutes: 20, unit: 'py-09', concepts: ['py-sorting', 'py-validation'],
    context: 'A RAG search needs an exact reference ranking to evaluate an approximate vector index. A restricted passage cannot consume a public result slot.',
    prompt: 'Implement retrieve(query, rows, audience, k). Each row is (id, visibility, vector). Rank public rows and rows matching audience by descending cosine similarity to query, then ascending string ID. Ignore zero vectors. Return at most k IDs. A zero query returns an empty list.',
    constraints: ['Vectors have exactly two small integer coordinates. IDs are unique. k is nonnegative. Use the unrounded cosine score. Do not modify the inputs.'],
    signature: 'def retrieve(query, rows, audience, k):',
    primer: 'Cosine similarity is dot(q,v) divided by the product of both vector lengths. Filter visibility before limiting the ranking; candidate length affects the order.',
    tests: [
      example('Normalise length', "retrieve((1,0), [('A','public',(3,4)),('B','public',(2,0))], 'public', 1)", ['B']),
      example('Mixed access', "retrieve((0,1), [('B','staff',(0,1)),('A','public',(1,0))], 'staff', 3)", ['B', 'A']),
      hidden('Restricted top match', "retrieve((1,0), [('x','staff',(1,0)),('y','public',(1,1))], 'public', 1)", ['y']),
      hidden('Ties and zero vectors', "retrieve((1,0), [('z','public',(1,1)),('a','public',(1,-1)),('x','public',(0,0))], 'staff', 4)", ['a', 'z']),
      hidden('Zero query', "retrieve((0,0), [('a','public',(1,1))], 'public', 1)", []),
      hidden('No slots', "retrieve((1,1), [('a','public',(1,1))], 'public', 0)", []),
      hidden('Negative scores', "retrieve((1,0), [('a','public',(-1,0)),('b','public',(-1,1))], 'public', 2)", ['b', 'a']),
    ],
    solution: `def retrieve(query, rows, audience, k):
    from math import hypot
    q = hypot(*query)
    if not q:
        return []
    ranked = []
    for key, visibility, vector in rows:
        if visibility not in ('public', audience):
            continue
        length = hypot(*vector)
        if length:
            dot = sum(a*b for a,b in zip(query, vector))
            ranked.append((-dot / (q * length), key))
    ranked.sort()
    return [key for _, key in ranked[:k]]`,
    bug: { id: 'rag-unfiltered', label: 'Ranked restricted passages', from: "visibility not in ('public', audience)", to: 'False', explain: 'Remove inaccessible candidates before ranking or passing evidence to a generator. Access scope is part of the query.' },
    hints: ['Check permissions before adding a candidate.', 'Use math.hypot for vector lengths and skip zeros.', 'Sort (-score, id) pairs then slice once.'],
    explanation: 'Score each permitted nonzero vector against the same query. Sorting by negative score and then ID implements the two different ordering directions. Sorting dominates for fixed-width vectors.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    edgeCases: ['Restricted nearest neighbour', 'Zero norm', 'Equal scores'],
    followUps: ['How would you measure recall@k?', 'How does a permission change affect cached answers?', 'How would you retain only k candidates?'],
    rubric: ['Filter before selecting', 'Normalised cosine', 'Deterministic ties and empty inputs'],
  },
]
