const milestone = (id, title, minutes, steps, evidence, test, failure) => ({
  id,
  title,
  minutes,
  steps,
  evidence,
  test,
  failure,
})

export const projects = [
  {
    id: 'lakehouse',
    title: 'Retail lakehouse',
    subtitle: 'Spark / Delta / AWS / Databricks',
    color: 'mint',
    start: '2026-12-06',
    brief:
      'A retailer needs daily net revenue, current customer attributes and historically correct product prices. The lab target is a daily batch completed in 10 minutes on your measured fixture, zero duplicate business effects on replay, and every rejected record traceable. These are acceptance targets, not achieved metrics.',
    scope:
      'Start with 1,000 orders, 200 customers and 50 products over 30 days. Add a deterministic larger fixture only after correctness passes. No confidential TCS or customer data. This is an enterprise-style portfolio lab, not an enterprise production deployment.',
    source:
      'Generate seeded synthetic JSONL: customers(customer_id, name, segment, source_seq); products(product_id, price_decimal, valid_from, source_seq); orders(order_id, customer_id, product_id, quantity, order_time, source_seq, op). Include inserts, updates, deletes, replayed messages, tied timestamps, a schema addition and malformed amounts. Store the seed and expected totals.',
    architecture: [
      [
        'SOURCE',
        'Orders + customers + prices',
        'Synthetic CDC files; source sequence and operation',
      ],
      ['LAND', 'Immutable S3 / local raw', 'Batch manifest, checksums, source metadata'],
      ['BRONZE', 'Delta raw records', 'Payload + ingestion metadata; quarantine link'],
      ['SILVER', 'Typed, ordered, deduplicated', 'Customer SCD1 + effective-dated price SCD2'],
      [
        'GOLD',
        'Daily revenue and order facts',
        'As-of price joins; declared grain and reconciled totals',
      ],
    ],
    control:
      'Lakeflow Jobs or a local command orchestrates ingestion -> silver -> tests -> gold -> publish. Unity Catalog governs real workspace objects; a local permissions matrix is a design artifact, not a working substitute. CI validates package tests and deployment config. Logs, run IDs and quality results go to the run report.',
    rationale: [
      'Spark for explicit distributed transformation and performance evidence.',
      'Delta for atomic table versions, MERGE and repeatable history experiments.',
      'S3 for immutable cloud landing; local paths preserve the same record contract.',
      'Databricks adds managed compute, Auto Loader, Jobs and governance when an account is available.',
      'Do not deploy Kafka merely to make the diagram larger; replayable CDC-style files cover the first acceptance boundary.',
    ],
    local:
      'Use a compatible pinned Java, PySpark and delta-spark combination in a virtual environment. Run local[2] with explicit memory limits. Local Delta demonstrates transaction and transformation behavior, not Photon, Unity Catalog, Auto Loader or serverless. Keep each unavailable cloud capability in a clearly labeled design-only checklist.',
    cloud:
      'In an authorized Databricks workspace, use a service principal, an S3 external location, Unity Catalog schemas and job compute with termination. Replace file listing with Auto Loader and deploy a bundle. Verify feature/account availability and set spending alerts before any run. Do not promise an always-free Databricks environment.',
    tree: 'retail-lakehouse/\n  README.md\n  pyproject.toml\n  databricks.yml\n  src/retail/\n    fixtures.py\n    bronze.py\n    silver.py\n    scd.py\n    gold.py\n    run.py\n  contracts/\n    orders.schema.json\n  tests/\n    test_replay.py\n    test_scd.py\n    test_quality.py\n  data/sample/\n  sql/\n    reconciliation.sql\n  docs/\n    architecture.md\n    decisions.md\n    runbook.md\n    benchmark.md\n  .github/workflows/ci.yml',
    code: 'Python expectations: deterministic fixture generator; schema validation; pure DataFrame transforms; current-state merge guarded by source sequence; separately tested SCD2 interval construction; CLI returning nonzero on failed quality gates. SQL expectations: as-of joins, nonoverlap tests, per-day reconciliation and order-grain uniqueness. No credentials in notebooks.',
    sql: 'SELECT order_id, COUNT(*) AS matches\nFROM gold_order_facts\nGROUP BY order_id\nHAVING COUNT(*) <> 1;\n\nSELECT business_date, SUM(net_amount) AS net_amount\nFROM gold_order_facts\nGROUP BY business_date;',
    milestones: [
      milestone(
        'lh-contract',
        'Define grain and generate the fixture',
        100,
        [
          'Write the business questions and acceptance targets.',
          'Define source keys, sequence, delete and timestamp semantics.',
          'Generate seeded files plus expected counts and monetary totals.',
        ],
        'Fixture seed, schema and expected-results file committed.',
        'Regenerate twice and compare checksums; assert decimal amounts exactly.',
        'Two changes share a timestamp but have different source sequences.',
      ),
      milestone(
        'lh-bronze',
        'Land immutable batches and bronze',
        100,
        [
          'Create stable batch IDs and an input manifest.',
          'Preserve payload, filename, source sequence and ingestion time.',
          'Write bronze and a separate quarantine output.',
        ],
        'Two-batch bronze run report with rejected rows linked to source.',
        'Malformed JSON, extra column and replay cases are reproducible.',
        'Crash after data write but before manifest publication.',
      ),
      milestone(
        'lh-silver',
        'Implement typed silver and customer SCD1',
        100,
        [
          'Validate key and amount types.',
          'Deduplicate current-state changes by sequence.',
          'Handle deletes and ignore stale updates explicitly.',
        ],
        'Replay test with before/after target rows and invariant totals.',
        'Run batch 1, batch 2, batch 2 again, then a stale update.',
        'An old update arrives after a delete; define whether resurrection is allowed.',
      ),
      milestone(
        'lh-history',
        'Build product-price SCD2',
        100,
        [
          'Preserve ordered price changes rather than keeping only the final event.',
          'Construct half-open validity intervals and deterministic version keys.',
          'Implement and document one backdated-correction case.',
        ],
        'No-overlap and one-current-row assertions plus expected history.',
        'Boundary timestamps, unchanged prices and out-of-order changes pass.',
        'Two historical intervals overlap and a fact joins twice.',
      ),
      milestone(
        'lh-gold',
        'Publish gold and reconcile',
        100,
        [
          'Join orders to prices as of event time.',
          'Build a daily net-revenue table and an order-grain fact.',
          'Block publish on critical count, key or amount violations.',
        ],
        'Reconciliation report matching raw contract to gold output.',
        'Full recompute and incremental result agree on all fixture dates.',
        'Missing dimension would silently drop orders in an inner join.',
      ),
      milestone(
        'lh-performance',
        'Measure and optimize one bottleneck',
        100,
        [
          'Capture explain output and task metrics.',
          'Introduce a skewed fixture and compare join choices.',
          'Inspect small files; test supported compaction/layout operations safely.',
        ],
        'Benchmark with input size, environment, repeated runtimes and equal results.',
        'Compare correctness before and after each optimization.',
        'A broadcast fits compressed storage but exceeds executor memory.',
      ),
      milestone(
        'lh-recovery',
        'Prove a failure-and-replay runbook',
        100,
        [
          'Inject failure between a durable write and cursor update.',
          'Restart with the same batch identity.',
          'Record incident impact, mitigation, replay and correctness checks.',
        ],
        'Failure log and clean replay transcript; retained data policy.',
        'Repeated restart never changes accepted business totals.',
        'Checkpoint loss or unsafe file cleanup makes old input unavailable.',
      ),
      milestone(
        'lh-release',
        'Package, govern and demonstrate',
        100,
        [
          'Run unit/integration tests in CI on a compatible local fixture.',
          'Document local versus Databricks execution evidence and privileges.',
          'Publish architecture, decisions, setup/teardown and a 15-minute walkthrough.',
        ],
        'Clean-checkout run, CI result, governance matrix and limitations.',
        'A new environment runs documented commands without hidden credentials.',
        'Deployment identity lacks a catalog or storage permission.',
      ),
    ],
    questions: [
      'Why not deduplicate all price changes to the latest row?',
      'What makes the publish step idempotent?',
      'Which Spark metric changed after your optimization?',
      'Which cloud capabilities did you actually execute?',
      'How would you support a 15-minute freshness requirement?',
    ],
    resume: [
      {
        milestone: 'lh-gold',
        template:
          'I built a portfolio retail lakehouse using [actual tools], processing [measured fixture size] into [named marts] with [specific reconciliation tests].',
      },
      {
        milestone: 'lh-performance',
        template:
          'I reduced [measured bottleneck] from [baseline] to [result] on [hardware/runtime/input], while preserving [correctness checks].',
      },
      {
        milestone: 'lh-recovery',
        template:
          'I implemented and tested replay-safe CDC-style processing, recovering from [injected failure] with [measured recovery result] in a portfolio lab.',
      },
    ],
    docs: [
      'Business requirements and non-goals',
      'Architecture and data ownership',
      'Source schema, seed and expected results',
      'Exact environment and commands',
      'Quality, replay and SCD tests',
      'Before/after benchmark with limits',
      'Recovery and retention runbook',
      'Local/cloud feature matrix',
      'Security and cloud teardown instructions',
      'No projected metrics presented as achievements',
    ],
  },
  {
    id: 'warehouse',
    title: 'Customer & orders warehouse',
    subtitle: 'Snowflake / dbt / Airflow / AWS',
    color: 'blue',
    start: '2026-12-20',
    brief:
      'An analytics team needs daily customer-segment revenue and order status with visible freshness and historical segment attribution. Target one daily interval with no duplicate fact keys, exact fixture reconciliation and a tested late-order correction. Cloud latency/cost goals remain assumptions until measured.',
    scope:
      'Reuse the synthetic retail domain so you spend time comparing engines and correctness rather than inventing another business. Keep source ingestion, current facts and observed customer history distinct.',
    source:
      'Use a local paginated API fixture for orders and Postgres or exported database-style changes for customers. Include page overlap, HTTP 429/timeout simulations, duplicate keys, deletes, late updates and a customer segment changing between snapshot runs. Preserve immutable raw files with cursor and batch metadata.',
    architecture: [
      ['SOURCE', 'Orders API + customer database', 'Paginated cursor + CDC/snapshot boundary'],
      ['LAND', 'S3 / local raw files', 'Validated manifest, schema and ingestion batch'],
      ['LOAD', 'Snowflake stage -> raw', 'COPY INTO; documented Snowpipe alternative'],
      ['MODEL', 'dbt staging -> intermediate', 'Incremental merge + customer snapshots'],
      ['SERVE', 'Facts, dimensions and marts', 'Historical segment joins + revenue reconciliation'],
    ],
    control:
      'Airflow orchestrates interval extraction, load, dbt build, quality and publish. Choose one owner for a transformation: a Snowflake stream/task lab demonstrates warehouse-native changes, while Airflow owns cross-system orchestration. Avoid two schedulers racing to mutate the same target. CI stores artifacts and isolates test schemas.',
    rationale: [
      'Snowflake separates warehouse compute from storage and supplies inspectable query/credit evidence.',
      'dbt organizes SQL dependencies, materializations, contracts and test artifacts.',
      'Airflow makes intervals, retries and historical backfills explicit across systems.',
      'S3 preserves replayable raw input; local fixture files avoid mandatory cloud spend.',
      'A local dbt adapter tests transformation concepts but cannot validate Snowflake grants, Snowpipe, streams or query performance.',
    ],
    local:
      'Use dbt Core with a compatible local DuckDB adapter and fixture data, plus pure Python ingestion tests. dbt parse checks parsing only; dbt build/test against the local adapter executes local models, not Snowflake SQL. Keep Snowflake-specific SQL in documented cloud integration tests and record them as pending until run. Compose can run Airflow/Postgres if hardware allows; a CLI interval runner is the lighter option.',
    cloud:
      'Use a Snowflake trial or authorized account, named internal/external stage, least-privilege role, small auto-suspending warehouse and resource monitor plus serverless budget. Use COPY first. Snowpipe requires the correct cloud event/integration setup; document it if unavailable. Execute stream/task failure tests in a disposable schema. Stop/drop lab resources afterward.',
    tree: 'retail-warehouse/\n  README.md\n  ingestion/\n    api_client.py\n    extract.py\n    manifest.py\n  dags/\n    orders_daily.py\n  warehouse/\n    roles.sql\n    stages.sql\n    copy.sql\n    streams_tasks.sql\n  dbt_project/\n    dbt_project.yml\n    models/staging/\n    models/intermediate/\n    models/marts/\n    snapshots/\n    macros/\n    seeds/\n    tests/\n  tests/fixtures/\n  docs/\n    architecture.md\n    runbook.md\n    cost.md\n    migration.md\n  .github/workflows/ci.yml',
    code: 'Python expectations: bounded API pagination, timeout/rate-limit handling, no secret logging, deterministic batch naming and durable progress. SQL expectations: stage/COPY setup, raw deduplication, stream transaction example, dbt incremental and snapshot models, source freshness, unit fixtures and reconciliation. Airflow code uses data intervals, remote references and bounded pools; it never sends whole datasets via XCom.',
    sql: "{{ config(materialized='incremental', unique_key='order_id', incremental_strategy='merge') }}\n\nSELECT order_id, customer_id, source_seq, updated_at, net_amount\nFROM {{ ref('stg_orders_latest') }}\n{% if is_incremental() %}\nWHERE updated_at >= (\n  SELECT COALESCE(DATEADD(day, -3, MAX(updated_at)), '1900-01-01'::timestamp)\n  FROM {{ this }}\n)\n{% endif %}\n\n-- Snowflake illustration: a bounded lookback requires a separate\n-- old-key repair path and sequence-safe source staging.",
    milestones: [
      milestone(
        'wh-source',
        'Define sources and resilient ingestion',
        100,
        [
          'Implement a deterministic paginated fixture and customer changes.',
          'Handle overlap, timeouts and rate-limit responses with bounded retries.',
          'Persist cursor only after durable raw publication.',
        ],
        'API fixture, raw manifest and ingestion tests.',
        'Duplicate page, interrupted page and empty response are covered.',
        'A cursor advances before a failed output upload.',
      ),
      milestone(
        'wh-load',
        'Load raw and document ingestion alternatives',
        100,
        [
          'Create fixture raw tables locally or stages/file formats in Snowflake.',
          'Run COPY and retain load errors/history when the account exists.',
          'Document Snowpipe and Snowpipe Streaming differences and required permissions.',
        ],
        'Local load tests; cloud execution evidence separately labeled.',
        'Reload the same batch and reconcile raw/accepted counts.',
        'FORCE reload or renamed files bypasses expected load deduplication.',
      ),
      milestone(
        'wh-model',
        'Build dbt staging and incremental facts',
        100,
        [
          'Declare sources, tests and clear grain.',
          'Build staging and intermediate current-state deduplication.',
          'Add an incremental fact with late-update and repair semantics.',
        ],
        'Compiled SQL, local/cloud adapter versions and expected fact rows.',
        'First run, repeat run, old correction and full-refresh parity.',
        'Target pruning hides an older existing key and inserts a duplicate.',
      ),
      milestone(
        'wh-history',
        'Snapshot customers and test historical joins',
        100,
        [
          'Choose timestamp or check snapshot strategy.',
          'Run three observed customer states and one unchanged state.',
          'Join facts using documented observed/effective-time semantics.',
        ],
        'Snapshot history and no-overlap/current-row checks.',
        'One historical fact resolves to exactly one intended segment.',
        'Changes between snapshot runs were never observed and cannot be invented.',
      ),
      milestone(
        'wh-quality',
        'Add quality and reconciliation gates',
        100,
        [
          'Add generic and singular tests plus unit fixtures.',
          'Measure source freshness separately from model success.',
          'Reconcile counts, grain and monetary totals by interval.',
        ],
        'At least five seeded defects trigger the intended tests.',
        'Fresh but incomplete source and stale but valid source both alert.',
        'A data test passes on an empty relation without a volume assertion.',
      ),
      milestone(
        'wh-orchestrate',
        'Orchestrate and compare streams/tasks',
        100,
        [
          'Use Airflow interval parameters, retries, pools and connections.',
          'Pass batch references rather than payloads.',
          'In Snowflake test transactional stream consumption; locally document the unexecuted warehouse-specific behavior.',
        ],
        'DAG sketch or executed run, backfill test and ownership diagram.',
        'Retry cannot mutate a different interval or duplicate a remote submission.',
        'Shared stream offset causes a second consumer to miss changes.',
      ),
      milestone(
        'wh-operations',
        'Measure query, cost and recovery behavior',
        100,
        [
          'Capture Snowflake Query Profile only when actually available.',
          'Document warehouse lifecycle, serverless budget and role matrix.',
          'Inject a failed load or model run; repair the exact affected keys.',
        ],
        'Runbook, query/cost evidence or clearly marked pending cloud checks.',
        'No secrets in artifacts; allowed/denied access and replay are documented.',
        'Resource monitor does not cover serverless spend.',
      ),
      milestone(
        'wh-release',
        'Ship CI and a migration walkthrough',
        100,
        [
          'Run Python tests, dbt parse and local dbt build in isolated CI.',
          'Keep Snowflake integration checks separate and credential-gated.',
          'Document Teradata differences, cutover reconciliation and rollback.',
        ],
        'Fresh-clone instructions, CI artifacts and a 15-minute walkthrough.',
        'A reviewer can reproduce the fixture with no cloud subscription.',
        'A local-green build is incorrectly treated as proof of Snowflake compatibility.',
      ),
    ],
    questions: [
      'What does your local adapter test fail to prove?',
      'Why is a snapshot not a complete CDC history?',
      'How is an old order corrected outside the normal lookback?',
      'How do you avoid Airflow and Tasks racing on the same target?',
      'What changes when moving a Teradata primary index design to Snowflake?',
    ],
    resume: [
      {
        milestone: 'wh-model',
        template:
          'I built a portfolio warehouse with [actual adapter/platform] and dbt, validating incremental/full-refresh parity on [measured fixture and cases].',
      },
      {
        milestone: 'wh-quality',
        template:
          'I implemented [number and names] data-quality checks covering [demonstrated defects], with reconciliation evidence in [artifact].',
      },
      {
        milestone: 'wh-orchestrate',
        template:
          'I [implemented/tested or designed, as actually done] interval-based orchestration with [tool], demonstrating [specific replay/backfill result].',
      },
    ],
    docs: [
      'Source pagination and CDC contracts',
      'Diagram with orchestration/data paths distinguished',
      'Fact grain and SCD semantics',
      'Local versus Snowflake validation matrix',
      'dbt artifacts and test results',
      'Warehouse grants and budget boundaries',
      'Query profiles only from real runs',
      'Failure/replay and old-key repair runbooks',
      'Teradata migration assumptions',
      'Setup, cleanup and truthful resume evidence',
    ],
  },
]

