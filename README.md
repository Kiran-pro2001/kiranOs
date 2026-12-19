# KiranOS

A local-first personal execution system for Kiran Kumar. Start with the time and energy available after waking, approve a realistic plan, then compare what happened with what moved the mission forward.

**Status** — The first V1 slice implements Today, Inbox, History and Settings. The product documents also describe future functionality.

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
5. Close the day with actual sleep start. History keeps plan versions and actual sessions. Unfinished work stays in Inbox.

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

Browser testing needs Google Chrome installed and port 4318 free. Both suites use disposable local data. Run `npm run format` for Prettier. Source is split into `src/ui`, `src/domain`, `src/scheduling`, `src/api` and `src/persistence`. The service applies numbered SQLite migrations on startup. Version 1 stores JSON records in days, tasks, sessions and plans tables with a revisioned profile, foreign keys and unique open-day and open-session constraints.

## Current limits

One execution day per wake date. Modes and energy are recorded context. Goal references are text. The planner uses whole blocks and priority then deadline, with stable ties. It does not optimize all possible layouts. Browser reminders require an awake page and OS permission for system delivery. Use one tab and refresh after a stale-write rejection.

Recurring rules and postponement decisions, calendar planning, full goal and sprint tracking, advanced analytics and external integrations are deferred. The sprint anchor is configurable now. No recurrence is generated or silently skipped.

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
