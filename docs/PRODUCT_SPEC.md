# Stack: product specification

Stack is a mobile-first, offline learning OS that takes one data engineer (2 years at TCS) toward passing Data Engineer interviews at product companies and GCCs, and doing the job well afterwards. **There is no end date.** Every screen answers *what do I do now, and how do I know it worked?*

The loop it is built around: learn → understand → implement → debug → optimise → explain → defend → apply in an interview. Reading and watching earn little. Solving graded problems, re-solving them later, closing incident labs and defending answers in mock panels earn the rest.

This document describes the app as built in this repository. See also the [README](../README.md) (setup, deploy, squad), the [Stack 2.0 audit](STACK2_AUDIT.md) (what changed and why) and the [curriculum](CURRICULUM.md) (everything the planner can schedule, without dates).

> **Honest limits.** SQL and Python are graded on real engines; other skills rely on evidence you tick yourself. Readiness and mastery are estimates from your practice, not predictions of any interview or hiring outcome, and no app can guarantee an offer or a salary band. Every question in Stack is AI-written practice unless it shows a source link and a report date; Stack ships no reported company questions yet. Pay, vacancies and interview patterns are never invented: they show "Unknown" until a sourced fact is added. YouTube links are channel searches or playlists and were not fetched.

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
│                 src/data/lab/* (28 SQL + 15 Python graded problems, 41 concepts)       │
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
4. **Local-first and private.** No analytics, accounts or paid API. Code runs in the browser sandbox. Backups are validated JSON. Squad sync is optional and shares only completions and summary numbers.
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
| **Today** | Answer what to do now, in one glance | Time picker; mission card (what, why, how long, resource, problem, mastered when, readiness with weekly delta); today's blocks with evidence ticks; Focus mode; pull-next-topic when done; readiness tiles; goals, level, weekly wins, evidence milestones, badges; comeback state after 3+ missed days |
| **Practice** | Graded SQL and Python | Problem list with mastery state per concept and due reviews; workspace with editor, run/submit, timer, staged hints, report, debrief; recognised known mistakes; efficiency notes from `EXPLAIN` |
| **Path** | Trust the plan | Rolling 14-day forecast; time by skill vs starting shares; past days; Interview-mode filtering note |
| **Skills** | Depth per technology | Skill tabs (`#skills/<id>`); resource kit; every lesson or problem day with tier, score and planned date or "Queued"; full lesson bodies with production scenarios |
| **Build** | Ship two portfolio projects | P1 lakehouse and P2 warehouse; 25 tasks (55 h) with prerequisites, steps, expected commits and proof |
| **Interview** | Measure and rehearse | Readiness dashboard; mock panels; incident labs; priorities and tier lists; Interview mode; recall cards; drills and self-mocks |
| **Career** | Prepare for real employers without guessing | Directory, company pages with sourced facts and practice tracks, saved jobs, market openings from public boards, Explore vs Application-ready mode, tracker |
| **Squad** | Optional accountability | Live alerts, today's board, activity feed, Share or Watch-only |
| **Settings** | Data safety and time | Typical weekday and weekend minutes; export/import JSON; persistent storage; guarded reset |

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

IndexedDB database `stack-study`, store `state`, key `current`. Backups from earlier versions import: missing sections start empty, and v1 fields are kept because recall cards and self-mocks use them.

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
    drafts: { [problemId]: string }; hints: { [problemId]: number }; revealed: { [problemId]: boolean }; opened: { [problemId]: number }
  }
  sim: { sessions: Session[]; draft: Session | null }     // mock panels, max 50
  incidents: { [incidentId]: { notes: string[]; opened: number; choice; firstChoice; fix; completed } }
  career: { mode: 'explore' | 'apply'; companies; jobs; applications; resumes; reports; prefs }
  reviews; recalls; mocks; /* other v1 fields */
}
```

**Event keys** (one-off keys are stored once; `r:`, `rv:`, `la:` and `lr:` repeat once per date):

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
| `w:<dsaDay>` | Watched the NeetCode video | 10 | 5 |
| `s:<sqlDay>` | Hands-on SQL exercise | 15 | 20 |
| `c:<task>:<i>` | Project checklist step | task hours / steps | 5 |
| `t:<task>` | Project task done (+25 XP with proof text) | 0 | 50 |
| `mk:<date>` / `dr:<date>` / `pb:<date>` | Mock / drill / project buffer | 45 / 15 / 60 | 60 / 10 / 10 |

Credit is fixed per key, so XP cannot be inflated by typing in minutes. Unknown keys earn nothing. Lab events are written only by the grader.

---

## 6. Evidence, mastery and readiness

**Graded problems.** Each SQL problem has a schema, sample data, visible expected output and hidden datasets (ties, NULLs, empty tables, duplicates, late rows). The grader recreates every dataset in a fresh schema, runs your query and compares results. Comparison is as a multiset, or in order when the problem requires an order, with numeric tolerance 0.006. DML problems are run twice to prove idempotency. Known mistakes (for example `NOT IN` against a subquery that contains NULL, `ROW_NUMBER` cutting tied rows, `RANK` skipping a level, clock-hour buckets instead of a sliding window) are recognised and explained. `EXPLAIN` adds efficiency notes. Python problems run each test in a fresh namespace, capture output, run your own `test_*` functions and check your stated complexity. 61 SQL datasets and 79 Python tests in total; tests prove every reference solution passes, every listed mistake fails and is recognised, and no starter code passes.

**Independent pass:** passed with no hint and no revealed solution that day. Assisted passes are recorded but do not count as independent.

**Concept mastery** (41 concepts: 28 SQL, 13 Python), from attempts only:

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

Recall is 1 if the mastery check (or its revision, or a re-solve) is within 21 days, 0.5 if older, 0 if never. Reading or watching alone earns at most 10%.

**Skill readiness:** for SQL and Python, $0.7 \times \text{lab readiness} + 0.3 \times \text{ticked readiness}$. For other skills, the tier-weighted mean of item scores (Must 3, Good 2, Optional 1) × 100, labelled *self-reported*.

**Overall readiness:**

$$\text{overall} = 0.75 \sum_s w_s \cdot \text{skill}_s + 0.15 \cdot \text{project proof} + 0.10 \cdot \text{mock}$$

| Skill weight | SQL 0.20 · Spark 0.16 · DSA 0.14 · Python 0.12 · Databricks 0.10 · Snowflake+dbt 0.10 · Airflow 0.10 · AWS 0.08 |
| --- | --- |
| Project proof | % of the 25 tasks marked done **with** proof text |
| Mock | mean of the last 3 mock averages ÷ 4 |

**Bands:** ≥ 75 Green "Ready"; 45-74 Yellow "Building"; < 45 Red "Needs focus". Each band shows an icon and a word as well as the colour.

**Readiness dashboard** (Interview → Dashboard): overall readiness; questions attempted, solved independently, solved within the time limit, first-attempt accuracy; repeated mistakes and weak concepts; overdue reviews; readiness by interview round (SQL, Python coding, DSA, big data, cloud and warehouse, system design, production troubleshooting, behavioural and communication), each labelled with its evidence source or "No evidence"; mock dimensions. A banner states that these are estimates from practice, not predictions.

---

## 7. Planner

`buildPlan(os, from, {readinessSkills, lab, settings, horizon = 14})` builds a rolling forecast. Day 0 uses the minutes you chose today, or the legacy 30-minute toggle, or your typical time. Later days use your typical weekday and weekend minutes (default 120 and 360).

**Today is built from the start of the day.** The plan reads evidence recorded before today, and skill weights use readiness as of yesterday, so ticking blocks never reorders or swaps today's blocks. Work done today that the plan did not hold (a lesson from Skills, a problem opened from Practice, an extra re-solve, a mock) is appended to today as an **Unplanned** block and removed from the forecast.

Order of filling each day:

1. **Spaced review, within 20% of the day (min 10 min):** due graded re-solves (up to 3), unit recalls for lessons learned 1, 3, 7, 14 or 30 days ago (up to 3, 10 min), and, today, timed re-solves of external DSA and SQL problems first solved 3+ days ago (15 min each, oldest first).
2. **Long days:** at 180 min or more, a project session of 35% of the day in 30-minute steps (max 150 min) from tasks whose prerequisites and lessons are done. At 120 min or more, once you have 5 pieces of evidence (solved lab problems plus learned lessons), a 45-minute mock every 7 days.
3. **Skill tracks:** SQL and Python first take their share of the remaining time (weights × capacity, with 10 min slack). Then each pick serves the skill furthest below its share across the forecast: $\text{deficit} = w_s(\text{spent} + \text{capacity}) - \text{spent}_s$, with `spent` seeded from the last 7 days so skipped skills catch up.

| Rule | Behaviour |
| --- | --- |
| Weights | $w_s \propto \text{share}_s \times (1.5 - \text{readiness}_s/100)$, from starting shares SQL 28%, Python 20%, Spark 14%, DSA 10%, Databricks 8%, AWS 8%, Snowflake 7%, Airflow 5% |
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
- Coding rounds open a lab problem and score from the graded attempt made during the session.
- Scoring: you tick the key points you actually covered and any red flags you showed. Nine dimensions (technical correctness, conceptual understanding, coding, problem-solving, optimisation, production awareness, system design, communication, trade-off reasoning) score 0-4 from covered points and coding results, minus 0.25 per red flag (max 1). Dimensions a session did not test stay empty, not zero or full.
- Signal: Strong hire ≥ 3.5, Hire ≥ 3.0, Lean no hire ≥ 2.3, else No hire, always labelled *self-assessed*.
- Report: scores by dimension, strong and weak areas, red flags, follow-ups you struggled with, missed concepts, a better answer structure and recommended revision. The result feeds the mock history conservatively (each part rounded down unless within 0.25 of the next point).

**Incident labs.** Five original scenarios: revenue doubled overnight (duplicates), a 5-minute Spark job now takes 45 minutes (skew), Snowflake spend tripled, an incremental load silently misses late rows, a mobile release broke the JSON contract. Each has the page you would receive, the business impact, the architecture, and clues (logs, metrics and data samples). You must write a hypothesis before each clue and commit to a root cause before the answer appears (root cause, fix, long-term prevention, interview explanation). Score: a correct first call earns full credit, reduced 10% per clue beyond two (min 60%); a wrong first call earns 20%.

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
  - **Compensation fit:** In range, Below range or Unknown, from sourced figures for comparable experience only. Senior-only figures are ignored. A pay figure needs an https source.
  - **Priority A/B/C:** A needs sourced pay near your target, roles at your experience and readiness of 60% or more. Without evidence, companies stay C.
- Modes: **Explore and prepare** (default) and **Application ready**, switched on manually with a confirmation. The tracker records applications, stages, referrals, follow-ups and notes. Outreach templates are drafts you send yourself. Nothing is automated.

---

## 10. Learning psychology rationale

| Mechanic | Why it works | How it's applied |
| --- | --- | --- |
| One mission, not a list | Decision fatigue and choice overload delay starting | The top card names exactly one block and its first action |
| Honest time budgeting | Plans that ignore real time get abandoned | You pick today's minutes; the plan fits them |
| Retrieval practice | Recalling strengthens memory more than re-reading | Blank-editor graded solves, mastery checks, recall cards; recall is 50% of an item's score |
| Spacing | Reviews at growing intervals beat massed study | Lab re-solves at 3/7/21/60 days; lesson recalls at 1/3/7/14/30; recall credit halves after 21 days |
| Interleaving | Mixing problem types improves transfer | Each day mixes SQL, Python and a platform skill |
| Desirable difficulty | Effortful practice sticks | Attempt before reveal; hidden tests; hints make a pass assisted |
| Evidence over time | Time spent is a weak proxy for skill | Mastery counts independent passes, not minutes or video views |
| Feedback on mistakes | Specific error feedback corrects misconceptions | Known-mistake recognition and debriefs with follow-ups |
| Minimum viable day | Habits survive on consistency, not intensity | A 30-minute day still counts and still includes SQL |
| Fresh start, no shame | Missing days triggers "what-the-hell" quitting | The comeback state says nothing is lost; streak freezes; Comeback badge |
| Stable commitments | Plans that shift under you erode trust | Today's plan does not reorder while you work |
| Focus mode | Task-switching costs attention | One block, one timer, no nav |

---

## 11. Gamification design

| Element | Rule | Psychology |
| --- | --- | --- |
| **Streak** | A day counts with any evidence. Every 7 active days earns a freeze (max 2) that covers one missed day. | Loss aversion keeps a chain going; freezes stop one bad day from breaking it. |
| **XP** | Fixed per event (section 5); proof adds +25 per project task; graded passes earn more than ticks. | Small, immediate rewards for effort that counts. Fixed values avoid gaming. |
| **Levels** | level = ⌊√(XP/60)⌋ + 1. Titles: Trainee (1), Pipeline Builder (3), Data Engineer (5), Senior Data Engineer (8), Staff Track (11). | Early levels come fast, later ones slow down. |
| **Badges** | 16 badges, each showing *why* it matters: First step, 7/30-day streak, 10 graded SQL solves, 5 graded Python solves, Hash map fluent, SQL 50 finisher, Shuffle master, Delta Lake, Snowflake ready, DAG author, P1/P2 shipped, First mock, Three mocks, Comeback. | Badges mark real skills, not activity. |
| **Weekly wins** | Lessons, mastery checks, lab solves, problems, re-solves, tasks, minutes, active days. | Progress is visible even when readiness moves slowly. |
| **Milestones** | Evidence goals with no dates: SQL foundations solved without help → Python foundations → SQL interview patterns → Spark and Databricks core checks → P1 shipped with proof → advanced SQL (SCD2, MERGE, rewrites) → P2 shipped → self-check of 75% readiness and 3 scored mocks. Each shows progress only. | Proximal goals without deadline pressure. |

### Colour system

| Colour | Meaning | Used for | Not used for |
| --- | --- | --- | --- |
| Green `#8fe3a8` | Ready ≥ 75 / done | Readiness tiles, done blocks, meters | Decoration |
| Yellow `#f0cf7a` | Building 45-74 / in progress | Partial tasks, attempted problems | Warnings about you |
| Red (soft coral) `#ee9b8a` | Needs focus < 45 | Weak skills and failed tests only | Missed days or streak loss |
| Mint `#bcf4cb` | Action and motivation accent | Primary buttons, XP, timer | Status |
| Neutral greens and greys | Content | Body text, cards | — |

