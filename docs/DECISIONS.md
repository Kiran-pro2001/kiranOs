# Decision register

## Confirmed

The [PRD](PRD.md) defines product behavior and V1 boundaries. React, TypeScript, Tailwind CSS, local SQLite, offline operation and a separate deterministic engine are required. No paid service or AI API is required. Changing a proposal below does not change a confirmed requirement.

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

1. **Q1 · Runtime** — Which laptop OS and browser come first? Is installation of a local service acceptable? Is closed-browser operation necessary at launch?
2. **Q2 · Sleep** — How should expected sleep be estimated? What personal recovery threshold should trigger a warning? How should naps, split sleep and travel affect the execution day?
3. **Q3 · Protection** — Which activities are essential, which preferred windows are locked, and when can a revision use the reserve? Should the reserve be recomputed after a new fixed commitment?
4. **Q4 · Ordering** — How should alignment compete with urgency and P0–P3? Which tasks allow splitting, shorter alternatives or energy overrides? Which deadlines are hard?
5. **Q5 · Calendar** — What starts sprint one and the week? How should missed days, nonexistent dates, time-zone changes, quota periods and recurring carryover work?
6. **Q6 · Interaction** — Should approved flexible tasks advance automatically? Which items trigger reminders, and what delivery is needed during sleep, shutdown or notification denial?
7. **Q7 · Recovery** — Where should backups live, how often should they run and how long should they be kept? Is encryption required? Should evidence files be included?
8. **Q8 · Outcomes** — Which goal metrics and units matter first? How should shared output credit, revenue currency, retention cohorts and decision criteria be defined?

When resolved, add the date, answer, rationale and affected requirement and test identifiers. Keep prior decisions traceable.
