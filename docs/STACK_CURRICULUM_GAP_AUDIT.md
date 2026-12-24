# Curriculum gap audit - 24 December 2026

The goal is demonstrated engineering work, not a longer topic list. This is an assessment against the requested role capabilities, not a survey of employers, a claim about a particular company's interviews, or a hiring prediction. [Curriculum](CURRICULUM.md) is generated from the application data. No lab answers were added to the export.

## What is actually available

There are 92 lessons (72 Must, 19 Good, one Optional), 36 external SQL topics, 65 DSA sets, 100 graded PostgreSQL problems, 75 graded Python problems, 43 mastery concepts, 30 project tasks and 30 incident labs. There are also 20 modeling cases, ten design cases, ten further design briefs, 111 recall questions and 30 panel prompts. The current revision adds **one walkthrough**, not a new track, new badge or new scored unit. It is the eleventh walkthrough. The older audit's proposed third project, further investigations and many advanced exercises already exist.

| Capability | Existing evidence and assessment |
| --- | --- |
| Advanced SQL and query optimization | Ranking, ties, CDC, temporal joins, hierarchy, DML, plans and scan-sensitive rewrites. Real PostgreSQL execution and hidden datasets. Plan counts are not measured production speedups. |
| Python and data structures | Collections, heaps, windows, graphs, lazy parsing, iterators, classes, context managers, contracts, retries and bounded reads. Hidden Pyodide cases. Stated complexity is compared with the expected analysis, not inferred from wall-clock time. |
| Spark, PySpark and distributed computing | 14 Spark lessons, join clinic, skew simulation and incidents; partition choices, AQE, physical plans, recovery and CAP. Require the Spark UI and a before/after run for platform evidence. |
| Databricks, Delta and lakehouse architecture | 12 lessons plus P1. Auto Loader, CDC, transaction history, retention, clustering, governance and layered publication. A successful local replay does not establish a hosted deployment. |
| Snowflake, dbt and warehousing | 17 combined lessons, P2, query profiling, migration, incremental models, snapshots, tests and cost. Repaired snapshot and incremental boundary guidance. |
| Airflow, batch orchestration and backfills | Data intervals, dependencies, sensors, asset triggers, retries, failure handling and tests. P2 and incidents require reasoning about partial runs and late inputs. |
| Kafka and streaming pipelines | Offsets, ordering, watermarks, consumer lag, restart semantics, P3 and several investigations. Added a quantitative recovery exercise; distinguish file simulation from real broker behavior. |
| AWS data services | S3, IAM, Glue, Athena, Lambda, monitoring, orchestration, Redshift, Kinesis and Lake Formation. Cloud execution remains optional and can cost money. |
| Data modeling | Eleven modeling/core lessons plus 20 cases: grain, additivity, dimensions, historical changes, bridges and reconciliation. Responses are self-assessed, not algorithmically judged. |
| Quality, testing and observability | Quality gates, reconciliation, negative fixtures, pytest, dbt tests, monitoring and missing or stale deliveries. Learners should distinguish job success from publication correctness. |
| Governance, data security and access control | Classification, masking, retention, schema changes, lineage, IAM, catalog grants and warehouse roles. Use synthetic examples, scoped roles and a written access matrix, not production records. |
| Reliability and disaster recovery | Regional recovery design already covers fencing and consistent releases. The weak point was converting continued arrivals into **measurable** replay and validation time. Addressed below. |
| CI/CD and infrastructure as code | Git review, Docker, deployment gates, artifact promotion, Terraform state and change plans. Evidence is a pipeline test, reviewed plan or rollback rehearsal, not browser-verified infrastructure. |
| Cost optimization and production troubleshooting | Scanned bytes, skew, file layout, profiling, credits and failure scenarios. Require measurements, not an assumption that a larger cluster is better. |
| System design | Ten worked design cases plus ten briefs, Staff/Principal/Architect panels, capacity estimates and recovery constraints. The new walkthrough makes one sizing error directly observable. |
| Behavioral interviews and technical communication | Ownership, STAR, impact, disagreement, pushback, project defense and incident updates. A checklist cannot verify the truth of a personal story or grade spoken communication automatically. |