Focus mode uses a near-black neutral (`#0f1311`) with one mint accent. Meters fill in the band colour of their own value. Missing a day never shows red. There are only three status hues, each paired with an icon and a word.

---

## 12. Curriculum and resources

[CURRICULUM.md](CURRICULUM.md) lists everything in order within each skill, generated by `npm run export:curriculum`. It prints no dates and no lab solutions.

- **Graded practice:** 28 SQL problems (8 foundation, 14 intermediate, 6 advanced) across payments, banking, fraud, reconciliation, e-commerce, clickstream, warehousing and data quality: CDC, SCD Type 2, late-arriving upserts, as-of FX joins, gaps and islands, sessionization, funnels, cohorts, percentiles and query rewrites. 15 Python problems (7 foundation, 7 intermediate, 1 advanced): log parsing, CDC dedupe, refund matching, JSON flattening, row validation, merging intervals, sessions, top-K, sliding windows, generator batching, a retry decorator with exponential backoff, an LRU cache and paginated API ingestion with rate limits.
- **Lessons:** 78 (60 Must, 17 Good, 1 Optional) across Python, Spark, Databricks, Snowflake + dbt, AWS and Airflow, including Linux/CLI, Docker, Kafka, Terraform, CI/CD, data-platform design and operations. Each has Read and Watch links, a Code task, a mini project, interview questions, an outcome and a "Mastered when" test; Spark, Databricks and Snowflake lessons add production failures, performance issues and labs.
- **External practice:** 65 DSA days (15 Must, 24 Good, 26 Optional; 156 problem slots, NeetCode 150 order, no LeetCode Premium, Hard always optional) and 36 SQL days (106 slots: 71 LeetCode, 35 DataLemur, including deliberate repeats).
- **Projects:** 25 tasks, 55 hours, P1 lakehouse and P2 warehouse.
- **Resources:** 170 links in `src/data/os/resources.mjs`, mostly official documentation (Python, PostgreSQL, Spark, Databricks, Snowflake, dbt, Airflow, AWS), plus official tutorials, GitHub repositories and practice sites. 183 of 189 checked URLs returned OK on 2026-11-12. Results are in `public/resource-status.json`. Failed or blocked checks are not presented as working.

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

All of these are implemented and covered by tests: `npm test` (106 Node tests) and `npm run test:browser` (20 Playwright tests × desktop and mobile in Edge).

1. Today asks for today's time, and the plan fits the minutes chosen, including 30. The choice is stored and can be changed. No deadline or countdown appears anywhere.
2. The mission card shows what, why, how long, resource, problem, mastered when, and readiness with this week's delta.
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

**Not built (deliberately):** accounts, cloud sync of progress, auto-apply or automated outreach, scraping private platforms, AI-generated scores, and leaderboards.
