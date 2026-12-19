# Design system

## Confirmed experience

Minimal, professional, distraction-free and responsive, with laptop-first layouts, dark and light modes and a daily planning target of approximately 5–10 minutes. The following layout and interaction details are proposals.

## Seven destinations

| Section | Primary interaction |
| --- | --- |
| Today | Review capacity, approve the timeline, focus on one task and close the day |
| Calendar | Inspect fixed and flexible blocks, check future availability and review conflicts |
| Inbox and Backlog | Capture a title quickly, refine estimates, inspect ranking and schedule fitting work |
| Routines | Edit mode overrides, recurrence, timing, targets and exceptions. Preview upcoming occurrences. |
| Goals and Sprints | Set sprint outcomes, trace parent goals and review quarterly evidence |
| Analytics | Compare original, revised and actual time alongside output, sleep and energy |
| Settings and Life Configuration | Manage modes, categories, units, theme, zone, privacy, reminders, backup, restore and export |

## Today flow

1. **Open day** — Show wake time, previous sleep, energy, mode and expected sleep together. Distinguish missing information from recorded zero. Allow quick correction.
2. **Review** — Show remaining time, locks, essentials, reserve and allocatable minutes. Present the timeline beside unscheduled work. Explain a shortage in minutes and give concrete choices. Keep approval separate from generation.
3. **Focus** — Make the current task, expected output, subtask progress and countdown prominent. Show the next commitment and safe stopping time. Keep pause, resume, finish and correction reachable. Overtime shows elapsed excess without a blocking dialog.
4. **Adapt** — Offer manual replan with before and after times, reasons and effects. Keep the active plan until confirmation. A canceled proposal changes nothing.
5. **Finish** — Show elapsed work, checked subtasks, output entry and optional learning or evidence. Offer the next eligible action. At sleep, show unresolved items and keep honest actuals.

## Proposed visual and interaction rules

- Use a neutral background, high-contrast text, one accent for the primary action and distinct caution and conflict states. Pair color with words or symbols. Use semantic theme tokens for surfaces, text, borders, focus, success and warnings.
- Start with a 4 px spacing scale, 16 px body text and tabular timer digits. Show date offsets after midnight. Label planned, revised and actual values explicitly.
- On narrow screens stack focus, commitments and backlog in that order. Keep core actions keyboard accessible with visible focus, labeled fields, reduced motion and text alternatives for charts. Announce timer state changes without reading every tick.
- Reuse a capacity summary, timeline block, task editor, progress indicator, timer controls, conflict list, plan comparison and confirmation dialog. Allow keyboard movement alongside drag actions.
- Distinguish empty inbox, no feasible capacity, pending routine decision, denied notifications and failed save. Preserve drafts on recoverable errors. Offer in-app reminders if the OS channel is unavailable.
