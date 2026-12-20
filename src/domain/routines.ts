import {
  current,
  type State,
  type Routine,
  type Template,
  type Task,
} from "./model";
import { date, parse } from "./time";

export function due(r: Template, day: string) {
  const delta = (Date.parse(day) - Date.parse(r.anchor)) / 86400000;
  if (delta < 0) return false;
  switch (r.frequency) {
    case "Daily":
      return true;
    case "Weekdays":
      return r.weekdays.includes(new Date(day).getUTCDay());
    case "Weekly":
      return delta % 7 === 0;
    case "Monthly":
      return day.slice(8) === r.anchor.slice(8);
    case "Annual":
      return day.slice(5) === r.anchor.slice(5);
    case "Custom":
      return delta % r.interval === 0;
  }
}
function recordGap(r: Routine, day: string) {
  if (r.lastChecked && r.lastChecked < day && r.enabled && !r.modes.length) {
    const start = parse(r.lastChecked + "T00:00") + 86400,
      end = parse(day + "T00:00");
    let count = 0;
    for (let at = start; at < end; at += 86400) if (due(r, date(at))) count++;
    if (count)
      (r.gaps ??= []).push({ from: date(start), to: date(end - 86400), count });
  }
  r.lastChecked = day;
}
// Materialize snapshots on an explicit day or routine mutation, never on read.
export function generate(s: State) {
  const d = current(s);
  if (!d) return;
  const wake = date(d.wake);
  for (const r of s.routines) {
    if (
      !r.enabled ||
      r.archived ||
      (r.modes.length && !r.modes.includes(d.mode))
    )
      continue;

    const dates = [wake];
    if (r.time)
      for (let at = parse(wake + "T00:00") + 86400; at < d.bed; at += 86400)
        dates.push(date(at));
    for (const day of dates) {
      const fixed = r.time ? parse(day + "T" + r.time) : null;
      if (fixed && (fixed < d.wake || fixed >= d.bed)) continue;
      if (!r.lastChecked || r.lastChecked < day) recordGap(r, day);
      if (
        !due(r, day) ||
        s.tasks.some((t) => t.routine === r.id && t.original === day)
      )
        continue;
      const task = occurrence(r, day, wake, fixed, d.mode, crypto.randomUUID());
      s.tasks.push(task);
    }
  }
}
export function disposition(t: Task, now: number, action: string, to?: number) {
  (t.decisions ??= []).push({ at: now, action, from: t.scheduled!, to });
}
export function starter(
  day: string,
  title: string,
  opts: Partial<Template> = {},
): Template {
  return {
    title,
    description: "",
    goal: "",
    priority: "P2",
    category: "Personal",
    min: 15,
    pref: 30,
    max: 60,
    essential: false,
    enabled: false,
    steps: [],
    anchor: day,
    frequency: "Daily",
    weekdays: [],
    interval: 2,
    time: null,
    modes: [],
    overrides: [],
    ...opts,
  };
}
export function starters(day: string) {
  return [
    starter(day, "Founder work", {
      category: "Entrepreneurship",
      min: 180,
      pref: 360,
      max: 540,
      alignment: 5,
      priority: "P1",
      split: true,
      overrides: [{ mode: "Job", min: 30, pref: 180, max: 180 }],
    }),
    starter(day, "Employment including commute, lunch and breaks", {
      category: "Employment",
      essential: true,
      min: 720,
      pref: 720,
      max: 720,
      modes: ["Job"],
    }),
    starter(day, "Book reading", {
      category: "Reading",
      min: 30,
      pref: 60,
      max: 120,
      unit: "pages",
      target: 25,
    }),
    starter(day, "Technical learning", {
      category: "Learning",
      min: 60,
      pref: 90,
      max: 180,
      overrides: [{ mode: "Job", min: 15, pref: 30, max: 60 }],
    }),
    starter(day, "Morning routine", {
      essential: true,
      min: 30,
      pref: 30,
      max: 30,
    }),
    starter(day, "Gym", {
      category: "Fitness",
      time: "20:30",
      min: 60,
      pref: 60,
      max: 60,
      unit: "sessions",
      target: 1,
    }),
    starter(day, "Focus break", {
      category: "Break",
      min: 15,
      pref: 15,
      max: 15,
      essential: true,
    }),
    starter(day, "Build in public", {
      category: "Distribution",
      unit: "posts",
      target: 1,
    }),
  ];
}

export function occurrence(
  r: Routine,
  day: string,
  wake: string,
  fixed: number | null,
  mode: string,
  id: string,
): Task {
  const override = r.overrides.find((o) => o.mode === mode);
  return {
    id,
    routine: r.id,
    version: r.version,
    original: day,
    scheduled: wake,
    fixed,
    done: null,
    deadline: null,
    archived: false,
    title: r.title,
    description: r.description,
    goal: r.goal,
    goalIds: r.goalIds,
    category: r.category,
    priority: r.priority,
    essential: r.essential || r.category === "Break",
    min: override?.min ?? r.min,
    pref: override?.pref ?? r.pref,
    max: override?.max ?? r.max,
    energy: r.energy,
    alignment: r.alignment,
    split: r.split,
    reminder: r.reminder,
    unit: r.unit,
    target: r.target,
    outcome: r.outcome,
    steps: r.steps.map((label) => ({ label, done: false })),
  };
}
