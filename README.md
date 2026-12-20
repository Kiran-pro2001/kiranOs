# KiranOS

A local-first personal execution system for Kiran Kumar. Start with the time and energy available after waking, approve a realistic plan, then compare what happened with what moved the mission forward.

**Status** — Phase 5 includes Today, Calendar, Inbox, Routines, Goals and Sprints, History and Settings. The product documents also describe future functionality.

## Run on Ubuntu

Use Node.js 20.19 or newer in the 20.x line and npm 10 (tested with Node 20.20.2 and npm 10.8.2). Install Python 3, make and g++ if npm needs to compile the native SQLite binding. From this directory run

```bash
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). Stop with Ctrl+C. After setup only `npm start` is needed. Rebuild after client changes and restart after server changes. One local process serves the Vite bundle and API. Network access is needed for initial dependency installation. Runtime requires no external service.

For a disposable example run `npm run demo` after building. Open [http://127.0.0.1:4319](http://127.0.0.1:4319). Each launch uses a new temporary directory and illustrative tasks. Never enter private data there.

## Using Today

1. Open a day with explicit dates for wake and bedtime in Asia/Kolkata. For an overnight day, enter tomorrow’s date for bedtime. Last sleep start is optional. Set a personal sleep target in Settings to flag short sleep and protect recovery minutes. Unknown sleep earns no extra credit.
2. Enter tasks with **Add task**. The execution date is the wake date, even for a fixed time after midnight. Select the task title to edit or archive it. Use the subtask count to expand the checklist. Press / on Today or Inbox for quick capture.
3. **Replan** previews the remaining day. Review exclusions before approving. Edits never silently regenerate the plan. Fixed times use preferred length. The reserve rounds up to a minute. The flexible budget includes flexible work already planned. The timer uses the approved allocation when available, otherwise preferred time.
4. Start manually, pause, resume, stop or finish. Overtime never interrupts work. Correct minutes and seconds in the time log. Restarts count wall time while running, including laptop suspension. Pause first or correct on return.
5. Close the day with actual sleep start. History keeps plan versions and actual sessions. Unfinished one-off work stays in Inbox. Unfinished routine occurrences go to Routines for review.

## Storage and privacy

The default database is `~/.local/share/kiran-os/kiran.sqlite`. Override the data directory with `KIRANOS_HOME` outside the checkout. Use `PORT` to change the loopback port. No authentication or encryption is provided. Use a trusted local account and keep the directory, downloads and backups private.

The service writes a verified versioned JSON snapshot in `backups/` once per IST date at the first check with saved data (startup, writes and each minute). Default retention is seven calendar days. Backups do not run while stopped. Use Settings to export the latest data or restore a KiranOS JSON file up to 50 MB. Restore validates the checksum and records, makes a separate before-restore copy, then replaces records transactionally. Safety copies are retained until manually removed. Keep a second copy off the laptop for disk failure.

## Development and checks

```bash
npm run lint
npm test
npm run build
npm run test:browser
```

Browser testing needs Google Chrome installed and port 4318 free. Domain, SQLite and Chrome tests use disposable local data. Run `npm run format` for Prettier. Source is split into `src/ui`, `src/domain`, `src/scheduling`, `src/api` and `src/persistence`. The service applies numbered SQLite migrations on startup. Version 1 stores JSON records in days, tasks, sessions and plans tables with a revisioned profile, foreign keys and unique open-day and open-session constraints.

## Adaptive routines and planning

- Open **Routines** to create a template or customize a starter. Examples are disabled by default. Choose **Enable automatic generation** before saving or enable later. Opening or editing a day generates due occurrences. Template edits leave existing occurrences alone.
- Use **Weekdays** to choose individual days, **Weekly** for the anchor weekday, **Monthly** or **Annual** for matching dates, and **Custom** for every N days. Fixed times use civil dates within the wake-to-bed interval, including after midnight. Flexible activities use the wake date.
- Mode names match exactly. Try the optional Employment example for Job mode. Its editable 720 minutes include commute, lunch and breaks. Set a fixed time for a known shift. The Founder work and Technical learning examples offer shorter Job bounds. Use the Break category for planned breaks. Choose a fixed time to protect a particular slot.
- On Today, edit a task and expand **Scheduling and outcomes** to set energy, alignment, split permission, prerequisites, backlog group, target and reminder lead time. Choose one or more **Linked goals** in the task or routine editor. Log output independently of completion. Each submission adds a measurement and may create a follow-up in Inbox.
- **Replan** shows before and after times. Adjust the proposed starts and check Lock to retain a placement. A lock applies to all parts of a split. Use Stop between fragments and Finish when the whole task is complete. Only Replan runs the full search. An early finish can move a single eligible approved block forward without starting a timer.
- **Interruption** records an appointment, extra event time or opportunity. Use the original end for an extension. Check Already finished to record elapsed time for an untracked interval. Avoid recording the same time again when a timer is already covering it. Review conflicts and choose Replan explicitly.
- **Postpone** on a routine occurrence offers later today, a future date, skip or template revision. A future move can collide with the next occurrence. Review the two tasks explicitly. Review missed occurrences from Routines and past decisions in History.

## Goals and Sprints

1. Open **Goals** and select Sprint, Weekly, Monthly, Quarterly, Annual or Five-year vision. Use the date, arrows or **Current** to browse periods. The roadmap links to each year from 2027 through 2031. Unassigned contains converted references from previous releases.
2. Choose **New goal**. Set the measurement, dates, priority and optional parent. Draft is the default. Set **Active** to include an objective in recommendations. A goal can have one parent. A task or routine can link to many goals. Existing routine occurrences keep their own links.
3. For an additive quota, choose **Quantity** and set an exact unit. In Today use **Log output** on a linked task. A matching unit and completion definition credit that measurement once per applicable goal. A reading session gives minutes to Time goals. Only an explicit book completion can credit a books quota. Choose Manual for current counts, rates and qualitative assessments. Use **Repeat as draft** and edit the dates to set a new period.
4. Select a goal title to inspect progress, linked work, revisions and reviews. Edit the goal to check milestones, mark binary completion, set child weights or revise the target. The first target stays visible. Today uses the current task’s expected output or target, with the highest-priority unfinished active sprint objective as a fallback.
5. **Review sprint** records a snapshot at closure. Choose a decision for every objective. Carry forward creates a new target for the remaining amount. Revise takes a new amount. Neither moves tasks or routine occurrences. Review the next sprint and link relevant work explicitly. Close after finishing work for the cycle. Late edits affect live records and leave the snapshot intact.
6. In Quarterly, **Product template** creates a draft cycle with 12 stages and 12 indicators. Adjust or repeat a stage, edit its dates to overlap, or mark it Skipped. Define units, sample windows and targets before activation. Select the product and **Review goal** to record a decision and evidence. An experiment can fail without ending the product.

## Calendar and forward planning

1. Open **Calendar → Templates**. Set an estimated wake time, bedtime, energy, recovery and mode. Select default weekdays or enter specific dates. Dates override weekdays. For a weekend with a different mode, use a separate template. A blank assignment leaves a template inactive. Add holds for expected commitments, excluding anything already entered as an appointment or enabled routine.
2. Browse **Day**, **Week** or **Month**. Use the arrows, date picker, **Go to today** or a day heading. Unknown dates need an estimate before KiranOS can suggest a slot. Estimated dates use templates and projected routines. Confirmed dates use the open execution day. Opening Today replaces the template assumptions, including holds. Use a fixed task for an actual appointment that must persist.
3. Select **+** on a date, **Add activity**, or the sliders beside Quick capture in Today or Inbox. Set a name and duration bounds. The execution date, earliest date, preferred date and deadline are independent. Leave execution blank for Inbox. Use **Fixed start** for an appointment and enter preparation and travel minutes before it. **Flexible start** reserves an editable slot. Open **Scheduling and outcomes** for energy, prerequisites, category, expected result and splitting.
4. Check the impact preview. **Find suitable times** looks up to 90 dates ahead, starting from the latest of the execution day, earliest date and selected date. Choose a result and **Approve schedule**, edit its fields or reject it. Changing fields makes it a manual edit. Unknown dates and conflicts require explicit confirmation for timed manual entries. No other activity is moved. To recover work, open **Needs a date**. In a routine’s **Postpone** form use **Future day → Find future times**.
5. To distribute a larger unstarted flexible task, enable splitting. When the proposal shows multiple linked blocks, review the dates and approve them together. Each becomes a separately completable task. Finish the preceding block before starting the next. The final block retains the original ID, checklist and output target. Goal links and the deadline apply to every block.
6. Drag a one-off activity to another date in Week or Month. Drag the grip vertically in Day or Week to resize in five-minute increments within its bounds. Both actions open an editable preview. Keyboard and touch users can open the title and edit the date, start and preferred minutes directly. Explicitly confirm changes to a fixed appointment. **Replan** on Today remains the control for a full schedule revision.
7. Use **Goal outlook → Capacity before deadline** to inspect an individual goal. Set estimated minutes per unit in the goal editor for a configured conversion. Otherwise matching recorded quantities and closed sessions can provide a historical average. Unknown capacity and missing conversion rates stay visible. Each goal is considered individually.
8. Open a historical Day to inspect actual timestamps, early finishes, overtime, unaccounted minutes, original and revised plans and previous calendar entries. Filters narrow activities. Workload and capacity totals continue to account for the whole day.

[Weekly calendar](docs/screenshots/Calendar-Week-dark-1366.png) · [Daily calendar](docs/screenshots/Calendar-Day-light-1366.png) · [Mobile calendar](docs/screenshots/Calendar-Day-dark-390.png)

## Upgrade to schema 4

Stop the previous server, build and restart using the commands above. Reload existing tabs. For versions 1–3, startup creates an integrity-checked private SQLite copy named `before-migration-v<version>-<id>.sqlite` beside the database. Version 4 adds capacity templates and indexes for execution dates and external identities. It creates no sample assignments. Earlier versions also receive the [goal migration](docs/DATABASE_SCHEMA.md). Settings supports JSON exports from versions 1–4. Keep the SQLite copy private and separate from the JSON restore workflow.

## Current limits

One execution day per wake date. Recurrence uses Asia/Kolkata and skips nonexistent monthly or annual dates. A custom recurrence is an interval of days. Templates use exact mode names and special categories such as Entrepreneurship, Employment and Break. Mode changes preserve already generated activities. Shortening stays within configured bounds. Splits require at least ten minutes per fragment and are used for fragmented gaps. The deterministic search can miss feasible layouts.

Sprint dates use the configurable Settings anchor. Changing it changes the calendar grid for future planning. Existing objectives keep their saved dates and remain reachable through Other periods. Only an open execution day confirms capacity. Estimates are conditional on template assumptions. The conservative search checks boundary slots, uses one proposed split block per day and can miss other feasible arrangements. Goal outlook examines up to 90 dates. Aggregate goals follow the current hierarchy, while saved reviews preserve historical results. Counts and time are additive. Rates, cohorts and non-additive KPIs require manual assessment. Each new output form represents a separate observation. Advanced analytics, sync, mobile packaging and system blocking remain deferred. Browser reminders require an awake page and permission for system delivery. Use one tab and refresh on a stale-write rejection.

## Reading guide

| For | Read |
| --- | --- |
| Mission and measures of success | [Product vision](docs/PRODUCT_VISION.md) |
| Confirmed behavior, editable examples and acceptance criteria | [Product requirements](docs/PRD.md) |
| Assumptions and decisions awaiting input | [Decision register](docs/DECISIONS.md) |
| Capacity, ordering and replanning | [Scheduling engine](docs/SCHEDULING_ENGINE.md) |
| Runtime options and trust boundaries | [Architecture](docs/ARCHITECTURE.md) |
| Records, relationships and recovery | [Database schema](docs/DATABASE_SCHEMA.md) |
| Screens, interactions and accessibility | [Design system](docs/DESIGN_SYSTEM.md) |
| Delivery sequence and scope | [V1 roadmap](docs/V1_ROADMAP.md) |
| Scenarios and release checks | [Testing strategy](docs/TESTING_STRATEGY.md) |
| Working agreements for contributors | [Agent instructions](AGENTS.md) |

The PRD numbers R01–R32 follow the original requirements. D identifiers denote proposals and Q identifiers denote open questions. Design details outside the confirmed requirements remain proposals until accepted.

## A typical day

Record wake time and estimated sleep start. Choose a mode and review commitments and priorities. Resolve any shortage and approve a plan. Start each task manually. If work runs long, inspect the impact and request a revision. At sleep, preserve the day's record. Confirm actual sleep separately when known.

Keep personal records outside the checkout. Use synthetic examples in issues, screenshots, tests and commits.
