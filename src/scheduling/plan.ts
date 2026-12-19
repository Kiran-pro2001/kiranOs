import {
  active,
  elapsed,
  forDay,
  type Day,
  type State,
  type Block,
  type Task,
} from "../domain/model";
export function rank(a: Task, b: Task) {
  return (
    a.priority.localeCompare(b.priority) ||
    (a.deadline ?? Infinity) - (b.deadline ?? Infinity) ||
    a.id.localeCompare(b.id)
  );
}
export function capacity(s: State, d: Day, now: number) {
  const start = Math.ceil(Math.max(d.wake, now) / 60) * 60;
  const window = Math.max(0, Math.floor((d.bed - start) / 60));
  const recovery =
    d.sleep && s.settings.target
      ? Math.max(
          0,
          Math.ceil((s.settings.target * 3600 - (d.wake - d.sleep)) / 60),
        )
      : 0;
  const pending = forDay(s, d).filter((t) => !t.done);
  const locked = pending
    .filter((t) => t.fixed)
    .map((t) => ({
      task: t.id,
      title: t.title,
      start: t.fixed!,
      end: t.fixed! + 60 * t.pref,
      locked: true,
    }))
    .sort((a, b) => a.start - b.start);
  let cursor = start,
    fixed = 0;
  const conflicts: string[] = [];
  for (const [i, b] of locked.entries()) {
    if (b.start < d.wake || b.end > d.bed)
      conflicts.push(b.title + " falls outside waking hours");
    if (locked.slice(0, i).some((a) => a.end > b.start))
      conflicts.push("Overlapping commitment · " + b.title);
    const deadline = pending.find((t) => t.id === b.task)?.deadline;
    if (deadline && b.end > deadline)
      conflicts.push("Deadline conflict · " + b.title);
    fixed +=
      Math.max(0, Math.min(d.bed, b.end) - Math.max(cursor, b.start)) / 60;
    cursor = Math.max(cursor, b.end);
  }
  const flex = pending.filter((t) => !t.fixed);
  const sum = (items: Task[]) => items.reduce((n, t) => n + t.min, 0);
  const essential = sum(flex.filter((t) => t.essential));
  const base = window - fixed - essential - recovery;
  const reserve = Math.max(0, Math.ceil(base / 10));
  const available = Math.max(0, base - reserve);
  const short = Math.max(0, sum(flex) + fixed + recovery + reserve - window);
  return {
    window,
    fixed,
    essential,
    recovery,
    reserve,
    available,
    short,
    locked,
    flex,
    start,
    conflicts,
  };
}
// Only invoked for explicit proposals and server-side verification of approval.
export function propose(s: State, d: Day, at: number, remaining?: number) {
  const running = active(s);
  // Hold the user-estimated remaining session in place without altering the timer or task.
  const focus = s.tasks.find((t) => t.id === running?.task);
  const hold = focus && !focus.fixed && remaining;
  const c = capacity(
    hold
      ? {
          ...s,
          tasks: s.tasks.map((t) =>
            t === focus
              ? { ...t, fixed: Math.ceil(at / 60) * 60, pref: hold }
              : t,
          ),
        }
      : s,
    d,
    at,
  );

  const blocks: Block[] = c.locked.filter((b) => b.end > c.start);
  const excluded = c.locked
    .filter((b) => b.end <= c.start)
    .map((b) => "Past fixed time · " + b.title);
  const errors = [...c.conflicts];
  if (running && !hold && !focus?.fixed)
    errors.push("Estimate the remaining focus time to replan.");
  if (focus?.fixed && focus.fixed + focus.pref * 60 <= at)
    errors.push(
      "Finish or stop the overrun before replanning this fixed task.",
    );
  let budget = c.available;
  const ordered = c.flex.sort(
    (a, b) => Number(b.essential) - Number(a.essential) || rank(a, b),
  );
  for (const t of ordered) {
    let start = c.start;
    for (const b of blocks) {
      if (start + t.min * 60 <= b.start) break;
      start = Math.max(start, b.end);
    }
    if (
      (!t.essential && budget < t.min) ||
      start + t.min * 60 > Math.min(d.bed, t.deadline ?? Infinity)
    ) {
      (t.essential ? errors : excluded).push("No fitting slot · " + t.title);
      continue;
    }
    blocks.push({
      start,
      end: start + t.min * 60,
      task: t.id,
      title: t.title,
      locked: false,
    });
    blocks.sort((a, b) => a.start - b.start);
    if (!t.essential) budget -= t.min;
  }
  // Expand only where the remaining placements and deadlines stay feasible.
  for (const t of ordered) {
    const index = blocks.findIndex((b) => b.task === t.id);
    if (index < 0) continue;
    const b = blocks[index];
    // Propagate a delay through flexible neighbors up to the first lock.
    // Binary search the largest expansion that preserves every deadline.
    function shifted(extra: number) {
      let cursor = b.end + extra * 60;
      if (cursor > Math.min(d.bed, t.deadline ?? Infinity)) return;
      const moves: Block[] = [];
      for (const neighbor of blocks.slice(index + 1)) {
        if (cursor <= neighbor.start) break;
        if (neighbor.locked) return;
        const end = cursor + neighbor.end - neighbor.start;
        const due = ordered.find((item) => item.id === neighbor.task)?.deadline;
        if (end > Math.min(d.bed, due ?? Infinity)) return;
        moves.push({ ...neighbor, start: cursor, end });
        cursor = end;
      }
      return moves;
    }
    let extra = 0,
      high = Math.min(budget, t.pref - t.min);
    while (extra < high) {
      const mid = Math.ceil((extra + high) / 2);
      if (shifted(mid)) extra = mid;
      else high = mid - 1;
    }
    const moves = shifted(extra) ?? [];
    blocks.splice(index + 1, moves.length, ...moves);
    b.end += extra * 60;
    budget -= extra;
  }
  if (c.recovery + c.fixed + c.essential > c.window)
    errors.push("Protect recovery and essentials before approval.");
  if (hold) for (const b of blocks) if (b.task === focus.id) b.locked = false;
  return { blocks, excluded, errors, reserve: c.reserve };
}
export function commitments(s: State, d: Day, now: number) {
  const c = capacity(s, d, now);
  const approved = s.plans.findLast((p) => p.day === d.id)?.blocks ?? [];
  return [
    ...c.locked,
    ...approved.filter((b) => !b.locked && c.flex.some((t) => t.id === b.task)),
  ].sort((a, b) => a.start - b.start);
}
export function impact(s: State, d: Day, now: number) {
  const a = active(s);
  if (!a) return;
  const finish = now + Math.max(0, a.allocation * 60 - elapsed(a, now));
  const next = commitments(s, d, now).find(
    (b) => b.task !== a.task && b.end > a.start,
  );
  if (next) return { next, delay: Math.ceil((finish - next.start) / 60) };
}
