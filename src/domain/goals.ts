import { current, elapsed, type State, type Task } from "./model";
import { date } from "./time";
import type { Goal, GoalFields, Horizon } from "./goalModel";

const dayMs = 86400000;
export const shift = (day: string, n: number) =>
  new Date(Date.parse(day) + n * dayMs).toISOString().slice(0, 10);
export const distance = (a: string, b: string) =>
  (Date.parse(b) - Date.parse(a)) / dayMs;
export const logicalDay = (s: State, now: number) =>
  date(current(s)?.wake ?? now);

export function period(h: Horizon, day: string, anchor: string) {
  const year = +day.slice(0, 4),
    month = +day.slice(5, 7) - 1;
  const first = (m: number) =>
    new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 10);
  if (h === "Sprint") {
    const start = shift(anchor, 3 * Math.floor(distance(anchor, day) / 3));
    return { start, deadline: shift(start, 2) };
  }
  if (h === "Weekly") {
    const start = shift(day, -((new Date(day).getUTCDay() + 6) % 7));
    return { start, deadline: shift(start, 6) };
  }
  if (h === "Vision") return { start: "2027-01-01", deadline: "2031-12-31" };
  if (h === "Unassigned")
    return { start: "1970-01-01", deadline: "9999-12-31" };
  const size = h === "Monthly" ? 1 : h === "Quarterly" ? 3 : 12;
  const startMonth = month - (month % size);
  return {
    start: first(startMonth),
    deadline: shift(first(startMonth + size), -1),
  };
}
export function blankGoal(h: Horizon, day: string, anchor: string): GoalFields {
  return {
    title: "",
    description: "",
    category: "",
    parent: null,
    horizon: h,
    ...period(h, day, anchor),
    priority: "P2",
    alignment: 0,
    status: "Draft",
    method: "Quantity",
    indicator: "Outcome",
    unit: "",
    definition: "",
    target: 1,
    baseline: 0,
    value: 0,
    weight: 1,
    milestones: [],
    notes: "",
    evidence: "",
    kind: "Goal",
  };
}
export function goalNames(s: State, t: { goalIds?: string[]; goal?: string }) {
  return (
    t.goalIds
      ?.map((id) => s.goals.find((g) => g.id === id)?.title)
      .join(", ") ??
    t.goal ??
    ""
  );
}
export function ancestry(s: State, ids: string[] = []) {
  const found = new Set<Goal>();
  for (const id of ids) {
    let g = s.goals.find((x) => x.id === id);
    while (g && !found.has(g)) {
      found.add(g);
      const parent: string | null = g.parent;
      g = parent ? s.goals.find((x) => x.id === parent) : undefined;
    }
  }
  return [...found];
}
export function descendants(s: State, g: Goal) {
  const ids = new Set([g.id]);
  for (const id of ids)
    for (const x of s.goals) if (x.parent === id) ids.add(x.id);
  return ids;
}
export const linked = (ids: Set<string>, item: { goalIds?: string[] }) =>
  item.goalIds?.some((id) => ids.has(id));
export function inPeriod(
  range: { start: string; deadline: string },
  day: string,
) {
  return day >= range.start && day <= range.deadline;
}
export const outputDay = (s: State, at: number) =>
  date(
    s.days.find((d) => d.wake <= at && (!d.closed || at <= d.closed))?.wake ??
      at,
  );
export function records(s: State, g: Goal) {
  const ids = descendants(s, g);
  const days = new Set(
    s.days.filter((d) => inPeriod(g, date(d.wake))).map((d) => d.id),
  );
  return {
    sessions: s.sessions.filter((v) => days.has(v.day) && linked(ids, v)),
    outputs: s.outputs.filter(
      (o) => linked(ids, o) && inPeriod(g, o.logicalDate ?? outputDay(s, o.at)),
    ),
    tasks: s.tasks.filter((t) => linked(ids, t)),
    routines: s.routines.filter((r) => linked(ids, r)),
  };
}
export const matches = (o: State["outputs"][number], g: Goal) =>
  o.quantity !== undefined &&
  o.unit.trim() === g.unit &&
  (o.definition ?? "") === g.definition;