## Decisions and changes

| Gap and why it matters | Roles / level / format | Demonstration and duplication check |
| --- | --- | --- |
| **Recovery while traffic continues.** Gross throughput overstates how fast a backlog clears. | Streaming, platform, production DE and Staff; intermediate to advanced. Implemented a walkthrough in the existing platform design and incident response lessons, an operations drill and stronger P3-04 proof. | At 100 events/s for 12 minutes, 72,000 events wait. At 250/s service and 100/s continuing input, drain is 150/s: 8 minutes. Add 12 minutes down and four minutes reconciliation: 24 minutes against a 30-minute target. At 100/s service the queue never drains. Explain why zero loss cannot be inferred from timing. Measure offsets and elapsed recovery in a replay. Reuses SQL throughput practice; unlike the regional design case this is a local operational test, not another architecture essay. |
| **Point-in-time and empty-load boundaries.** Adjacent versions double-counted at the handoff. An empty incremental target made `max` null. | Analytics engineers, warehouse and migration DE; intermediate. Corrected dbt-03/04, no duplicate SCD lesson. | Test before, at and after midnight; exactly one version must match. A real PostgreSQL fixture returned both `old` and `new` before the fix and only `new` after. Reconcile the empty-target and exact lookback cases against a full refresh in dbt. The latter still needs an external dbt run. |
| **Semantics before optimization.** An OR rewrite can duplicate overlapping matches, and naive exclusion can lose NULLs. | SQL-heavy DE and analytics engineers; intermediate. Revised SQL-32 exercise, not another graded question. | Four rows including overlap, duplicates and unknown predicates became six with naive `UNION ALL`. Make the branches disjoint, verify multiset equality both ways, then compare plans. Complements the existing scan-count lab. |
| **Calendar windows and skew.** Seven rows are not seven days. Coalescing small shuffle partitions does not split oversized ones. | Spark and lakehouse DE; intermediate to advanced. Corrected SP-06/07. | Two sales a week apart returned a row sum of 40 versus the intended 30. Fill the calendar, aggregate to one daily row and use a deterministic order. Compare median/max partition bytes before recommending more partitions versus a skew treatment. Existing slides and join cases cover different mechanisms. |
| **Recovery claims at the sink.** A console restart or a Glue bookmark does not prove duplicate-free business output. | Batch and streaming DE; foundational to intermediate. Corrected SP-13 and AWS-03. | Demonstrate replay after sink commit, compare durable keys and totals, and identify where source tracking stops. Extend the existing P3 exercise instead of adding a fourth project. |

## Remaining depth, in priority order

These are constrained by external execution and not counted as completed grading features.

1. **Real Spark/Delta and Kafka run evidence** for senior platform engineers (advanced project). Run P1 and P3 locally with compatible engine versions. Require a physical plan, commit/offset log, recovered state and measured latency. This is execution of existing tasks, not more conceptual material.
2. **Adapter-specific delivery evidence** for analytics and warehouse engineers (intermediate project). Run P2 in an isolated dbt target and Airflow environment. Require failing and passing data tests, a backfill diff and a repeatable deployment record. Do not substitute PostgreSQL results for Snowflake behavior.
3. **Peer review of architecture and communication** for Staff candidates (advanced interview case). Have a reviewer challenge assumptions and inspect one real artifact. The existing cases and panel rubrics already supply prompts; adding more prompts cannot substitute for independent feedback.

No company-attributed questions, compensation estimates, vacancies, countdowns, paid integrations or artificial prerequisites were introduced.

## Verification

`npm run export:curriculum` regenerated the document and a second generation matched byte-for-byte. All 92 lesson predictions and transfer prompts, 30 task proof descriptions, 36 external SQL headings and 11 walkthroughs were found. All 632 Markdown link occurrences (571 distinct) parsed as HTTPS URLs. This is a syntax check, not 571 live fetches. The repository's public-resource checker verified 210/216 scoped resources without replacing the stored snapshot. See [execution details and exclusions](STACK_E2E_REPORT.md).
