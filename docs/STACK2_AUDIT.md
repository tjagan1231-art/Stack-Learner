# Stack 2.0: audit and implementation report

Audit date: 2026-12-04. Scope: the whole repository (`src/`, `tests/`, `scripts/`, `docs/`, `public/`, `supabase/`, build and deploy configuration). The pre-change source is preserved outside the repository in the session backup `backup-pre-stack2/`.

Baseline before any change: `npm test` 35 passing Node tests, `npm run lint` clean, `npm run build` succeeded, 14 Playwright tests per project.

---

## 1. What the repository was

A React 19 + Vite PWA with IndexedDB storage and a pure, event-sourced learning engine (`src/os/engine.mjs`). Progress was a list of `{k, d}` evidence events; XP, streaks, readiness and the plan were derived. Content: 78 lessons, 65 DSA days (156 problem slots), 36 SQL days (106 slots), 25 project tasks across two projects, 170 resource links, 10 system-design briefs, recall cards and 10 scripted mocks. An optional Supabase squad synced completions with row-level security and a watch-only mode. Strong security headers (`script-src 'self'`).

### Kept as is (working and valuable)

- Event-sourced progress, credit table and XP rules; backup validation; IndexedDB storage; PWA shell and update flow.
- All lesson, DSA, SQL-day, project and resource content, and the 10 design briefs.
- Recall cards and self-mocks (`src/Review.jsx`), Focus mode, streak freezes, levels, badges, Interview mode.
- Squad: privacy model, alerts and push setup.

---

## 2. Deadline-dependent logic found and removed

| Finding | Where | Effect before | Now |
| --- | --- | --- | --- |
| Date clamp | `App.jsx` (`clampDate`) | After 31 Jan 2027 the app froze on that date | Removed; the app always uses the real date |
| Fixed calendar | `src/engine.mjs` v1 scheduler, `buildPlan` (`LEARN_END`, `REVISION_START`, `baselinePlan`) | 88 fixed days; topics compressed into a backlog to fit the deadline; revision phase forced from 22 Jan | Rolling 14-day planner with no end date (PRODUCT_SPEC §7) |
| Topic dropping | `buildPlan` compression | Optional, then Good-to-know topics moved to a backlog after missed days | Nothing is compressed or dropped |
| Recall cut-off | `Review.jsx` | No new recall cards after 22 Jan | Cards follow phase order with no date gate |
| Mastery side effect | `markMastery` | Recalls dropped after the deadline | Removed |
| Countdown UI | Today status chips, Path "finish" and "ship" dates, dated milestones | Pressure to rush | Removed; milestones are evidence goals without dates |
| 30-minute toggle as the only flexibility | `os.short` | Weekday 120 / weekend 360 or 30 | You choose today's minutes (30-180 or custom); typical minutes in Settings. Old `short` days are still honoured |
| Dated plan export | `scripts/export-plan.mjs`, `docs/DAILY_PLAN.md` | 88 dated days | Replaced by `scripts/export-curriculum.mjs` → `docs/CURRICULUM.md` (no dates, no solutions) |
| Unreachable v1 screens | `src/Stack.jsx`, `Today.jsx`, `Plan.jsx`, `Mind.jsx`, `Projects.jsx` | Dead code tied to the old calendar | Deleted |

Event history, proofs, recall reviews, mocks and settings are untouched. Old backups import: new sections (`lab`, `sim`, `incidents`, `career`, `os.daily`) start empty.

---

## 3. Gap report against the Stack 2.0 brief

Status: **Done** = built and tested; **Partial** = built, with the limits listed; **Gap** = not built yet.

| Brief section | Before | After | Status |
| --- | --- | --- | --- |
| Remove the deadline | 88-day plan, clamp, compression | Mastery-driven rolling planner, today's minutes, no end date | Done |
| Core philosophy (evidence, not reading) | Reading earned 20% of an item | Reading at most 10%; SQL and Python readiness 70% graded | Done |
| SQL mastery engine | Links to LeetCode and DataLemur; no grading | 28 graded problems on PostgreSQL (WASM): schema, sample data, expected output, constraints, edge cases, hidden datasets, known-mistake detection, efficiency notes from `EXPLAIN`, timer, staged hints, debrief with alternatives, dialect notes and follow-ups; solution only after a pass or an explicit, confirmed request | Done (grows over time) |
| Python mastery | Lessons only | 15 graded problems on Python 3 (WASM) with hidden tests, your own `test_*` functions and stated complexity; lessons cover OOP, generators, decorators, concurrency, pytest and ingestion | Partial: concurrency, asyncio, mocking and boto3 are taught but not graded in the browser |
| Real-time interview intelligence | None | Evidence classes, freshness labels, provenance validation, per-company tracks, your own sourced reports, careers-page verification and job-board refresh scripts | Partial: **no sourced company questions ship yet**. Every built-in question is labelled AI-written practice |
| Company-specific tracks | None | 74 companies; tracks built from graded problems and panel questions, labelled as practice; category interview emphasis labelled as an assumption | Partial (evidence depends on sourced reports) |
| Real-World Engineering Lab | None | 5 incident labs (duplicate revenue, Spark skew, Snowflake credits, incremental load missing late rows, broken JSON contract); hypothesis before each clue, root cause before the answer | Partial: Airflow retry loops, half-finished runs, malformed S3 JSON and incomplete downstream deliveries are not yet labs |
| PySpark, Spark, Databricks | Lessons, project tasks | Unchanged lessons and tasks, plus Spark panel questions and the skew incident | Partial: PySpark cannot run in the browser, so it is not auto-graded |
| Cloud, Snowflake, dbt, Airflow, other engineering | Lessons, project tasks | Unchanged lessons, plus the Snowflake cost incident and panel questions | Partial (no graded labs) |
| System design | 10 design briefs, scripted mocks | Design rounds in mock panels (Staff, Principal and Architect personas) with follow-ups, numbers and trade-off push-backs, plus the 10 briefs | Done |
| Interview simulator | 10 scripted self-mocks | 7 personas, full or short formats, 30 questions in 11 round types, one at a time, follow-ups, push-backs, graded coding rounds, 9-dimension rubric (0-4), untested dimensions left empty, detailed report, conservative feed into mock history | Done (spoken answers are self-assessed against key points) |
| Adaptive mastery engine | Tick-based readiness | Seven evidence-based mastery states, spaced re-solves (3/7/21/60 days), regression and staleness rules, weak-skill weighting, stable daily plan | Done |
| Projects | P1 retail lakehouse, P2 orders warehouse | Unchanged: 25 tasks with proof | **Gap:** the brief's financial-transaction framing and Project 3 (Kafka + Structured Streaming) are not built |
| Readiness dashboard | Overall and per-skill readiness | Graded vs self-reported evidence, attempts, independent and timed solves, first-attempt accuracy, repeated mistakes, weak concepts, overdue reviews, readiness by round, mock dimensions; estimates labelled as such | Done |
| Career intelligence | None | Directory, verified careers links, sourced pay entries, market openings with fetch dates, Explore vs Application-ready modes, tracker, outreach drafts; nothing automated | Done (data mostly user-entered) |
| Technical requirements | — | Offline-first, mobile-first, local data, JSON backup compatibility, CSP kept strict apart from `'wasm-unsafe-eval'`, no paid backend, no keys in the frontend | Done |
| Tests and docs | 35 + 14×2 tests | 106 Node + 20×2 browser tests; README, PRODUCT_SPEC, CURRICULUM, this report | Done |

