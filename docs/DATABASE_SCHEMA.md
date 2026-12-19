# Logical SQLite schema

This proposed model supports [product requirements](PRD.md) and [architecture](ARCHITECTURE.md). It describes relationships and constraints without executable migrations. Later-phase entities may be introduced incrementally.

## Conventions

Use stable opaque primary IDs, created and updated instants and a revision for mutable rows. Each named reference points to the corresponding entity ID. Use unique composite keys on join pairs. Store UTC instants with zone IDs for local interpretation, civil dates for date-only constraints, duration bounds in whole minutes and actual work in seconds. Keep unknown distinct from zero. Use exact decimals or scaled integers for measured quantities and currency codes for money.

## Configuration and work

| Entity | Principal fields and relationships |
| --- | --- |
| Profile | Planning zone, theme, recovery threshold, sprint anchor, active policy version |
| Mode | Editable name, archived state |
| Category, Unit | Editable labels, unit dimension and precision. Preserve historical definitions. |
| Activity | Category, name, essential flag, energy, bounds, priority, expected output, timing preference and lock flag |
| ActivityMode | Activity × mode, enabled state and overrides for bounds, timing and targets |
| Series | Activity, frequency, interval, weekdays or date filters, local time or wake offset, zone, effective dates and rule version |
| Occurrence | Series, original occurrence key, rule version, disposition, revised date and reason. Unique per series and original key. |
| Task | Optional activity and unique occurrence, capture type, title, status, scheduled date, deadline, fixed start and end, allowed window, bounds, priority, energy, alignment, split policy and expected output |
| Subtask | Task, text, order and completion instant |
| TaskEvent | Task, timestamp, event type, previous and new values, reason. Includes explicit skip, archive and deadline edits. |

An inbox item is a task with incomplete estimates. One series yields many occurrences. Each materialized occurrence owns at most one task. Carry the same ID through postponement. Apply template edits prospectively and preview changes to generated work. Preserve referenced rows by archiving. Validate bounds and P0–P3 when supplied. Fixed blocks require ordered endpoints.

## Plans, time and recovery

| Entity | Principal fields and relationships |
| --- | --- |
| ExecutionDay | Mode, wake, expected sleep, actual close, zone and active approved plan reference |
| Availability | Civil date, zone, available interval, source and confidence for future planning |
| Plan | Execution day, version, previous plan, source revision, policy version, input snapshot, generated and approved instants, reserve, shortfall, exclusions and reason |
| Block | Plan, optional task, kind, start, end, lock state, snapshot label and expected output, stable commitment key |
| Session | Task, execution day, optional source block, allocation seconds, status, start and finish |
| Segment | Session, start and optional end. Each resume creates another segment. |
| Correction | Segment, prior and corrected boundaries, recorded instant and optional explanation |
| Reminder | Commitment key, approved start, lead time, channel, delivery state and attempt time |
| Sleep | Preceding execution day if known, start, end, kind and optional quality |
| CheckIn | Execution day, timestamp, energy, rest or recovery observation and notes |

One execution day has many plan versions, unique by day and version. The active pointer must target an approved version of that day. Preserve approved blocks and snapshots even when source tasks change. Keep one open execution day and one active focus session under this proposal. Reject overlapping active segments. Corrections append a record and recompute effective intervals without replacing original evidence. Require review of overlaps with sleep.

A session can be unplanned. Count its corrected segments once. Exclude paused gaps. Track rest via categorized sessions or observations, sleep via sleep intervals. Deduplicate reminders by commitment key, start, lead and channel. Reconcile cancellations on plan changes.

## Goals and results

| Entity | Principal fields and relationships |
| --- | --- |
| Sprint | Anchor-relative index, inclusive first date and exclusive end three dates later |
| Goal | Horizon, start and end, optional sprint, title and state |
| GoalEdge | Child goal × parent goal, acyclic. Support overlapping reporting horizons. |
| TaskGoal | Task × goal and contribution description |
| Target | Activity or goal owner, metric, unit, target range, period and reset rule |
| Measurement | Task, optional session, metric, unit, quantity, period, timestamp and optional evidence reference |
| MeasurementGoal | Measurement × goal for explicit shared credit |
| Reflection | Task or session, learning, notes, evidence or content link and optional follow-up task |
| ProductCycle | Quarterly goal, domain, hypothesis and stage |
| Milestone | Cycle, proposed outcome, optional linked task, status and evidence |
| CycleDecision | Cycle, timestamp, continue, iterate or pivot, evidence references, rationale and next action |

Under D5, sprint n starts at anchor + 3n calendar days. Use wake date for day membership. A missed day still occupies its date. A sprint crossing a month boundary keeps its dates. Use explicit goal edges to reach the 2027–2031 horizon.

Under D8, sum distinct segment IDs across linked goals, never distinct duration values. Aggregate shared measurements by ID. Separate additive counts from snapshots and ratios. For example, retention needs a cohort and observation window. Do not sum percentages or combine unlike units. Compare each approved version separately to actuals, grouping repeated sessions by task and day. Keep unplanned effort visible.

## Integrity and recovery

Enable foreign keys on each connection. Index occurrence keys, due dates, plan and block starts, session day, target periods and goal joins. Commit approvals, timer transitions and occurrence generation atomically. Version schema changes and snapshot before migration.

1. Create a consistent SQLite backup through a snapshot mechanism that includes committed journal changes. Record schema version, creation time, checksum and included assets. Verify readability and integrity before marking success.
2. Export versioned JSON with IDs, relationships, units, zones, plan history, corrections and actuals. Exclude credentials. Distinguish portable export from a restorable snapshot. Linked files may need separate protection under D7.
3. Restore into an isolated temporary location. Check checksum, supported version, integrity, foreign keys and domain invariants. Migrate the copy if supported. Reject incompatible or damaged input without touching live data.
4. Show counts and date range for confirmation. Pause writes, snapshot the current store, close connections and replace safely with rollback available. Reopen, verify totals and reconcile timers and reminders. On failure restore the prior store and report the outcome.

## Implemented schema v2

The local store upgrades v1 through an additive SQLite transaction after an integrity-checked VACUUM INTO safety copy. Existing days, tasks, sessions, profile and plan records stay intact. The new routines and outputs tables use ID and JSON body columns. Outputs reference tasks through a generated foreign key. The partial unique index on task routine ID and original occurrence date preserves identity through moves, skips and retries.

Tasks snapshot template versions, durations, targets, steps and preferences. Occurrence decisions append timestamped transitions. Closed-day misses stay outside the actionable backlog. For unrestricted routines, intervening due dates between checks are summarized as ranges. Unobserved mode-specific dates are not inferred. Outputs snapshot distinct goal names and optional follow-up IDs. Sessions remain the sole source for duration totals. Version 2 exports include both new collections. Legacy checksums are verified against the original payload before adding missing collections.
