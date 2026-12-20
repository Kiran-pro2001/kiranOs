import {
  Profile,
  ProfileFields,
  calendarFields,
  placement,
  change,
} from "./calendarModel";
import { Goal, Review, goalCommands } from "./goalModel";
import { z } from "zod";
import { date } from "./time";
const text = z.string().trim().min(1).max(300);
const instant = z.int().positive().max(253402270000);
const minutes = z.int().min(1).max(1440);
const key = z.uuid();
const DayInput = z
  .object({
    wake: instant,
    bed: instant,
    sleep: instant.nullable(),
    energy: z.int().min(1).max(5),
    mode: text,
  })
  .refine(
    (d) => d.bed > d.wake && (!d.sleep || d.sleep < d.wake),
    "Check sleep, wake and bedtime order",
  );
export type DayInput = z.infer<typeof DayInput>;
const Day = DayInput.safeExtend({ id: key, closed: instant.nullable() });
export type Day = z.infer<typeof Day>;
const preferences = {
  goalIds: z.array(key).optional(),
  category: z.string().max(120).optional(),
  alignment: z.int().min(0).max(5).optional(),
  energy: z.int().min(1).max(5).optional(),
  split: z.boolean().optional(),
  reminder: z.int().min(0).max(1440).optional(),
  outcome: z.string().max(300).optional(),
  unit: z.string().max(100).optional(),
  target: z.number().positive().optional(),
  dependencies: z.array(key).optional(),
  scope: z.enum(["Sprint", "Weekly", "Backlog"]).optional(),
};
const bounds = { min: minutes, pref: minutes, max: minutes };
const valid = (v: { min: number; pref: number; max: number }) =>
  v.min <= v.pref && v.pref <= v.max;
const Template = z
  .object({
    ...preferences,
    ...bounds,
    title: text,
    description: z.string().max(4000),
    goal: z.string().max(300),
    priority: z.enum(["P0", "P1", "P2", "P3"]),
    essential: z.boolean(),
    steps: z.array(text),
    enabled: z.boolean(),
    anchor: z.iso.date(),
    frequency: z.enum([
      "Daily",
      "Weekdays",
      "Weekly",
      "Monthly",
      "Annual",
      "Custom",
    ]),
    weekdays: z.array(z.int().min(0).max(6)),
    interval: z.int().min(1).max(3650),
    time: z.iso.time({ precision: -1 }).nullable(),
    modes: z.array(text),
    overrides: z.array(
      z
        .object({ mode: text, ...bounds })
        .refine(valid, "Invalid mode durations"),
    ),
  })
  .refine(valid, "Use minimum ≤ preferred ≤ maximum")
  .refine(
    (v) => v.frequency !== "Weekdays" || v.weekdays.length > 0,
    "Select weekdays",
  )
  .refine(
    (v) => new Set(v.overrides.map((o) => o.mode)).size === v.overrides.length,
    "Duplicate mode override",
  )
  .refine(
    (v) =>
      v.category !== "Employment" ||
      (v.max <= 720 && v.overrides.every((o) => o.max <= 720)),
    "Employment is capped at 12 hours including breaks",
  );
export type Template = z.infer<typeof Template>;
const Routine = Template.safeExtend({
  id: key,
  archived: z.boolean(),
  version: z.int(),
  lastChecked: z.iso.date().optional(),
  gaps: z
    .array(z.object({ from: z.iso.date(), to: z.iso.date(), count: z.int() }))
    .optional(),
});
export type Routine = z.infer<typeof Routine>;
const OutputInput = z.object({
  definition: z.string().trim().max(300).optional(),
  quantity: z.number().nonnegative().optional(),
  unit: z.string().max(100),
  notes: z.string().max(5000),
  learning: z.string().max(5000),
  evidence: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]),
  followup: z.string().max(300),
});
const Output = OutputInput.extend({
  goalIds: z.array(key).optional(),
  logicalDate: z.iso.date().optional(),
  id: key,
  at: instant,
  task: key,
  goals: z.array(text),
  followupId: key.optional(),
});
export const Fields = z
  .object({
    ...preferences,
    ...calendarFields,
    title: text,
    min: minutes,
    pref: minutes,
    max: minutes,
    priority: z.enum(["P0", "P1", "P2", "P3"]),
    goal: z.string().max(300),
    scheduled: z.iso.date().nullable(),
    deadline: instant.nullable(),
    fixed: instant.nullable(),
    essential: z.boolean(),
  })
  .refine(
    (t) => t.min <= t.pref && t.pref <= t.max,
    "Use minimum ≤ preferred ≤ maximum",
  )
  .refine(
    (t) => !t.fixed || t.scheduled,
    "Choose the execution date for a fixed task",
  )
  .refine(
    (t) => !t.slot || (!t.fixed && !!t.scheduled),
    "Choose either a flexible slot or fixed appointment",
  )
  .refine(
    (t) => !t.earliest || !t.scheduled || t.scheduled >= t.earliest,
    "Execution precedes earliest date",
  )
  .refine(
    (t) => !t.earliest || !t.preferredDate || t.preferredDate >= t.earliest,
    "Preference precedes earliest date",
  )
  .refine(
    (t) => !t.external || !!t.fixed,
    "External appointments require a fixed time",
  )
  .refine(
    (t) => !(t.preparation || t.travel) || !!t.fixed,
    "Travel and preparation require a fixed start",
  );
