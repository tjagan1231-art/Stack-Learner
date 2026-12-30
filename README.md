# Stack: Data Engineering learning OS

Stack is a mobile-first, offline study app for one goal: become a Data Engineer who can pass strong product-company and GCC interviews **and do the job**. By default there is no end date and no fixed calendar (an optional [60-day sprint](#60-day-sprint) adds one). Each day it asks how much time you have, then tells you:

- what to study or solve now and why it matters
- how long it takes
- which resource to use and which problem to solve
- how you'll know you've mastered it, judged from evidence such as graded solves, not ticks alone
- how interview-ready you are right now, and why

SQL and Python are graded in the browser on real engines: PostgreSQL (PGlite) and Python 3 (Pyodide). Work stays on the device unless you sign in to sync or choose Squad sharing. Deployments with accounts ask guests to sign in after three completed tasks ([details](#sign-in-prompt-for-guests)).

**Already working with data?** Choose **Personalise plan → Advanced** for interview problems or **Expert** for production scenarios, then **Check my skills**. Each track starts with two real tasks and recognises independent passes already in your record. The next recommendation is a gap, a new problem or a transfer exercise, not a hiring judgement. **Foundation** has an optional guided introduction. The default remains Intermediate and existing levels are retained.

- [Set up Supabase sign-in and sync across devices](#accounts-and-sync-optional) (including when to use Resend)
- Product specification (architecture, flows, schema, logic, honesty rules): [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md)
- Stack 2.0 audit and implementation report: [docs/STACK2_AUDIT.md](docs/STACK2_AUDIT.md)
- Release QA: [defects](docs/STACK_QA_AUDIT.md), [test results](docs/STACK_E2E_REPORT.md), [simulated UAT](docs/STACK_UAT_REPORT.md), [curriculum gaps](docs/STACK_CURRICULUM_GAP_AUDIT.md), [defensive checks and open gates](docs/STACK_SECURITY_AUDIT.md), [changes](docs/STACK_CHANGELOG.md)
- Everything the planner can schedule, in order, without dates: [docs/CURRICULUM.md](docs/CURRICULUM.md)

## Start

Node.js 22.12+ and npm:

```powershell
npm ci
npm run build
npm run preview
```

Open http://localhost:4173/. For hot reload, run `npm run dev` (http://localhost:5173/). Offline mode only works in the production build. On first run or **Load now**, the app downloads the selected engine (PostgreSQL about 16 MB, Python about 13 MB) and caches it. Warm both online before travelling.

### Phone

Put the phone on the same Wi-Fi and open the **Network** URL that preview prints. Installing the app and using it offline on a phone needs HTTPS, so for daily use, deploy it (see [Deploy and use with friends](#deploy-and-use-with-friends)) and use **Add to Home Screen**. Progress is stored per browser and per origin. Sign in on each device to use sync, or move a validated JSON backup manually.

## Screens

Six destinations cover daily learning: **Today, Learn, Practice, Projects, Interview, Progress**. Plan forecast, Notes, Career and Squad sit in a quieter secondary group (under **More** on phones). **Search** (Ctrl+K or /) finds lessons, coding problems, concepts, project tasks, incidents, interview questions and your notes.

| Screen | What it does |
| --- | --- |
| **Today** | Greets you and answers what to study, why, how long and how to start. Today's focus, the plan as a short list of steps (revision, learn, practice, interview, build) with minutes, a completion ring, the next step with its reason, and one primary button: **Start learning**, or **Resume** when you left a lesson mid-way. Choose today's time (20, 30, 45, 60, 90, 120 or 180 minutes, or custom). Under *Adjust today's plan*: focus on one skill today, skip a block (it comes back later) and undo. Also: today's completion, consistency (active days this week), a streak that never punishes a missed day, overall mastery, the next topic, **Revision for today**, and **Why this plan** (explained recommendations from your mistakes, weak concepts, due reviews and prerequisites). Focus mode shows one block with a timer |
| **Lesson** (opened from Today, Learn or search) | One step at a time: what you will learn and why it matters, the concept with resources, an example with common production mistakes (when the lesson has them), hands-on practice (with graded problems where they exist), interview questions, and a knowledge check with the key takeaway. Remembers your step for Resume. Notes panel (autosaved, mark important). Focus mode hides navigation and offers an optional 25/5 timer that never interrupts. Opening or reading a lesson is never counted as mastery |
| **Revision** (from Today) | Lessons you studied come back 1 day later, then 3, 7, 14, 30 and 60 days while you recall them well. Recall from memory, reveal the key points, rate Again / Hard / Good / Easy: a miss brings it back tomorrow, hard repeats the gap, easy skips a step. Also links due graded re-solves and recall cards |
| **Learn** | SQL, Python, Modeling & DE core, DSA, Spark, Databricks, Snowflake + dbt, AWS, Airflow, Data platforms and AI data engineering: a resource kit, and every topic or problem day with its tier, score and planned date (or "Queued") |
| **Practice** | 100 SQL and 77 Python problems, including replay-safe CDC and authorised vector ranking. Filter by concept, difficulty, level or status. Jump between Question, Data, Code and Results. Ctrl/Cmd+Enter runs a sample; add Shift to grade against hidden inputs. Hints, hidden-data peeks and explicit reveals mark that day's work assisted. Only an independent pass checks off a graded block. Return on a later day to try from blank. Earlier assisted drafts are kept separately; viewing one uses a hint. The Mistake notebook tracks attempts, suspected causes, retries and independent corrections. |
| **Projects** | Retail lakehouse, orders warehouse, replay-safe parcel stream, governed RAG service and reliable orders platform. Each has a local route, a synthetic CSV, expected results, a failure scenario and an architecture defence. Checklists and attached evidence are separate. These are externally executed projects, not browser-verified deployments. |
| **Interview** | Seven panel personas, 30 production incidents, Case studio (20 modeling and 10 system design cases), 10 further system design briefs in Drills, recall cards and timed self-mocks. **Behavioural** prepares values-based rounds (see [Behavioural rounds](#behavioural-rounds)). Written answers are self-assessed; only the coding problems are graded by an execution engine. |
| **Progress** | Per skill: lessons or topics mastered, graded problems solved, revision results, project proof, strengths, what needs work and the next step. A percentage appears only after 3 pieces of real evidence; until then it says *Not enough evidence yet* and how to get there. Also consistency, weekly wins, milestones, badges and XP |
| **Plan forecast** | A rolling 14-day forecast, re-planned every day from your evidence, plus time by skill. There is no end date unless you start an optional [sprint](#60-day-sprint) |
| **Notes** | Search, mark important, edit and export lesson notes to Markdown. Reopen case drafts here; these are included in full JSON backups, not lesson Markdown. |
| **Career** | India roles for two years of experience, employer links, sourced pay comparisons against a 12+ LPA target, saved jobs, resume preparation and an opt-in application tracker |
| **Squad** | Optional study group: live alerts with a chime when friends finish work, today's board for each member, an activity feed, and Share or Watch-only privacy |

On phones, Today, Learn, Practice, Interview and Progress are in the bottom bar. Projects, Plan forecast, Notes, Career and Squad are under **More**. Settings offers System, Light and Dark appearance and a reduced-motion override. **Learn → Interactive walkthroughs** has 13 step-by-step simulations, including missing CDC deletes and access-aware retrieval. Each of the 109 lessons offers a prediction, worked decision and changed constraint. Scratch predictions are not scored or stored.

The Skills track also includes focused Must-know lessons for Linux/CLI and shell scripting, Git and GitHub (branches, rebase, pull requests, code review), AWS monitoring and alerting (CloudWatch, EventBridge, SNS, data-level alarms), Docker, Kafka and event-driven architectures, Terraform/IaC, CI/CD (GitHub Actions with Azure Pipelines and Jenkins concepts), data-platform system design, and operations, monitoring, troubleshooting and performance tuning.

**Modeling & DE core** is its own track (11 lessons, 9% of starting study time) covering the concepts DE interviews probe directly: OLTP vs OLAP and normalization; dimensional modeling (grain, star vs snowflake schema, fact and dimension patterns, surrogate keys); SCD Types 0/1/2/3/6 with an idempotent SCD2 load; ETL vs ELT, lake vs warehouse vs lakehouse and medallion layers; batch vs streaming, CDC, incremental loads, idempotency and failure recovery; data quality and source-to-target reconciliation; ACID, CAP, partitioning, skew and file formats; governance, lineage, schema evolution and PII; a timed data-modeling case-study round (UPI payments, food delivery, e-commerce returns); and a project deep-dive / STAR / India job-search lesson. The Snowflake track adds a Teradata-to-cloud migration lesson (primary index vs clustering and distribution keys, SET vs MULTISET, BTEQ/FastLoad to COPY or Auto Loader, parallel-run reconciliation) to turn Teradata experience into a migration story.

**Data platforms** covers Lakeflow Connect, CDC recovery, distributed writes, Kafka, governance, Docker, Terraform, CI/CD and measured cloud cost. **AI data engineering** covers document changes, embeddings, pgvector, access-aware RAG, evaluation, MLflow and LLMOps. Use **Personalise plan** to prioritise either goal, or **Adjust today's plan** for one day. Their 30-minute lessons cover small exercises; installation and deployment belong to the projects. The Python exercises grade algorithms, not a hosted connector, broker or model. Existing evidence stays saved; overall percentages can change because the curriculum now spans 11 skills and 40 project tasks.

How the plan adapts:

- **No deadline.** Nothing is compressed, dropped or moved to a backlog to meet a date.
- **Your time, today.** The minutes you pick drive today's plan (as little as 20 minutes still includes SQL). Future days use your typical weekday and weekend time from Settings (default 120 and 360 minutes).
- **SQL and Python first.** Starting shares are SQL 26%, Python 16%, Spark 10%, Modeling & DE core 9%, DSA 7%, Databricks, AWS and Data platforms 6% each, Snowflake and AI data engineering 5% each and Airflow 4%. Weak or neglected skills get more time. A focused day can reserve a whole lesson before smaller blocks; a specialist goal yields once it has received its recent share.
- **Your goal and level.** Goals shift time toward selected skills. Foundation learners get more concept time and no optional lessons. Advanced and Expert prioritise harder problems, preserving the order of prerequisite lessons and scheduling practical checks before recaps. Path shows the forecast versus a guide, not a quota.
- **Session style.** Choose Balanced, Quick practice, Deep work, Revision only, Interview rehearsal, Low energy or Fresh start for today. Short modes cap the workload rather than filling all available time. Returning after a gap? Fresh start favours a familiar solve when one fits.
- **Spaced review.** A solved lab problem comes back for a re-solve after 3, 7, 21 and 60 days; a failed or assisted re-solve brings it back the next day. Same-day repeats do not earn re-solve XP. Due work that does not fit stays eligible in the forecast. Lessons follow the revision ladder above, weak ones first.
- **A stable day.** Today's plan is built from the evidence you had at the start of the day, so ticking blocks never reorders it. Work you do outside the plan appears at the end, marked "Unplanned".
- **Missed days:** the plan re-flows from today. After 3 or more missed days, the app shows a comeback state.
- **Project days:** the AI and platform goals prioritise P4 and P5 respectively in sessions of at least 60 minutes once prerequisites are met. Advanced and Expert can schedule builds from 90 minutes, as can Intermediate on the job-ready goal after five studied lessons or independent solves in total. Pick Interview rehearsal for a mock or short recall drill now.

**Evidence rules.** Finish prerequisite lessons and tasks before adding new project ticks. All three shipped-project medals require proof on every task. In a timed self-mock, answer each question before the timer expires, compare against the examples and confirm your scores. A panel coding turn needs an actual graded submission. A sample, an unfinished attempt or a manual checkbox cannot complete a new mock.

## Badge celebrations

There are 28 badges. A celebration shows the medal, the work that earned it, a related reflection and your next milestone when available. It follows Light, Dark or System appearance. The actions are available immediately, even while the medal settles. **Continue Learning** or Escape returns you to your work. **View Badges** opens the collection in Progress. Filter by category and replay earned medals manually without changing evidence or automatic acknowledgments. Leave a focused workspace to see deferred awards, one at a time.

**Settings → Achievements** controls celebrations (on by default) and the optional chime (off by default). Turning celebrations off does not affect badge criteria or progress. The app respects reduced motion. Existing progress, imported backups and account downloads do not trigger a backlog. The local queue survives offline reloads; your account syncs the IDs already shown or skipped, not the pop-ups themselves.

The 35 reflections are original paraphrases with passage references, stored locally. Sources: [Marcus Aurelius](https://classics.mit.edu/Antoninus/meditations.5.five.html), [Epictetus](https://classics.mit.edu/Epictetus/epicench.html), [Seneca, Letters 13](https://en.wikisource.org/wiki/Moral_letters_to_Lucilius/Letter_13) and [16](https://en.wikisource.org/wiki/Moral_letters_to_Lucilius/Letter_16), [Socrates in Plato's Apology](https://classics.mit.edu/Plato/apology.html), [Aristotle](https://classics.mit.edu/Aristotle/nicomachaen.2.ii.html), Confucius in the Analects [I](https://en.wikisource.org/wiki/The_Chinese_Classics/Volume_1/Confucian_Analects/I) and [II](https://en.wikisource.org/wiki/The_Chinese_Classics/Volume_1/Confucian_Analects/II), and [Laozi, chapters 63–64](https://www.gutenberg.org/ebooks/216).

The [seven portraits](public/mentors/) are historical artists' interpretations, not authenticated likenesses. They are cropped, recoloured and stored in the offline app, with initials if an image cannot load. No external image service is used. Source and rights records on Wikimedia Commons:

| Philosopher | Portrait source | Rights |
| --- | --- | --- |
| Marcus Aurelius | [Giovanni Battista de' Cavalieri, Romanorum imperatorum effigies, 1583](https://commons.wikimedia.org/wiki/File:Antoninus_Marcus_Aurelius.jpg) | CC0 (JPEG) |
| Epictetus | [William Sonmans and Michael Burghers, Enchiridion frontispiece, Oxford, 1715](https://commons.wikimedia.org/wiki/File:Epicteti_Enchiridion_Latinis_versibus_adumbratum_%28Oxford_1715%29_frontispiece_%28cropped%29.jpg) | Public domain |
| Seneca | [Theodoor Galle, portrait of Seneca the Younger, 1605](https://commons.wikimedia.org/wiki/File:Portret_van_Seneca_de_jongere,_door_Theodore_Galle.jpg) | Public domain |
| Socrates | [Thomas Stanley, The History of Philosophy, c. 1655](https://commons.wikimedia.org/wiki/File:Socrates_in_Thomas_Stanley_History_of_Philosophy.jpg) | Public domain |
| Aristotle | [Thomas Stanley, The History of Philosophy, c. 1655](https://commons.wikimedia.org/wiki/File:Aristotle_in_Thomas_Stanley_History_of_Philosophy.jpg) | Public domain |
| Confucius | [Teaching Confucius, attributed to Wu Daozi, Tang dynasty](https://commons.wikimedia.org/wiki/File:Confucius_Tang_Dynasty.jpg) | Public domain |
| Laozi | [Laozi on a water buffalo, 18th-century hanging scroll, British Museum](https://commons.wikimedia.org/wiki/File:Lao_Zi_by_Ikarashi_Shunmei.jpg) | Public domain |

## 60-day sprint

Optional. By default the plan rolls forward with no end date. A sprint gives it a deadline, phases and weekly milestones. Start one from **Plan forecast → Plan a sprint** or **Settings → Learning plan**.

- **Setup:** start date (today by default), length (30, 45, 60 or 90 days), focus (**Job-ready core**, **Interview-focused** or **Company target**, such as Amazon) and weekday and weekend minutes.
- **Feasibility check:** before you start, Stack compares the remaining work (in planner minutes, plus 20% for revision) with the time you have until the end date. If it does not fit, it says so and offers three fixes: **Study more each day**, **Extend the sprint** or **Reduce the scope** (50 SQL and 30 Python labs, one project, six mocks). **What this sprint leaves for later** lists everything deferred with its hours. You can still start anyway.
- **Scope, Job-ready core:** must-know Python, modelling, Spark, Airflow and AWS lessons; 70 SQL and 45 Python Lab passes; the must-know SQL and DSA days; the Retail lakehouse and Customer & orders warehouse projects; in-scope mocks; and 8 STAR stories (or full coverage of a target company's values). The lessons each chosen project depends on are always included, so parts of Databricks and Snowflake/dbt stay in. Deferred: platform, AI, good-to-know lessons, the other three projects and the harder DSA days.
- **Interview-focused:** more DSA, earlier mocks, one project (Retail lakehouse).
- **Company target, Amazon:** all AWS lessons (including Redshift and Kinesis) and the Retail lakehouse. The Snowflake-based warehouse project and the Snowflake and Databricks mocks are deferred. All 16 Leadership Principles need a story by the end of the projects phase.
- **Phases** (as shares of the sprint, so other lengths keep the same shape): SQL and Python foundations (weeks 1–2), Python depth and modelling (week 3), Spark (weeks 4–5), Airflow and AWS (weeks 5–6), projects (weeks 6–7) and mocks plus behavioural practice (week 8 onwards, starting with the behavioural round). Projects start lightly from the Spark phase so both fit.
- **Planner:** the same daily planner runs with the sprint's scope and phase weights. It respects your minutes and keeps lesson prerequisites in order. Missed days re-plan the remaining days automatically. If some project tasks still do not fit, Plan forecast says so.
- **Status:** the header shows **Day 12 of 60** (**12/60** on phones). Plan forecast shows the whole sprint in weeks (the current week open), each phase's **Done when** criteria with live counts, and a pace badge (**On track**, **Ahead by ~N h** or **Behind by ~N h**). Pace uses evidence: graded Lab passes, mastery checks, project tasks with proof and scored mocks count in full; self-reported ticks count half.
- **Controls:** **Pause sprint** (the plan returns to rolling and the end date moves by the paused days), **Extend 7 days** and **End sprint**. When a sprint ends you get a summary and can **Continue with the rolling plan** or **Extend 14 days**.

Nothing here changes study evidence. The sprint is stored as an optional `settings.sprint` (start, days, focus, company, lean, shift, pausedOn, endedOn). It is validated on import, older backups load without it, and sync treats it like other settings (the newer copy wins). Logic lives in [src/os/sprint.mjs](src/os/sprint.mjs) and is tested in `tests/sprint.test.mjs`.

## Behavioural rounds

**Interview → Behavioural** prepares values-based and behavioural rounds:

- **Company prep:** search for a target company (initials avatars; companies you marked in Career are listed first, each with its coverage) to see its published values or leadership principles, the official source (with the date it was read), any official interview guidance, and a coverage ring. Each value is a card with a status chip (**No story**, **N stories** or **Practised**); **Show gaps only** hides covered values. Without a company, 15 universal competencies are used. Career company pages link here with **Prepare behavioural round**.
- **Story bank:** write STAR stories in a five-step editor (Situation → Task → Action → Result → Learned) that saves as you type, and tag each with up to six competencies. A story covers every company value mapped to those competencies. Gentle hints, never blocking, flag answers that say mostly "we" instead of "I", results without a number and situations over about 60 words, and show an estimated speaking time (150 words a minute). An empty bank shows a short guide and a labelled example.
- **Practice:** get a question (gaps first, or **Practise my weakest values**), answer aloud against a large timer with 2- and 3-minute markers (Space starts or pauses, N gives the next question), check the answer against a 7-point STAR list and mark the story as practised. Each story shows when it was last practised.

Company packs (25): Amazon, Visa, Google, Microsoft, Walmart, Goldman Sachs, JPMorgan Chase, Mastercard, PayPal, Morgan Stanley, Stripe, Intuit, Flipkart, Uber, Atlassian, Adobe, Salesforce, LinkedIn, PhonePe, Razorpay, Swiggy, Oracle, Accenture, Deloitte and Comcast. American Express has no pack because no official page listing its values could be verified; it uses the universal framework, as do all other companies.

Rules, enforced by tests in `tests/behavioural.test.mjs`:

- Value names come only from each company's own official pages, with the URL and access date. Summaries are Stack's paraphrase.
- Mapping a value to competencies (and so to practice questions) is Stack's judgement. The 32 practice questions are industry-standard and are never presented as questions a company asked.
- Caveats are shown where they apply, for example that Google's "Ten things we know to be true" is a company philosophy, not a stated interview rubric, and that Razorpay's entries are the focus areas of its Synergy rounds.

Companies update their values: re-read the linked source before an interview. Content lives in [src/data/behavioural.mjs](src/data/behavioural.mjs) and [src/data/behaviouralPacks.mjs](src/data/behaviouralPacks.mjs).

## Data

Use one editing tab per workspace. If another tab saves first, Stack refuses the stale write: export that tab's unsaved work before reloading. Imports use version 1 JSON (maximum 10,000,000 bytes). A new file selection cancels the previous confirmation. A restore first requests a download of the current data; verify that your browser saved it. Sign out before restoring if you do not want the replacement to sync. If saved records cannot be opened, download the originals for recovery before making any changes.

History is **not** a rolling deletion queue. The existing limits are 3,000 attempts, 50 completed panels and 20,000 study events. Export regularly, especially when approaching a limit. Stack rejects an over-limit replacement rather than silently evicting evidence. A backup is a full snapshot, not an incremental archive.

Everything stays on the device in IndexedDB (`stack-study` / `state` / `current`) unless you join a squad or sign in to sync. There is no analytics. Progress is stored as an event list in `state.os.events`, with lab attempts in `state.lab`, mock panels in `state.sim`, incident notes in `state.incidents` and career notes in `state.career` (STAR stories in `state.career.stories`; a deleted story keeps a dated marker so a sync merge cannot restore it). Lesson revision is recorded as events too (`rv:<lesson>` plus `rq:<lesson>:<rating>`); older `rv:` ticks without a rating count as "Good", so earlier progress keeps its schedule. Today-only choices live in `state.os.skip` and `state.os.focus`, lesson notes in `state.notes` (`lesson:<id>`) with flags in `state.noteFlags`, the step you stopped at in `state.lessons`, your name, goal and level in `state.settings`, and an optional sprint in `state.settings.sprint`. XP, minutes, streak, readiness, mastery, revision due dates and the plan are all derived. Backups from earlier versions still import: missing sections start empty and existing settings are kept as saved. Export a JSON backup weekly. Imports are validated before anything is replaced.

## Squad (optional)

Friends who join the same squad get a live alert when someone finishes a topic part, a DSA/SQL problem, a project task, the full day plan or a streak milestone (3, 7, 14, 21, 30... days). The Squad tab shows each member's blocks today, minutes, streak, level, XP and readiness.

- **Share** sends those updates and numbers to the squad. It never shares your notes or proofs with friends.
- **Watch only** is the default for new memberships. It receives updates without sharing progress. The database hides that member's stats and any earlier updates, and others only see a "Watching only" badge.

Alerts arrive while the app is open, on screen or in the background. Everyday wins play a soft two-note chime and big wins (full day, streak) play a four-note rising chime. With Step 1b done, alerts also reach phones and laptops where the app is closed, through the phone's normal notification system.

Each activity is its own notification, so several updates from a friend stack in the notification bar instead of replacing each other. An activity shown by the open app and by the closed-app push shares one tag, so it never appears twice. Alerts queued while a phone is offline are all delivered when it reconnects (kept for up to 12 hours). The system notification appears even while Stack is open on screen, with the in-app toast as well; when notifications are allowed, the phone's notification sound replaces the in-app chime. Only these activities alert: a lesson part, a solved problem or graded Lab, a project task, the full day plan and streak milestones, each once.

## Accounts and sync (optional)

**Do I need a Resend account to enable sign-in? No.** Supabase Auth checks the email and password. Resend is one way for Supabase to **send emails**. Learners register in Stack, not on the Supabase or Resend websites.

| What you want to do | What you need |
| --- | --- |
| Sign in on another device with a confirmed Stack account | Use the same email and password. No email is sent for a normal password sign-in. [Go to the learner steps](#sign-in-and-check-sync). |
| Test registration on your own | Use the exact email listed for you under **Supabase organisation → Team**. The built-in sender works for team addresses only and has a low project-wide hourly limit. |
| Send confirmations, sign-in links or password resets to friends or other learners | The site owner must configure email delivery, even for **one** address outside the team. Use [Resend SMTP](#set-up-resend-smtp) or another [supported email provider](https://supabase.com/docs/guides/auth/auth-smtp). |

Adding someone under **Authentication → Users** does not make them a project team member. Do not give learners dashboard access to receive email. Raising rate limits alone does not remove the recipient restriction.

### Enable email sign-in in Supabase

**Site owner, once:** Open the [Supabase dashboard](https://supabase.com/dashboard) and select the same project Stack uses. If you only want personal sync, you can skip Squad, anonymous sign-ins and push notifications.

1. Go to **Authentication → [Sign In / Providers](https://supabase.com/dashboard/project/_/auth/providers)**. Turn on **Allow new users to sign up** if learners should be able to register. If off, only existing accounts can sign in.
2. Open **Email**, enable the **Email provider**, keep **Confirm email** on and set the minimum password length to at least **8**. Click **Save**. Stack asks for 8–72 characters with a letter and a number.
3. Go to **Authentication → [URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration)**. Set **Site URL** to your deployed Stack address, **not** your Supabase project URL. For example, `https://your-app.netlify.app/`.
4. Under **Redirect URLs**, add these entries one at a time and save. Replace `your-app.netlify.app` with your actual Netlify, Vercel or custom hostname. Keep the four `?auth=` values as shown; do not include `#home`.

   ```text
   https://your-app.netlify.app/?auth=confirm
   https://your-app.netlify.app/?auth=magic
   https://your-app.netlify.app/?auth=recovery
   https://your-app.netlify.app/?auth=upgrade
   ```

   If Stack is hosted in a subfolder, include that path before `?auth=`. For local testing only, also allow `http://localhost:5173/**` for development and `http://localhost:4173/**` for preview.
5. **Enable progress sync:** in **SQL Editor → New query**, paste [supabase/accounts.sql](supabase/accounts.sql) and click **Run**. It is safe to rerun. This creates the private `user_state` table and access rules; it does not enable email delivery.
6. **Connect Stack:** if **Sign in** already appears, the app has a project connection. Otherwise, copy the **Project URL** and **publishable key** (or legacy **anon public** key) from the project's **Connect** dialog. Never use a secret or `service_role` key. Choose one option:
   - **One browser:** in Stack, open **Settings → Sync across devices**, paste the values into **Project URL** and **Anon (public) key**, then click **Connect**. Repeat in each new browser.
   - **All devices:** set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as shown in [Step 2](#step-2-put-the-keys-into-the-app), then [rebuild and redeploy](#part-d-updating-the-app-later). For a hosted build, set both variables in the hosting dashboard before rebuilding.

If you're testing with your own team email, **skip the next section** and [test sign-in](#sign-in-and-check-sync). For other recipients, set up an email provider first.

### Set up Resend SMTP

**Only if you choose Resend.** SMTP is the connection Supabase uses to deliver email. If another provider already handles your Supabase Auth emails, keep it.

1. Create a [Resend account](https://resend.com/) and go to **Domains → Add Domain**. Use a domain or subdomain whose DNS you control, for example `mail.example.com`. Your Stack site can stay on Netlify; a free `netlify.app` address is not a sending domain you own.
2. At your DNS provider, add the exact records Resend shows for sending (SPF and DKIM). Return to Resend and wait for **Verified**. See [domain verification](https://resend.com/docs/add-a-domain).
3. In Resend, go to **API Keys → Create API Key**. Choose **Sending access**, restrict it to the verified domain and copy the key securely.
4. In Supabase, open **Authentication → Notifications → Email → [SMTP Settings](https://supabase.com/dashboard/project/_/auth/smtp)**. Turn on **Enable custom SMTP**, fill in the following and click **Save**:

   | Supabase field | Value |
   | --- | --- |
   | Sender email | `no-reply@mail.example.com` (replace `mail.example.com` with the exact domain you verified) |
   | Sender name | `Stack` |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | The **Resend API key** from step 3, not your login or database password |

5. Test registration with an inbox you control **outside** your Supabase team. Check delivery in Resend and confirmation under **Supabase → Authentication → Users**.

**Keep the Resend key private.** Enter it only in Supabase's SMTP password field, never in Stack, `.env.local`, `VITE_*` variables or source code. Changing SMTP settings alone does **not** require an app rebuild. [Official Resend setup](https://resend.com/docs/send-with-supabase-smtp)

### Sign in and check sync

1. On the device with your progress, open Stack and use **Settings → Export JSON** to save a backup. Then open **Settings → Sync across devices** or click **Sign in** in the header.
2. **New learner:** choose **Register → Create account** with your email and a new Stack password. Open the confirmation link in the **same browser profile on the same device** that requested it. If prompted, sign in with your password. **Existing learner:** choose **Sign in** directly; don't register again.
3. Save a lesson note and wait for **Synced**. If needed, open **Settings → Sync across devices → Sync now**.
4. On your other device, open the same site, sign in with the same Stack account and check that the note appears. Choose **Merge** if both devices have work you want to keep.

**Email me a sign-in link** is for existing accounts only. **Forgot password? → Send reset link** lets you choose a new password. Open the newest link where you requested it; Stack uses [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow), which ties the request to that browser. For delivery issues, see [Common problems](#common-problems).

### How sync works

- **What is uploaded:** your study state (progress and evidence, check-ins, notes, Lab code drafts and solutions, proofs, interview and career records including STAR stories, settings, acknowledged badges and recent reflection references), but not the running timer or deferred celebrations. It goes to one row in your Supabase project's `user_state` table. Database rules (RLS) let only your account read or change that row; Squad sharing stays separate.
- **When:** about 2 seconds after each change while online and signed in, and the app checks for newer data when you sign in and whenever you come back to it. Offline changes are sent when the connection returns.
- **Conflicts:** each save only succeeds over the version this device last saw. If another device saved in between, the app pulls first and merges. The first time an account meets a device with different, unowned progress it asks: **Merge** (all study events and Lab attempts, newer edits for matching drafts and lesson positions, newer copy for matching notes and settings), **Keep this device**, or **Use account data** (downloads a backup of this device first). Data retained from a different signed-in learner is not merged into a new account. Wait for **Synced** before changing systems; separate offline edits to the same text are not collaboratively merged.
- **Squad members:** registering from a device that is already in a squad adds your email to that same identity, so membership and history stay. You then choose a password after confirming the email.
- **Sign out** asks whether to keep or remove the study data on this device. **Delete my account and cloud data** removes the login, the cloud copy and any squad memberships; data on the device stays until you reset it.

Google sign-in is not enabled. The provider list lives in [src/account/auth.mjs](src/account/auth.mjs).

### Sign-in prompt for guests

When the deployment has a Supabase project (built in or pasted), guests try the app first and are then asked to sign in:

| When | What the guest sees |
| --- | --- |
| First completed task, or 10 minutes of active use | **Great job! Your progress matters.** with your real progress (for example "You’ve earned 120 XP, solved 3 labs and kept a 2-day streak."), **Create free account**, **Already have an account? Sign in** and **Maybe later** (puts it off for 24 hours). |
| Returning guest, 24 hours after **Maybe later** | The same invitation again. |
| Third completed task, while online | **Create a free account to keep going**, with no way to dismiss it. **Download a backup of my progress** is always available. |
| Offline, or no Supabase project configured | Nothing. Offline learners are never blocked. |
| Account service unreachable | A notice says the service can’t be reached and that progress is safe, with **Continue without an account for 1 hour**. |
| Signed in | Nothing. |

- On phones (600 px wide or less) the prompt is a bottom sheet; elsewhere it is a centred dialog. It respects reduced motion, puts focus on **Create free account**, and returns focus to where you were when it closes. Badge celebrations wait while it is open, and it waits for them.
- A completed task is a learner action that earns XP (a lesson step, a passing Lab, a review, a mock, a project checklist item). Lab attempts, ratings, imports, restores and account downloads do not count. Ticking the same item off and on again on one day counts once.
- Active time counts only while the page is visible and touched within the last minute.
- The prompt waits for a natural break: never during a Lab problem, a running focus timer, a mock or simulator draft, an open dialog (celebrations go first), Settings, Search, or while a text field has focus.
- Signing in from the prompt uses the normal sync rules above: guest progress is uploaded to an empty account, or you choose **Merge**, **Keep this device** or **Use account data**. Nothing is overwritten silently.
- Counting starts when this version is deployed, so learners with earlier guest progress get the invitation after their next completed task and the requirement after three more.
- The prompt's own record is `stack-signin-prompt` in localStorage on each device. It is not part of the study state, backups or sync. The rules live in [src/account/prompt.mjs](src/account/prompt.mjs).

## Deploy and use with friends

Stack installs from the browser without an app store. Hosting and Squad can use free plans. For [email sign-in](#accounts-and-sync-optional), a sending domain or email provider may cost extra.

| Piece | Cost |
| --- | --- |
| Netlify hosting | Free |
| Supabase (squad sync) | Free plan |
| Closed-app alerts (Supabase Edge Function + Google/Apple push) | Free (free plan includes 500,000 function calls a month) |
| Installing on phones and laptops | Free, from the browser |

The organiser does Part A once. Everyone, including the organiser, does Part B.

### Part A: Organiser (once)

#### Step 1: Create the free database (for squad notifications)

1. Go to [supabase.com](https://supabase.com) and sign up with GitHub or email.
2. Click **New project**:
   - Name: `stack-squad`
   - Database password: anything strong (save it somewhere)
   - Region: **Mumbai** (the region closest to you)
   - Click **Create** and wait about 2 minutes.
3. In the left menu click **SQL Editor** → **New query**.
4. In VS Code, open [supabase/squad.sql](supabase/squad.sql), select all (Ctrl+A), copy, paste it into Supabase and click **Run**. You should see "Success". Running it again is safe.
5. In the left menu click **Authentication** → **Sign In / Providers**, turn on **Allow anonymous sign-ins** and click **Save**. Nobody needs an email or password; each browser gets its own anonymous member ID.
6. Click **Project Settings** (gear icon) → **API** (or **API Keys**) and copy:
   - **Project URL**, for example `https://abcd.supabase.co`
   - **anon public** key (or **publishable** key)

   Never copy the **service_role** or **secret** key. It bypasses every privacy rule, and the app refuses it.

#### Step 1b: Alerts when the app is closed (free, about 10 minutes)

Without this step, friends only get alerts while the app is open. With it, a friend's phone shows the alert even when the app is closed and the phone is locked, as long as it has internet.

1. In the VS Code terminal run:

   ```powershell
   npm run push-keys
   ```

   It prints three lines: `VAPID_PUBLIC_KEY=...`, `VAPID_PRIVATE_KEY=...` and `PUSH_SECRET=...`. Keep this window open. Never share the private key or the secret, and never put them in `.env.local`.
2. In Supabase click **Edge Functions** → **Secrets** and add four secrets (name → value), then **Save**:
   - `VAPID_PUBLIC_KEY` → the public key
   - `VAPID_PRIVATE_KEY` → the private key
   - `PUSH_SECRET` → the secret
   - `VAPID_SUBJECT` → `mailto:` plus your email, for example `mailto:you@gmail.com`
3. Click **Edge Functions** → **Deploy a new function** → **Via Editor**. Name it exactly `squad-push`. Delete the sample code, paste everything from [supabase/functions/squad-push/index.ts](supabase/functions/squad-push/index.ts) and click **Deploy function**.
4. Open the `squad-push` function → **Details** (or **Settings**), turn **off** **Enforce JWT verification** / **Verify JWT** and save. The function checks its own secret instead.
5. Click **Database** → **Webhooks** (click **Enable webhooks** if asked) → **Create a new hook**:
   - Name: `squad_push`
   - Table: `squad_events`, Events: tick **Insert** only
   - Type: **HTTP Request**, Method: **POST**
   - URL: `https://YOUR-PROJECT.supabase.co/functions/v1/squad-push` (your Project URL + `/functions/v1/squad-push`)
   - HTTP Headers: add `x-push-secret` with the `PUSH_SECRET` value
   - Click **Create webhook**.
6. If you ran `squad.sql` before this step existed, run it again (it adds the device table). Then rebuild and redeploy (Part D); friends tap **Update** when the app offers it.
7. Already deployed `squad-push` before alerts were stacked per activity? Open **Edge Functions → squad-push → Code**, replace it with the current [index.ts](supabase/functions/squad-push/index.ts) and click **Deploy**. Until you do, a friend's new alert keeps replacing their previous one.

#### Step 2: Put the keys into the app

7. In VS Code, create a new file named `.env.local` in the project folder, next to `package.json`.
8. Paste this, using your own values:

   ```text
   VITE_SUPABASE_URL=https://abcd.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

9. Save the file. Git ignores `.env.local`. Use only the Supabase **publishable** or **anon public** key in `VITE_SUPABASE_ANON_KEY`. Never use a Supabase secret, `service_role` key or Resend key. Without build-time settings, each browser must connect via **Settings → Sync across devices** or **Squad**.

#### Step 3: Build the app

10. Open the VS Code terminal (Ctrl+`) and run:

    ```powershell
    npm ci
    npm run build
    ```

11. A `dist` folder appears in the project. That folder is your app.

#### Step 4: Put it online for free

12. Go to [app.netlify.com/drop](https://app.netlify.com/drop) and sign up for free.
13. In File Explorer, open the project folder.
14. Drag the `dist` folder onto the Netlify page.
15. Netlify gives you a link such as `https://random-name.netlify.app`.
16. Optional: **Site configuration** → **Change site name**, for example `stack-squad`, giving `https://stack-squad.netlify.app`.
17. Send the link to your friends on WhatsApp.

Any static HTTPS host works (Cloudflare Pages reads `_headers` like Netlify). The app uses `#` links, so no redirect rules are needed. Installing needs the HTTPS link; it does not work from `localhost` on a phone.

**Vercel instead of Netlify:** Vercel ignores `_headers` and reads the same security headers from [vercel.json](vercel.json), so deploy from the project folder, not by uploading `dist`:

1. In the terminal run `npx vercel login`, then `npx vercel` and accept the defaults (Vite, `dist`).
2. In the Vercel dashboard open the project → **Settings** → **Environment Variables** and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the values from Step 2).
3. Run `npx vercel --prod`. Vercel prints a link such as `https://stack-squad.vercel.app`. Run the same command again after every change.

**Using both Netlify and Vercel:** browsers keep local progress, anonymous Squad sessions, installed apps and notification permissions separate for each site. Prefer one link. To switch sites, configure the same Supabase project on both, allow the [email redirects](#enable-email-sign-in-in-supabase) for both and sign in with the same Stack account. Without an account, use **Settings → Export JSON** and import the backup on the new site.

### Part B: Everyone (including the organiser)

#### Step 5: Install it as an app

| Device | Steps |
| --- | --- |
| **Android** | Open the link in **Chrome** → tap ⋮ (top right) → **Install app** → **Install** |
| **iPhone** | Open the link in **Safari** → tap **Share** → **Add to Home Screen** → **Add** |
| **Laptop** | Open the link in **Chrome or Edge** → click the install icon in the address bar → **Install** |

The app icon now sits on your home screen. Always open it from there. On iPhone, notifications only work from the Home Screen app (iOS 16.4 or later).

#### Step 6: Join the squad

1. Open the app and tap the **Squad** tab. If you skipped Step 2, paste the Project URL and anon key and tap **Connect**.
2. Type your name.
3. Choose:
   - **Share my progress**: friends see your updates and daily numbers.
   - **Watch only**: you see your friends and get their alerts, and your progress stays private. Friends see a "Watching only" badge next to your name.
4. **Organiser only:** type a squad name → **Create and get invite code** → **Copy invite** → send it on WhatsApp.
5. **Friends:** paste the invite code (for example `ABCD-1234-EF56`) → **Join**.
6. Tap **Turn on alerts (even when the app is closed)** → **Allow**. The Squad tab then says "Alerts reach this device even when the app is closed."
7. Tap anywhere in the app once so the chime can play. Keep **Chime on**, or tap it to switch to **Chime off**.

### Part C: Daily use

1. Open the app → **Today** → study → tick each block when it is done.
2. Friends get a pop-up and a chime, for example "Ravi solved DSA 1. Two Sum (Easy)".
3. Open the **Squad** tab to see everyone's progress today (blocks, minutes, streak, level, XP, readiness) and the activity feed.

Good to know:

- You can switch between **Share** and **Watch only** at any time. Switching to watch only also hides your earlier updates from the squad.
- **Leave squad** removes you and deletes your squad updates. Your own study progress stays on your device.
- Anonymous Squad sessions are separate per browser. To sync your own study progress, [sign in with the same Stack account](#sign-in-and-check-sync) on each device.
- No internet? Tick as usual. Updates are saved on the device and sent as soon as it is back online, or the next time you open the app online. Friends are alerted at that moment.

Privacy and safety:

- Run only your own trusted practice code, never code from an unknown source. Web Workers keep the UI responsive but are not a hostile-code sandbox. Use synthetic data and keep sensitive information out of the editor and proof fields.
- Squad shares your display name, completion titles and day stats. Watch-only members share no progress with the group. [Private account sync](#how-sync-works) is separate.
- Only squad members can read squad data, enforced by the database (row-level security), not by the app.
- The invite code is the key to the squad. Share it only in a private chat. If a stranger ever appears in the member list, everyone leaves and you create a new squad.
- The app only ever holds the public anon key. Never paste the `service_role` / secret key anywhere; the app refuses it.
- Closed-app alerts are encrypted for the receiving device, so Google and Apple deliver them without being able to read them. Nobody, including squad members, can read the device list.
- Already ran `supabase/squad.sql` before? Run it again once to get the latest protections (it is safe to re-run).

### Part D: Updating the app later

1. Make your changes in VS Code.
2. Run `npm run build`.
3. On Netlify, open your site → **Deploys** → drag the new `dist` folder in.
4. Friends see **"An app update is ready"** → tap **Update**. Their progress is kept.

Redeploying never resets learners' data: progress lives in each browser's IndexedDB and, for signed-in learners, in Supabase, and neither is touched by a new build. Keep the **same site address**: progress is stored per origin, so a new Netlify URL or custom domain starts empty there (learners can sign in to bring their synced copy, or import a backup). Installed apps pick up the update after **Update** or the next restart.

### Common problems

| Problem | Fix |
| --- | --- |
| "Anonymous sign-ins are off" | Redo Step 1, item 5. |
| "Squad tables are missing" | Redo Step 1, items 3-4. |
| "Cannot reach Supabase" | Check the internet connection and the Project URL. Office or college Wi-Fi can block `supabase.co`; try mobile data. Free Supabase projects pause after a period of inactivity, so restore yours from the Supabase dashboard if needed. |
| "This device is no longer in the squad" | This happens after browser data is cleared. Tap **Leave squad**, then join again with the invite code. |
| "This squad is full" | A squad holds up to 10 members. Start a second squad. |
| No install option on iPhone | Use **Safari**, not Chrome. |
| No notification on iPhone | Open the app from the Home Screen icon (iOS 16.4 or later). |
| No chime | Tap the app once after opening it, check that **Chime on** is set, and turn off silent mode. |
| Alerts not coming | Without Step 1b, the app must be open. With Step 1b, check that the Squad tab says "Alerts reach this device even when the app is closed", then see the next rows. |
| Closed-app alerts missing on Android | Chrome settings → Notifications → allow the app's site. Phone Settings → Apps → Chrome → Battery → **Unrestricted**. |
| Alert came silently at night | Do Not Disturb (Android) or Sleep/Focus (iPhone) mutes all apps, including this one. The alert is still on the lock screen in the morning. |
| "Closed-app alerts are not set up on the server yet" | The organiser must finish Step 1b, items 2-4. |
| Webhook runs but nobody gets alerts | Supabase → Edge Functions → `squad-push` → **Logs**. `Forbidden` means the `x-push-secret` header does not match the `PUSH_SECRET` secret. |
| **Sign in** is missing | Connect the Supabase project in **Settings → Sync across devices** or rebuild with the two public settings. [Setup step 6](#enable-email-sign-in-in-supabase). Resend does not control this button. |
| "Email address not authorized" | The built-in sender only emails Supabase team members. [Set up custom SMTP](#set-up-resend-smtp) for other recipients. |
| "Confirm your email first" | On **Sign in**, click **Send the confirmation email again**. This resends a message through the configured provider; it does not require the Resend brand. |
| Confirmation, sign-in or reset email never arrives | Check spam, Supabase Auth logs and your provider's delivery logs. With Resend, check that the sender address matches the verified domain and that custom SMTP is enabled. |
| "Too many attempts" or HTTP 429 | Pause before requesting another link. Check [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits) and your email provider's quota. |
| Email link opens localhost or the wrong site | Check **Site URL** and the four [redirect URLs](#enable-email-sign-in-in-supabase), then request a new email. |
| "This link was opened in a different browser" | Request a new link and open it in the original browser profile, not an email app's embedded browser. If already confirmed, sign in with your password. |
| "Cloud sync tables are missing" | Run [supabase/accounts.sql](supabase/accounts.sql) in the project used by Stack. Signing in and saving progress are separate steps. |
| "Sync paused until you choose" | You closed the question about which data to keep. Open **Settings → Sync across devices** and click **Choose which data to keep**. |

## Stack logo

The **Hidden S** uses two rounded data layers and a folded middle band. The [master SVG](public/brand/stack.svg) pairs the symbol with a custom outlined `stack.` wordmark. The outer transform scales the symbol to 85% beside the lettering; keep it outside the self-contained `mark` group so standalone icons use the full 100-unit canvas. Run `npm run icons` after editing the master, then `npm run build`. The generator creates the [dark-surface lockup](public/brand/stack-dark.svg), [monochrome lockup](public/brand/stack-mono.svg), [standalone marks](public/brand/), browser favicons, Apple touch icon, PWA tiles and transparent notification badge. The 1024 px PNG is for presentation, not precaching.

The header and loading view use the app's theme or the system preference. The installed icon uses mint, jade and emerald on deep forest; the separate Android maskable tile keeps all artwork inside the central 80% circle. The app update refreshes cached artwork. Launcher icon refresh timing depends on the device.

## Verify

```powershell
npm test                 # Node tests: planner, readiness, mastery, badges, SQL and Python graders on real engines, content, panels, incidents, career, intel, account sync
npm run lint
npm run build
npm run preview          # then, in another terminal:
npm run test:browser     # Playwright desktop + mobile (Edge) with `npm run preview` running, including celebrations, grading under the production CSP, offline reload and the full account flow against a mocked Supabase (desktop)
node scripts\verify-workspace.mjs   # slower coverage sweep; optionally append layout, timings or content
npm run export:curriculum   # regenerate docs/CURRICULUM.md
npm run lab:expected        # regenerate the stored expected outputs after editing a SQL problem (tests check them)
npm run verify:resources    # link check (honours robots.txt)
npm.cmd run verify:resources -- --check-only  # check public links without replacing the saved snapshot
npm run verify:careers      # careers-page check -> public/career-status.json (honours robots.txt)
npm run refresh:jobs        # public job boards in src/data/career/boards.mjs -> public/intel/jobs.json
```

Link check on 2026-11-12: 183 of 189 URLs returned OK. Six practice or interview links were blocked or failed to fetch, and the Bash manual's robots check returned 403; blocked checks were not bypassed. YouTube links are channel searches and playlists and were not fetched.

On 2026-12-24, 78 of 86 careers pages loaded; the other eight remain unverified. A successful link check does not confirm vacancies. The refresh read 13 public boards and found 11 India postings. SmartRecruiters results include all returned India pages. The refresh keeps the previous snapshot if a board request fails.

**Career → Market** combines the board snapshot with [manually reviewed examples](./src/data/career/roles.mjs), without counting a posting twice. The review date is separate from the fetch date. Recheck the original posting before acting. Only stated experience bands covering two years count as matches; related tracks such as DataOps and platform support are separate. These are not hiring probabilities. The 12+ LPA minimum is a personal target, not employer pay. Add dated, comparable evidence on the company page; only evidence linked to that posting is shown as its pay.

**Saved jobs → Prepare resume and outreach** starts a keyword comparison from the listed skills. Choose a resume version, then **Prepare tracker entry**. Tracking requires explicit opt-in and **Track it**; a prepared entry starts at *Preparing*, not *Applied*. No message or application is sent.

The engines need `'wasm-unsafe-eval'` in the Content-Security-Policy. [public/_headers](public/_headers), [vercel.json](vercel.json) and `npm run preview` already set it, and nothing else is relaxed.

## Limits

- Readiness and mastery are guides built from your evidence. SQL and Python are graded; other skills use self-reported evidence. Neither is a prediction of interview results or an offer.
- Spoken answers in mock panels and incident labs are judged by you against key points, so honest ticking matters.
- Every question in Stack is AI-written practice unless it shows a source link and a report date. Stack ships no reported company questions yet. You can add the ones you find, with their source, in Career.
- Pay, vacancies and interview patterns are never guessed. They show "Unknown" until you add a sourced figure.
- Some DataLemur questions need a paid plan. Each SQL day also has a free LeetCode problem.
- Hard DSA problems are optional.
- `src/Review.jsx` still provides recall cards and self-mocks. The v1 screens (`Stack.jsx`, `Today.jsx`, `Plan.jsx`, `Mind.jsx`, `Projects.jsx`) and the fixed 88-day schedule were removed.
