# Stack: Data Engineering learning OS

Stack is a mobile-first, offline study app for one goal: become a Data Engineer who can pass strong product-company and GCC interviews **and do the job**. There is no end date and no fixed calendar. Each day it asks how much time you have, then tells you:

- what to study or solve now and why it matters
- how long it takes
- which resource to use and which problem to solve
- how you'll know you've mastered it, judged from evidence such as graded solves, not ticks alone
- how interview-ready you are right now, and why

SQL and Python are graded in the browser on real engines: PostgreSQL (PGlite) and Python 3 (Pyodide). Nothing leaves the device.

- Product specification (architecture, flows, schema, logic, honesty rules): [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md)
- Stack 2.0 audit and implementation report: [docs/STACK2_AUDIT.md](docs/STACK2_AUDIT.md)
- Everything the planner can schedule, in order, without dates: [docs/CURRICULUM.md](docs/CURRICULUM.md)

## Start

Node.js 22.12+ and npm:

```powershell
npm ci
npm run build
npm run preview
```

Open http://localhost:4173/. For hot reload, run `npm run dev` (http://localhost:5173/). Offline mode only works in the production build. The first time you open a SQL or Python problem, the app downloads its engine (PostgreSQL about 16 MB, Python about 13 MB) and caches it. After that, practice works offline too.

### Phone

