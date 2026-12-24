# Stack QA changelog - 24 December 2026

Local workspace revision. No commit, deployment, live database migration, credential change, dependency upgrade or paid service was introduced. File references are relative to this directory. See the [defect register](STACK_QA_AUDIT.md) for reproductions and the [execution report](STACK_E2E_REPORT.md) for results.

## Data and compatibility

- [store.mjs](../src/store.mjs), [engine.mjs](../src/engine.mjs), [validation.mjs](../src/validation.mjs), [validate.mjs](../src/os/validate.mjs), [incidents.mjs](../src/data/incidents.mjs): guard candidate snapshots, validate calendar and nested data, use compact JSON, provide original-record recovery and perform revision-checked IndexedDB writes. A stale tab is not silently merged into newer on-device data.
- [Settings.jsx](../src/Settings.jsx), [App.jsx](../src/os/App.jsx): latest-selection-only import, evidence preview, signed-in restore notice, editable minute defaults, explicit storage status and date rollover.
- [sync.mjs](../src/account/sync.mjs), [useAccount.mjs](../src/account/useAccount.mjs), [Squad.jsx](../src/os/Squad.jsx), [squad.mjs](../src/os/squad.mjs): retain distinct attempts and interrupted assessments, surface divergent active interviews, pause sync on storage errors, report planned counts, and default new Squad forms to Watch only. Existing membership choices are not rewritten.

## Evidence and grading

- [sqlGrade.mjs](../src/lab/sqlGrade.mjs): serialize whole operations per connection, preserve large values, compare rounded multisets one-to-one and require correct results on both DML runs.
- [pyGrade.mjs](../src/lab/pyGrade.mjs): distinguish booleans and numeric counts in nested output, explain non-finite values and cap captured debug text as it is written.
- [mastery.mjs](../src/lab/mastery.mjs), [Lab.jsx](../src/os/Lab.jsx), [practice.css](../src/os/practice.css): dated assisted drafts, separate difficulty and concept filters, clean retry credit, stale cutoff, preserved pass code, capacity feedback, visible engine readiness, error announcements and small-height editor handling.
- [OS engine](../src/os/engine.mjs), [learn.mjs](../src/os/learn.mjs), [revision.mjs](../src/os/revision.mjs), [Revision.jsx](../src/os/Revision.jsx): retain partial lessons and overdue reviews, account for actual revisions and unplanned project work, fix progress attribution and band boundaries, avoid duplicate one-off XP and index long histories more efficiently.
- [Home.jsx](../src/os/Home.jsx), [Skills.jsx](../src/os/Skills.jsx), [describe.mjs](../src/os/describe.mjs), [ui.jsx](../src/os/ui.jsx), [Build.jsx](../src/os/Build.jsx), [awardContent.mjs](../src/os/awardContent.mjs): exact custom budgets, stable stretch cards, ordered topics, consistent project times and prerequisite gates, task resumption, proof-based shipping criteria and evidence-only mock completion.

## Other user journeys

- [Review.jsx](../src/Review.jsx), [Interview.jsx](../src/os/Interview.jsx), [Simulator.jsx](../src/os/Simulator.jsx), [simulator.mjs](../src/data/simulator.mjs): dated priorities, focused mock routes, actual answer requirements, explicit rubric confirmation, recovery from expiry, coded-turn grade gates, frozen coding points, and no missing-dimension penalty in the four-part summary.
- [search.mjs](../src/os/search.mjs), [Notes.jsx](../src/os/Notes.jsx), [studio.css](../src/studio.css): direct recall and panel destinations, stable editing of filtered notes, larger Search hit area.
- [Career.jsx](../src/os/Career.jsx), [career.mjs](../src/career/career.mjs), [intel.mjs](../src/data/intel/intel.mjs): distinguish historical openings from known status, exclude unclear compensation comparisons, validate sources and dates, expose the full question list and allow round feedback editing. Tracking is still opt-in and outreach remains a draft.

## Curriculum and verification files

- [units.mjs](../src/data/os/units.mjs), [sql.mjs](../src/data/os/sql.mjs), [traces.mjs](../src/os/traces.mjs), [projectTasks.mjs](../src/data/os/projectTasks.mjs): improved calendar frames, SQL rewrite semantics, incremental and snapshot boundaries, shuffle sizing, sink replay and measured recovery. Regenerated [CURRICULUM.md](CURRICULUM.md) through `npm run export:curriculum`.
- [verify-workspace.mjs](../scripts/verify-workspace.mjs) adds an optional local production sweep. [verify-resources.mjs](../scripts/verify-resources.mjs) supports `--check-only` to preserve the shipped snapshot.
- [workspace.mjs](../tests/workspace.mjs) shares existing navigation and backup helpers. [journeys.spec.mjs](../tests/journeys.spec.mjs) adds simulated acceptance scenarios and storage, project, navigation and Career regressions. [app.spec.mjs](../tests/app.spec.mjs), [lab.spec.mjs](../tests/lab.spec.mjs) and [account.spec.mjs](../tests/account.spec.mjs) cover explicit scoring, grading state, recovery and Squad choice.
- Node regression files: [engine](../tests/engine.test.mjs), [OS](../tests/os.test.mjs), [learning](../tests/learn.test.mjs), [mastery](../tests/mastery.test.mjs), [SQL](../tests/lab-sql.test.mjs), [Python](../tests/lab-python.test.mjs), [interview](../tests/interview.test.mjs), [account](../tests/account.test.mjs).
- Updated [README](../README.md) and [product specification](PRODUCT_SPEC.md). Added this inventory, [QA](STACK_QA_AUDIT.md), [E2E](STACK_E2E_REPORT.md), [simulated UAT](STACK_UAT_REPORT.md), [gap analysis](STACK_CURRICULUM_GAP_AUDIT.md) and [defensive scope](STACK_SECURITY_AUDIT.md).

## Upgrade notes

1. Existing IDs, version 1 JSON and the `stack-study` / `state` / `current` location remain. The local revision is a sibling key, not a new database version. Date-named assisted drafts reuse the text map. New coding snapshots and mock start markers are additive. Existing account tables need no migration.
2. Close older editing tabs and export before updating. New tabs detect stale writes from other updated clients; older versions do not participate in the revision protocol. For an already-invalid record, download the original for recovery rather than resetting. No previously evicted history can be reconstructed.
3. Existing evidence is retained, but derived XP, readiness, upcoming reviews and shipped medals may change. A nonblank proof is required for every shipped task. Older finished panels with a recorded end time can capture available in-window coding evidence during validation; their historical data cannot prove missing attempts.
4. An export is a private snapshot. Verify the download before replacing records. If workspaces have distinct active interviews, preserve both exports and complete an interview before merging. Text edits on multiple devices are not a collaborative document.
5. The production build was generated for local QA with optional live sync configuration excluded. Rebuild for the target environment. SQL and Python stay lazy; warm both in the intended installed origin before going offline.
