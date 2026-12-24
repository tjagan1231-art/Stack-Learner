# Stack - simulated user acceptance testing

**Eight scripted personas, not human participants.** No interviews with learners were conducted. Backgrounds, goals and likely frustrations below are scenario assumptions. Observations are based on browser actions, rendered content and exported state, not invented quotes. A pass means the specified task completed, not that a participant learned the material or was qualified for employment.

## Method and results

The [journey suite](../tests/journeys.spec.mjs) starts a fresh Edge profile per test. The production preview runs on loopback. The app date starts on 24 December 2026, Asia/Kolkata; date changes, synthetic history and interruptions are deliberate. The first run used mobile emulation on the original build. We then repaired the failures, ran the mobile journeys again and repeated them in the desktop and mobile projects. The phone scenario explicitly resizes in both projects. SQL and Python submissions are executed, not stubbed. Some known-correct and known-incorrect answers come from the shipped fixtures so the expected grading result is reproducible.

| Persona | Original production | Repaired production: desktop / mobile | Evidence of success |
| --- | --- | --- | --- |
| 1. Foundation | Pass | Pass / Pass | Guided correction, first independent SQL pass, resumed lesson, no passive mastery |
| 2. SQL-focused | Pass using text search | Pass / Pass | Exact filters, recognized failure, corrected issue, dated independent re-solve |
| 3. Working engineer | Pass | Pass / Pass | Advanced check and persisted incident with an honest first-call record |
| 4. Experienced engineer | Pass | Pass / Pass | Advanced SQL challenge and saved regional recovery design, no fabricated grade |
| 5. Busy professional | **Fail** at stretch step | Pass / Pass | Short restart, completed plan, stable extra lesson, custom budget survives reload |
| 6. Interview candidate | Pass; separate negative checks failed | Pass / Pass | Interrupted panel resumed, coding submission recorded, report stable after reload |
| 7. Mobile only | Pass under emulation; separate short-height issue | Pass / Pass | Both cached engines grade offline; draft and timer survive reload |
| 8. Returning learner | **Fail** at replacement safety check | Pass / Pass | Latest file only, v1 migration, 125 prior dates preserved, continued editing |

The original mobile run passed six of eight acceptance cases. The final cases include **additional** conditions, notably exact filters, coding-round gating, cache inspection and editor geometry. These were not retroactively counted in the original passes. The separate project prerequisite test also failed on the original version, outside the eight-person denominator.

## Individual journeys

### 1. Foundation - 30 minutes

**Profile:** No professional DE experience, basic filtering, limited Python. Wants a first concrete success. Starts from the main action rather than knowing any route. Likely frustration: unfamiliar terminology and not knowing whether Run counts.

**Task and observations:** Chose 30 minutes and Foundation, tried the worked payments table, guessed two rows, saw boundary feedback, corrected to three and selected the strict less-than operator. Followed **Try real SQL**, ran a sample, exported zero attempts, then submitted a correct inclusive-boundary query. Today showed the completed problem. Opened the Python list lesson through Learn, wrote an incorrect prediction, compared it, recorded reading and resumed after reload. Export showed the attempt, first pass and reading event only.

**Decision:** Keep the explanatory boundary prompt and sample-versus-submit distinction. The ordered Learn list now matches prerequisites and partial study is not lost from future practice. Verify understanding with the later check, not a reading tick. The automation did not measure how long a novice takes to learn SQL.

### 2. SQL-focused learner - 60 minutes

**Profile:** Strong SQL fundamentals, weaker Python. Wants targeted query-plan practice, evidence of correction and a delayed retry. Likely frustration: conflating course level with problem difficulty.

**Task and observations:** Set Advanced and a SQL goal. Originally a text query found the one-scan report; there was no exact difficulty or concept selector. On retest, Advanced + Hard + optimization + the report search returned no match. Switching to Medium located the requested challenge. Submitted the documented merchant-loss error, read the notebook, corrected it and returned seven calendar days later through the due list. The solution did not prefill. Submitted independently and checked the resolved notebook entry, concept label and retention/debugging acknowledgments after reload.

**Decision:** Keep level, difficulty, concept and attempt status separate. The first failed attempt still matters; a retained solve did not automatically upgrade the concept beyond Developing.

### 3. Working data engineer - 60 minutes

**Profile:** Three years using SQL, Python and Spark. Wants production debugging instead of repeating introductions. Expects to resume around interruptions. Likely frustration: completing an investigation by guessing.

**Task and observations:** Chose Advanced and Python/Spark. The Python check started at an intermediate challenge. Switched to Interview instead of solving that challenge. Found the slow Spark job, wrote a task-duration/skew hypothesis and reloaded before revealing the clue. Made a wrong root-cause selection, found no repair control, revised the hypothesis, opened another clue and selected the skew explanation. Submitted containment, recombination and verification steps. The case stayed closed after reload; the incorrect first call did not earn the first-call medal.

