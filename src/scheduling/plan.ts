import { date } from "../domain/time";
import { relevance, goalNames } from "../domain/goals";
import {
  active,
  latest,
  elapsed,
  forDay,
  type Day,
  type State,
  type Block,
  type Task,
} from "../domain/model";
export function score(t: Task, now: number, mode: string, s?: State) {
  const urgent = t.deadline
    ? t.deadline < now
      ? 9
      : t.deadline <= now + 86400
        ? 6
        : t.deadline <= now + 604800
          ? 2
          : 0
    : 0;
  return (
    (t.alignment ?? 0) * 2 +
    (3 - Number(t.priority[1])) * 3 +
    urgent +
    (s ? relevance(s, t, now).bonus : 0) +
    (mode === "Founder" && t.category === "Entrepreneurship" ? 25 : 0)
  );
}
export function rank(a: Task, b: Task, now = 0, mode = "", s?: State) {
  return (
    score(b, now, mode, s) - score(a, now, mode, s) ||
    (a.deadline ?? Infinity) - (b.deadline ?? Infinity) ||
    a.id.localeCompare(b.id)
  );
}
export function eligible(s: State, d: Day, t: Task, at: number) {
  return (
    (!t.earliest || date(d.wake) >= t.earliest) &&
    (t.energy ?? 1) <= d.energy &&
    (!t.release || t.release <= at) &&
    (!t.dependencies ||
      t.dependencies.every((id) => s.tasks.some((x) => x.id === id && x.done)))
  );
}
export function pendingBlocks(s: State, d: Day) {
  const plan = latest(s, d);
  const slots: Block[] = forDay(s, d)
    .filter(
      (t) =>
        t.slot &&
        !t.done &&
        (!plan || t.supersedes === plan.id) &&
        !s.sessions.some(
          (v) => v.task === t.id && v.blockStart === t.slot && v.end,
        ),
    )
    .map((t) => ({
      task: t.id,
      title: t.title,
      start: t.slot!,
      end: t.slot! + t.pref * 60,
      locked: false,
    }));
  return slots.concat(
    (plan?.blocks ?? []).filter((b) => {
      const task = s.tasks.find((t) => t.id === b.task);
      return (
        task &&
        task.scheduled === date(d.wake) &&
        task.supersedes !== plan?.id &&
        !task.done &&
        !task.archived &&
        !task.fixed &&
        !b.locked &&
        (!task.release || task.release <= b.start) &&
        !s.sessions.some(
          (v) =>
            v.day === d.id &&
            v.task === b.task &&
            v.end &&
            v.blockStart === b.start &&
            v.start >= plan!.approved,
        )
      );
    }),
  );
}
export const byStart = (a: Block, b: Block) =>
  a.start - b.start || a.task.localeCompare(b.task);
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
  const pins = pendingBlocks(s, d).filter(
    (b) => b.pinned && pending.some((t) => t.id === b.task),
  );
  const locked: Block[] = pending
    .filter((t) => t.fixed)
    .map((t) => ({
      task: t.id,
      title: t.title,
      start: t.fixed!,
      end: t.fixed! + 60 * t.pref,
      locked: true,
    }))
    .sort(byStart);
  for (const task of pending) {
    const lead = (task.travel ?? 0) + (task.preparation ?? 0);
    if (task.fixed && lead)
      locked.push({
        task: task.id,
        title: ("Travel and prep · " + task.title).slice(0, 300),
        start: task.fixed - lead * 60,
        end: task.fixed,
        locked: true,
        buffer: true,
      });
  }
  locked.push(...pins);
  locked.sort(byStart);
  let cursor = start,
    fixed = 0;
  const conflicts: string[] = [];
  if (
    pending
      .filter((t) => t.category === "Employment")
      .reduce((n, t) => n + t.pref, 0) > 720
  )
    conflicts.push("Job commitment exceeds 12 hours including breaks");
  for (const t of pending)
    if (
      t.routine &&
      t.disposition === "rescheduled" &&
      pending.some((x) => x !== t && x.routine === t.routine)
    ) {
      conflicts.push(
        "Rescheduled occurrence collides · skip or move one " + t.title,
      );
    }
  for (const [i, b] of locked.entries()) {
    if (b.end <= start) continue;
    if (b.start < d.wake || b.end > d.bed)
      conflicts.push(b.title + " falls outside waking hours");
    if (
      !b.pinned &&
      locked
        .slice(0, i)
        .some((a) => !a.pinned && a.end > Math.max(b.start, start))
    )
      conflicts.push("Overlapping commitment · " + b.title);
    const deadline = pending.find((t) => t.id === b.task)?.deadline;
    if (deadline && b.end > deadline)
      conflicts.push("Deadline conflict · " + b.title);
    fixed +=
      Math.max(0, Math.min(d.bed, b.end) - Math.max(cursor, b.start)) / 60;
    cursor = Math.max(cursor, b.end);
  }
  const flex = pending
    .filter((t) => !t.fixed && !pins.some((b) => b.task === t.id))
    .map((t) => {
      if (!t.split) return t;
      const spent = Math.floor(
        s.sessions
          .filter((v) => v.day === d.id && v.task === t.id && v.end)
          .reduce((n, v) => n + v.seconds, 0) / 60,
      );
      if (!spent) return t;
      const pref = Math.max(0, t.pref - spent);
      return {
        ...t,
        min: Math.min(pref, Math.max(10, t.min - spent)),
        pref,
        max: Math.max(0, t.max - spent),
      };
    });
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
  const hold = focus && remaining;
  const start = Math.ceil(at / 60) * 60;
  const holdStart = focus?.fixed ?? start;
  const heldMinutes = Math.max(
    focus?.fixed ? focus.pref : 0,
    (start - holdStart) / 60 + (remaining ?? 0),
  );
  const c = capacity(
    hold
      ? {
          ...s,
          tasks: s.tasks.map((t) =>
            t === focus ? { ...t, fixed: holdStart, pref: heldMinutes } : t,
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
  for (const b of blocks)
    if (
      b.pinned &&
      (s.tasks.find((t) => t.id === b.task)?.energy ?? 1) > d.energy
    )
      errors.push("Locked task exceeds energy · " + b.title);
  if (running && !hold && !focus?.fixed)
    errors.push("Estimate the remaining focus time to replan.");
  if (!hold && focus?.fixed && focus.fixed + focus.pref * 60 <= at)
    errors.push(
      "Finish or stop the overrun before replanning this fixed task.",
    );
  let budget = c.available;
  const ordered = c.flex.sort(
    (a, b) =>
      Number(b.essential) - Number(a.essential) || rank(a, b, at, d.mode, s),
  );
  const queue = [...ordered];
  // Resolve prerequisites before dependents while keeping stable priority order.
  for (let pass = 0; queue.length && pass <= ordered.length; pass++) {
    const count = queue.length;
    for (let i = 0; i < count; i++) {
      const t = queue.shift()!;
      if (t.dependencies?.some((id) => queue.some((q) => q.id === id))) {
        queue.push(t);
        continue;
      }
      place(t);
    }
    if (queue.length === count) break;
  }
  for (const t of queue)
    (t.essential ? errors : excluded).push("Circular dependency · " + t.title);
  function place(t: Task) {
    const reject = (why: string) =>
      (t.essential ? errors : excluded).push(
        [why, t.title, goalNames(s, t)]
          .filter(Boolean)
          .join(" · ")
          .slice(0, 400),
      );
    if (!t.pref) {
      excluded.push("Allocation spent · complete or update " + t.title);
      return;
    }
    if ((t.energy ?? 1) > d.energy)
      return reject("Needs energy " + t.energy + "/5");
    if (!t.essential && budget < t.min)
      return reject("Short by " + (t.min - budget) + " min");
    let start = Math.max(t.release ?? 0, c.start);
    for (const id of t.dependencies ?? []) {
      if (s.tasks.find((x) => x.id === id)?.done) continue;
      const prerequisite = blocks.filter((b) => b.task === id).at(-1);
      if (!prerequisite) return reject("Waiting for prerequisite");
      start = Math.max(start, prerequisite.end);
    }
    const limit = Math.min(d.bed, t.deadline ?? Infinity);
    const gaps: { start: number; size: number }[] = [];
    for (const b of [...blocks, { start: limit, end: limit }]) {
      const size = Math.floor((Math.min(limit, b.start) - start) / 60);
      if (size > 0) gaps.push({ start, size });
      start = Math.max(start, b.end);
    }
    const whole = gaps.find((g) => g.size >= t.min);
    const pieces: Block[] = [];
    let need = t.min;
    for (const g of whole
      ? [whole]
      : t.split
        ? gaps
            .filter((g) => g.size >= 10)
            .sort((a, b) => b.size - a.size || a.start - b.start)
        : []) {
      let use = Math.min(need, g.size);
      if (need > use && need - use < 10) use = need - 10;
      if (!whole && use < 10) continue;
      pieces.push({
        task: t.id,
        title: t.title,
        start: g.start,
        end: g.start + use * 60,
        locked: false,
      });
      need -= use;
      if (!need) break;
    }
    if (need)
      return reject(
        t.deadline && t.deadline <= d.bed
          ? "No slot before deadline"
          : t.split
            ? "Insufficient usable gaps"
            : "No continuous slot",
      );
    blocks.push(...pieces);
    blocks.sort(byStart);
    if (!t.essential) budget -= t.min;
  }
  // Expand only where the remaining placements and deadlines stay feasible.
  for (const t of ordered) {
    const index = blocks.findLastIndex((b) => b.task === t.id);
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
        if (neighbor.locked || neighbor.pinned) return;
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
  if (hold && !focus.fixed)
    for (const b of blocks) if (b.task === focus.id) b.locked = false;
  return { blocks, excluded, errors, reserve: c.reserve };
}
export function commitments(s: State, d: Day, now: number) {
  const c = capacity(s, d, now);
  return [
    ...c.locked,
    ...pendingBlocks(s, d).filter(
      (b) => !b.pinned && c.flex.some((t) => t.id === b.task),
    ),
  ].sort(byStart);
}
export function impact(s: State, d: Day, now: number) {
  const a = active(s);
  if (!a) return;
  const finish = now + Math.max(0, a.allocation * 60 - elapsed(a, now));
  const later = commitments(s, d, now).filter(
    (b) => b.task !== a.task && b.end > a.start,
  );
  const next = later.find((b) => b.end > now) ?? later.at(-1);
  if (next) return { next, delay: Math.ceil((finish - next.start) / 60) };
}

export type Adjustment = { start: number; pinned: boolean };
export function review(
  s: State,
  d: Day,
  base: Block[],
  at: number,
  edits?: Adjustment[],
) {
  const errors: string[] = [];
  const blocks = base
    .map((b, i) => {
      const edit = edits?.[i];
      if (!edit) return { ...b };
      if (
        (b.locked || active(s)?.task === b.task) &&
        (edit.start !== b.start || edit.pinned)
      )
        errors.push("Cannot move fixed or active work");
      return {
        ...b,
        start: edit.start,
        end: edit.start + b.end - b.start,
        pinned: edit.pinned,
      };
    })
    .sort(byStart);
  for (const [i, b] of blocks.entries()) {
    const t = s.tasks.find((t) => t.id === b.task)!;
    if (
      !b.locked &&
      !(
        base.find((x) => x.task === b.task && x.start === b.start)?.pinned &&
        b.start < at
      ) &&
      (b.start < Math.max(at, t.release ?? 0) || b.end > d.bed || b.start % 60)
    )
      errors.push("Outside remaining hours · " + t.title);
    if (t.deadline && b.end > t.deadline)
      errors.push("Deadline conflict · " + t.title);
    if (i && blocks[i - 1].end > b.start) errors.push("Overlap · " + t.title);
    for (const dep of t.dependencies ?? []) {
      if (s.tasks.find((x) => x.id === dep)?.done) continue;
      const last = blocks.findLast((x) => x.task === dep);
      if (!last || last.end > b.start)
        errors.push("Prerequisite unfinished · " + t.title);
    }
  }
  // A split is a single allocation. Pinning locks all its fragments together.
  for (const b of blocks)
    if (blocks.some((x) => x.task === b.task && x.pinned)) b.pinned = true;
  return { blocks, errors };
}
