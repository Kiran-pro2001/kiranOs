# Product requirements

## Confirmed requirements and acceptance criteria

Each row describes observable behavior. The full product extends beyond the [V1 release](V1_ROADMAP.md). The [decision register](DECISIONS.md) separates suggested policies from commitments.

| ID | Acceptance criterion |
| --- | --- |
| R01 | A wake event opens an execution day. Midnight leaves it open. Sleep closes it without splitting its history. |
| R02 | Changing wake time or expected sleep changes available waking time. No fixed wake time is required. |
| R03 | Kiran can choose Founder Mode, Job Mode, Event Mode, Recovery Mode or a custom mode and review the resulting workload. |
| R04 | A job commitment can occupy up to 12 hours inclusive of commute, lunch and breaks. Included time consumes capacity once. |
| R05 | Fixed-time, recurring, flexible, dynamic, goal-based and quota-based work can be represented and evaluated together. |
| R06 | Task editing preserves minimum, preferred and maximum durations, priority, deadline, scheduled date, energy requirement, subtasks, expected output and multiple parent goals. |
| R07 | Each of P0, P1, P2 and P3 can be assigned and seen in planning. |
| R08 | Due routine occurrences appear automatically. Reopening a day creates no duplicates. |
| R09 | After fixed commitments and essentials, 100 free minutes leave 10 reserved and 90 allocatable. |
| R10 | Generating a feasible proposal shows its blocks and omissions. Only explicit approval activates it. |
| R11 | An overrun or unexpected event can trigger a user-requested revision with visible effects. |
| R12 | After two revisions, the original, both revisions and actual sessions remain inspectable. |
| R13 | No task silently disappears, no deadline silently changes and no fixed commitment silently moves. Conflicts require a visible decision. |
| R14 | Starting a task manually immediately starts its countdown against the chosen allocation. |
| R15 | Pause freezes elapsed work, resume continues it, overtime is tracked and manual corrections update totals with history. |
| R16 | At zero, work continues uninterrupted. The next commitment and projected delay remain visible. |
| R17 | A reminder is due 15 minutes before the next scheduled commitment. Delivery limitations are visible. |
| R18 | Checking subtasks updates visible progress. Finishing gives feedback including recorded work and remaining items. |
| R19 | Early completion surfaces the next eligible approved task for advancement or offers feasible backlog work, rest or reflection. |
| R20 | Backlog recommendations expose the effect of vision alignment, deadline and priority. |
| R21 | Postponement prompts for reschedule or skip. Rescheduling retains the original occurrence identity. |
| R22 | Returning after a long absence does not flood the plan with overdue routine copies. Missed work remains reviewable. |
| R23 | Quick capture accepts a future task, meeting, freelancing opportunity, lecture or research idea without requiring a schedule. |
| R24 | A future block suggestion fits known calendar capacity. Unknown availability is disclosed before placement. |
| R25 | Three consecutive days form a fixed sprint. Reducing one day's load leaves boundaries intact. |
| R26 | Daily work can trace to three-day, weekly, monthly, quarterly, annual and five-year goals covering 2027–2031. |
| R27 | Reviews show planned and actual duration, output quantities, units and progress toward targets. |
| R28 | Actual sleep, energy, rest and recovery are recordable. Short sleep is flagged against a known threshold. No plan silently sacrifices recovery or rewrites sleep. |
| R29 | Categories, activities, units, targets and recurrence rules can change through settings without code changes. |
| R30 | One hour linked to two goals contributes to both while total time remains one hour. |
| R31 | Learnings, notes, linked follow-ups, evidence and content URLs are optional. Completion works without them. |
| R32 | Records persist locally offline. A backup can restore a fresh installation and an export is readable independently. |

## Confirmed life areas

- Entrepreneurship and product development
- Employment and financial stability
- Technical learning
- Non-technical learning
- Book reading
- Podcasts and implementation
- Building in public and distribution
- Social media learning
- Networking, events and hackathons
- Gym, fitness, nutrition and running
- Family and relationships
- Meditation, spirituality, prayer and gratitude
- Movies, documentaries, sports, travel and bike trips
- Grooming and personal development
- Rest and recovery

## Editable examples supplied by Kiran

These are configuration examples. No row requires activation or creates a permanent lock. Timing, durations, targets, frequency and priority remain editable.

| Activity | Example |
| --- | --- |
| Morning routine | 30 minutes |
| Founder-day entrepreneurship | 3 h minimum, 6 h preferred, 9 h maximum |
| Job-day entrepreneurship | Aim for 3 h if feasible, otherwise offer a smaller meaningful founder action |
| Book reading | 30–120 minutes, initially 25 pages daily |
| Podcast and implementation | 60–180 minutes |
| Technical learning | 60–180 minutes |
| Non-technical learning | 60–120 minutes |
| Building in public | 1–2 posts or videos daily |
| Dinner | Preferred fixed window beginning at 7:45 PM, duration unspecified |
| Gym | Preferred fixed slot 8:30–9:30 PM |
| Relationships | Custom recurring calls |
| Breaks | Typically 15 minutes between focus blocks |
| Movies, sports, travel, temple visits and running events | Configurable monthly or annual quotas |

## Quarterly entrepreneurship workflow

A cycle may contain domain exploration, market research, problem discovery, opportunity-gap analysis, customer outreach, validation, MVP development, launch, paid customer acquisition, traction measurement and accelerator applications. Milestones are hypotheses. A quarter need not reach every stage.

Track outreach, replies, interviews, experiments, users, paying customers, revenue and retention. Keep observations linked to period, definition and evidence. At review, show the hypothesis, results and uncertainty. Record continue, iterate or pivot with rationale and follow-up work. Preserve earlier evidence when the direction changes. Acceptance requires a pivot without losing the original cycle or automatically committing its remaining milestones.

## Interface and scope

The [seven sections](DESIGN_SYSTEM.md) support responsive laptop use, dark and light themes and a daily planning target of approximately 5–10 minutes. Detailed goal analytics and integrations can follow the core execution loop.

## Phase 5 acceptance criteria

R23–R24 include local day, week and month views, manual date and duration editing, equivalent drag operations, category, priority and status filters and a return to the logical current date. Forecasts distinguish template assumptions, confirmed execution, history and unknown availability. A proposed appointment exposes timing conflicts, buffers, displacement and goal pressure. Distributing a task requires explicit approval. R12–R13 protect previous plans, actuals, external identities and deadlines. R25–R28 require stable date attribution, evidence-based time estimates, visible uncertainty and protected recovery. [Calendar tests](TESTING_STRATEGY.md) exercise these behaviors.
