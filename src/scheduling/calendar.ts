import {
  active,
  elapsed,
  type State,
  type Task,
  type Fields,
} from "../domain/model";
import { date, parse } from "../domain/time";
import { due, occurrence } from "../domain/routines";
import {
  distance,
  logicalDay,
  period,
  shift,
  progress,
  records,
  matches,
  ancestry,
  frozen,
} from "../domain/goals";
import type { Goal } from "../domain/goalModel";
import type { Placement } from "../domain/calendarModel";
import { capacity, pendingBlocks } from "./plan";

export const lead = (t: Fields) => (t.preparation ?? 0) + (t.travel ?? 0);
export const profileFor = (s: State, day: string) =>
  s.profiles.find((p) => p.dates.includes(day)) ??
  s.profiles.find((p) => p.weekdays.includes(new Date(day).getUTCDay()));
export function windowFor(s: State, day: string) {
  const actual = s.days.find((d) => date(d.wake) === day);
  if (actual) return { ...actual, bed: actual.closed ?? actual.bed };
  const profile = profileFor(s, day);
  if (!profile) return;
  const wake = parse(day + "T" + profile.wake);
  const bed = parse(day + "T" + profile.bed);
  return {
    wake,
    bed: bed > wake ? bed : bed + 86400,
    energy: profile.energy,
    mode: profile.mode,
  };
}
export function projected(s: State, day: string) {
  const w = windowFor(s, day);
  const items: Task[] = [];
  if (!w || s.days.some((d) => date(d.wake) === day)) return items;
  for (const r of s.routines) {
    if (
      !r.enabled ||
      r.archived ||
      (r.modes.length && !r.modes.includes(w.mode))
    )
      continue;
    for (const on of r.time ? [day, shift(day, 1)] : [day]) {
      const fixed = r.time ? parse(on + "T" + r.time) : null;
      if (fixed && (fixed < w.wake || fixed >= w.bed)) continue;
      if (
        !due(r, on) ||
        s.tasks.some((t) => t.routine === r.id && t.original === on)
      )
        continue;
      items.push(
        occurrence(r, on, day, fixed, w.mode, "projection-" + r.id + "-" + on),
      );
    }
  }
  return items;
}
export type CalendarEntry = {
  title: string;
  task?: Task;
  minutes: number;
  start?: number;
  projected?: boolean;
  locked?: boolean;
  buffer?: number;
  approved?: boolean;
};
type Gap = { start: number; end: number };
export const overlaps = (a: Gap, b: Gap) => a.start < b.end && b.start < a.end;
export function interval(e: CalendarEntry) {
  if (e.start)
    return {
      start: e.start - (e.buffer ?? 0) * 60,
      end: e.start + 60 * e.minutes,
    };
}
const pending = (t: Task) =>
  !t.archived &&
  !t.done &&
  t.disposition !== "missed" &&
  t.disposition !== "skipped";