export const frozen = (s: State, id: string) =>
  s.reviews
    .find((r) => r.kind === "Sprint" && r.goals.some((x) => x.goal === id))
    ?.goals.find((x) => x.goal === id);
export function lifecycle(s: State, g: Goal) {
  const action = frozen(s, g.id)?.action;
  return action === "Skip"
    ? "Skipped"
    : action === "Discontinue"
      ? "Discontinued"
      : g.status;
}
export function progress(s: State, g: Goal, now: number) {
  const closed = frozen(s, g.id);
  let current = g.value;
  if (closed) current = closed.current;
  else if (g.method === "Time")
    current =
      g.baseline +
      records(s, g).sessions.reduce((n, v) => n + elapsed(v, now), 0) / 60;
  else if (g.method === "Quantity")
    current =
      g.baseline +
      records(s, g).outputs.reduce(
        (n, o) => n + (matches(o, g) ? o.quantity! : 0),
        0,
      );
  else if (g.method === "Milestones")
    current = g.milestones.filter((m) => m.done).length;
  else if (g.method === "Weighted") {
    const children = s.goals.filter(
      (x) =>
        x.parent === g.id &&
        !["Draft", "Discontinued", "Skipped"].includes(lifecycle(s, x)),
    );
    const total = children.reduce((n, c) => n + c.weight, 0);
    current = total
      ? (100 *
          children.reduce(
            (n, c) => n + c.weight * progress(s, c, now).fraction,
            0,
          )) /
        total
      : 0;
  }
  // Ignore floating-point residue from fractional outputs or weighted sums.
  if (Math.abs(g.target - current) <= Number.EPSILON * 8 * g.target)
    current = g.target;
  const remaining = Math.max(0, g.target - current);
  const fraction: number = Math.max(
    0,
    Math.min(1, (current - g.baseline) / (g.target - g.baseline)),
  );
  const day = logicalDay(s, now);
  const pace = distance(g.start, day) / (distance(g.start, g.deadline) + 1);
  const status = closed
    ? ((
        {
          "Carry forward": "Carried forward",
          Revise: "Revised",
          Skip: "Skipped",
          Discontinue: "Discontinued",
          Complete: "Achieved",
        } as Record<string, string>
      )[closed.action] ?? closed.action)
    : g.status !== "Active"
      ? g.status
      : !remaining
        ? "Achieved"
        : day > g.deadline
          ? "Overdue"
          : fraction < pace
            ? "At risk"
            : "On track";
  return { current, remaining, fraction, status };
}
export function relevance(s: State, t: Task, now: number) {
  const day = logicalDay(s, now),
    cycle = period("Sprint", day, s.settings.anchor);
  const prior =
    t.scheduled &&
    t.scheduled < day &&
    inPeriod(cycle, t.scheduled) &&
    !t.routine &&
    !t.fixed;
  let bonus = 0,
    reason = "";
  for (const g of ancestry(s, t.goalIds)) {
    if (g.status !== "Active" || g.start > day || frozen(s, g.id)) continue;
    const { remaining, fraction } = progress(s, g, now);
    if (!remaining) continue;
    const days = distance(day, g.deadline);
    const sprint = g.horizon === "Sprint" && inPeriod(g, day);
    const points =
      g.alignment +
      3 -
      Number(g.priority[1]) +
      (days <= 1 ? 5 : days <= 7 ? 2 : 0) +
      (sprint ? 6 : 0) +
      Math.ceil((1 - fraction) * 3);
    if (points > bonus) {
      bonus = points;
      reason = [
        g.title,
        g.priority,
        "alignment " + g.alignment + "/5",
        sprint ? "current sprint" : "",
        Number(remaining.toFixed(2)) + " " + g.unit + " left",
        "due " + g.deadline,
      ]
        .filter(Boolean)
        .join(" · ");
    }
  }
  return {
    bonus: bonus + (prior ? 4 : 0),
    reason: [prior ? "Unfinished this sprint" : "", reason]
      .filter(Boolean)
      .join(" · "),
  };
}
