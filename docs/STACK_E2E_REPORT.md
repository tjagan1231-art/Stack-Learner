# Stack end-to-end execution report - 24 December 2026

**Final local verification: 313 Node tests passed; 117 Edge browser cases passed, one intentional duplicate skipped, zero failures.** Lint and the production build passed. All eight simulated journeys passed in both browser projects. This is not a hosted release approval. [Defect register](STACK_QA_AUDIT.md) | [Simulated UAT](STACK_UAT_REPORT.md) | [Open assurance gates](STACK_SECURITY_AUDIT.md)

## Environment and repeatability

Windows, Node 22.17.1, npm 11.6.1, Vite 8.4.3, Playwright 1.66.0 and Edge 159.0.4402.78. The installed packages were used. No clean install was attempted in the shared workspace. The app was served on loopback using the development and production scripts, ports 45173 and 44173 respectively. QA builds excluded live Supabase settings. Browser contexts were disposable, with synthetic state and independent IndexedDB databases. The account suite uses its in-memory service and request routing. No personal browser profile was used.

Reproduce from the project root in a disposable copy without live environment settings. Use the documented Node version, install from the lockfile if necessary and make Edge available. The suite writes screenshots under `artifacts`; preserve any earlier evidence before running.

```powershell
npm test
npm run lint
npm run export:curriculum
npm run build
npm.cmd run preview -- --host 127.0.0.1 --port 44173
```

In a second PowerShell terminal:

```powershell
$env:APP_URL = 'http://127.0.0.1:44173'
npm run test:browser
node scripts\verify-workspace.mjs
npm.cmd run verify:resources -- --check-only
```

For development, use `npm.cmd run dev -- --host 127.0.0.1 --port 45173`, point `APP_URL` at that port and run the non-PWA cases. The optional sweep also accepts `timings`, `layout` or `content` to run a single phase. For just the simulated personas: `npm.cmd run test:browser -- journeys.spec.mjs --grep UAT`. The browser runner has one worker. Do not compare cold-load timings while another browser workload is saturating the host.

## Execution ledger

| Run | Measured outcome |
| --- | --- |
| Original Node / lint / production | 292 passed, 0 failed (18.72 s); ESLint clean; production build succeeded (3.10 s). |
| Development smoke | 4/4 desktop: Today, lesson and note persistence, real SQL, real Python. Additional targeted development runs covered fixes, including assisted drafts, projects and the previously failing personas. |
| Original browser suite | 77 passed, 1 skipped (8.2 min). |
| Initial new mobile journeys | 6/8 personas passed. The stretch lesson detached and a rejected second import left the old confirmation active. The additional three-project gate case also failed. |
| Repaired mobile journeys | 15/15 passed at the intermediate checkpoint, including the eight personas, project gates, two tabs, note replacement, preferences, mock expiry, search and Career. |
| Final `npm test` | 313 passed, 0 failed, 0 skipped (37.64 s). Both full grading banks included. |
| Final lint, syntax, editor | `npm run lint` clean. Separate `node --check` pass over 93 `.mjs` files, with changed test scripts checked again. No editor errors reported in the queried workspace files. No dedicated type-check script is configured. |
| Final build | `npm run build` succeeded in 4.84 s. Entry `index-rdpxANtt.js`: 991.81 kB (333.09 gzip); Lab `Lab-pzdieoUA.js`: 734.27 kB (224.47 gzip). 69 precache entries, 3,900.52 KiB. |
| Final `npm run test:browser` | **117 passed / 1 skipped / 0 failed** out of 118 in 18.0 min. The existing three-context account registration/merge/delete test ran on desktop and skipped its second viewport by design. |
| Final optional production sweep | 418 responsive states, 92 lessons, 75 Python lesson-to-lab transitions, 63 external topic-to-lab transitions, 30 case comparisons, 30 incident completions after all clues and 14 panel setups. No page errors, console errors, HTTP errors or non-cancelled request failures observed by this sweep. |
| Regeneration and links | A second export was byte-identical. 632 Markdown links parsed, 571 distinct. The scoped public-resource check verified 210/216; exclusions below. |

### Failures encountered and resolved

- The first PowerShell invocation forwarded preview flags incorrectly. Passing them through `cmd` to npm launched the expected loopback preview. HTTP 200 was verified for the shell and service worker.
- The initial coverage harness used exact text that omitted the worked-decision label and Python's print newline. Corrected the locators and expected output, then completed the sweep. An early lint error in the minute-field extraction was fixed before browser retesting.
- The first expanded 118-case run had 116 passes, one skip and one mobile measurement failure. During a translating dialog animation the browser reported 43.999992 px for a 44 px button. Eight instrumented openings showed exactly 44 x 44 when settled. The test now awaits the animation without lowering the 44 px requirement. Six targeted repetitions passed.
- The next full run had 116 passes, one skip and one next-day PostgreSQL timeout while the cold worker was still loading. The targeted cold-boot check exposed another issue: the editor removed its status card when ready, so the new positive readiness assertion failed four times. The workspace now shows and announces the ready version. Delay injection is limited to the first load; the new day's boot is explicitly verified before grading. The original grade assertion, 30-second grading check and app's 15-second execution limit remain. Four targeted repetitions and the final complete suite passed.

