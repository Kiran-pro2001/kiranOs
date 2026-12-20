# KiranOS design system

## Philosophy

Make the current decision obvious. Today gives priority to the active task, time remaining and next commitment. Supporting information stays close to the action it explains. Use warm neutral surfaces, editorial spacing and restrained color. The angular K mark and segmented countdown are the two signature elements. Avoid gradients, glass effects, heavy shadows and ornamental badges.

Keep planning within the product’s 5–10 minute target. Reflect actual records, show missing values honestly and preserve local-only operation. An interface change must never trigger scheduling or modify an approved plan.

## Source of truth

[style.css](../src/ui/style.css) loads Tailwind, [tokens](../src/ui/theme.css), [shared controls](../src/ui/controls.css), [workspace layout](../src/ui/workspace.css), [execution styles](../src/ui/execution.css), [goal styles](../src/ui/goals.css) and [calendar styles](../src/ui/calendar.css). Import this entry point once. Use theme-aware CSS properties or the corresponding Tailwind utilities such as `bg-surface`, `text-ink`, `border-line` and `rounded-card`. The dark theme overrides values on the shell. Future screens inherit the same layer.

### Semantic colors

| Role | CSS variable | Light | Dark |
| --- | --- | --- | --- |
| Canvas | `--canvas` | #F5F4F0 | #101211 |
| Surface | `--surface` | #FFFFFF | #1D211F |
| Elevated or selected surface | `--raised` | #ECEBE5 | #262C28 |
| Decorative separators | `--border` | #DADCD5 | #343A35 |
| Input and checkbox outline | `--control` | #777E77 | #828981 |
| Primary text | `--ink` | #161A17 | #F2EFE8 |
| Supporting text | `--muted` | #5D655F | #ACB0AA |
| Iris action and focus | `--iris` | #5141B8 | #ADA4EE |
| Champagne and warning | `--champagne` | #8A561A | #D6B78A |
| Success | `--success` | #246B46 | #A9D3B5 |
| Error | `--error` | #B93838 | #F3A6A1 |

Pair solid iris with `--on-iris` and monochrome actions with `--on-action`. Reserve the iris wash for active work or a selected choice. Use the stronger control outline for interactive boundaries. Always accompany error, priority and completion colors with text or an icon. Lucide icons inherit currentColor and use 18 px by default, 16 px in compact metadata.

### Typography and spacing

Locally bundled Inter Variable supports both themes. Keep dynamic numerals tabular. Use 32 px / 500 page headings, 20 px / 550 section headings, 14 px body text, 12–13 px supporting labels and 36–44 px metrics. The main countdown is 48–64 px. Reduce its size for an hours field or overtime sign to keep all digits inside the dial. Avoid animating digit changes. Metric units are smaller than their values.

Use a four-pixel spacing foundation. Group related controls at 8 px, label and action sets at 12 px, form fields at 16 px, panels at 24 px and sections at 32 px. The standard panel radius is 20 px and field radius is 10 px. Use circles for the profile and timeline nodes, and pill geometry for switches.

## Layout and behavior

- Above 1100 px, the sidebar toggles between 216 and 80 px. Preserve the browser-local preference. At 961–1100 px use an icon rail and retain the two-column layout. Today devotes roughly 65% to execution and 35% to the chronological timeline.
- On laptops up to 815 px tall, tighten panel padding and vertical gaps. Keep focus actions, capture and the execution list heading visible for ordinary task names. Allow long content to wrap.
- At 960 px and below, stack columns and offer a timeline jump. At 760 px and below, move navigation above the content and group metrics in two columns. At 600 px and below, prioritize focus before metrics and present dialogs as bottom sheets.
- Today places wake-date context, mode, energy and sleep near Edit day and Replan. The four metrics share one ruled area. The focus panel includes task intent, preferred and allocated durations, elapsed work, timer controls, subtasks and upcoming impact. A projected gap starts after the current allocation’s remaining time. This projection never changes actual session records.
- Inbox supports quick capture and task editing. Routines separates user templates from optional starters. History uses keyboard-accessible tabs for execution days and task decisions. Settings groups preferences, local data and reminders. Goals and Sprints uses one horizon selector, a date navigator, and aligned outcome rows. Show actual, target, remaining quantity, method and status together. The three-day strip uses explicit date labels and recorded time. Stack it on narrow screens. Use drawers for goal details, edits and reviews. Future Analytics screens should reuse these patterns.

## Component specifications

Use [components.tsx](../src/ui/components.tsx), [navigation.tsx](../src/ui/navigation.tsx) and [work.tsx](../src/ui/work.tsx).

