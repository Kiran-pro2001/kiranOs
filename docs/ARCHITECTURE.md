# Architecture

## Confirmed constraints

Laptop-first, offline-first React and TypeScript with Tailwind CSS, reusable components, local SQLite and a deterministic scheduling module separate from presentation. Core operations must work without an account, external service, paid dependency or AI API. See [PRD](PRD.md).

## Proposed runtime evaluation (D1)

| Option | Benefits | Costs and verification |
| --- | --- | --- |
| Local web UI and loopback service | Native SQLite access, controlled file backups, reusable browser UI | Requires process lifecycle, local access controls and a launcher. Verify on the target laptop. |
| Browser-only UI with SQLite WebAssembly | No separate service, browser-managed storage | Validate persistence, browser eviction risk, multi-tab writes, file recovery and background limitations. |
| Desktop shell with local commands | Native file dialogs and possible OS reminders | Packaging, permissions, signing and platform maintenance start earlier. |

Start by evaluating a single local process serving bundled assets and same-origin data commands. Bind only to loopback, validate host and origin, require a per-launch session and protect state changes against cross-site requests. Avoid credentials in URLs. Deny arbitrary file access and remote resources. Verify launch and recovery behavior before committing to D1. If Q1 requires reliable closed-browser reminders, evaluate a resident native component early.

## Proposed responsibilities

| Boundary | Owns | Excludes |
| --- | --- | --- |
| React views | Navigation, forms, accessible feedback and draft presentation | SQL and scheduling decisions |
| Application services | Capture, generation, approval, timer transitions, review and backup orchestration | Rendering |
| Domain | Typed records, recurrence, capacity, ranking, goal credit and validation | I/O, implicit clock and randomness |
| SQLite adapter | Transactions, migrations, constraints, snapshots and query projections | Product policy |
| Platform adapters | Clock, zone conversion, reminders, filesystem and future calendar access | Changing approved work |

Read a consistent snapshot, normalize dates, run the [engine](SCHEDULING_ENGINE.md), then return a preview. Approval checks source versions inside a transaction, persists immutable blocks and updates the active pointer. On stale input, keep the draft visible and regenerate for review. Dispatch reminders after commit. On restart reconcile pending deliveries and open segments from durable state.

A timer display derives elapsed time from segment boundaries. A sleeping laptop or suspended tab can delay display and delivery. Show the gap for confirmation on return. Never manufacture a completed session. Use one writer with transactional conflict checks across tabs. Surface disk-full and lock failures without claiming success.

## Local privacy and continuity

- Keep the database and private files in an OS user data directory outside the checkout. Limit file access to the local user. Local storage alone provides no guarantee of encryption.
- Bundle fonts and assets. No telemetry, automatic uploads or external link previews. Keep titles, URLs, sleep details, contacts, secrets and evidence out of diagnostic logs. Offer generic reminder text.
- Keep backups and exports private, warn before copying personal data and use the [restore procedure](DATABASE_SCHEMA.md). Store future integration tokens in an OS credential store outside exports and Git.
- Validate imported fields and paths. Render notes as text. Open external links only on user action. Include synthetic data only in tests and issue reports.

## Extension path

Reuse the domain and views behind a desktop adapter using local commands or the existing service. Evaluate native notifications on each OS. Optional Supabase sync would require opt-in, deletion and conflict rules, stable IDs and offline reconciliation. Google Calendar work and personal blocks need source identity, permission boundaries and explicit conflict review before write-back. Android requires its own storage and reminder validation. Website and notification blocking depend on platform permissions. None is a V1 dependency.

## Phase 4 implementation

The shared domain separates [goal schemas](../src/domain/goalModel.ts), [read-only calculations](../src/domain/goals.ts) and [goal mutations](../src/domain/goalActions.ts). The existing save endpoint accepts goal, product, reviewGoal and closeSprint commands under the same optimistic revision and SQLite transaction as task edits. The service retains original and revised fields, history and reviewed performance. The client uses the pure calculations for live progress, sprint dates and ranking. Generating a preview remains a separate user action. See [schema 3](DATABASE_SCHEMA.md) for legacy attribution and recovery.

## Phase 5 boundaries

[Calendar contracts](../src/domain/calendarModel.ts) define profile inputs, proposed placements, revision metadata and an external calendar source interface. A future adapter can supply provider, calendar and event identities and real timestamps. No provider implementation, token handling, network calls or calendar write-back are enabled. The existing local save endpoint handles profile edits, task fields and optional approved distributions. The revision guard and transaction cover the whole operation.

The [calendar UI](../src/ui/calendar.tsx), [planning controls](../src/ui/planning.tsx) and Today share the domain and scheduling modules. Forecasts are read-only projections. Local task edits, approvals, routine generation and session transitions remain separate operations. See [schema 4](DATABASE_SCHEMA.md) for persistence.
