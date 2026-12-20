import { relevance } from "../domain/goals";
import {
  latest,
  forDay,
  type Day,
  type Task,
  type State,
} from "../domain/model";
import { date } from "../domain/time";
import { capacity, commitments, eligible, rank, byStart } from "./plan";

export function advance(s: State, d: Day, now: number) {
  const plan = latest(s, d);
  if (!plan) return;
  // Calendar edits supersede individual blocks. Wait for explicit Replan
  // before deriving an automatic revision from a stale daily plan.
  if (s.tasks.some((t) => t.supersedes === plan.id)) return;
  const c = capacity(s, d, now);
  const pending = commitments(s, d, now);
  if (c.conflicts.length || freeBudget(s, d, now) < 0) return;
  const first = pending.find((b) => {
    if (b.start <= c.start || b.locked || b.pinned) return false;
    const task = s.tasks.find((t) => t.id === b.task)!;
    if (task.category === "Break" || !eligible(s, d, task, c.start))
      return false;
    const end = c.start + b.end - b.start;
    return (
      end <= d.bed &&
      (!task.deadline || end <= task.deadline) &&
      !pending.some((x) => x !== b && x.start < end && x.end > c.start)
    );
  });
  if (!first) return;
  const t = s.tasks.find((t) => t.id === first.task)!;
  const end = c.start + first.end - first.start;
  const blocks = plan.blocks.map((b) =>
    b.task === first.task && b.start === first.start
      ? { ...b, start: c.start, end }
      : b,
  );
  return { blocks: blocks.sort(byStart), task: t.id };
}
// Subtract committed flexible time once per task, even across split blocks.
export function freeBudget(s: State, d: Day, now: number) {
  const c = capacity(s, d, now);
  const totals = new Map<string, number>();
  for (const b of commitments(s, d, now)) {
    if (b.locked || b.pinned) continue;
    const minutes = Math.max(0, (b.end - Math.max(b.start, c.start)) / 60);
    totals.set(b.task, (totals.get(b.task) ?? 0) + minutes);
  }
  const used = c.flex.reduce(
    (n, t) =>
      n + Math.max(0, (totals.get(t.id) ?? 0) - (t.essential ? t.min : 0)),
    0,
  );
  return c.available - used;
}
export function recommendations(s: State, d: Day, now: number) {
  const c = capacity(s, d, now),
    blocks = commitments(s, d, now);
  const next = blocks.find((b) => b.end > now);
  const minutes = Math.max(
    0,
    Math.min(
      freeBudget(s, d, now),
      Math.floor(((next?.start ?? d.bed) - c.start) / 60),
    ),
  );
  const today = forDay(s, d);
  const suggestions = s.tasks
    .filter(
      (t) =>
        !t.archived &&
        !t.done &&
        !t.fixed &&
        !t.routine &&
        !today.includes(t) &&
        (!t.scheduled || t.scheduled <= date(d.wake)) &&
        eligible(s, d, t, c.start) &&
        (!t.deadline ||
          t.deadline < now ||
          c.start + t.min * 60 <= t.deadline) &&
        t.min <= minutes,
    )
    .sort((a, b) => rank(a, b, now, d.mode, s))
    .slice(0, 4);
  return { minutes, suggestions };
}
export function explain(t: Task, now: number, s?: State) {
  const due = t.deadline
    ? t.deadline < now
      ? "Overdue"
      : t.deadline < now + 86400
        ? "Due within 24h"
        : "Due " + date(t.deadline)
    : "";
  return [
    t.scope ?? "Backlog",
    s ? relevance(s, t, now).reason : "",
    due,
    t.priority,
    "alignment " + (t.alignment ?? 0) + "/5",
    t.min + " min fits",
  ]
    .filter(Boolean)
    .join(" · ");
}
