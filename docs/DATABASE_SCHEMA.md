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

## Implemented schema 3 · Goals and reviews

[Store migrations](../src/persistence/store.ts) run in version order. Opening a populated older database creates a separate SQLite safety copy with VACUUM INTO and verifies its integrity before the upgrade. Schema changes, reference conversion, relationship checks, JSON validation, foreign key checks and SQLite integrity checks run inside one transaction. The existing profile revision is preserved. A failed migration rolls back. Keep the old server stopped throughout.

- The goals table stores UUIDs and validated bodies. An indexed, deferred self-reference enforces the parent ID. Domain checks reject missing parents and direct or indirect cycles, including during JSON restore. Each edit appends a full field revision. Changes to observed value, unit or target append progress samples on writes. Running minutes are also computed live.
- Tasks, routines, sessions and outputs store goalIds. Each source has a corresponding join table with a unique source and goal pair, foreign keys and a goal index. The store updates these relational indexes from the JSON records in the same transaction. New occurrences copy routine links. Sessions snapshot links on Start. Outputs snapshot links, labels, the actual timestamp and the logical date when recorded. Editing task links affects future work. It leaves earlier sessions and measurements intact.
- Version 1 and 2 conversions split comma-separated names, trim outer whitespace, discard empty tokens and reuse exact case-sensitive matches. Each unique label becomes an Unassigned draft with an editable Manual placeholder. Original goal strings and output labels survive conversion. A legacy session inherits the task links available at migration. Earlier relinks cannot be inferred. Legacy outputs use their saved names and the wake date of a containing execution day, falling back to the IST recording date.
- The reviews table holds immutable snapshots, decisions, successor IDs, original and current fields, measured values, notes, evidence, latest approved seconds, actual seconds and output IDs. Sprint reviews have a unique start date. Only explicit carry or revision creates a new sprint goal. No plan or execution record is moved by a review.

Export version 3 includes goals, links and review history. JSON restore verifies the original checksum, converts older versions, validates relationships and rebuilds join tables transactionally. To recover from a SQLite safety copy, stop the server, preserve the entire current data directory including any WAL files, then copy the verified snapshot as kiran.sqlite into a separate private directory. Launch with KIRANOS_HOME pointing there and verify the data before choosing which directory to use. Never mix sidecar files from different databases.

## Implemented schema 4 · Calendar

The fourth [SQLite migration](../src/persistence/store.ts) adds the profiles table for calendar capacity templates, a task execution-date index and a partial unique index for provider, calendar and event identity. The existing singular profile table still owns settings and optimistic revision. An upgrade from schema 3 leaves all existing rows intact. Startup verifies a private `before-migration-v3-<id>.sqlite` copy before applying DDL and validates the resulting records, foreign keys and integrity before commit. Versions 1 and 2 also run the earlier conversions. Use the offline recovery procedure above for SQLite safety copies.

- A template stores a UUID, mode, label, optional weekday and date assignments, two local clock times, energy, recovery minutes and estimated holds. Only one template can own a given weekday or date. Specific dates take precedence. Projected occurrences are never inserted by browsing.
- Optional task fields include earliest and preferred dates, flexible slot instant, purpose, travel, preparation, external identity, split series ID, superseded daily plan ID and calendar edit history. Edits retain the prior title, date, times, preferred length and edit timestamp. Plans retain the actual versioned daily blocks. A travel and preparation block is marked as a buffer and carries its appointment ID, with no session or duplicate reminder.
- Goal revisions may contain a configured minutes-per-unit estimate. Estimates are separate from actual records. The existing task, routine, output and session associations remain authoritative.
- JSON format 4 includes template assignments and optional new fields. The restore path accepts versions 1–4 and defaults absent template collections to empty. Restoring is transactional and creates a separate before-restore file. Keep the private database, exports, backups, provider IDs and future credentials outside Git.