| Component | Approved use |
| --- | --- |
| Button | Primary iris for the focus or submission action, solid for Replan, bordered for supporting actions, icon for named compact actions, plain for inline actions. Defaults to button inside forms. |
| Input, Select, Checkbox, Switch | Preserve native semantics, labels, constraints, values and keyboard behavior. Use a switch for a persistent setting and a checkbox for a checklist item. |
| Metric, Progress, Chart | Provide value, unit, context and an accessible name. A chart must have readable text alongside its marks. |
| TaskRow, Priority, Badge | Title opens the editor. Expose priority as P0–P3 with a flag. Distinguish preferred, approved and actual time. Reuse the subtask controls and completion feedback. |
| Countdown | Pass signed remaining seconds and total allocated seconds. A segmented SVG surrounds a numeric timer. Overtime uses an explicit plus sign and label. Keep the timer silent to assistive technology between state changes. |
| TimelineBlock | Pair local time with a status, title and duration. Show next-day offsets and overlaps. Preserve appointments and distinguish open gaps from allocatable time. |
| Dialog, Drawer | Native modal focus containment, Escape and close action. Restore focus on dismissal. Short edits use dialogs. Task, routine and replan forms use drawers. |
| Tabs | Use a named tablist, one selected tab and associated panels. Arrow keys, Home and End move selection. |
| Notification, ErrorState | Use polite non-blocking status messages for saves and completion. Persistent errors use alerts with a recovery action. Preserve unsaved form input on failure. |
| EmptyState, Loading | Explain the current state briefly and keep the next relevant action available. Avoid fabricated example metrics. |
| Navigation | Seven functional destinations, visible active state and keyboard names in compact mode. Theme and sidebar state stay in browser storage. |

### Approved examples

```tsx
<Button variant="primary" type="submit">Save task</Button>
<Button variant="icon" aria-label="Correct time" onClick={correct}>
  <NotebookPen />
</Button>
<Switch name="enabled" defaultChecked={routine.enabled}>
  Enable automatic generation
</Switch>
<Countdown left={allocationSeconds - elapsedSeconds} total={allocationSeconds} />
<Progress label="Tasks completed" value={done} max={tasks.length} />
```

## Charts and data integrity

Show task completion and outcome measurements separately. Use a real denominator, a common unit and a visible label. Omit percentage progress for an empty list. Before the first matching measurement, show the target alone. Cap the drawn bar at its maximum while keeping the real total visible. Preserve zero values, missing estimates and time corrections. For future time series, label axes and periods, provide a text equivalent and distinguish series by line style or shape as well as color.

## Interaction and accessibility

- Use 170 ms transitions for hover, pressed and selection changes. Respect reduced-motion preferences. Do not animate the rail across responsive breakpoints.
- Use a two-pixel iris focus outline with a three-pixel offset. Include accessible names for icon-only actions. Use native disabled controls and explicit active or selected attributes. Keep common actions around 40–44 px tall and compact controls at least 24 px.
- Target WCAG AA contrast of 4.5:1 for normal text, 3:1 for large text and 3:1 for essential non-text boundaries. Verify actual rendered foreground and background pairs. Avoid opacity reductions on completed text.
- Test Tab traversal, Escape, tablist keys, compact navigation, both themes and long labels. Content must remain reachable without horizontal page scrolling. Preserve the slash shortcut for capture outside forms.

## Verification and reference captures

Build first, then run `npm run test:browser`. [The browser fixture](../tests/design.spec.ts) uses a temporary SQLite service and synthetic records. It measures rendered text pairs on all seven screens in both themes at 1440, 1366, 820, 390 and 360 px. It also checks layout overflow, timer control visibility, focus return and keyboard interactions. These checks complement manual inspection. They do not establish full accessibility conformance.

[Dark Today](screenshots/Today-dark-1440.png) · [Light Today](screenshots/Today-light-1366.png) · [Tablet](screenshots/Today-dark-820.png) · [Mobile](screenshots/Today-light-390.png) · [Compact navigation](screenshots/compact-dark.png) · [Replan](screenshots/Replan-dark.png) · [Routines](screenshots/Routines-light-1440.png) · [Inbox](screenshots/Inbox-dark-1440.png) · [History](screenshots/History-light-1440.png) · [Settings](screenshots/Settings-dark-1440.png)


## Calendar

Use the Day, Week and Month segmented control with an explicit pressed state. Keep the date picker, navigation and creation actions together. Show the source of capacity on each date. Free time, workload, planned versus actual and reserve totals retain their meaning when activity filters change. Missing estimates use text or a dash. Label projected routines and fixed, flexible and completed items alongside their semantic border colors.

Use seven Monday-first columns on laptops. Below 1151 px switch to a chronological grid of three columns, then two on small screens. Day details use a single column. Below 431 px use two rows of text navigation. Drag and resize always end in an editable drawer. Provide the same operation through the activity title. Use native buttons, labeled filters, visible focus and status text. Calendar examples use synthetic data only.

[Week in dark mode](screenshots/Calendar-Week-dark-1366.png) · [Week in light mode](screenshots/Calendar-Week-light-1366.png) · [Month](screenshots/Calendar-Month-light-1366.png) · [Day on mobile](screenshots/Calendar-Day-dark-390.png)