export const designs = [
  {
    id: 'design-commerce',
    title: 'E-commerce orders pipeline',
    requirement:
      'Daily net revenue with 15-minute provisional freshness and next-day reconciliation. Late refunds must correct prior days.',
    capacity:
      'Assume 10 million events/day at 1 KB each: about 10 GB/day and 116 events/s average; test 10x bursts. These are design assumptions.',
    flow: [
      'Orders DB + outbox',
      'CDC / immutable raw',
      'Dedup + current state',
      'Order fact + revenue mart',
    ],
    model:
      'Order-line event grain; customer dimension; separate refund fact; source sequence per order.',
    failure: 'A duplicate refund or reordered delete must not change net revenue twice.',
    security: 'Tokenize customer identifiers and restrict raw PII.',
    cost: 'Microbatch can meet the assumed SLO without continuous compute.',
    outline: [
      'Clarify provisional versus final revenue',
      'Estimate arrival peaks and retention',
      'Draw outbox/CDC and raw replay',
      'Explain order/refund grains and history',
      'Test duplicate and late refund',
      'Define reconciliation and cost controls',
    ],
  },
  {
    id: 'design-payments',
    title: 'Real-time payment events',
    requirement:
      'An analytics/fraud event pipeline, not an invented payment authorization engine. Preserve financial audit and separate provisional alerts from authoritative ledger settlement.',
    capacity:
      'Assume 5,000 events/s at 1 KB: about 432 GB/day before compression; peak and latency budgets must be agreed.',
    flow: [
      'Ledger / transactional outbox',
      'Keyed Kafka partitions',
      'Idempotent stream processor',
      'Fraud signals + reconciled warehouse',
    ],
    model:
      'Immutable payment-event ID, account ordering key and ledger transaction reference; corrections are explicit events.',
    failure:
      'Crash after external alert delivery but before offset commit; the alert needs an idempotency key.',
    security:
      'Never store card secrets in the lab; mask/tokenize identifiers and audit privileged access.',
    cost: 'Choose retention and state TTL from audit and lateness needs, not arbitrary defaults.',
    outline: [
      'Separate authorization from analytics',
      'State ordering and loss requirements',
      'Define exactly-once boundary',
      'Design audit and reconciliation',
      'Inject a write/ack failure',
      'Discuss regulated retention and latency cost',
    ],
  },
  {
    id: 'design-customer',
    title: 'Customer 360',
    requirement:
      'Unify CRM, orders and support with traceable identity rules, consent and historical customer attributes.',
    capacity:
      'Assume 5 million customers, 20 million daily interactions and three sources. Estimate match fan-out and correction workload.',
    flow: [
      'CRM + orders + support',
      'Raw source contracts',
      'Identity mapping + SCD2',
      'Governed customer products',
    ],
    model:
      'Source-scoped natural keys, canonical customer surrogate, match evidence and effective-dated attributes.',
    failure:
      'Two people are wrongly merged; reversible identity decisions must allow splitting and rebuilding affected facts.',
    security:
      'Consent, deletion requests and purpose-scoped access must propagate through derived data.',
    cost: 'Incremental affected-identity repair avoids rebuilding every customer daily.',
    outline: [
      'Define identity precision and ownership',
      'Model match evidence and lineage',
      'Separate attributes from events',
      'Explain merges and unmerges',
      'Design consent/deletion propagation',
      'Set quality and freshness SLIs',
    ],
  },
  {
    id: 'design-cdc',
    title: 'MySQL CDC to Snowflake',
    requirement:
      'A current-state replica with bounded lag, deletes and a tested snapshot-to-stream transition.',
    capacity:
      'Assume 200 GB initial snapshot plus 1,000 changes/s; size log retention for snapshot duration plus outage buffer.',
    flow: [
      'MySQL snapshot + binlog',
      'DMS / Debezium',
      'Raw staged changes',
      'Sequence-guarded Snowflake MERGE',
    ],
    model:
      'Primary key, operation, source log sequence, transaction metadata and immutable batch ID.',
    failure:
      'Expired binlog or reordered replay; re-snapshot from a coordinated boundary and reconcile.',
    security:
      'Least-privilege replication account, encrypted transport and scoped stage integration.',
    cost: 'Compare file batching/Snowpipe latency against streaming integration overhead.',
    outline: [
      'Specify snapshot boundary',
      'Capture keys, deletes and ordering',
      'Preserve raw change history',
      'Apply current state transactionally',
      'Plan log-expiry recovery',
      'Validate source/target reconciliation',
    ],
  },
  {
    id: 'design-lakehouse',
    title: 'Enterprise lakehouse',
    requirement:
      'Shared governed raw, validated and serving products for analysts and Spark workloads, with clear ownership.',
    capacity:
      'Assume 2 TB/day raw, 30-day hot retention and 20 concurrent jobs; estimate read amplification and peak batches.',
    flow: [
      'Batch + CDC sources',
      'S3 bronze Delta',
      'Silver contracts + quality',
      'Gold + SQL serving',
    ],
    model: 'Per-domain tables with declared grain, schema/version contracts and catalog ownership.',
    failure:
      'Breaking schema change or concurrent incompatible write; quarantine and repair before gold publication.',
    security: 'Unity Catalog plus cloud policy, external-location ownership and PII boundaries.',
    cost: 'Compaction, pruning, compute lifecycle and hot/cold retention balance.',
    outline: [
      'Clarify consumers and SLOs',
      'Separate layers by responsibility',
      'Choose table/catalog authority',
      'Describe schema and quality gates',
      'Explain retention and replay',
      'Budget compute and maintenance',
    ],
  },
  {
    id: 'design-logs',
    title: 'Large-scale log analytics',
    requirement:
      'Search recent incidents quickly while retaining cheaper historical analytics; tolerate malformed records visibly.',
    capacity:
      'Assume 100,000 events/s at 500 bytes: 4.32 TB/day uncompressed; consider burst sampling only if allowed.',
    flow: [
      'Application collectors',
      'Buffered ingestion',
      'Parse + redact + route',
      'Hot search / cold columnar lake',
    ],
    model: 'Event ID, service, environment, event/ingest times, severity and trace ID.',
    failure:
      'A noisy service overwhelms ingestion; apply quotas/backpressure without blocking critical sources.',
    security: 'Redact credentials/PII before broad access and set retention by policy.',
    cost: 'Separate expensive hot indexing from long-term columnar scans.',
    outline: [
      'Define search versus analytics needs',
      'Estimate indexing amplification',
      'Set ingestion quotas',
      'Design malformed-record handling',
      'Explain loss/sampling policy',
      'Set hot/cold retention',
    ],
  },
  {
    id: 'design-iot',
    title: 'IoT streaming platform',
    requirement:
      'Window device telemetry despite intermittent connectivity, clock skew and out-of-order arrival.',
    capacity:
      'Assume 1 million devices every minute at 200 bytes: about 16,667 events/s and 288 GB/day before overhead.',
    flow: [
      'Devices + gateway',
      'Kinesis / Kafka',
      'Event-time windows + quarantine',
      'Recent metrics + historical lake',
    ],
    model:
      'Device ID, sequence, device timestamp, trusted ingest timestamp, firmware/schema version.',
    failure:
      'A device clock jumps into the future and advances watermark assumptions; quarantine unreasonable times.',
    security: 'Device identity, scoped credentials, rotation and tenant isolation.',
    cost: 'Aggregate at the gateway only if raw audit requirements allow it.',
    outline: [
      'Define lateness and offline duration',
      'Choose ordering and dedup keys',
      'Protect event-time progression',
      'Bound state and replay',
      'Handle firmware schema versions',
      'Compare raw retention with aggregation',
    ],
  },
  {
    id: 'design-teradata',
    title: 'Teradata to Snowflake migration',
    requirement:
      'Preserve business results while migrating workloads in waves with dual-run acceptance and rollback.',
    capacity:
      'Assume 20 TB history and 200 GB/day change. Estimate initial transfer, parallel reconciliation and cutover lag.',
    flow: [
      'Teradata inventory + export',
      'Encrypted staged transfer',
      'Snowflake raw + redesigned SQL',
      'Dual-run marts + cutover',
    ],
    model:
      'Document SET/MULTISET, primary-index distribution, decimal/time semantics and surrogate-key continuity.',
    failure: 'Counts match but duplicate semantics or timezone bucketing changes financial totals.',
    security: 'Classify sensitive data, approve transfer locations and use scoped access.',
    cost: 'Redesign workload/warehouse isolation rather than cloning AMP distribution choices.',
    outline: [
      'Inventory dependencies and SLAs',
      'Define semantic acceptance',
      'Translate and redesign selectively',
      'Dual-run with bounded snapshots',
      'Choose cutover/rollback boundary',
      'Explain your real Teradata experience honestly',
    ],
  },
  {
    id: 'design-etl',
    title: 'Multi-terabyte daily ETL',
    requirement:
      'Process 5 TB inside a four-hour batch window with recovery headroom and measurable correctness.',
    capacity:
      '5 TB / 4 hours is about 347 MB/s input throughput before extra read/shuffle/write passes; peak source availability may dominate.',
    flow: [
      'Partitioned source extracts',
      'Manifested raw landing',
      'Parallel Spark transforms',
      'Validated atomic publish',
    ],
    model:
      'Partition boundaries aligned with incremental repair and business grain; manifest tracks source coverage.',
    failure: 'One skewed partition or partial source extract causes the entire SLA to slip.',
    security: 'Least-privilege job identity and separate raw/serving access.',
    cost: 'Measure shuffle and repeated scans before scaling; use parallelism that the source/sink can sustain.',
    outline: [
      'Calculate throughput and amplification',
      'Choose partition strategy',
      'Isolate skew and small files',
      'Design partial failure recovery',
      'Publish only complete validated output',
      'State benchmark limitations',
    ],
  },
  {
    id: 'design-unified',
    title: 'Databricks and Snowflake together',
    requirement:
      'Support Spark-heavy processing and SQL serving only when separate workloads justify dual platforms.',
    capacity:
      'Assume 1 TB/day curated exchange and 50 BI users; model copy/refresh/egress cost and freshness lag.',
    flow: [
      'Shared governed sources',
      'Authoritative processing platform',
      'Supported sharing / open table / copy',
      'Serving platform + one contract',
    ],
    model:
      'One owner per dataset, authoritative catalog and transformation definitions; no conflicting current-state tables.',
    failure:
      'Both systems independently transform the same dimension and diverge after a late correction.',
    security: 'Align identity, masking, sharing recipients and data-residency controls.',
    cost: 'Compare against a single-platform baseline including duplicated operations and maintenance.',
    outline: [
      'Justify two platforms first',
      'Assign ownership and writers',
      'Choose a supported exchange path',
      'Test schema and snapshot compatibility',
      'Design cross-platform reconciliation',
      'Include egress and duplicate-compute cost',
    ],
  },
]

export const mockRubric = [
  [
    'Correctness',
    '0: no approach; 1: major gaps; 2: works on happy path; 3: edge cases and replay correct; 4: independently tested and clearly justified.',
  ],
  [
    'Reasoning',
    '0: guesses; 1: names tools; 2: partial explanation; 3: evidence and trade-offs; 4: alternatives, bounds and changed requirements handled.',
  ],
  [
    'Communication',
    '0: unclear; 1: unstructured; 2: understandable with prompts; 3: concise structured answer; 4: clarifies assumptions and leads a coherent discussion.',
  ],
  [
    'Production judgment',
    '0: unsafe; 1: ignores failure; 2: generic retries; 3: observability/recovery/security covered; 4: business impact, cost and verified recovery boundaries.',
  ],
]
