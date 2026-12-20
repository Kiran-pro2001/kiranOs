# Scheduling engine

## Contract

Confirmed invariants come from [R01–R30](PRD.md). The algorithm below proposes D2–D6 in [decisions](DECISIONS.md). It is deterministic for identical normalized inputs, explicit current instant, planning zone, policy version and base revision. It reads no device clock and performs no writes.

Inputs include actual wake, expected sleep, mode, energy, availability, locked intervals, routine occurrences, task bounds, deadlines, goals, reserve policy and current execution. Outputs include ordered proposed blocks, reserve, unchanged locks, unresolved conflicts, shortages, excluded work with reasons, suggested choices and a diff from the approved version.

## Phase 3 implementation policy

This section supersedes the candidate ordering and early-start behavior below. Scheduling receives the current state and instant explicitly. Each Replan protects fixed appointments, approved pins, active remaining estimates, essential minimums including planned breaks, the configured sleep shortfall and the rounded-up 10% reserve. Replanning an ongoing fixed overrun preserves its start and holds the remaining estimate without changing its original timer allocation.

Order essential work first. For flexible ranking add twice the 0–5 vision score, 9/6/3/0 points for P0/P1/P2/P3, and 9/6/2/0 points for overdue, within 24 hours, within seven days or later. Founder mode adds 25 points for Entrepreneurship. Earlier deadlines and stable IDs break ties. Overdue work can be recommended for review but will not be placed past its deadline. Energy is a hard filter for flexible work. A prerequisite must be complete or scheduled before its dependent.

Prefer continuous gaps. If none fits a splittable minimum, try larger gaps first with at least ten minutes per piece. Subtract already tracked whole minutes from split work on later replans. Expand toward preferred length only if neighboring flexible work can shift without violating a lock or deadline. Explicit adjustments change start times, retain lengths and are checked again during approval. Pinning a split applies to the group. A failed greedy search does not establish impossibility.

After an early timed completion, look for one eligible approved flexible block that fits now without crossing any protected or occupied interval. Append an automatic revision for that move. Keep the original allocation and timer history. No other block moves and no timer starts. Recommendations use the open gap and uncommitted budget. A manually selected backlog item joins Today without automatic placement.

## 1. Establish the horizon

Use half-open intervals [start, end). Compare instants by elapsed minutes and display local dates with zone. Adjacent intervals do not overlap. Resolve an after-midnight bedtime to an explicit date. If bedtime is missing or ambiguous, request it and show known commitments without claiming free capacity. Reject reversed bounds. A passed estimate yields zero remaining capacity and a prompt to update or close the day.

The execution day belongs to its wake date under D2. Midnight changes neither the timer nor the day. Expected sleep limits planning. Actual sleep start closes execution and the subsequent wake completes the sleep interval. Keep missing values unknown. Preserve short sleep honestly, flag below the configured threshold and offer lighter work or recovery. With no threshold, show duration and request configuration. Resolve active work at sleep explicitly.

## 2. Normalize demand

- Expand enabled recurrence rules for the relevant dates in their local zone, including the following date when the horizon crosses midnight. Key by series and original local occurrence including repeated-hour disambiguation. Apply exceptions and existing dispositions before inserting. For wake-relative rules use the execution day identity.
- Filter by mode, scheduled date, unfinished status and allowed windows. Keep fixed conflicts visible even when a mode changes. A scheduled date constrains placement separately from the deadline. Show overdue work and request a decision.
- Fixed means locked. Flexible work can move in a proposal. Dynamic work derives bounds from explicit mode or capacity rules. Goal links supply alignment. Quotas compare recorded units with a period target, then suggest work for remaining units. Never infer minutes from pages or posts without an estimate.
- Validate positive minimum ≤ preferred ≤ maximum when specified. A single explicit duration can supply all three. Ask for missing bounds needed for allocation. Keep unestimated capture items in the inbox.
- Treat an inclusive job block as one interval. Show overlaps involving nested breaks without charging twice. Flag planned job totals above 12 hours. Preserve actual overruns.

## 3. Budget time

At first planning use the remaining window from the later of wake and now to expected sleep. Account for elapsed history separately. Clip all intervals to the window.

