# Stack: product specification

Stack is a mobile-first, offline workspace for developing and demonstrating data engineering skills. **There is no end date.** Every screen answers *what do I do now, and how do I know it worked?*

The loop it is built around: learn → understand → implement → debug → optimise → explain → defend → apply in an interview. Reading and watching earn little. Solving graded problems, re-solving them later, closing incident labs and defending answers in mock panels earn the rest.

This document describes the app as built in this repository. See also the [README](../README.md) (setup, deploy, squad), the [Stack 2.0 audit](STACK2_AUDIT.md) (what changed and why) and the [curriculum](CURRICULUM.md) (everything the planner can schedule, without dates).

> **Honest limits.** SQL and Python are graded on real engines; other skills rely on evidence you tick yourself. Readiness and mastery are estimates from your practice, not predictions of any interview or hiring outcome, and no app can guarantee an offer or a salary band. Every question in Stack is AI-written practice unless it shows a source link and a report date; Stack ships no reported company questions yet. Pay, vacancies and interview patterns are never invented: they show "Unknown" until a sourced fact is added. YouTube links are channel searches or playlists and were not fetched.

## Practice studio release

**Current QA revision.** [Execution results](STACK_E2E_REPORT.md), [simulated UAT](STACK_UAT_REPORT.md) and [release limitations](STACK_SECURITY_AUDIT.md) supplement this specification. Prior measurements below are historical, not new certification. The day can take any whole number of minutes from 10 through 720. Eleven walkthroughs include a live-arrivals recovery calculation. New memberships start Watch only. A scheduled self-mock opens its named 45-minute written rehearsal; the associated focus exercise is separate from the timed answers.

Use **Today → Personalise plan → Advanced or Expert → Check my skills** for the working-engineer path. This is optional; a learner can open any lab directly. Earlier wireframes and numbered flows below illustrate the original design. The live components, [generated curriculum](CURRICULUM.md) and this release summary take precedence where they differ.

| Area | Previous experience | Current experience |
| --- | --- | --- |
| Today and forecast | A lesson in the headline could disagree with the next action. | One action with its reason and time, lesson/editor/interview resume, seven daily modes and a practice mix alongside the skill forecast. |
| Learn and revision | 92 lessons, only some with supplementary examples. | Each lesson has a distinct prediction, worked decision and transfer question. Eleven operator simulations, condition changes and a Spark join clinic. Links into graded work from all 36 SQL and selected DSA topics. |
| Practice | 30 SQL and 15 Python problems; repeated errors only. | 100 SQL and 75 Python, 439 hidden cases/datasets, 232 executable wrong answers and 35 alternatives. Evidence-based skill checks, fresh re-solves, search and filters, mistake history and correction tracking. |
| Projects and interview | Two projects, eight incidents, ten design briefs. | Three projects with CSV fixtures and 30 tasks, 30 incidents, 20 modeling cases, 20 design exercises including the original ten briefs. Ongoing panel answers resume and completed panel scores exclude later submissions. |
| Progress and recognition | 17 badges. | 28 medals with requirements, category filters, optional replay and delayed-recall and debugging awards. Four-week activity counts, week comparison and optional reflection. |
| Secondary journeys | Dark-only palette; search landed on some lists; profile-specific assumptions. | Light, dark and system themes, keyboard dialogs, direct project/incident/case links, case drafts in Notes, evidence-only career wording and explicit Squad sharing boundaries. |
| Data safety | Delayed draft writes and a possible false synced status on conflicts. | Edits go into study state immediately. Sync reports pending writes, stops after repeated conflicts, protects offline removal and asks before another account can replace a retained workspace. |

**Compatibility:** Same version-1 backup format and IndexedDB store; new fields are optional. Existing IDs, core milestones and selected levels are retained. Project proof now has 30 tasks in its denominator, so its percentage may change without losing a task. Merge keeps both sets of attempts, study events, acknowledgments and completed panel records. For a shared key, a newer timestamp wins for code and lesson position. Overlapping notes, settings and active assessments are not collaborative documents: sync before switching devices. An over-limit merge fails explicitly rather than trimming the merged record. On shared computers, sync and remove local data at sign-out. No new SQL migration or environment variable is required.

**Verification:** Baseline: 145 Node and 61 browser tests passed. Integrated suite: 291 Node tests passed, 77 Edge Playwright cases passed and one intentional mobile duplicate of the three-profile test was skipped. After a final first-gesture audio optimisation, 20 relevant browser cases and an opt-in chime check passed. Lint and the production build passed. A warmed service worker ran an additional SQL allocation problem and Python generator problem after fully offline reloads. Account tests used an in-memory Supabase stand-in, not live accounts.

**Local measurements:** 26 screen states at 320, 360, 390, 430, 768, 1024, 1366, 1440 and 1920 CSS pixels, plus dark-mode repeats at three widths (312 states). The final sample showed no unintended page overflow or failures in the sampled opaque text contrast check. Ten routes also fit a 683 × 450 CSS viewport, equivalent in available space to a 1366 × 900 display at 200%. On the 390 px profile the Today action moved from about 648 to 379 px from the top. The SQL editor was previously 1,716 px down on the funnel exercise; one **Code** action now puts it at 238 px.