## Test cases and evidence

| ID | Journey or calculation | Observed result |
| --- | --- | --- |
| E01 | Time, session style, planning | 30, 60, 90, 120, 180 and custom 37-minute UI choices exercised. 1,008 fresh forecasts crossed four levels, seven modes and nine budgets (10, 20, 30, 37, 60, 90, 120, 180, 720) starting 2026-12-24, 2028-02-29, 2099-12-27 and 2150-01-02. All 14,112 dates respected available time and project prerequisites. |
| E02 | Queue conservation | On a 365-day test horizon starting 2028-01-03, Foundation scheduled all 341 eligible entries, other levels all 368 each. No missing or duplicated initial items; tasks scheduled and per-skill prerequisite order held. This is a test horizon, not a learning deadline. |
| E03 | Today, Path, revision | Fixed-day order, skipped/extra blocks, focus/escape, time overrides, weak-skill weighting, interview filtering, scheduled reviews, comeback, pull-forward and pre/post-reload state passed. Later-day plans used actual ratings and carried unfitted reviews. |
| E04 | PostgreSQL | 100 references, 24 valid alternatives, 140 documented wrong answers, starter rejection and stored visible outputs. 277 datasets, 177 hidden. Covered nulls, ties, duplicates, missing and empty data, date/counter boundaries, errors, efficiency checks, overlapping jobs and retryable DML. A 5,001-row result was rejected. |
| E05 | Python | Real Pyodide Python 3.14.2: 75 references, 11 alternatives, 92 documented mistakes and starter rejection. 411 tests, 262 hidden. Checked syntax, runtime errors, empty input, nested outputs, learner tests, lazy streams, complexity selections and explicit output truncation. A separate browser run summed 100,000 integers correctly. |
| E06 | Worker recovery | Existing infinite Python loop and a bounded 16-second SQL sleep each produced the 15-second stop message. The next Python print and SQL sample succeeded. A separate cold SQL sample including initialization took 21,267 ms before the stop message; the rebuilt sample table had eight rows. |
| E07 | Assistance and review | Sample alone created no attempt. A hint during SQL grading changed the result to assisted. Explicit solution reveal was exercised separately. Opening an earlier assisted draft counted as help; the independent next-day path started blank. Mistakes reopened on regression; correction and seven-day retention were recorded without awarding a same-day spaced pass. |
| E08 | Learn, notes and search | All 92 predictions, worked decisions, changed constraints and checks reached in Edge. All 75 Python links and 36 SQL + 27 DSA links opened their expected lab IDs. Notes were edited across a filter change and verified in Markdown and JSON. Keyboard search opened a specific recall card and selected panel prompt. |
| E09 | Skills, XP, levels and recognition | Known weighted examples, threshold rounding, decay, manual recall, skipped days and freezes, one-off and review credit, 28 badge definitions, deferred display, replay, activity history and weekly reflection covered. A development check observed zero audio starts before opt-in and four oscillator starts after opt-in, with zero active celebration animations in reduced-motion mode. Actual speaker output was not assessed. |
| E10 | Projects | All three downloadable CSVs matched shipped fixtures. Locked items refused new ticks. Resumed an incomplete task, checked proof separately from completion, then restored prerequisite evidence for the other two projects. First completed and proven task in each project yielded exactly 3/30 = 10% proof. |
| E11 | Fixture reconciliation | Two local data replays produced P1: 2 valid orders, 1 rejected, revenue 30. P2: 4 orders, monthly totals 35 and 20, retention 1/2. P3: 4 unique valid events, 1 duplicate delivery and 1 rejected parcel; A delivered v3, B packed v1. These are synthetic fixture checks, not cloud deployments. |
| E12 | Panels and self-mocks | Seven interviewers x two formats started and explicitly abandoned in Edge. All 14 round sequences and scoring exercised in Node. Full answer-to-report browser paths covered Manager and SQL Specialist short panels, pushback, follow-ups, interrupted answers, real code, key points, untested dimensions and persisted reports. Red-flag penalties and later synced grades were checked in Node. Blank and expired self-mocks could not be scored. |
| E13 | Incidents and cases | All 30 investigations required another hypothesis before each clue and were closed with the correct cause and a written repair. All 30 cases gated the worked comparison. Wrong first-call persistence, correction, full debrief and saved modeling and design drafts were checked separately. Fixture traversal measures workflow correctness, not human reasoning quality. |
| E14 | Career | 74 known employers, 68 recorded successful link checks on 2026-12-04. Existing snapshot: eight boards and one historical result. Saved without applying, checked unknown status, cancelled and confirmed tracker activation, recorded an editable round and inspected an unsent draft. No outgoing write in the journey. Real-time availability, pay and recruiting outcomes remain unknown. |
| E15 | State and recovery | A synthetic 125-day v1 restore retained all dates, place and notes. A 3,000-attempt fixture was 9,696,980 compact bytes vs 10,189,411 pretty-printed. The compact export could be selected for reimport, an oversized 10,000,001-byte replacement was rejected, and both ends of history survived. Verified invalid saved record download without reset and two-tab stale-write refusal. |
| E16 | Account and Squad | Account profiles used an in-memory stand-in. Tested version conflict retries, explicit choices, offline edits, removal safeguards, switching, sync and test-account deletion. New-member Watch only and opt-in toggles made no service request. The summary contract is tested separately from account payloads. |
| E17 | PWA | First-load sample showed no runtime WASM/data requests. Both worker scripts were precached, four large WASM/data assets were outside precache. In a fresh context the two runtime families were found in `stack-engines` and both languages graded after going offline. Updated a live controlled tab from the previous build to `index-rdpxANtt.js`, reloaded offline and recovered the exact note. |