Put the phone on the same Wi-Fi and open the **Network** URL that preview prints. Installing the app and using it offline on a phone needs HTTPS, so for daily use, deploy it (see [Deploy and use with friends](#deploy-and-use-with-friends)) and use **Add to Home Screen**. Progress is stored per browser and per origin. To move it, use Settings → Export JSON, then import on the other device.

## Screens

Six destinations cover daily learning: **Today, Learn, Practice, Projects, Interview, Progress**. Plan forecast, Notes, Career and Squad sit in a quieter secondary group (under **More** on phones). **Search** (Ctrl+K or /) finds lessons, coding problems, concepts, project tasks, incidents, interview questions and your notes.

| Screen | What it does |
| --- | --- |
| **Today** | Greets you and answers what to study, why, how long and how to start. Today's focus, the plan as a short list of steps (revision, learn, practice, interview, build) with minutes, a completion ring, the next step with its reason, and one primary button: **Start learning**, or **Resume** when you left a lesson mid-way. Choose today's time (20, 30, 45, 60, 90, 120 or 180 minutes, or custom). Under *Adjust today's plan*: focus on one skill today, skip a block (it comes back later) and undo. Also: today's completion, consistency (active days this week), a streak that never punishes a missed day, overall mastery, the next topic, **Revision for today**, and **Why this plan** (explained recommendations from your mistakes, weak concepts, due reviews and prerequisites). Focus mode shows one block with a timer |
| **Lesson** (opened from Today, Learn or search) | One step at a time: what you will learn and why it matters, the concept with resources, an example with common production mistakes (when the lesson has them), hands-on practice (with graded problems where they exist), interview questions, and a knowledge check with the key takeaway. Remembers your step for Resume. Notes panel (autosaved, mark important). Focus mode hides navigation and offers an optional 25/5 timer that never interrupts. Opening or reading a lesson is never counted as mastery |
| **Revision** (from Today) | Lessons you studied come back 1 day later, then 3, 7, 14, 30 and 60 days while you recall them well. Recall from memory, reveal the key points, rate Again / Hard / Good / Easy: a miss brings it back tomorrow, hard repeats the gap, easy skips a step. Also links due graded re-solves and recall cards |
| **Learn** | SQL, Python, Modeling & DE core, DSA, Spark, Databricks, Snowflake + dbt, AWS, Airflow: a resource kit, and every topic or problem day with its tier, score and planned date (or "Queued") |
| **Practice** | SQL Lab (30 problems graded on PostgreSQL, including grain/fan-out and SCD2 fact-load lookups) and Python Lab (15 problems graded on Python 3). Every problem has business context, schema, sample data, expected output, constraints and edge cases. Hidden tests, known-mistake detection, efficiency notes, staged hints and a debrief with follow-up questions. An unassisted pass on **Submit for grading** automatically marks the step done on Today. Running the sample doesn't count. A graded attempt that doesn't qualify is labeled **Attempted** or **Passed with help** on Today. The model solution appears after you pass, or when you explicitly ask for it. Asking before any attempt needs a confirmation and counts as assisted. Help (hints, peeked hidden data, the solution) only counts for the day you used it: on a later day the problem reopens from a blank editor with a fresh clock |
| **Projects** | P1 (AWS + Databricks + PySpark) and P2 (AWS + Snowflake + dbt + Airflow), with tasks, steps, expected commits and proof of completion |
| **Interview** | Readiness by round (graded versus self-reported evidence), mock panels with seven interviewer personas, 8 production incident labs (duplicate revenue on retry, Spark skew, Snowflake credits, missed late rows, JSON contract drift, a non-sargable slow query, a UTC vs IST source-to-target mismatch, a half-written file loaded downstream), Interview mode (Must-know only), priorities, recall cards, drills and self-mocks |
| **Progress** | Per skill: lessons or topics mastered, graded problems solved, revision results, project proof, strengths, what needs work and the next step. A percentage appears only after 3 pieces of real evidence; until then it says *Not enough evidence yet* and how to get there. Also consistency, weekly wins, milestones, badges and XP |
| **Plan forecast** | A rolling 14-day forecast, re-planned every day from your evidence, plus time by skill. There is no end date |
| **Notes** | All lesson notes: search, important-only filter, edit, and export to Markdown |
| **Career** | Company directory (verified careers links only), your own sourced notes on pay and interviews, a learning-first Explore mode, and an Application-ready mode you switch on yourself, with a tracker |
| **Squad** | Optional study group: live alerts with a chime when friends finish work, today's board for each member, an activity feed, and Share or Watch-only privacy |

On phones, Today, Learn, Practice, Interview and Progress are in the bottom bar. Projects, Plan forecast, Notes, Career and Squad are under **More**.

The Skills track also includes focused Must-know lessons for Linux/CLI and shell scripting, Git and GitHub (branches, rebase, pull requests, code review), AWS monitoring and alerting (CloudWatch, EventBridge, SNS, data-level alarms), Docker, Kafka and event-driven architectures, Terraform/IaC, CI/CD (GitHub Actions with Azure Pipelines and Jenkins concepts), data-platform system design, and operations, monitoring, troubleshooting and performance tuning.

**Modeling & DE core** is its own track (11 lessons, 10% of starting study time) covering the concepts DE interviews probe directly: OLTP vs OLAP and normalization; dimensional modeling (grain, star vs snowflake schema, fact and dimension patterns, surrogate keys); SCD Types 0/1/2/3/6 with an idempotent SCD2 load; ETL vs ELT, lake vs warehouse vs lakehouse and medallion layers; batch vs streaming, CDC, incremental loads, idempotency and failure recovery; data quality and source-to-target reconciliation; ACID, CAP, partitioning, skew and file formats; governance, lineage, schema evolution and PII; a timed data-modeling case-study round (UPI payments, food delivery, e-commerce returns); and a project deep-dive / STAR / India job-search lesson. The Snowflake track adds a Teradata-to-cloud migration lesson (primary index vs clustering and distribution keys, SET vs MULTISET, BTEQ/FastLoad to COPY or Auto Loader, parallel-run reconciliation) to turn Teradata experience into a migration story.

How the plan adapts:

- **No deadline.** Nothing is compressed, dropped or moved to a backlog to meet a date.
- **Your time, today.** The minutes you pick drive today's plan (as little as 20 minutes still includes SQL). Future days use your typical weekday and weekend time from Settings (default 120 and 360 minutes).
- **SQL and Python first.** Starting shares are SQL 28%, Python 18%, Spark 12%, Modeling & DE core 10%, DSA 8% and smaller shares for Databricks, AWS, Snowflake and Airflow. Weak skills, and skills you skipped in the last 7 days, get more time. Even a 30-minute day includes SQL.
- **Your goal and level.** In Settings choose a goal (job-ready, interviews, SQL, Python and PySpark, AWS, projects, or revision) and a level. Goals shift time toward their skills; *projects* adds project sessions from 90-minute days; *revision* gives revision up to half the day; *interviews* runs mocks every 4 days. Beginners do not get optional topics, and lesson steps give them more concept time. Prerequisite order never changes.
- **Spaced review.** A solved lab problem comes back for a re-solve after 3, 7, 21 and 60 days; a failed or assisted re-solve brings it back the next day. Lessons follow the revision ladder above, weak ones first.
- **A stable day.** Today's plan is built from the evidence you had at the start of the day, so ticking blocks never reorders it. Work you do outside the plan appears at the end, marked "Unplanned".
- **Missed days:** the plan re-flows from today. After 3 or more missed days, the app shows a comeback state.
- **Long days:** days with 3 hours or more get a project session. Once you have some evidence, days with 2 hours or more get a weekly mock.

## Data

Everything stays on the device in IndexedDB (`stack-study` / `state` / `current`) unless you join a squad or sign in to sync. There is no analytics. Progress is stored as an event list in `state.os.events`, with lab attempts in `state.lab`, mock panels in `state.sim`, incident notes in `state.incidents` and career notes in `state.career`. Lesson revision is recorded as events too (`rv:<lesson>` plus `rq:<lesson>:<rating>`); older `rv:` ticks without a rating count as "Good", so earlier progress keeps its schedule. Today-only choices live in `state.os.skip` and `state.os.focus`, lesson notes in `state.notes` (`lesson:<id>`) with flags in `state.noteFlags`, the step you stopped at in `state.lessons`, and your name, goal and level in `state.settings`. XP, minutes, streak, readiness, mastery, revision due dates and the plan are all derived. Backups from earlier versions still import: missing sections start empty and existing settings are kept as saved. Export a JSON backup weekly. Imports are validated before anything is replaced.

## Squad (optional)

Friends who join the same squad get a live alert when someone finishes a topic part, a DSA/SQL problem, a project task, the full day plan or a streak milestone (3, 7, 14, 21, 30... days). The Squad tab shows each member's blocks today, minutes, streak, level, XP and readiness.

- **Share** sends those updates and numbers. Notes and proofs never leave the device.
- **Watch only** gets everyone else's updates but shares nothing. The database hides that member's stats and any earlier updates, and others only see a "Watching only" badge.

Alerts arrive while the app is open, on screen or in the background. Everyday wins play a soft two-note chime and big wins (full day, streak) play a four-note rising chime. With Step 1b done, alerts also reach phones and laptops where the app is closed, through the phone's normal notification system.

## Accounts and sync (optional)

An email account backs up your progress and carries it to your other devices. It is never required: signed out, and offline, the app works exactly as before. Open **Settings → Sync across devices** (or the **Sign in** pill in the header) to register, sign in, get an email sign-in link or reset your password.

- **What is uploaded:** your whole study state (progress and evidence, check-ins, notes, Lab code drafts and solutions, proofs, interview and career records, settings), but not the running timer. It goes to one row in your Supabase project's `user_state` table. Database rules (RLS) let only your account read or change that row; Squad sharing stays separate.
- **When:** about 2 seconds after each change while online and signed in, and the app checks for newer data when you sign in and whenever you come back to it. Offline changes are sent when the connection returns.
- **Never silently overwritten:** each save only succeeds over the version this device last saw. If another device saved in between, the app pulls first and merges. The first time an account meets a device that already has different progress, it asks: **Merge** (all study events and Lab attempts from both, newer copy for settings and drafts), **Keep this device**, or **Use account data** (downloads a backup of this device first). Everything pulled is validated like an imported backup before it is used.
- **Squad members:** registering from a device that is already in a squad adds your email to that same identity, so membership and history stay. You then choose a password after confirming the email.
- **Sign out** asks whether to keep or remove the study data on this device. **Delete my account and cloud data** removes the login, the cloud copy and any squad memberships; data on the device stays until you reset it.

### Organiser setup (once, about 5 minutes)

Uses the same Supabase project and keys as Squad (Step 1 and Step 2 below). Only the anon/publishable key ever goes into the app; never the `service_role` or secret key.

1. In Supabase click **SQL Editor** → **New query**, paste everything from [supabase/accounts.sql](supabase/accounts.sql) and click **Run**. Running it again is safe.
2. **Authentication** → **Sign In / Providers** → **Email**: turn on **Enable Email provider** and **Confirm email**. Set the minimum password length to **8** (the app asks for 8+ characters with a letter and a number).
3. **Authentication** → **URL Configuration**:
   - **Site URL:** your Vercel address, for example `https://your-app.vercel.app`
   - **Redirect URLs**, add each of these: `https://your-app.vercel.app/**`, `http://localhost:5173/**` (`npm run dev`) and `http://localhost:4173/**` (`npm run preview`). Email links return to the page with `?auth=confirm`, `magic`, `recovery` or `upgrade`, and the app shows the matching message.
4. Supabase's built-in email sender only allows a few emails an hour. For more than a handful of friends, set up custom SMTP under **Authentication** → **Emails** → **SMTP Settings**, or raise the limits under **Rate Limits**.
5. Rebuild and redeploy (Part D). No new environment variables are needed, and the existing Content-Security-Policy already allows `*.supabase.co`.

Email links use the secure PKCE flow, so open them in the same browser that asked for them. A link opened elsewhere still confirms the email; just sign in with your password. Google sign-in is not enabled yet; `SOCIAL_PROVIDERS` in [src/account/auth.mjs](src/account/auth.mjs) is the hook for it.

## Deploy and use with friends

Everything here is free: no Play Store and no App Store. The app installs straight from the browser and works like a normal app, with its own home-screen icon, full-screen view and offline study.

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

#### Step 2: Put the keys into the app

7. In VS Code, create a new file named `.env.local` in the project folder, next to `package.json`.
8. Paste this, using your own values:

   ```text
   VITE_SUPABASE_URL=https://abcd.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

9. Save the file. Git ignores `.env.local`. The anon key is designed to be public; the database rules protect the data. If you skip this step, every friend has to paste the URL and key in the Squad tab instead.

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

**Using both Netlify and Vercel:** both can stay set up, and both talk to the same squad. Each link is a separate site to the browser, though: progress, squad membership, closed-app alerts and the installed app don't carry over between them, and opening the other link makes you a second member. Pick one link that everyone installs and uses daily. If you switch, use Settings → Export JSON and import on the new link. Redeploy to both after every change so neither falls behind.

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
- Each browser is a separate member. Your phone and laptop count as two members, and study progress does not sync between them.
- No internet? Tick as usual. Updates are saved on the device and sent as soon as it is back online, or the next time you open the app online. Friends are alerted at that moment.

Privacy and safety:

- The app runs inside the browser's sandbox. It cannot read files, photos, contacts, location, camera or microphone, and the site's security headers ([public/_headers](public/_headers)) block all of them plus scripts from other sites.
- The only data that leaves a device: the name you type, what you completed (titles like "solved DSA 1. Two Sum") and your day stats. Watch-only members send no progress at all. Use a nickname, not your full name.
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
| "Cloud sync tables are missing" | Run [supabase/accounts.sql](supabase/accounts.sql) (Accounts and sync, item 1). |
| Confirmation or reset email never arrives | Check spam. The built-in sender allows only a few emails an hour ("Too many attempts"); wait, or set up custom SMTP. |
| Email link opens the wrong site or says "redirect URL not allowed" | Add the address to **Redirect URLs** (Accounts and sync, item 3). |
| "This link was opened in a different browser" | Open the link in the browser where you asked for it, or sign in with your password. |
| "Sync paused until you choose" | You closed the question about which data to keep. Open **Settings → Sync across devices** and click **Choose which data to keep**. |

## Verify

```powershell
npm test                 # 141 Node tests: planner, readiness, mastery, SQL and Python graders on real engines, content, panels, incidents, career, intel, account sync (merge, conflict choice, validation of pulled data)
npm run lint
npm run build
npm run preview          # then, in another terminal:
npm run test:browser     # 27 Playwright tests x desktop + mobile (Edge), with `npm run preview` running, including grading under the production CSP, offline reload and the full account flow against a mocked Supabase (desktop)
npm run export:curriculum   # regenerate docs/CURRICULUM.md
npm run lab:expected        # regenerate the stored expected outputs after editing a SQL problem (tests check them)
npm run verify:resources    # link check (honours robots.txt)
npm run verify:careers      # careers-page check -> public/career-status.json (honours robots.txt)
npm run refresh:jobs        # public job boards in src/data/career/boards.mjs -> public/intel/jobs.json
```

Link check on 2026-11-12: 183 of 189 URLs returned OK. Six practice or interview links were blocked or failed to fetch, and the Bash manual's robots check returned 403; blocked checks were not bypassed. YouTube links are channel searches and playlists and were not fetched.

Careers check on 2026-12-04: 68 of 74 careers pages loaded. Pages that refused automated checks (Uber, Indeed, American Express, EPAM, LTIMindtree) or whose robots.txt disallows them (Zomato) are shown as unverified, not as broken. Job refresh on the same day read 8 confirmed public boards and found 1 opening with a data-engineering title in an Indian location. Most large employers run their own careers systems, so Stack links to them instead of listing their openings.

The engines need `'wasm-unsafe-eval'` in the Content-Security-Policy. [public/_headers](public/_headers), [vercel.json](vercel.json) and `npm run preview` already set it, and nothing else is relaxed.

## Limits

- Readiness and mastery are guides built from your evidence. SQL and Python are graded; other skills use ticks you report yourself. Neither is a prediction of interview results, and neither guarantees an offer or a 15-25 LPA package.
- Spoken answers in mock panels and incident labs are judged by you against key points, so honest ticking matters.
- Every question in Stack is AI-written practice unless it shows a source link and a report date. Stack ships no reported company questions yet. You can add the ones you find, with their source, in Career.
- Pay, vacancies and interview patterns are never guessed. They show "Unknown" until you add a sourced figure.
- Some DataLemur questions need a paid plan. Each SQL day also has a free LeetCode problem.
- Hard DSA problems are optional.
- `src/Review.jsx` still provides recall cards and self-mocks. The v1 screens (`Stack.jsx`, `Today.jsx`, `Plan.jsx`, `Mind.jsx`, `Projects.jsx`) and the fixed 88-day schedule were removed.