1. Let W be remaining window minutes and F the union length of locked intervals. Report conflicting locks individually even when the union fits.
2. Let E be minimum essential demand outside F. Exclude already covered essentials. Place timed essentials first and check contiguous fit. If W − F − E is negative, report its absolute value as essential shortfall and allocate no flexible time.
3. Let B = max(0, W − F − E). Reserve R = ceil(0.10 × B). Flexible budget A = B − R. Leave R free across feasible gaps.
4. Count required transitions and breaks once, either in E or as placement costs. Compare requested flexible minima plus costs with A. Report minimum shortfall and preferred gap separately. Include any unplaceable intervals even when total minutes fit.

**Worked example** — Wake 09:00, sleep 01:00 next date, planning at wake. W = 960. A 12-hour job leaves 240 minutes. With 60 essential minutes, B = 180, R = 18 and A = 162. A 180-minute founder target falls short by 18 minutes. Offer a separately estimated smaller action. Do not shrink an explicit 180-minute minimum. A 90-minute block still cannot fit two 81-minute gaps without permission to split.

## 4. Propose placements

Under D4, first filter infeasible energy, release times, windows and dependencies. Missing energy information is visible. Sort eligible work by priority P0 through P3, earliest deadline with missing last, higher declared vision alignment, then stable task ID. Show the ordering factors. Highlight deadline risk regardless of rank.

Place minimum blocks in order in the earliest feasible gaps, preferring declared windows when feasible. Check transitions, reserve and deadlines at each insertion. Try alternate gaps for displaced candidates before reporting a placement conflict. This greedy search may miss valid arrangements. Distinguish proven minute deficits from a failed placement search. Offer manual rearrangement.

Expand in rank order toward preferred durations without displacing accepted minima. Maximum is a ceiling on proposed work. Leave further space open for choices. Splits require permission and valid segment bounds. Show exclusions with alternatives such as shortening within bounds, deferring, skipping an occurrence or explicitly revising a lock. Never resolve a conflict by changing a deadline.

## 5. Approve and revise

Preview changes and require a current base version before approval. Block contradictory placements. A partial plan can be approved after explicit acknowledgment of unscheduled demand. Retain all previous versions.

On manual replan, freeze past execution, preserve locks and take a user estimate for remaining active work. Budget only future minutes. Under D3 protect the original reserve still unused, capped by remaining free time. Report any erosion and request consent for further use. Do not compound a fresh 10% on each revision. Show shifts, reductions, omissions and deadline risk before approval.

## 6. Execute and respond

- Manual start opens a segment. Remaining seconds equal allocation minus corrected active elapsed seconds. Pause closes the segment, resume opens another. Zero changes the display to overtime without stopping work. Reconstruct from persisted timestamps after reload. Flag clock anomalies for review.
- Show time until the next approved commitment and overlap if work continues to the estimated finish. Without an estimate, show latest safe stop including transition and current lateness. Paused time still consumes wall-clock availability.
- Queue reminders for approved starts minus 15 minutes. Reconcile after approval, completion or a time change. Deduplicate unchanged starts across revisions. For a newly imminent item offer an immediate notice, mark expired reminders missed and avoid replaying stale alerts.
- On early finish, validate the next flexible approved item against energy, date, windows, reserve and locks. Offer an earlier start via revision. Otherwise rank fitting backlog items or offer rest or reflection. Never auto-start the timer.
- Group missed routine dates for review. Prompt to skip or reschedule postponed occurrences. Retain pending decisions without scheduling accumulated debt. A rescheduled occurrence colliding with the next one requires explicit resolution.
- For future dates run the same gap checks using confirmed availability and existing plans. Mark tentative assumptions. With unknown capacity ask for availability before recommending a slot.

## Phase 4 · Goal context

[Goal logic](../src/domain/goals.ts) accepts state and an explicit instant. For a wake date d, sprint index is floor((d − anchor) / 3) using civil dates, including dates before the anchor. The inclusive deadline is two dates after the start. Closed days, midnight and gaps leave the grid unchanged.