function subtract(gaps: Gap[], used: Gap) {
  return gaps.flatMap((g) =>
    !overlaps(g, used)
      ? [g]
      : [
          { start: g.start, end: used.start },
          { start: used.end, end: g.end },
        ].filter((x) => x.end > x.start),
  );
}
// Read-only demand estimate. No generation, placement or plan approval runs here.
export function forecast(s: State, day: string, now: number, omit?: string) {
  const d = s.days.find((d) => date(d.wake) === day);
  const past = !!d?.closed || (!d && day < date(now));
  const w = past && !d ? undefined : windowFor(s, day);
  const profile = !d && !past ? profileFor(s, day) : undefined;
  const source = past
    ? "History"
    : d
      ? "Confirmed"
      : w
        ? "Estimated"
        : "Unknown";
  const sessions = s.sessions.filter((v) => v.day === d?.id);
  const actual = sessions.reduce((n, v) => n + elapsed(v, now), 0) / 60;
  const plans = s.plans.filter((x) => x.day === d?.id);
  const approved = plans
    .at(-1)
    ?.blocks.reduce((n, b) => n + (b.end - b.start) / 60, 0);
  const unaccounted = d
    ? Math.max(0, (Math.min(now, d.closed ?? now) - d.wake) / 60 - actual)
    : undefined;
  const start = w ? Math.ceil(Math.max(w.wake, now) / 60) * 60 : 0;
  const window = w && !past ? Math.max(0, Math.floor((w.bed - start) / 60)) : 0;
  const recovery =
    d && !past ? capacity(s, d, now).recovery : (profile?.recovery ?? 0);
  const end = w ? w.bed - recovery * 60 : 0;
  const entries: CalendarEntry[] = [];
  const blocks = d && !past ? pendingBlocks(s, d) : [];
  const running = d && !past ? active(s) : undefined;
  const conflicts: string[] = [];
  const list = s.tasks.filter(
    (t) => t.scheduled === day && t.id !== omit && !t.archived,
  );
  const projections = profile ? projected(s, day) : [];
  for (const projected of projections) {
    if (list.some((t) => t.routine === projected.routine && pending(t)))
      conflicts.push("Postponed occurrence collides · " + projected.title);
  }
  for (const t of [...list, ...projections]) {
    const assigned = blocks.filter((b) => b.task === t.id);
    if (assigned.length) {
      for (const b of assigned)
        entries.push({
          title: t.title,
          task: t,
          start: b.start,
          minutes: (b.end - b.start) / 60,
          locked: b.pinned,
          approved: true,
        });
    } else
      entries.push({
        title: t.title,
        task: t,
        minutes: t.pref,
        start: t.fixed ?? (!d ? t.slot : undefined) ?? undefined,
        locked: !!t.fixed,
        projected: projections.includes(t),
        buffer: lead(t),
      });
  }
  if (profile && w)
    for (const h of profile.holds) {
      const at = parse(day + "T" + h.start);
      entries.push({
        title: h.title,
        minutes: h.minutes,
        start: at < w.wake ? at + 86400 : at,
        locked: true,
        projected: true,
      });
    }
  // Include spillover from an adjacent execution date when the real timestamps intersect.
  if (w && !past)
    for (const t of s.tasks) {
      const at = t.fixed ?? t.slot;
      if (!at || t.id === omit || !pending(t) || t.scheduled === day) continue;
      if (at + t.pref * 60 > start && at - lead(t) * 60 < w.bed)
        entries.push({
          title: t.title,
          task: t,
          start: at,
          minutes: t.pref,
          locked: true,
          buffer: lead(t),
        });
    }
  entries.sort(
    (a, b) =>
      (a.start ?? Infinity) - (b.start ?? Infinity) ||
      a.title.localeCompare(b.title),
  );
  const deadlines = s.tasks.filter(
    (t) =>
      t.id !== omit && pending(t) && t.deadline && date(t.deadline) === day,
  );
  const booked = list.filter(
    (t) =>
      (t.fixed || t.slot) &&
      t.disposition !== "skipped" &&
      t.disposition !== "missed",
  );
  const planned =
    approved ??
    (booked.length
      ? booked.reduce((n, t) => n + t.pref + lead(t), 0)
      : undefined);
  const live = entries.filter((e) => !e.task || pending(e.task));
  const occupied: (Gap & { title: string })[] = [];
  let locked = 0,
    flex = 0,
    essential = 0;
  let gaps: Gap[] = w && end > start ? [{ start, end }] : [];
  const floating: CalendarEntry[] = [];
  for (const e of live) {
    const t = e.task;
    let span = interval(e);
    if (past) continue;
    if (
      t &&
      running?.task === t.id &&
      (!span || span.start === running.blockStart || t.fixed)
    ) {
      const left = Math.ceil(running.allocation - elapsed(running, now) / 60);
      if (left <= 0) conflicts.push("Active overtime · " + t.title);
      span = {
        start: Math.min(span?.start ?? start, start),
        end: Math.max(span?.end ?? 0, start + Math.max(0, left) * 60),
      };
    }
    if (span) {
      for (const other of occupied)
        if (overlaps(span, other))
          conflicts.push("Overlap · " + other.title + " / " + e.title);
      occupied.push({ ...span, title: e.title });
      if (w && (span.start < w.wake || span.end > end))
        conflicts.push("Outside usable window · " + e.title);
      if (t?.deadline && span.end > t.deadline)
        conflicts.push("After deadline · " + e.title);
      gaps = subtract(gaps, span);
    } else floating.push(e);
    const used = span
      ? Math.max(0, (span.end - Math.max(start, span.start)) / 60)
      : e.minutes;
    if (e.locked) locked += used;
    else if (t?.essential) {
      essential += Math.min(t.min, used);
      flex += Math.max(0, used - t.min);
    } else flex += used;
    if (
      t?.dependencies?.some(
        (id) =>
          !s.tasks.find((x) => x.id === id)?.done &&
          !s.tasks.some(
            (x) =>
              x.id === id && x.scheduled && x.scheduled <= day && pending(x),
          ),
      )
    )
      conflicts.push("Prerequisite unavailable · " + t.title);
    if (t?.deadline && t.deadline < start)
      conflicts.push("Deadline passed · " + t.title);
    if (w && t?.energy && t.energy > w.energy)
      conflicts.push("Energy shortfall · " + t.title);
  }
  if (
    live
      .filter((e) => e.task?.category === "Employment")
      .reduce((n, e) => n + e.minutes, 0) > 720
  )
    conflicts.push("Employment exceeds 12 hours including breaks");
  if (w && !past) {
    const prev = windowFor(s, shift(day, -1)),
      next = windowFor(s, shift(day, 1));
    if (!d && ((prev && prev.bed > w.wake) || (next && w.bed > next.wake)))
      conflicts.push("Waking windows overlap across dates");
  }
  const reserve = Math.ceil(
    Math.max(0, window - recovery - locked - essential) * 0.1,
  );
  const allocated = locked + essential + flex;
  const balance = window - allocated - recovery - reserve;
  const available = w && !past ? Math.max(0, Math.floor(balance)) : undefined;
  const shortfall = w && !past ? Math.max(0, Math.ceil(-balance)) : 0;
  for (const e of floating) {
    const limit = e.task?.deadline ?? Infinity;
    if (
      w &&
      !gaps.some(
        (g) =>
          Math.min(g.end, limit) - Math.max(g.start, e.task?.release ?? 0) >=
          60 * (e.task?.min ?? e.minutes),
      ) &&
      !e.task?.split
    )
      conflicts.push("No minimum slot · " + e.title);
  }
  return {
    day,
    d,
    profile,
    w,
    source,
    entries,
    conflicts,
    deadlines,
    occupied,
    floating,
    gaps,
    available,
    allocated,
    shortfall,
    reserve,
    recovery,
    window,
    actual,
    unaccounted,
    sessions,
    plans,
    planned,
  };
}
export type Forecast = ReturnType<typeof forecast>;
export function assessment(
  s: State,
  t: Fields,
  day: string,
  now: number,
  id?: string,
) {
  const f = forecast(s, day, now, id);
  const at = t.fixed ?? t.slot;
  const span = at
    ? { start: at - lead(t) * 60, end: at + t.pref * 60 }
    : undefined;
  const cost = t.pref + lead(t);
  const conflicts = span
    ? f.occupied.filter((b) => overlaps(b, span)).map((b) => b.title)
    : [];
  const timedRisk = f.entries
    .filter((e) => {
      const b = interval(e);
      return !!(
        span &&
        b &&
        e.task &&
        pending(e.task) &&
        !e.locked &&
        overlaps(b, span)
      );
    })
    .map((e) => e.title);
  const displaced = f.floating
    .filter(
      (e) =>
        span &&
        !f.gaps
          .flatMap((g) => subtract([g], span))
          .some((g) => g.end - g.start >= e.minutes * 60),
    )
    .map((e) => e.title);
  displaced.push(...timedRisk);
  const shortage =
    f.available === undefined ? undefined : Math.max(0, cost - f.available);
  const reasons = [...conflicts.map((x) => "Overlaps " + x)];
  if (
    f.w &&
    span &&
    (span.start < f.w.wake || span.end > f.w.bed - f.recovery * 60)
  )
    reasons.push("Outside usable hours");
  if (t.deadline && (span ? span.end > t.deadline : day > date(t.deadline)))
    reasons.push("After deadline");
  if (f.w && (t.energy ?? 1) > f.w.energy) reasons.push("Energy too low");
  if (t.dependencies?.some((k) => !s.tasks.find((x) => x.id === k)?.done))
    reasons.push("Prerequisites unfinished");
  if (shortage)
    for (const e of f.floating)
      if (!e.task?.essential && !displaced.includes(e.title))
        displaced.push(e.title);
  if (shortage) reasons.push(shortage + " min short at preferred durations");
  const impacted = s.goals.filter(
    (g) =>
      g.status === "Active" &&
      ["Weekly", "Sprint"].includes(g.horizon) &&
      g.start <= day &&
      g.deadline >= day &&
      !frozen(s, g.id) &&
      progress(s, g, now).remaining > 0,
  );
  return { f, reasons, displaced, impacted };
}
function fitsDemand(f: Forecast, span: Gap) {
  let gaps = subtract(f.gaps, span);
  for (const e of [...f.floating].sort(
    (a, b) => (a.task?.deadline ?? Infinity) - (b.task?.deadline ?? Infinity),
  )) {
    const idx = gaps.findIndex(
      (g) =>
        Math.max(g.start, e.task?.release ?? 0) + e.minutes * 60 <=
        Math.min(g.end, e.task?.deadline ?? Infinity),
    );
    if (idx < 0) return false;
    const start = Math.max(gaps[idx].start, e.task?.release ?? 0);
    gaps = subtract(gaps, { start, end: start + e.minutes * 60 });
  }
  return true;
}
export function suitable(
  s: State,
  t: Fields,
  f: Forecast,
  p: Placement,
  now: number,
) {
  const start = p.start - lead(t) * 60,
    end = p.start + p.minutes * 60;
  return !!(
    f.w &&
    f.available !== undefined &&
    !f.conflicts.length &&
    f.day === p.day &&
    (!t.earliest || p.day >= t.earliest) &&
    (!t.deadline || end <= t.deadline) &&
    start >= now &&
    (t.energy ?? 1) <= f.w.energy &&
    !t.dependencies?.some((id) => !s.tasks.find((x) => x.id === id)?.done) &&
    (t.category !== "Employment" ||
      f.entries
        .filter((e) => e.task?.category === "Employment" && pending(e.task))
        .reduce((n, e) => n + e.minutes, 0) +
        p.minutes <=
        720) &&
    p.minutes + lead(t) <= f.available &&
    f.gaps.some((g) => g.start <= start && end <= g.end) &&
    fitsDemand(f, { start, end })
  );
}
export function suggestions(
  s: State,
  t: Fields,
  now: number,
  id?: string,
  from?: string,
) {
  const today = logicalDay(s, now);
  const first = [today, t.earliest ?? today, from ?? today].sort().at(-1)!;
  const dates = Array.from({ length: 90 }, (_, i) => shift(first, i)).filter(
    (day) => !t.deadline || day <= date(t.deadline),
  );
  const options: Placement[] = [];
  const parts: Placement[] = [];
  let left = t.pref;
  const canSplit = t.split && !t.fixed && !t.external && t.pref >= 20;
  for (const day of dates) {
    const f = forecast(s, day, now, id);
    if (!f.available || !f.w || f.conflicts.length) continue;
    const routine = id ? s.tasks.find((x) => x.id === id)?.routine : undefined;
    if (
      routine &&
      f.entries.some((e) => e.task?.routine === routine && pending(e.task))
    )
      continue;
    for (const gap of f.gaps) {
      const until = Math.min(gap.end, t.deadline ?? Infinity);
      const room =
        Math.min(f.available, Math.floor((until - gap.start) / 60)) - lead(t);
      const minutes = Math.min(room, t.pref);
      if (minutes >= (t.fixed ? t.pref : t.min)) {
        for (const start of new Set([
          gap.start + lead(t) * 60,
          until - minutes * 60,
        ])) {
          const p = { day, start, minutes };
          if (suitable(s, t, f, p, now)) options.push(p);
        }
      }
    }
    if (canSplit && left >= 10) {
      for (const gap of f.gaps) {
        let minutes = Math.min(
          left,
          f.available,
          Math.floor(
            (Math.min(gap.end, t.deadline ?? Infinity) - gap.start) / 60,
          ),
        );
        if (left > minutes && left - minutes < 10) minutes = left - 10;
        const p = { day, start: gap.start, minutes };
        if (minutes >= 10 && suitable(s, t, f, p, now)) {
          parts.push(p);
          left -= minutes;
          break;
        }
      }
    }
    if (
      options.length >= 8 &&
      (!t.preferredDate || day >= t.preferredDate) &&
      (!canSplit || !left)
    )
      break;
  }
  const goals = ancestry(s, t.goalIds).filter((g) => g.status === "Active");
  const score = (p: Placement) =>
    Number(p.day === t.preferredDate) * 100 +
    Number(p.minutes === t.pref) * 20 +
    Number(goals.some((g) => g.start <= p.day && g.deadline >= p.day)) * 5;
  options.sort((a, b) => score(b) - score(a) || a.start - b.start);
  return {
    options: options.slice(0, 4),
    parts: !left && parts.length > 1 ? parts : [],
  };
}
export function feasibility(s: State, g: Goal, now: number) {
  const { remaining } = progress(s, g, now);
  const first = [logicalDay(s, now), g.start].sort().at(-1)!;
  const total = Math.max(0, distance(first, g.deadline) + 1);
  let rate = g.method === "Time" ? 1 : g.minutesPerUnit;
  let basis = rate ? "Configured" : "Unknown";
  if (g.method === "Time") basis = "Recorded minutes";
  if (!rate && g.method === "Quantity") {
    const r = records(s, g);
    let units = 0,
      minutes = 0;
    const tasks = new Set(r.sessions.filter((x) => x.end).map((x) => x.task));
    for (const id of tasks) {
      const outputs = r.outputs.filter(
        (o) => o.task === id && o.quantity !== undefined,
      );
      if (!outputs.length || outputs.some((o) => !matches(o, g))) continue;
      units += outputs.reduce((n, o) => n + o.quantity!, 0);
      minutes += r.sessions
        .filter((v) => v.task === id && v.end)
        .reduce((n, v) => n + v.seconds / 60, 0);
    }
    if (units && minutes) {
      rate = minutes / units;
      basis = "Historical average";
    }
  }
  const required = rate ? Math.ceil(rate * remaining) : undefined;
  let available = 0,
    unknown = total,
    committed = 0;
  const dates: string[] = [];
  for (let i = 0; i < Math.min(90, total); i++) {
    const f = forecast(s, shift(first, i), now);
    if (f.available === undefined || f.conflicts.length) continue;
    unknown--;
    available += f.available;
    if (f.available >= 10 && dates.length < 3) dates.push(f.day);
    for (const e of f.entries)
      if (
        e.task &&
        pending(e.task) &&
        ancestry(s, e.task.goalIds).includes(g) &&
        (!e.start || e.start >= now)
      )
        committed += e.minutes;
  }
  return {
    remaining,
    required,
    basis,
    available,
    unknown,
    dates,
    committed,
    gap:
      required === undefined
        ? undefined
        : Math.max(0, required - available - committed),
  };
}
export function sprintLabel(s: State, day: string) {
  const p = period("Sprint", day, s.settings.anchor);
  return p.start + " – " + p.deadline;
}
