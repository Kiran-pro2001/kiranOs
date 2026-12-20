# Testing strategy

The matrix is a product-level test plan. Current executable coverage is described below. Use synthetic data, injected clocks and zones, isolated temporary SQLite stores and stub reminder delivery. Separate confirmed [requirements](PRD.md) from tests of [candidate policies](DECISIONS.md). Update policy expectations if a proposal changes.

## Phase 3 executable coverage

Run `npm test` for the original six regressions and thirteen adaptive checks. They cover calendar boundaries, mode switching, a 12-hour job, protected recovery, split placement and pins, conflicts, a two-hour event extending to six, an hour recovered, prerequisites and ranking, routine decisions, multi-goal output credit and a populated v1 migration. The migration test reopens the upgraded database and verifies a legacy JSON export.

After `npm run build`, run `npm run test:browser` for both Chrome workflows. The second test uses the disposable Playwright service to exercise starter customization, template isolation, reload, approval with a pin, measurement, skipping, interruption capture, disabling and small-screen layout. OS notification delivery and long-running background behavior require separate platform testing.

## Scenario matrix

| Test | Coverage | Setup and expected result |
| --- | --- | --- |
| T01 | R01 R02 R28 | Wake 11:00, estimated sleep 03:00 tomorrow. Show 960 waking minutes. At midnight keep the same day. Close at actual sleep. Missing or reversed endpoints never create fictitious availability. |
| T02 | R03 R04 R09 | Reproduce the [worked example](SCHEDULING_ENGINE.md). Expect 162 allocatable minutes and an 18-minute gap. A nested lunch costs zero extra. Check all four modes and a custom one. Flag a planned 13-hour job. |
| T03 | R05 R06 R07 R29 | Round-trip all task fields and priorities, including multiple goals. Reject inverted bounds. Change an activity, unit, timing, priority, rule and target through settings. Validate mode-specific dynamic durations. |
| T04 | R08 R21 R22 | Generate twice, restart, then return after 30 missed daily occurrences. Expect unique identities and grouped review. Skip one, reschedule another and verify both decisions survive regeneration. |
| T05 | R09 R10 R13 | With 101 free minutes, the D3 reserve policy leaves 90 usable. Test zero capacity, excess essentials, overlapping locks and a 90-minute task facing two 81-minute gaps. Require reasons and no silent changes. |
| T06 | R10 R11 R12 R13 | Approve, overrun, preview and cancel. Then approve two revisions including an unexpected event. Inspect all three versions and actuals. Reject stale approval in a second tab. |
| T07 | R07 R20 R24 | Vary priority, deadline and alignment independently including ties. Confirm stable ranking. Refuse future suggestions with unknown availability or conflicting calendar blocks. |
| T08 | R18 R23 | Capture each supported inbox type with title alone. Check two of three subtasks and show 2/3. Finish with one outstanding and show feedback. |
| T09 | R14 R15 R16 R27 | Start 30 minutes, work 20, pause 5, resume for 15. Expect 35 active minutes, 40 wall minutes and 5 overtime. Correct to 34 and verify 4 overtime with original evidence retained. |
| T10 | R16 R17 | For a 14:00 commitment expect one reminder at 13:45. Revise the start before delivery and suppress the stale alert. Test permission denial, a late addition, suspension and restart. Work continues through zero with delay visible. |
| T11 | R19 R20 | Finish early. Offer an eligible approved task. With a locked next item, offer fitting backlog work, rest or reflection. No automatic timer start. |
| T12 | R25 R26 R27 R30 | Anchor a sprint on January 31. February 1 with no work leaves February 2 as the last day. A 60-minute session linked to two goals totals 60 minutes. Two distinct such sessions total 120. |
| T13 | R12 R32 | Offline, persist a revised plan, measurements and corrected sessions. Back up while committed data is in the journal. Restore into a fresh store and compare IDs, totals and history. Parse exported JSON independently. |
| T14 | R32 | Simulate disk full, migration failure, corrupt backup, unsupported schema and canceled replacement. Preserve the original database. Inspect logs, exports and Git staging for secrets. Verify no required external requests. |
| T15 | R01 R02 R08 R28 | Test daylight-saving gaps and repeated hours using explicit offsets. Verify elapsed time and occurrence identities. Record actual sleep below a synthetic threshold, then missing sleep. Flag only known insufficiency. Log energy, rest and recovery. |
| T16 | R10 R18 R27 R31 | Plan and review a representative day in both themes with keyboard and narrow layout. Time the planning flow against 5–10 minutes. Compare plan versions with actuals. Finish with and without notes, links and follow-ups. |
| T17 | R05 R26 R29 R30 | Trace daily work through every horizon to 2027–2031. Reject cycles. Check monthly and annual quota rollover and distinct output credit through two goal paths. |
| T18 | R27 R31 | Record quarterly outreach, interviews, paid users, revenue and retention with evidence. Pivot and verify prior KPIs and proposed milestones remain visible without new commitments. |

## Verification layers

- **Domain** — Use table-driven tests and generated intervals. Assert identical results after input reordering with stable IDs, no overlap among accepted blocks, preservation of locks, nonnegative budgets, valid duration bounds and no allocation outside availability. Compare small cases to exhaustive placement to identify greedy misses.
- **Storage and services** — Exercise foreign keys, transactional rollback, concurrent start attempts, crash recovery, idempotent occurrence generation and reminder reconciliation. Compare distinct segment totals before and after restore.
- **UI and platform** — Simulate clock progression, then verify real notification permission and delivery on the target OS. Test keyboard navigation, focus return, contrast, screen-reader announcements and absence of per-second announcements. Repeat the full day offline with the network disabled.
- **Release evidence** — Record fixture version, policy version, zone, environment, expected and observed results. Treat silent mutations, data loss, unreported conflicts and inaccurate actuals as release blockers. Track unresolved delivery limitations explicitly.

## Phase 4 regression coverage

Run npm test for [goal scenarios](../tests/goals.test.ts) alongside timer, routine and scheduler suites. The isolated version 2 fixture includes text labels, an approved plan, an active timer and a cross-midnight output. Verify the prior copy, UUID persistence, restore, join counts and integrity. Additional cases cover invalid relationships, exact units, weighted progress, revisions, fixed cycles, carry decisions, ranking and quarter reviews. The earlier version 1 upgrade remains covered.

After npm run build, run npm run test:browser. The [Goals workflow](../tests/goals.spec.ts) creates and links a goal, records output, reloads, closes the sprint, checks the remaining target and saves a pivot on a draft product. The design suite traverses all six sections in both themes at five viewport sizes. Use only the disposable service on port 4318 for these workflows.

## Phase 5 executable coverage

Run npm test for the [calendar scenarios](../tests/calendar.test.ts) and all earlier suites. Verify unknown versus estimated and confirmed capacity, protected time, overlap and shortfall checks, mode overrides, overnight projections, sprint boundaries, saved plans and actuals, deadline-limited distributions, stale approval rejection, goal rates, external identity uniqueness, postponement collisions and the schema 3 safety copy and upgrade. The version 1 and 2 fixtures continue through the complete migration chain.

After npm run build, run npm run test:browser. [Calendar workflows](../tests/calendar.spec.ts) use a temporary SQLite service. Inspect all three views in both themes on laptop and mobile, filter categories, drag, resize, preview an overlapping appointment, approve a suggested alternative, reload, override a date template, reject a suggestion and approve a split from Quick Add. The design suite traverses seven sections at five viewport sizes. Never run fixture restore against the personal port.