---

## 4. Architecture decisions

1. **Real engines in the browser, not mocks.** PGlite (PostgreSQL 19 in WebAssembly) and Pyodide (Python 3.14) run in Web Workers. Grading logic is engine-agnostic and tested in Node against the same engines, so a passing test means a passing browser run. Workers are terminated after 15 seconds of running and recreated, so an infinite loop cannot freeze the app.
2. **Expected results come from reference solutions.** Visible expected output is stored (`sqlExpected.json`) and checked by tests. Hidden expectations are computed at grading time from the reference, so they cannot drift from the problem.
3. **Content invariants are tests.** Every reference passes, alternatives agree with it, every listed mistake fails at least one dataset and is recognised, and starter code never passes.
4. **Mastery is derived from attempts.** Attempts are immutable records. Mastery, readiness and the review schedule are pure functions of them and of the date, so they can be recomputed and audited.
5. **Today's plan is computed from the start of the day.** Evidence recorded today never reorders today's blocks; extra work appears as Unplanned.
6. **Provenance is enforced in code.** `validateIntel` rejects company-attributed questions without a source URL and dates, single-source "patterns", and practice questions attributed to a company.
7. **Fresh data is user-triggered.** Careers-page checks and job-board reads are Node scripts you run. They respect robots.txt and write static JSON with dates. The app never scrapes, logs in anywhere or holds private keys.

---

## 5. Verification

| Check | Result |
| --- | --- |
| `npm test` | 106 passing |
| `npm run lint` | Clean |
| `npm run build` | Succeeds. The engines are emitted as separate assets, cached on first use, not precached |
| `npm run test:browser` | 40 passing (20 tests × desktop and mobile, Edge): grading under the production CSP, infinite-loop recovery, time picker, stable plan while ticking, offline reload, backup round-trip, 320 px layout, 44 px targets |
| `npm run verify:careers` | 68 of 74 careers pages loaded (2026-12-04); the rest are shown as unverified |
| `npm run refresh:jobs` | 8 of 8 confirmed boards read; 1 relevant opening (2026-12-04) |

---

## 6. Risks and honest limits

- **Self-assessment remains for spoken answers.** Panels and incident labs rely on you ticking only the key points you really covered. The app keeps such scores labelled and separate from graded evidence.
- **No real company questions yet.** Until sourced reports are added (by you, or by a research pass that passes `validateIntel`), company tracks are practice, labelled as such.
- **Thin market data.** Most large employers run their own careers systems, so public-board coverage is small. Stack links to their careers pages instead of guessing openings or pay.
- **Engine download.** First use of Practice downloads about 29 MB (both engines), then works offline.
- **PySpark, cloud services, dbt and Airflow are not auto-graded.** Their evidence is your ticks plus project proof. The projects are where that skill is demonstrated.

---

## 7. Recommended next steps (in priority order)

1. **Project 3: real-time payments pipeline** (Kafka, Structured Streaming, checkpointing, watermarks, late data, exactly-once limits, failure recovery), with the same task, proof and commit structure as P1 and P2. Reframe P1 around financial transactions.
2. **Five more incident labs** from the brief: Airflow retry loop, pipeline failing halfway, malformed JSON in S3, incomplete delivery to a downstream team, the same batch processed twice.
3. **Sourced interview intelligence:** add reported questions with URLs and dates for the target companies, prioritising the last 6-12 months.
4. **More advanced graded SQL:** indexing and plan-reading exercises, more financial reconciliation and CDC problems, and timed sets that mirror a 45-minute round.
5. **More graded Python:** class design, a small test-writing exercise and a generator-based pipeline end to end.