## Responsive, accessibility and performance observations

The 418 states are 17 routes plus Settings and Search, two themes, and 11 viewport sizes: 320 x 568, 360 x 740, 390 x 844, 430 x 932, 768 x 1024, 1024 x 768, 1366 x 768, 1440 x 900, 1920 x 1080, 844 x 390 and 683 x 320. The sweep checked page/dialog horizontal overflow, dialog bounds, sampled naming, mobile target rectangles at the four narrow portrait widths and selected opaque text/background pairs. It found no remaining flags in that sample. It omits cases such as backgrounds with images, gradients or transparency. Keyboard actions included Tab, Escape, Ctrl+K, Enter, editor shortcuts, medal focus return and dialog navigation.

At 320 x 300 while editing, the old editor occupied y=144-364 with sticky controls starting at 239. After the change the toolbar ended at 58, the editor occupied 76-208 and controls occupied 221-282. On a 390 px phone the real hit test for Load now succeeded at y=383 with the grading bar at 714; full-page screenshots can layer sticky elements at their original scroll positions. These are not physical keyboard tests or a WCAG audit.

**Cold Edge laboratory measurements, milliseconds.** Three fresh contexts per width, service workers blocked to measure cold loading. Home includes navigation through visible mission; studio measures opening a SQL problem; fill is a Playwright fill operation; first runs include engine boot. Medians below are not field Web Vitals or input latency percentiles.

| Width | Home | Studio | Fill | First SQL sample | First Python run |
| --- | ---: | ---: | ---: | ---: | ---: |
| 390 | 442 | 344 | 43 | 5,125 | 7,042 |
| 1366 | 396 | 360 | 28 | 4,871 | 11,586 |

An earlier parallel workload produced cold Python times up to 100,659 ms. The final isolated measurements are **not** proof of an engine speedup. Warm both languages before travel. Large bundle warnings persist: the initial JS and lazy Lab chunks exceed Vite's 500 kB guide. Dependency externalization and direct-eval warnings also remain visible; the existing deployment policy was not loosened.

For a repeatable CPU comparison, create 3,000 distinct consecutive prior dates with one `rv:cards` event each ending the day before 2026-12-24. In Node time three calls each to `indexEvents(os, date)` and `today(state, date)` using `performance.now()`. Median indexing fell from 87.7 to 2.6 ms and Today from 432.8 to 16.8 ms after removing repeated array copies and sorts. This measures the synthetic history, not every profile.

## Limitations and manual completion

- The scoped public checker left LeetCode SQL 50 and Top 150 unverified (403); StrataScratch, NeetCode roadmap and practice, and the Bash manual failed to fetch. Respect robots rules. Check those links manually in a normal browser, including whether the expected exercise is freely accessible. YouTube and every individual external problem page were not live-fetched. The saved status file and job snapshot were preserved.
- For a real-device check, install the approved HTTPS build on Android Chrome and iOS Safari. Warm both engines, rotate during editing, use the native keyboard, then reload offline, grade, export and update. Repeat key journeys with TalkBack/VoiceOver, larger text and motion reduction. Check audio audibility separately.
- Use an approved disposable Supabase project, two accounts and two devices for live email, session, sync, Squad, notifications and privacy sign-off. See [outstanding deployment checks](STACK_SECURITY_AUDIT.md). Neither a security certification nor live service validation was performed.
- Run P1-P3 with actual external tools and retain test output, offsets, plans, recovery measurements and reconciled results per the [curriculum](CURRICULUM.md). Local fixture checks are not Spark, Kafka, AWS, Databricks, Airflow, dbt or Snowflake certification.
- Re-run public career and job refresh scripts only when a new snapshot is desired. Confirm dates and availability against the official source. No automated application or contact was performed.
