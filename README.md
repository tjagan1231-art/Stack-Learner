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

| Tab | What it does |
| --- | --- |
| **Today** | Asks how much time you realistically have (30, 60, 90, 120 or 180 minutes, or custom) and fits the plan to it. Shows a mission card for the next block, today's blocks with evidence checkboxes, **Focus mode** (one block plus a timer), readiness (Green/Yellow/Red), streak, XP and level, weekly goals, evidence milestones and badges |
| **Practice** | SQL Lab (28 problems graded on PostgreSQL) and Python Lab (15 problems graded on Python 3). Every problem has business context, schema, sample data, expected output, constraints and edge cases. Hidden tests, known-mistake detection, efficiency notes, staged hints and a debrief with follow-up questions. The model solution appears after you pass, or when you explicitly ask for it. Asking before any attempt needs a confirmation and counts as assisted |
| **Path** | A rolling 14-day forecast, re-planned every day from your evidence, plus time by skill. There is no end date |
| **Skills** | SQL, Python, DSA, Spark, Databricks, Snowflake + dbt, AWS, Airflow: a resource kit, and every topic or problem day with its tier, score and planned date (or "Queued") |
| **Build** | P1 (AWS + Databricks + PySpark) and P2 (AWS + Snowflake + dbt + Airflow), with tasks, steps, expected commits and proof of completion |
| **Interview** | Readiness dashboard (graded versus self-reported evidence), mock panels with seven interviewer personas, production incident labs, Interview mode (Must-know only), priorities, recall cards, drills and self-mocks |
| **Career** | Company directory (verified careers links only), your own sourced notes on pay and interviews, a learning-first Explore mode, and an Application-ready mode you switch on yourself, with a tracker |
| **Squad** | Optional study group: live alerts with a chime when friends finish work, today's board for each member, an activity feed, and Share or Watch-only privacy |

On phones, Today, Practice, Skills, Interview and Career are in the bottom bar. Path, Build and Squad are under **More**.

The Skills track also includes focused Must-know lessons for Linux/CLI and shell scripting, Docker, Kafka and event-driven architectures, Terraform/IaC, CI/CD (GitHub Actions with Azure Pipelines and Jenkins concepts), data-platform system design, and operations, monitoring, troubleshooting and performance tuning.

How the plan adapts:

- **No deadline.** Nothing is compressed, dropped or moved to a backlog to meet a date.
- **Your time, today.** The minutes you pick drive today's plan. Future days use your typical weekday and weekend time from Settings (default 120 and 360 minutes).
- **SQL and Python first.** Starting shares are SQL 28%, Python 20%, Spark 14%, DSA 10% and smaller shares for Databricks, AWS, Snowflake and Airflow. Weak skills, and skills you skipped in the last 7 days, get more time. Even a 30-minute day includes SQL.
- **Spaced review.** A solved lab problem comes back for a re-solve after 3, 7, 21 and 60 days. A failed or assisted re-solve brings it back the next day.
- **A stable day.** Today's plan is built from the evidence you had at the start of the day, so ticking blocks never reorders it. Work you do outside the plan appears at the end, marked "Unplanned".
- **Missed days:** the plan re-flows from today. After 3 or more missed days, the app shows a comeback state.
- **Long days:** days with 3 hours or more get a project session. Once you have some evidence, days with 2 hours or more get a weekly mock.

## Data

Everything stays on the device in IndexedDB (`stack-study` / `state` / `current`) unless you join a squad. There is no analytics. Progress is stored as an event list in `state.os.events`, with lab attempts in `state.lab`, mock panels in `state.sim`, incident notes in `state.incidents` and career notes in `state.career`. XP, minutes, streak, readiness, mastery and the plan are all derived from these. Backups from earlier versions still import: missing sections start empty. Export a JSON backup weekly. Imports are validated before anything is replaced.

## Squad (optional)

Friends who join the same squad get a live alert when someone finishes a topic part, a DSA/SQL problem, a project task, the full day plan or a streak milestone (3, 7, 14, 21, 30... days). The Squad tab shows each member's blocks today, minutes, streak, level, XP and readiness.

- **Share** sends those updates and numbers. Notes and proofs never leave the device.
- **Watch only** gets everyone else's updates but shares nothing. The database hides that member's stats and any earlier updates, and others only see a "Watching only" badge.

Alerts arrive while the app is open, on screen or in the background. Everyday wins play a soft two-note chime and big wins (full day, streak) play a four-note rising chime. With Step 1b done, alerts also reach phones and laptops where the app is closed, through the phone's normal notification system.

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

## Verify

```powershell
npm test                 # 106 Node tests: planner, readiness, mastery, SQL and Python graders on real engines, content, panels, incidents, career, intel
npm run lint
npm run build
npm run preview          # then, in another terminal:
npm run test:browser     # 20 Playwright tests x desktop + mobile (Edge), including grading under the production CSP and offline reload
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
