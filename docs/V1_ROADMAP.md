# V1 roadmap

## Confirmed release boundary

V1 covers Today, dynamic capacity, tasks and subtasks, fixed and recurring activities, scheduling and manual replanning, focus timing, overtime and notifications, backlog management, planned versus actual duration, basic three-day sprints, local persistence, backup and export. Preserve the full [PRD](PRD.md) as the product direction.

## Proposed sequence

Phases are dependency ordered. The first implementation slice spans parts of phases 0–5 below. See [current scope](../README.md) for shipped behavior. The gates below refer to [open questions](DECISIONS.md) and [tests](TESTING_STRATEGY.md).

| Phase | Deliverable | Exit evidence |
| --- | --- | --- |
| 0 · Validate constraints | Resolve Q1 and critical Q7 storage needs. Evaluate startup, SQLite persistence and reminder capabilities on the chosen laptop. | Offline launch, storage and notification limitations documented on target platform |
| 1 · Local foundation | Establish domain types, SQLite adapter, migrations, privacy boundaries, backup, restore and export. | T13 and T14 demonstrate safe recovery with synthetic records |
| 2 · Capture and configure | Task editor, inbox, subtasks, modes, fixed commitments, editable activities and routine generation. Resolve Q5 recurrence semantics. | T03, T04 and T08 pass for creation, editing and restart |
| 3 · Plan Today | Resolve Q2–Q4. Add wake and sleep inputs, energy, capacity, ranked backlog, approval, version history, future capacity checks and manual replan. | T01–T07 and T15 show feasible plans and explicit conflicts |
| 4 · Execute | Resolve Q6. Add timer, pauses, persistent overtime, reminders, progress, early finish, corrections and actuals. | T06 and T09–T11 pass including suspension and denied permissions |
| 5 · Review and release | Confirm sprint anchor and initial Q8 units. Add fixed three-day tracking, simple goal links, output capture, day review and accessible themes. Repeat recovery tests with complete history. | T01–T16 pass for V1 behaviors. Record usability results and known platform limitations. |

Include minimal calendar, routine, configuration and review surfaces needed by the execution loop. Basic sleep recording, recovery warnings and restore are proposed V1 safeguards for R28 and R32. The exact phase order and additional safeguards remain proposals.

## Later work

The Phase 4 implementation delivers the goal hierarchy, period quotas and entrepreneurship cycle reviews. Phase 5 adds local calendar views, capacity projections, booking review, conflict warnings and forward distribution. Next, extend longitudinal analytics, forecast calibration and evidence management. Evaluate desktop distribution, optional Supabase sync, Google Calendar, Android and platform-permitted blocking independently. Preserve local execution when integrations are unavailable.