For an eligible task inspect each linked goal and its ancestors once. Consider active, started, unfinished goals outside closed sprints. Take the highest bonus across that set to prevent score inflation from multiple links. Add alignment (0–5), priority (3/2/1/0 for P0–P3), deadline urgency (5 through tomorrow including overdue, 2 within a week), 6 for the current sprint and the ceiling of three times the unfulfilled fraction. Add 4 for an unfinished, flexible one-off from earlier in this sprint. Existing task scores, stable ties, protection, energy, dependencies, bounds and capacity still apply. Backlog recommendations and the Replan preview disclose the relevant goal. Shortfall messages include linked names when available. A goal deadline influences ordering without changing any task deadline.

Raw measurements roll up through the current hierarchy over each goal’s inclusive dates. Scan each matching source row once, even when several paths reach it. Quantity adds explicitly recorded units with exactly matching trimmed unit and completion definition to baseline. Time adds elapsed seconds divided by 60. Binary uses an explicit completion check. Milestones count checked entries. Manual uses the assessed current value. Weighted progress averages normalized direct child fractions by positive weight, excluding drafts, skips and discontinuations. Do not sum rates. A new output form has its own record ID to reject replay while allowing independent observations with equal values.

Progress fraction is (current − baseline) / (target − baseline), clamped to 0–1 for display. Active goals reaching target are achieved. Remaining active goals become overdue after their deadline, at risk below elapsed full days divided by inclusive period length, otherwise on track. Explicit lifecycle states and closed decisions take precedence. No time is inferred from output quotas. Unopened future days have unknown capacity.

## Phase 5 · Forward capacity and placement

The [calendar engine](../src/scheduling/calendar.ts) takes state, a logical date and an explicit clock. Viewing a period never invokes the daily proposal engine or creates tasks. A closed day shows recorded history. An open day uses actual wake, intended bedtime, current energy and known recovery deficit. An unopened date uses its assigned template. A bedtime earlier than wake crosses midnight. Missing windows have unknown free time and cannot produce suggestions.

1. Combine scheduled activities, approved commitments, active focus, applicable template holds and enabled mode-matching routines. Use the same recurrence and duration mapping as day generation. Exclude existing occurrence keys. A distinct postponed occurrence colliding with a later due instance requires review. Never project missed debt.
2. Subtract prep and travel before fixed starts. Identify intersections, adjacent-day spillover, energy, deadline and availability conflicts. Protect recovery, fixed time and essential minima. Round the remaining 10% reserve up to a whole minute. Charge remaining flexible demand at preferred duration or approved allocation. Workload can exceed capacity. Report shortfall and overlap separately. Free time floors at zero. A conflicted date is ineligible for automatic recommendations.
3. Search up to 90 calendar dates beginning at the latest of the logical day, earliest date and requested starting date. Consider boundaries of free intervals before the deadline. Check energy, prerequisite completion, recovery, employment limit and fragmentation. A conservative fit check protects existing floating demand without saving placements. Prefer the requested date, full duration and in-period goal links. Return at most four single-block choices. Timing remains independent of the hard deadline.
4. An explicitly splittable flexible task can also receive a chronological distribution. Use at most one fragment per date, each at least ten minutes, and show the proposal only when the full preferred workload fits. On approval revalidate all parts in one transaction. The final task keeps its ID, steps and output target. Preceding tasks receive new IDs. Shared series and dependencies preserve order. No session is fabricated. A manual edit uses the form and impact preview. Explicitly confirmed conflicts remain visible.
5. Flexible calendar reservations become visible on Today when the execution date opens. An approved Replan can replace these slots. An edit superseding the current daily plan prevents automatic early advancement from reinstating stale blocks. Fixed appointments require explicit edits.
6. Goal outlook compares remaining units with individually available time and linked workload. Time targets already use minutes. Otherwise prefer configured minutes per unit, then a same-goal ratio of completed session minutes to matching outputs by task. Reject mixed unit or definition samples. Without a rate, omit required minutes and gap. Treat the gap as conditional on known dates and report unknown or conflicted dates separately. Goal outlooks compete for the same free time and must never be summed as independent capacity.

Calendar rollups use the latest approved day plan when available and otherwise the dated fixed and flexible bookings. Workload counts pending activities. Historical actuals sum distinct sessions on the wake day. Unaccounted minutes equal the elapsed waking interval less tracked minutes, floored at zero. Sessions retain real timestamps across midnight.
