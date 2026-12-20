# Decision register

## Confirmed

The [PRD](PRD.md) defines product behavior and V1 boundaries. React, TypeScript, Tailwind CSS, local SQLite, offline operation and a separate deterministic engine are required. No paid service or AI API is required. Changing a proposal below does not change a confirmed requirement.

## Confirmed implementation choices · 20 December 2026

These user decisions supersede overlapping parts of the proposals below. The first two implementation phases cover foundation and Today, drawing from several phases of the earlier roadmap.

- D1 / Q1 · Ubuntu laptop, local React, TypeScript, Vite and Tailwind CSS web UI served by Node.js and TypeScript over loopback with SQLite. The initial single-user version has no mandatory authentication, network service or AI dependency. R32, T13–T14.
- D2 / D5 · Asia/Kolkata. Weeks run Monday through Sunday. Three-day sprint anchor defaults to 1 January 2027 and is configurable. R01–R03, R25, T01, T12, T15.
- D3 / D6 · Only explicit Replan requests trigger schedule generation. Keep 10% flexibility after protection, allow minimum shortfalls, show conflicts, preserve plan versions and continue overtime. Reminders are due 15 minutes before commitments. R09–R17, T05–T06, T09–T10.
- D7 · Automatic daily local backup, configurable retention initially seven days, manual export and restore. Keep personal storage and secrets outside Git. R32, T13–T14.

### Reversible implementation choices

Use Chrome for verification, a JSON recovery format for portable backups, one open timer, one execution day per wake date, and a user-entered sleep target with no assumed minimum. Protect the known sleep deficit from the remaining budget before flexible planning. Recompute the reserve on the remaining window for each proposal. Quick capture uses editable 15/30/60 minute estimates and P2. Initial mode and energy selections are editable form values. These choices are not personal commitments.

## Phase 3 · 20 December 2026

Kiran requested automatic generation, editable mode-specific routines, scheduling with dependencies and energy, explicit postponement, measurable results and protected overtime. A single eligible approved flexible block can advance automatically after an early finish. The timer still requires a manual start. This resolves the advancement part of Q6 and replaces the previous opt-in proposal for R19. External appointments remain fixed. Full rescheduling still requires Replan.

Implementation choices pending experience (Q3–Q5, Q8) include the [ranking formula and split rules](SCHEDULING_ENGINE.md), explicit planned break activities, custom recurrence as every N days, goal names as references, and optional examples for Job and Founder modes. Templates start disabled. Existing generated work survives template changes. Mode changes adapt durations only on untouched flexible occurrences of the same template version. Labels for Sprint and Weekly organize recommendations without asserting a goal hierarchy.

Verification spans R03–R31 in the relevant Phase 3 scenarios listed in [testing strategy](TESTING_STRATEGY.md). Remaining proposals below describe longer-term design.

## Proposed defaults

| ID | Candidate and rationale | Pending |
| --- | --- | --- |
| D1 | Use a local loopback service for SQLite so the browser and a later desktop shell can share domain logic. | Q1 |
| D2 | Ask for expected sleep start each day. Use elapsed time, a selected planning zone and minute precision for allocation. Keep actuals at second precision. | Q2 |
| D3 | Mark essentials explicitly. Protect their minimum and round reserve up to a minute to avoid overbooking. Retain the original reserve on revisions where possible. | Q3 |
| D4 | Use visible priority, deadline and alignment ordering with stable ties. Keep blocks whole unless explicitly splittable. | Q4 |
| D5 | Anchor routines and sprints to local calendar dates. Keep one pending decision per series with grouped missed dates. | Q5 |
| D6 | Offer earlier starts for approval. Start timers only on manual action. Use local reminders while the runtime is available. | Q6 |
| D7 | Use versioned SQLite snapshots for recovery and JSON for portable export. Keep external evidence as links initially. | Q7 |
| D8 | Store explicit goal links and raw measurements. Aggregate distinct records for shared goals. | Q8 |

## Open questions

Resolve before the relevant phase in the [roadmap](V1_ROADMAP.md). No answer is inferred from the machine clock or examples.

1. **Q1 · Runtime** — Which additional browsers should be supported? Is closed-browser operation necessary at launch?
2. **Q2 · Sleep** — How should expected sleep be estimated? What personal recovery threshold should trigger a warning? How should naps, split sleep and travel affect the execution day?
3. **Q3 · Protection** — Which activities are essential, which preferred windows are locked, and when can a revision use the reserve? Should the reserve be recomputed after a new fixed commitment?
4. **Q4 · Ordering** — How should alignment compete with urgency and P0–P3? Which tasks allow splitting, shorter alternatives or energy overrides? Which deadlines are hard?
5. **Q5 · Calendar** — How should missed days, nonexistent dates, time-zone changes, quota periods and recurring carryover work?
6. **Q6 · Interaction** — Which items trigger reminders, and what delivery is needed during sleep, shutdown or notification denial?
7. **Q7 · Recovery** — Should the backup directory be independently configurable? Is encryption required? Should evidence files be included?
8. **Q8 · Outcomes** — Which goal metrics and units matter first? How should shared output credit, revenue currency, retention cohorts and decision criteria be defined?

When resolved, add the date, answer, rationale and affected requirement and test identifiers. Keep prior decisions traceable.

## Phase 4 · Goals, sprints and outcomes

**Confirmed** — R06, R20, R25–R27, R30–R32 now require relational goal IDs, multiple associations, explicit measurement definitions and frozen reviews. This supersedes the Phase 3 text-only reference choice. Sprint boundaries remain fixed relative to the configurable anchor. Use wake dates for attribution and true timestamps for execution history. Replan remains explicit. No starter goals are activated.

**Implementation choices** — Each goal has one optional parent and can span overlapping reporting periods. Weekly, monthly, quarterly and annual dates default to calendar periods. A new quota period is an explicit draft. The sprint uses exactly three dates. The highest applicable goal score influences eligible work once. Manual measurements handle non-additive indicators such as conversion and current customer counts. Carrying a weighted objective or resizing a checklist without matching items creates a manual successor, avoiding invented milestones. See [storage](DATABASE_SCHEMA.md) and [ranking](SCHEDULING_ENGINE.md).

**Still open** — Q4 and Q8 include personal score weights, cohort definitions, currency conventions, review thresholds and whether repeated quotas should generate new drafts automatically. Linear pace and draft target values are editable planning aids or implementation rules, never personal commitments.

## Phase 5 · Calendar and forward planning

**Confirmed** — R01, R09–R13, R20–R26, R28 and R32 extend to local Day, Week and Month views, estimated availability, protected appointments, explicit booking approval and goal feasibility. Actual execution replaces estimates. External calendar access remains deferred.

**Implementation choices** — Estimates are opt-in. A specific date wins over a weekday. Templates may remain unassigned. Holds are estimates and enabled routines follow mode rules. Recovery is protected at the end of an estimated window. A single split proposal covers up to 90 dates with at most one new block per date and a ten-minute minimum per fragment. Task parts use dependencies so progress can be reviewed without synthetic sessions. The last part retains the original task identity. Existing plans and historical actuals remain separate. See [forecast rules](SCHEDULING_ENGINE.md) and [migration](DATABASE_SCHEMA.md).

**Open** — Personal wake windows, date assignments, travel and preparation allowances, output rates and whether to extend the 90-date horizon remain configurable or undecided. No real-world commitments are seeded.