Three cold, unthrottled local Edge contexts per profile with service workers blocked: median initial LCP 432 ms desktop and 448 ms phone emulation, maximum observed initial CLS 0.0036. Across time selection, opening practice, jumping to Code and typing, the longest sampled event duration was 88 ms after avoiding audio initialisation in silent solo sessions. Neither engine was fetched at startup. These are **lab samples**, not field INP, a WCAG certification or a device guarantee. See [Web Vitals](https://web.dev/articles/vitals) and [WCAG 2.2](https://www.w3.org/TR/WCAG22/).

**Remaining validation, in order:** real-device virtual keyboards and screen readers; live multi-device sync and email redirects in an authorised test project; hands-on runs of external Spark, Kafka and cloud project steps; then smaller entry and Lab bundles (Vite warns above 500 kB). No external deployment or database change was made. Use the [Netlify update instructions](../README.md#part-d-updating-the-app-later).

---

## 1. Architecture

```
┌──────────────────────────── Browser (PWA, offline-first) ────────────────────────────┐
│ React 19 views (src/os/*.jsx), hash routes #tab/sub                                   │
│  Today · Practice · Path · Skills · Build · Interview · Career · Squad                 │
│        │ read                                   │ write (setState → IndexedDB)         │
│        ▼                                        ▼                                      │
│ Pure engines (no React, no storage, unit-tested in Node)                               │
│  src/os/engine.mjs     planner, readiness, streak, XP, milestones, badges              │
│  src/lab/mastery.mjs   attempts → problem stats → concept mastery → review schedule    │
│  src/lab/sqlGrade.mjs  SQL grading (engine-agnostic)                                   │
│  src/lab/pyGrade.mjs   Python grading harness                                          │
│  src/data/simulator.mjs, incidents.mjs, src/career/*.mjs, src/data/intel/intel.mjs     │
│        ▲                                                                               │
│ Static content: src/data/os/* (lessons, DSA, SQL days, projects, resources)            │
│                 src/data/lab/* (100 SQL + 75 Python graded problems, 43 concepts)      │
│ Web Workers (lazy):  PGlite = PostgreSQL in WASM · Pyodide = Python 3 in WASM          │
│ Storage: IndexedDB "stack-study" / "state" / "current"                                 │
│ Service worker: app shell precached; engines cached on first use ("stack-engines")     │
└────────────────────────────────────────────────────────────────────────────────────────┘
 Optional, user-triggered and outside the app: scripts/verify-careers.mjs, refresh-jobs.mjs
 write static JSON into public/. Optional Squad sync uses a user-owned Supabase project.
```

Design rules:

1. **Event-sourced.** The learner creates evidence: study events (`{k, d}`), lab attempts, panel answers, incident notes, project proof and career notes. XP, minutes, streaks, mastery, readiness and the plan are derived, so numbers cannot drift out of sync.
2. **Pure engines.** Planning, grading comparison, mastery and scoring are plain functions tested in Node against the real PostgreSQL and Python engines.
3. **Re-plan on every render.** There is no stored schedule to corrupt. The plan for any date is a function of the evidence and the minutes available.
4. **Local-first and private.** No analytics or paid API. Code runs in browser workers. Backups are validated JSON. Email accounts optionally sync the study state (including drafts and notes) to the learner's private Supabase row. Squad sharing is separate and shares only completions and summary numbers.
5. **Static content is separate from refreshed intelligence.** Lessons and problems ship with the app. Careers-page status and job openings are refreshed by scripts you run, and the app shows their fetch dates.

| Layer | Files |
| --- | --- |
| Shell, routing, nav, settings, PWA update | `src/os/App.jsx` |
| Screens | `Home.jsx`, `Lab.jsx`, `Path.jsx`, `Skills.jsx`, `Build.jsx`, `Interview.jsx` (with `Dashboard.jsx`, `Simulator.jsx`, `Incidents.jsx`), `Career.jsx`, `src/Squad.jsx` |
| Shared UI, block descriptions, write actions | `src/os/ui.jsx`, `describe.mjs`, `actions.mjs`, `validate.mjs` |
| Planner and readiness | `src/os/engine.mjs` |
| Graded practice | `src/lab/sqlGrade.mjs`, `pyGrade.mjs`, `mastery.mjs`, `engines.mjs`, `sql.worker.mjs`, `py.worker.mjs` |
| Content | `src/data/os/*.mjs`, `src/data/lab/*.mjs`, `src/data/incidents.mjs`, `src/data/simulator.mjs` |
| Career and intelligence | `src/career/career.mjs`, `keywords.mjs`, `src/data/career/companies.mjs`, `boards.mjs`, `src/data/intel/intel.mjs`, `reported.mjs` |
| Recall cards and self-mocks (kept from v1) | `src/Review.jsx` |
| State, backup validation, migration | `src/engine.mjs`, `src/store.mjs` |
| Generated docs and data | `scripts/export-curriculum.mjs`, `lab-expected.mjs`, `verify-resources.mjs`, `verify-careers.mjs`, `refresh-jobs.mjs` |

---

## 2. Mobile wireframes (390 × 844)

**Today**

```
┌──────────────────────────────────┐
│ stack.                        ⚙  │
├──────────────────────────────────┤
│ How much time do you             │
│ realistically have today?        │
│ [30m] [1h] [1.5h] [2h] [3h] [..] │ ← 44px targets; plan rebuilds to fit
│ [🔥 4-day] [⚡ L2 · 320 XP]       │
│┃NOW · SQL LAB                    │ ← left edge = readiness band colour
│┃Large failed payments            │
│┃Why it matters   …               │
│┃How long         8 minutes       │
│┃Resource         Built in …      │
│┃Problem          Graded on Postgres│
│┃Mastered when    …               │
│┃Interview ready  12% ▲ +4 this wk│
│┃[Open in Practice] [◎ Focus mode]│
│ TODAY · 1/6 BLOCKS · 40m OF 2h   │
│ ▸ ✓ SQL Lab · 8 min              │
│ ▾ ○ SQL Lab · 10 min (open)      │
│ ▸ ○ Learn · 50 min · Python lists│
│ Readiness tiles · goals · badges │
├──────────────────────────────────┤
│ Today Practice Skills Intvw Career│ ← "More" holds Path, Build, Squad
└──────────────────────────────────┘
```

**Practice workspace**

```
│ ← SQL Lab   Merchants above ₹10,000      Medium · 15 min │
│ Context · Tables (schema + sample rows) · Expected output│
│ Constraints · Edge cases · Concepts                      │
│ ┌ editor ─────────────────────────────────────────────┐  │
│ │ SELECT …                                            │  │
│ └─────────────────────────────────────────────────────┘  │
│ [Run on sample] [Submit for grading] [Hint 1/3] ⏱ 06:12  │
│ Report: 2/3 datasets · hidden "ties" failed · known      │
│ mistake: NOT IN with a NULL in the subquery · plan note  │
│ Debrief (after a pass or an explicit reveal):            │
│ model solution · alternatives · why better · follow-ups  │
```

**Path** shows `ROLLING FORECAST · NEXT 14 DAYS · NO END DATE`, the time by skill, and weeks → days → block chips → full block cards. Past days show what you did. There is no baseline or finish date.

---

## 3. Screens

| Screen | Purpose | Key elements |
| --- | --- | --- |
| **Today** | One next action | Resume an interview, newer unfinished draft or lesson, or open the recommended block. Choose time, session style and focus. An optional weekly intention comes from Progress. |
| **Practice** | Graded SQL and Python | Optional guided introduction; skill check; filter by concept, status and difficulty; adjustable workspace with Question / Data / Code / Results jumps, confidence prediction, staged hints, report and debrief. The mistake notebook derives recurring errors and independent corrections from the attempt log. |
| **Path** | Trust the plan | Rolling 14-day forecast; time by skill vs starting shares; past days; Interview-mode filtering note |
| **Skills** | Depth per technology | Skill tabs (`#skills/<id>`); resource kit; every lesson or problem day with tier, score and planned date or "Queued"; full lesson bodies with production scenarios |
| **Build** | Demonstrate three portfolio projects | Lakehouse, warehouse and replay-safe stream. Local routes, synthetic CSVs, acceptance tests and externally produced evidence. |
| **Interview** | Measure and rehearse | Readiness dashboard; mock panels; incident labs; modeling and system design Case studio; priorities; recall cards; drills and self-mocks |
| **Progress** | Decide what to revisit | Evidence by skill, consistency map, weekly reflection, independent solves, retention and mistake history. Filter and manually replay earned medals. |
| **Career** | Prepare for real employers without guessing | Directory, company pages with sourced facts and practice tracks, saved jobs, market openings from public boards, Explore vs Application-ready mode, tracker |
| **Squad** | Optional accountability | Live alerts, today's board, activity feed, Share or Watch-only |
| **Settings** | Learning profile, sync and data safety | Four experience levels, familiarity by track, session budgets, optional account sync, appearance, motion, sound, JSON backup, persistent storage and guarded reset |

---

## 4. User flows

**Daily**
1. Open → Today. Pick the time you actually have (30, 60, 90, 120, 180 or custom). The plan rebuilds to fit; "Change" lets you revise it.
2. The mission card names the next block. Lab blocks open in Practice; lesson blocks expand in place.
3. Work, then tick evidence. Lab blocks tick themselves when you pass without help.
4. XP, streak, minutes and readiness update immediately. The plan does not reorder while you work (section 7).
5. When everything is done, **Pull next topic** adds the next lesson as a stretch block.

**Practice:** read the problem → write the query or function → run on the sample → submit. The timer holds at the submission time while grading and stays there after a pass. If the submission does not pass, the clock resumes from the original start. Grading runs every dataset, including hidden ones (ties, NULLs, empty inputs, duplicates). The report names the failing dataset, recognised mistakes and efficiency notes. Hints are staged; any hint or reveal makes that day's pass *assisted*. After a pass, the debrief shows the model solution, alternatives, why the better one is better and interviewer follow-ups. Solved problems come back for timed re-solves.

**Busy day:** choose 30 minutes. The day still includes SQL. The streak counts.

**Missed 3+ days:** *Welcome back. You were away N days. Nothing is lost.* The plan starts today from what is not yet evidenced. Nothing is compressed or dropped.

**Interview booked:** Interview → Interview mode. Lessons and problem days narrow to Must-know items.

**Long day (3 h or more):** a project session (up to 150 min of task chunks with checklists and proof). With 2 h or more and some evidence, a weekly mock.

**Mock panel:** choose an interviewer and a format → one question at a time → answer → the interviewer pushes back on vague answers and asks follow-ups → coding rounds are solved and graded in the lab → tick the key points you actually covered → report.

**Incident lab:** read the incident → write a hypothesis before each clue (logs, metrics, data samples) → commit to a root cause → only then see the answer, the fix, prevention and an interview-style explanation.

**Career:** start in **Explore and prepare**: research companies, add sourced facts, practise their tracks. Switch to **Application ready** yourself (with a confirmation) to unlock the tracker. Nothing ever applies or contacts anyone for you.

```mermaid
flowchart LR
  A[Open app] --> B{Missed >= 3 days?}
  B -- yes --> C[Comeback state, plan from today]
  B -- no --> D[Pick today's minutes]
  C --> D
  D --> E[Mission card]
  E --> F{Block kind}
  F -- lab --> G[Practice: attempt, grade, debrief]
  F -- lesson / project / review --> H[Tick evidence]
  G --> I[Mastery, review schedule, readiness]
  H --> I
  I --> J{All done?}
  J -- yes --> K[Pull next topic]
  J -- no --> E
```

---

## 5. Data model

IndexedDB database `stack-study`, store `state`, key `current`. A separate local `revision` key participates in the same write transaction; a stale tab must export and reload rather than overwrite a newer save. This key is not in JSON or cloud data. Backups from earlier versions import: missing sections start empty, and v1 fields are kept because recall cards and self-mocks use them. The compact UTF-8 snapshot must fit 10,000,000 bytes. Exceeding a history limit blocks the change rather than deleting an old entry. A conflicting pair of distinct active interview drafts needs explicit resolution before merge.

```ts
type State = {
  version: 1
  settings: { weekdayMinutes: number; weekendMinutes: number; /* v1: weekdayTime, weekendTime, place, timer */ }
  os: {
    events: { k: string; d: 'YYYY-MM-DD' }[]     // max 20,000
    proofs: { [taskId: string]: string }        // ≤ 2,000 chars
    daily: { ['YYYY-MM-DD']: number }           // minutes chosen that day (10-720)
    short: { ['YYYY-MM-DD']: boolean }          // legacy 30-minute toggle, still honoured
    interviewMode: boolean
  }
  lab: {
    attempts: { id; skill; d; at; status; passed; total; hints; revealed; ms; mistakes; efficient; complexity; review; code? }[]  // max 3,000
    drafts: { [problemId]: string }; draftTimes: { [problemId]: number }; hints: { [problemId]: number }; revealed: { [problemId]: boolean }; opened: { [problemId]: number }
  }
  sim: { sessions: Session[]; draft: Session | null }     // mock panels, max 50
  incidents: { [incidentId]: { notes: string[]; opened: number; choice; firstChoice; fix; completed } }
  career: { mode: 'explore' | 'apply'; companies; jobs; applications; resumes; reports; prefs }
  reviews; recalls; mocks; /* other v1 fields */
}
```

**Event keys** (one-off keys earn XP once; `r:`, `rv:`, `rq:`, `rc:`, `la:` and `lr:` repeat once per date):

| Key | Meaning | Minutes | XP |
| --- | --- | ---: | ---: |
| `u:<unit>:learn` | Read and watched | 40% of unit | 10 |
| `u:<unit>:practice` | Code and mini project done | 40% | 20 |
| `u:<unit>:check` | Passed the "mastered when" test | 20% | 30 |
| `la:<problem>` | Graded lab attempt, per date | 5 | 0 |
| `lp:<problem>` | First independent lab pass (no hints, no reveal) | problem target | 15 / 25 / 40 |
| `lr:<problem>` | Independent lab re-solve, per date | half the target (min 5) | 10 |
| `p:<problem>` | External problem solved (Easy / Medium / Hard / DataLemur) | 10 / 20 / 35 / 15 | 10 / 20 / 40 / 20 |
| `r:<problem>` | Timed external re-solve, per date | 8 | 10 |
| `rv:<unit>` or `rv:cards` | Revised, per date | 5 | 5 |
| `rc:<card>` | Rated a recall card, per date | 2 | 0 |
| `w:<dsaDay>` | Watched the NeetCode video | 10 | 5 |
| `s:<sqlDay>` | Hands-on SQL exercise | 15 | 20 |
| `c:<task>:<i>` | Project checklist step | task hours / steps | 5 |
| `t:<task>` | Project task done (+25 XP with proof text) | 0 | 50 |
| `mk:<date>` / `dr:<date>` / `pb:<date>` | Mock / drill / project buffer | 45 / 15 / 60 | 60 / 10 / 10 |

Credit is fixed per key, so XP cannot be inflated by typing in minutes. Unknown keys earn nothing. Lab events are written only by the grader.

---

## 6. Evidence, mastery and readiness

**Graded problems.** On a given PGlite connection, a sample or grade finishes before the next job uses the shared lab schema. Each dataset is rebuilt. Results are compared as a multiset or in order; each row is used once. The numeric tolerance is absolute (0.006), with large exact values compared as decimal text rather than rounded doubles. Retryable DML must produce the right state on the first load **and** the retry. `EXPLAIN` supplies plan feedback. Python uses a fresh namespace per test, distinguishes booleans from counts, bounds captured output, runs learner `test_*` functions and checks stated complexity. The banks have 277 SQL datasets and 411 Python cases, including 439 hidden fixtures. These checks are not a guarantee of safe execution of untrusted programs.

**Independent pass:** passed with no hint and no revealed solution that day. Assisted passes are recorded but do not count as independent. Earlier assisted drafts are kept under separate dated keys and do not prefill the editor. Viewing one uses a hint. Only a pass on a later date can earn re-solve credit.

**Concept mastery** (43 concepts: 30 SQL, 13 Python), from attempts only. Extended problems contribute evidence without moving the original core thresholds or milestone requirements:

| State | Rule | Score |
| --- | --- | ---: |
| Not started | No attempt | 0 |
| Learning | Attempted a problem in the concept | 10 |
| Practising | Passed one, possibly with help | 30 |
| Developing | Passed one independently | 50 |
| Interview capable | Two independent passes on different problems (one if the concept has only one), one within the time limit, and at least half of first attempts correct | 75 |
| Production capable | Also an independent pass on an advanced problem in the concept (or, if none, a first-attempt pass on a Medium or Hard one) | 90 |
| Strong mastery | Also an independent re-solve 7+ days after the first solve, and no regression in the last 30 days | 100 |

No independent pass for 60 days marks a concept stale and caps it at Developing until you re-solve.

**Review schedule:** a solved problem is due again 3, 7, 21 and 60 days after consecutive independent passes. A failed or assisted attempt on a solved problem makes it due the next day.

**Lab readiness** (SQL or Python) = concept-weight-weighted mean of mastery scores (weights 1-3 by how often the concept decides a round).

**Item score** (lessons, DSA days, SQL days), 0-1:

$$\text{score} = 0.1\,\text{learned} + 0.4\,\text{practised} + 0.5\,\text{recall}$$

Recall is 1 if the mastery check (or its successful revision, or a re-solve) is within 21 days, 0.5 if older, 0 if never. A subsequent lesson rating of Again gives zero recall credit and Hard gives half, until another check or review. Reading or watching alone earns at most 10%.

**Skill readiness:** for SQL and Python, $0.7 \times \text{lab readiness} + 0.3 \times \text{ticked readiness}$. For other skills, the tier-weighted mean of item scores (Must 3, Good 2, Optional 1) × 100, labelled *self-reported*.

**Overall readiness:**

$$\text{overall} = 0.75 \sum_s w_s \cdot \text{skill}_s + 0.15 \cdot \text{project proof} + 0.10 \cdot \text{mock}$$

| Skill weight | SQL 0.20 · Spark 0.14 · Python 0.12 · Modeling 0.12 · DSA 0.10 · Snowflake+dbt 0.10 · Databricks 0.08 · Airflow 0.07 · AWS 0.07 |
| --- | --- |
| Project proof | % of the 30 tasks marked done **with** proof text. This is evidence supplied, not verification by an outside reviewer. |
| Mock | mean of the last 3 mock averages ÷ 4 |

**Bands:** ≥ 75 Green "Ready"; 45-74 Yellow "Building"; < 45 Red "Needs focus". Each band shows an icon and a word as well as the colour.

**Readiness dashboard** (Interview → Dashboard): overall readiness; questions attempted, solved independently, solved within the time limit, first-attempt accuracy; repeated mistakes and weak concepts; overdue reviews; readiness by interview round (SQL, Python coding, DSA, big data, cloud and warehouse, system design, production troubleshooting, behavioural and communication), each labelled with its evidence source or "No evidence"; mock dimensions. A banner states that these are estimates from practice, not predictions.

---

## 7. Planner

`buildPlan(os, from, {readinessSkills, lab, settings, horizon = 14})` builds a rolling forecast. Day 0 uses the minutes you chose today, or the legacy 30-minute toggle, or your typical time. Later days use your typical weekday and weekend minutes (default 120 and 360).

**Today is built from the start of the day.** The plan reads evidence recorded before today, and skill weights use readiness as of yesterday, so ticking blocks never reorders or swaps today's blocks. Work done today that the plan did not hold (a lesson from Skills, a problem opened from Practice, an extra re-solve, a mock) is appended to today as an **Unplanned** block and removed from the forecast.

Order of filling each day:

1. **Spaced review:** normally about 20% of the day (minimum target 10 min). Up to three due graded re-solves, spaced lesson recalls, then timed external DSA and SQL re-solves today. A single due graded problem may exceed the review share, never the whole budget. Skipped or unfitted graded reviews remain eligible on future days. Actual ratings today supersede forecast assumptions. Read-only lessons remain eligible for hands-on work.
2. **Long days:** at 180 min or more, a project session of 35% of the day in 30-minute steps (max 150 min) from tasks whose prerequisites and lessons are done. At 120 min or more, once you have 5 pieces of evidence (solved lab problems plus learned lessons), a 45-minute mock every 7 days.
3. **Skill tracks:** SQL and Python first take their share of the remaining time (weights × capacity, with 10 min slack). Then each pick serves the skill furthest below its share across the forecast: $\text{deficit} = w_s(\text{spent} + \text{capacity}) - \text{spent}_s$, with `spent` seeded from the last 7 days so skipped skills catch up.

| Rule | Behaviour |
| --- | --- |
| Weights | $w_s \propto \text{share}_s \times (1.5 - \text{readiness}_s/100)$, from starting shares SQL 28%, Python 18%, modeling 10%, Spark 12%, DSA 8%, Databricks 7%, AWS 7%, Snowflake 6%, Airflow 4% |
| Advanced and Expert | Prefer intermediate and advanced graded work respectively. Use rolling deficits to steer toward coding 50%, projects 20%, concepts 15%, interviews 10%, revision 5%. These are design targets, not quotas or research-derived optimal intervals. Prerequisites, task sizes and review availability can change the actual mix. |
| Session overrides | Quick practice and Fresh start cap at 20 minutes, Low energy at 10; Revision only and Interview rehearsal focus the available time on those activities. Deep work allows earlier project slots. Overrides apply to the selected day. |
| SQL queue | Two graded lab problems (unsolved ones you started first), then one external SQL day, repeating |
| Python queue | Each lesson followed by its graded problems |
| Prerequisites | A lesson is never skipped to fit a smaller item after it; lab problems may be skipped for one that fits |
| Missed days | Queues start from what is not yet evidenced; the plan simply starts today. 3+ missed days show the comeback state |
| No deadline | Nothing is compressed, moved to a backlog or dropped to meet a date |
| Interview mode | Filters lessons, DSA and SQL days to Must-know (projects unchanged) |

**Block done:** learn = learn + practice ticked; lab = an independent pass (review blocks: an independent re-solve today); DSA = all core problems; SQL = all problems plus the custom exercise; re-solve = all listed re-solves today; revise = all listed lessons revised today; project = every task done, or a partial chunk with a step ticked today; mock / drill / buffer = its date key.

---

## 8. Interview simulator and incident labs

**Mock panels.** Seven interviewers with distinct styles and round mixes: Senior, Staff and Principal Data Engineer, Engineering Manager, Data Platform Architect, SQL Specialist, Python Specialist. Formats: full round or short drill. The bank has 30 original questions across 11 round types (introduction, project deep-dive, SQL concepts, SQL live coding, Python concepts, Python live coding, Spark, pipeline architecture, troubleshooting, system design, behavioural). Questions rotate to the ones you have used least.

- One question at a time. Each has scripted follow-ups (for example "Traffic grows 100 times. What breaks first?", "How do you backfill one year without hurting today's run?", "How late is too late, and who decides?").
- Heuristic push-backs react to vague answers: too short, no numbers, no trade-off, "we" without "I". They prompt you to be specific; they are not grades.
- Coding rounds require a graded attempt during the session. At submission, the panel records its coding points; later synced attempts cannot change them. Untested dimensions stay empty and do not lower the legacy four-part average. Timed self-mocks need at least five words per answer and explicit confirmation of the rubric. Incomplete timed drafts can be discarded without a score.
- Scoring: you tick the key points you actually covered and any red flags you showed. Nine dimensions (technical correctness, conceptual understanding, coding, problem-solving, optimisation, production awareness, system design, communication, trade-off reasoning) score 0-4 from covered points and coding results, minus 0.25 per red flag (max 1). Dimensions a session did not test stay empty, not zero or full.
- Signal: Strong evidence ≥ 3.5, Solid coverage ≥ 3.0, Refine the gaps ≥ 2.3, else Targeted practice suggested. All labels are self-assessments, not hiring decisions. A later solve cannot change a completed panel's score.
- Report: scores by dimension, strong and weak areas, red flags, follow-ups you struggled with, missed concepts, a better answer structure and recommended revision. The result feeds the mock history conservatively (each part rounded down unless within 0.25 of the next point).

**Incident labs.** Thirty original investigations with operational clues, hypotheses, root-cause choices and a written repair before the debrief. **Case studio** adds twenty data modeling cases and ten system design cases alongside the ten design briefs in Drills. Written case responses are stored as notes. Speaking or drafting unlocks the worked comparison, not an automatic grade.

---

## 9. Interview intelligence and career

**Evidence classes** for every question: Verified actual question · Candidate-reported (one source) · Repeated pattern (two or more independent sources) · Company-inspired practice · Industry standard · AI-written practice. **Freshness:** Recently reported (newest source within 12 months), Repeatedly reported, Historical, Industry standard, AI simulation.

Rules enforced by `validateIntel` and tests:

- A question is attributed to a company only with a source URL (https), a report date and an access date.
- A repeated pattern needs two distinct source URLs.
- AI-written and industry-standard questions are never attributed to a company.
- `src/data/intel/reported.mjs` is empty until a sourced research pass fills it. Reports you add in Career carry your source and appear only on that company's page.

**Career module.**

- Directory: 74 employers (24 product, 24 financial services and fintech, 13 GCC, 13 consulting). Careers links are candidates until `npm run verify:careers` loads them (robots.txt respected); the app shows verified, unverified or failed with the check date.
- Market openings: `npm run refresh:jobs` reads public job boards confirmed to belong to the company (`boards.mjs`; guessed tokens are never added) and keeps data-related titles in Indian locations. The app shows the fetch date and asks you to confirm a posting is still open.
- Company scores are three separate numbers, never a probability of selection:
  - **Interview readiness:** your readiness weighted by the interview emphasis Stack assumes for the company's category (for example SQL 35% for financial services). The page labels these weights as an assumption.
  - **Profile compatibility:** the share of required skills you have demonstrated (readiness ≥ 45%).
  - **Compensation:** Sourced or Unknown; compare ranges only if a legacy record has an explicit band. No assumed band for a new learner. Senior-only figures are ignored. A pay figure needs an https source.
  - **Priority A/B/C:** A needs relevant sourced pay, a role marked as matching experience and readiness of 60% or more. Without evidence, companies stay C.
- Modes: **Explore and prepare** (default) and **Application ready**, switched on manually with a confirmation. The tracker records applications, stages, referrals, follow-ups and notes. Outreach templates are drafts you send yourself. Nothing is automated.

---

## 10. Learning psychology rationale

- [Roediger & Karpicke (2006)](https://doi.org/10.1111/j.1467-9280.2006.01693.x) observed better delayed retention from testing than restudy in prose experiments. [Cepeda et al. (2006)](https://doi.org/10.1037/0033-2909.132.3.354) synthesised distributed practice research; [Dunlosky et al. (2013)](https://www.psychologicalscience.org/publications/journals/pspi/learning-techniques.html) rated practice testing and distributed practice highly. Stack invites recall before revealing and schedules later independent solves. These studies do not establish a universal interval for programming.
- The [IES practice guide](https://ies.ed.gov/ncee/wwc/PracticeGuide/1) distinguishes stronger evidence for explanatory questions and retrieval from more moderate evidence for alternating examples and practice, and pairing graphics with words. Lessons ask for predictions, show a worked decision and change a constraint. Ten operator simulations combine an input, state and explanation; they are not graded runtime results.
- [EEF on feedback](https://educationendowmentfoundation.org.uk/education-evidence/teaching-learning-toolkit/feedback) informs feedback relative to a task goal. Matching a failing output is a hypothesis, not proof of the learner's reasoning. The notebook links that hypothesis to a new input and an independent retry.
- [Self-determination theory](https://selfdeterminationtheory.org/theory/) motivates choice of session and quiet controls. Timers, palette, time shares, badges, scheduling weights and mastery cutoffs are product design choices. No effect on individual motivation, retention or employment is asserted or tracked.

---

## 11. Gamification design

| Element | Rule | Psychology |
| --- | --- | --- |
| **Streak** | A day counts with any study event. Every 7 active days earns a freeze (max 2) that covers one missed day. | A missed session never removes learning evidence. |
| **XP** | Fixed per event (section 5); proof adds +25 per project task; graded passes earn more than ticks. | Small, immediate rewards for effort that counts. Fixed values avoid gaming. |
| **Levels** | level = ⌊√(XP/60)⌋ + 1. Titles: Trainee (1), Pipeline Builder (3), Data Engineer (5), Senior Data Engineer (8), Staff Track (11). | Early levels come fast, later ones slow down. |
| **Badges** | 28 medals across foundations, consistency, resilience, engineering, mastery, interview and retention. Bronze, silver, gold and platinum styles; optional chime. | Conditions distinguish activity, self-reports and graded evidence. Automatic acknowledgments sync; replay is voluntary and does not modify them. |
| **Weekly wins** | Lessons, mastery checks, lab solves, problems, re-solves, tasks, minutes, active days. | Progress is visible even when readiness moves slowly. |
| **Milestones** | Evidence goals with no dates: SQL foundations solved without help → Python foundations → SQL interview patterns → Spark and Databricks core checks → P1 shipped with proof → advanced SQL (SCD2, MERGE, rewrites) → P2 shipped → self-check of 75% readiness and 3 scored mocks. Each shows progress only. | Proximal goals without deadline pressure. |

Celebrations follow the workspace theme. Tier colours are confined to the medal; the controls and progress bar use the normal action colour. A first independent solve names the qualifying challenge, not a previous assisted pass. Each badge has a preferred reflection, with alternatives from the same theme to avoid recent repeats. Reflections are labelled as paraphrases and include the source and a small [local historical portrait](../README.md#badge-celebrations). Initials replace missing artwork. On short screens the details can scroll independently of the close and action buttons.

### Colour system

| Colour | Meaning | Used for | Not used for |
| --- | --- | --- | --- |
| Green | Ready ≥ 75 / done | Readiness tiles, done blocks, meters | Decoration |
| Amber | Building 45-74 / in progress | Partial tasks, attempted problems | Warnings about you |
| Soft coral | Needs focus < 45 | Weak skills and failed tests | Missed days or streak loss |
| Mint | Action and motivation accent | Primary buttons, XP, timer | Sole indicator of status |
| Neutral greens and greys | Content | Body text, cards | — |

Settings supports system appearance, light and dark modes. CSS semantic tokens use `light-dark()`; current browsers supporting that function are required. Both the OS preference and an explicit app override can reduce motion.

---

## 12. Curriculum and resources

[CURRICULUM.md](CURRICULUM.md) lists everything in order within each skill, generated by `npm run export:curriculum`. It prints no dates and no lab solutions.

- **Graded practice:** 100 SQL (18 foundation, 33 intermediate, 49 advanced) and 75 Python (24 foundation, 39 intermediate, 12 advanced) problems. Practice loads the full banks; Today uses a metadata catalog. Engines remain in on-demand workers.
- **Lessons:** 92 (72 Must, 19 Good, 1 Optional), with a prediction, worked decision and changed constraint for every lesson. Eleven interactive traces cover joins, grouping, windows, Python, skew, history, retry, offsets, workflow dependencies and backlog recovery.
- **External practice:** 65 DSA days (15 Must, 24 Good, 26 Optional; 156 problem slots, NeetCode 150 order, no LeetCode Premium, Hard always optional) and 36 SQL days (106 slots: 71 LeetCode, 35 DataLemur, including deliberate repeats).
- **Projects:** 30 tasks, estimated 64 hours, P1 lakehouse, P2 warehouse and P3 parcel stream.
- **Technical references for the new material:** [PostgreSQL isolation](https://www.postgresql.org/docs/current/transaction-iso.html), [Python data structures](https://docs.python.org/3/tutorial/datastructures.html), [Spark tuning](https://spark.apache.org/docs/latest/sql-performance-tuning.html), [Delta MERGE](https://docs.databricks.com/aws/en/delta/merge), [Snowflake streams](https://docs.snowflake.com/en/user-guide/streams-intro), [dbt incremental models](https://docs.getdbt.com/docs/build/incremental-models), [Airflow tasks](https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html), [Kafka design](https://kafka.apache.org/44/design/design/), [S3 event notifications](https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html). Resource status is the last recorded check, not a guarantee of current availability.

| Skill | Docs | Tutorial | GitHub / practice | Interview |
| --- | --- | --- | --- | --- |
| Python | docs.python.org/3/tutorial/datastructures.html | docs.python.org/3/tutorial | exercism.org/tracks/python | stratascratch.com |
| SQL | postgresql.org/docs/current/functions-window.html | postgresql.org/docs/current/tutorial-window.html | leetcode.com/studyplan/top-sql-50 | datalemur.com/questions |
| DSA | techinterviewhandbook.org/algorithms/study-cheatsheet | neetcode.io/roadmap | github.com/neetcode-gh/leetcode | techinterviewhandbook.org/grind75 |
| Spark | spark.apache.org/docs/latest/api/python/user_guide | …/getting_started/quickstart_df.html | github.com/databricks/LearningSparkV2 | github.com/DataExpert-io/data-engineer-handbook |
| Databricks | docs.databricks.com/aws/en/delta | docs.databricks.com/aws/en/getting-started/free-edition | LearningSparkV2 | databricks.com/learn/certification/data-engineer-associate |
| Snowflake + dbt | docs.snowflake.com/en/user-guide/intro-key-concepts | snowflake.com/en/developers/guides/getting-started-with-snowflake | github.com/Snowflake-Labs/sfquickstarts | snowflake.com/en/developers/guides |
| AWS | docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html | docs.aws.amazon.com/lambda/latest/dg/with-s3-example.html | github.com/aws-samples/aws-glue-samples | AWS DEA-C01 exam guide |
| Airflow | airflow.apache.org/…/core-concepts/dags.html | airflow.apache.org/…/tutorial/fundamentals.html | github.com/DataTalksClub/data-engineering-zoomcamp | airflow.apache.org/…/best-practices.html |

PostgreSQL is the grading dialect. Where it matters, a problem's debrief shows how the solution changes in Snowflake and MySQL (for example `QUALIFY`, `DISTINCT ON` and generating date series).

---

## 13. Security, privacy and deployment

- Content-Security-Policy keeps `script-src 'self'` and adds only `'wasm-unsafe-eval'`, which WebAssembly engines need. Netlify and Cloudflare read [public/_headers](../public/_headers), Vercel reads [vercel.json](../vercel.json), and `npm run preview` sends the same header.
- The engines run in Web Workers. A run that exceeds 15 seconds is stopped by terminating the worker, and a fresh engine starts. The first load is allowed 180 seconds.
- The service worker precaches the app shell. The engines (PostgreSQL about 16 MB, Python about 13 MB) are cached on first use, so Practice then works offline.
- No API keys live in the frontend except the public Supabase anon key for the optional squad. Refresh scripts run on your machine and write static JSON. They call public endpoints only and respect robots.txt.

---

## 14. Acceptance criteria

Use `npm test` for content and engine checks and `npm run test:browser` for desktop and mobile journeys in Edge with the production preview running. The following are acceptance goals, not a claim of field validation.

1. Today asks for today's time, and the plan fits the minutes chosen, including 30. The choice is stored and can be changed. No deadline or countdown appears anywhere.
2. The mission card names the same activity its primary action opens and explains the next step.
3. Ticking evidence persists to IndexedDB, survives reload and appears in the JSON export. Ticking never reorders today's plan. Work outside the plan appears as Unplanned.
4. Focus mode shows a single block with a countdown. Esc exits.
5. Path shows a rolling 14-day forecast with no end date, and time by skill.
6. Any date, including years ahead, gets a full plan. SQL and Python lead; weak and skipped skills get more time.
7. SQL grading runs on real PostgreSQL under the production CSP. A known mistake is recognised, and an independent pass is recorded. Python grading runs on Python 3 and checks complexity. An infinite loop is stopped and the engine recovers.
8. Every reference solution passes, every alternative matches it, every listed mistake fails and is recognised, and starter code never passes.
9. A pass after a hint or reveal is assisted and does not count as independent. Mastery states follow section 6 and need evidence. Solved problems return for spaced review.
10. Interview mode schedules only Must-know items.
11. Skills are routable (`#skills/sql`). Every item shows its tier, score and planned date or "Queued".
12. Project tasks enforce prerequisites and keep steps and proof.
13. Self-mocks hide model answers until submission. Mock panels ask one question at a time, require real answers, push back on vague ones and score only ticked key points and graded code. Untested dimensions stay empty.
14. Incident labs require a hypothesis before each clue and a root-cause call before the answer.
15. The readiness dashboard labels evidence sources and never shows a prediction.
16. Career shows sourced facts only. Unknown pay stays Unknown. Application mode needs a manual switch. Reported questions need a source URL and dates, and practice questions are never attributed to a company.
17. A malformed backup is rejected. A valid round-trip keeps events. Older backups import.
18. The production build reloads offline. No view overflows at 320 px, and mobile tap targets are at least 44 px.

**Not built (deliberately):** auto-apply, automated outreach, scraping private platforms, AI-generated scores or competitive leaderboards.