**Decision:** Keep the hypothesis gate and honest correction history. The revised Spark guidance now distinguishes partition sizing from hot-key work. This test does not indicate that a real cluster was tuned.

### 4. Experienced engineer - 90 minutes

**Profile:** Six-plus years, strong SQL and Spark, aiming for Staff-level architecture and communication. Expects trade-offs, failure handling and measurable constraints. Likely frustration: a queue of beginner work or unearned scores.

**Task and observations:** Selected Expert and projects, started the SQL skill check and verified an Advanced challenge. Moved to Case studio, filtered to system design and chose regional recovery. Wrote a response covering writer fencing, consistent manifests, replay, reconciliation and lag. Revealed the comparison and returned through Notes after reload. The draft persisted and did not create study events.

**Decision:** Preserve the direct Expert path. Added a separate recovery-under-live-traffic walkthrough and a measurable P3 recovery proof. In a separate UI check both scenarios led to distinct outcomes and the throughput lab. This journey sampled advanced entry and design, not months of expert recommendations.

### 5. Busy professional - typically 30 minutes

**Profile:** Unpredictable shifts and missed days. Wants a small restart without forfeiting prior work. Expects an exact time budget, not a backlog penalty.

**Task and observations:** Imported seven prior active days followed by four missed days. Used **Start with one task**, completed a real SQL grade and observed 100% of the short session and a new one-day streak. Pulled a stretch lesson. Originally the first reading tick changed the next forecast lesson and detached the card. A separate 37-minute custom choice also failed browser step validation. Retest kept the one selected card, preserved prior dates, restored Balanced and saved 37 minutes through reload.

**Decision:** Pin a stretch topic by ID, distinguish extras from planned completion and allow whole-minute choices. The weekly defaults and date-rollover test separately checks keyboard entry and the next day's prompt.

### 6. Interview candidate - 60 minutes

**Profile:** Preparing for an upcoming technical interview. Wants SQL coding, system design and actionable follow-ups, without a product-imposed deadline. Likely frustration: a report that rewards an empty attempt.

**Task and observations:** Enabled Interview mode, checked the 14-day Path, selected the SQL Specialist short panel and entered a too-short answer. Left for Today, resumed the exact text, answered the ranking question, received a prompt for detail and addressed the follow-ups. Explained the CDC approach, opened the linked SQL problem, submitted a real solution and returned to the same answer. Marked covered points and one difficult follow-up. The saved report contained a coding score and untested dimensions; reopening it preserved the score.

**Decision:** The original cooperative path worked but the coding turn could have been skipped. The retest requires the grade before advancing. Separate checks rejected blank timed mocks and verified confirmed scoring, expiry and explicit discard. The design task is covered by persona 4, not falsely counted as a second design interview for this profile.

### 7. Mobile-only learner - short sessions, intermittent network

**Profile:** Primarily uses a smartphone, switches orientation and sometimes works offline. Wants to warm engines on Wi-Fi, then finish coding without connectivity. Likely frustration: the on-screen keyboard or sticky controls covering the editor.

**Task and observations:** Opened Practice at 320 x 640, warmed PostgreSQL and Python, verified both runtime families in the engine cache, used Code and rotated to 640 x 320. Saved an unfinished Python function, went offline, reloaded, returned to portrait and submitted the corrected daily-active-users function. Navigated to SQL offline, submitted a query and reloaded a finished timer. On reconnect the export contained both independent passes. A separate 320 x 300 check originally found overlapping controls; the corrected editor fitted between navigation and grading actions.

**Decision:** Focus the actual editor, account for the sticky toolbar and adapt to short viewports. This is mobile emulation, not a physical keyboard, iOS lifecycle, touch accuracy or screen-reader test.

### 8. Returning learner - 120 minutes available

**Profile:** Moving months of existing evidence to a fresh profile. Expects a preview, safe replacement, continued notes and no retroactive rewards. Likely frustration: uncertainty about which backup is selected.

**Task and observations:** Prepared a valid import, then accidentally chose invalid JSON. Initially the earlier confirmation remained available. On retest the rejection removed it. Chose a synthetic version-1 backup missing newer sections, checked the pre-replacement download, reloaded, resumed a Python lesson and edited the restored note. Export after another reload retained all 125 dated events and the old study place. No Lab attempts were invented.

**Decision:** Show the selected filename and evidence counts, invalidate older reads, and protect the previous save. Independent tests exercised a near-limit file, export after a competing tab edit and a recovery download for an unreadable record.

## Remaining human acceptance work

Observe first-time learners without hints from a facilitator, measure comprehension of assistance and estimates, and test real Android/iOS keyboards, orientation, installation, screen readers and intermittent connectivity. Have an experienced reviewer challenge design decisions and inspect project artifacts. These remain unmeasured; no satisfaction rating, interview probability or human feedback is inferred.