export type Fields = z.infer<typeof Fields>;
const Task = Fields.safeExtend({
  calendarHistory: z.array(change).optional(),
  supersedes: z.uuid().optional(),
  series: z.uuid().optional(),
  description: z.string().optional(),
  routine: key.optional(),
  version: z.int().optional(),
  original: z.iso.date().optional(),
  release: instant.optional(),
  disposition: z.enum(["missed", "skipped", "rescheduled"]).optional(),
  decisions: z
    .array(
      z.object({
        at: instant,
        action: text,
        from: z.iso.date(),
        to: instant.optional(),
      }),
    )
    .optional(),
  unexpected: z.boolean().optional(),
  edited: z.boolean().optional(),
  id: key,
  done: instant.nullable(),
  archived: z.boolean(),
  steps: z.array(z.object({ label: text, done: z.boolean() })),
});
export type Task = z.infer<typeof Task>;
const Session = z.object({
  goalIds: z.array(key).optional(),
  id: key,
  task: key,
  day: key,
  start: instant,
  running: instant.nullable(),
  end: instant.nullable(),
  seconds: z.int().nonnegative(),
  allocation: minutes,
  preferred: minutes.optional(),
  blockStart: instant.optional(),
  recovered: z.int().optional(),
  advanced: key.optional(),
  events: z.array(
    z.object({ at: instant, type: text, before: z.int(), after: z.int() }),
  ),
});
export type Session = z.infer<typeof Session>;
export const elapsed = (s: Session, now: number) =>
  s.seconds + (s.running ? Math.max(0, now - s.running) : 0);
const Settings = z.object({
  anchor: z.iso.date(),
  retention: z.int().min(1).max(3650),
  target: z.number().positive().max(24).nullable(),
});
const Block = z.object({
  buffer: z.boolean().optional(),
  task: key,
  title: text,
  start: instant,
  end: instant,
  locked: z.boolean(),
  pinned: z.boolean().optional(),
});
export type Block = z.infer<typeof Block>;
const Plan = z.object({
  id: key,
  day: key,
  approved: instant,
  automatic: z.boolean().optional(),
  blocks: z.array(Block),
  excluded: z.array(z.string().max(400)),
  reserve: z.int().nonnegative(),
});
export const State = z.object({
  profiles: z.array(Profile).default([]),
  goals: z.array(Goal).default([]),
  reviews: z.array(Review).default([]),
  routines: z.array(Routine).default([]),
  outputs: z.array(Output).default([]),
  days: z.array(Day),
  tasks: z.array(Task),
  sessions: z.array(Session),
  plans: z.array(Plan),
  settings: Settings,
});
export type State = z.infer<typeof State>;
export const empty = (): State => ({
  profiles: [],
  goals: [],
  reviews: [],
  routines: [],
  outputs: [],
  days: [],
  tasks: [],
  sessions: [],
  plans: [],
  settings: { anchor: "2027-01-01", retention: 7, target: null },
});
export const current = (s: State) => s.days.find((d) => !d.closed);
export const active = (s: State) => s.sessions.find((v) => !v.end);
export const forDay = (s: State, d: Day) =>
  s.tasks.filter(
    (t) =>
      !t.archived &&
      t.disposition !== "skipped" &&
      t.disposition !== "missed" &&
      t.scheduled === date(d.wake),
  );
export const latest = (s: State, d: Day) =>
  s.plans.findLast((p) => p.day === d.id);
export const Command = z.discriminatedUnion("type", [
  ...goalCommands,
  z.object({
    type: z.literal("profile"),
    id: key.optional(),
    value: ProfileFields,
  }),
  z.object({ type: z.literal("routine"), id: key.optional(), value: Template }),
  z.object({
    type: z.literal("toggle"),
    id: key,
    action: z.enum(["enable", "disable", "archive"]),
  }),
  z.object({
    type: z.literal("postpone"),
    id: key,
    to: instant.nullable(),
    future: z.boolean(),
    executionDate: z.iso.date().optional(),
  }),
  z.object({
    type: z.literal("output"),
    recordId: key.optional(),
    id: key,
    value: OutputInput,
  }),
  z.object({
    type: z.literal("unexpected"),
    title: text,
    start: instant,
    duration: minutes,
    kind: text,
    completed: z.boolean().optional(),
  }),

  z.object({ type: z.literal("day"), value: DayInput, id: key.optional() }),
  z.object({ type: z.literal("close"), at: instant }),
  z.object({
    type: z.literal("task"),
    value: Fields,
    distribution: z.array(placement).min(1).max(90).optional(),
    id: key.optional(),
    steps: z.array(text).optional(),
  }),
  z.object({ type: z.literal("step"), id: key, index: z.int().nonnegative() }),
  z.object({
    type: z.enum(["archive", "complete", "start", "pause", "resume", "stop"]),
    id: key,
  }),
  z.object({
    type: z.literal("correct"),
    id: key,
    seconds: z.int().min(0).max(864000),
  }),
  z.object({
    type: z.literal("approve"),
    at: instant,
    remaining: minutes.optional(),
    adjustments: z
      .array(z.object({ start: instant, pinned: z.boolean() }))
      .optional(),
  }),
  z.object({ type: z.literal("settings"), value: Settings }),
]);
export type Command = z.infer<typeof Command>;
