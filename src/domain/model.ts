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
const Fields = z
  .object({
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
  );
export type Fields = z.infer<typeof Fields>;
const Task = Fields.safeExtend({
  id: key,
  done: instant.nullable(),
  archived: z.boolean(),
  steps: z.array(z.object({ label: text, done: z.boolean() })),
});
export type Task = z.infer<typeof Task>;
const Session = z.object({
  id: key,
  task: key,
  day: key,
  start: instant,
  running: instant.nullable(),
  end: instant.nullable(),
  seconds: z.int().nonnegative(),
  allocation: minutes,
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
  task: key,
  title: text,
  start: instant,
  end: instant,
  locked: z.boolean(),
});
export type Block = z.infer<typeof Block>;
const Plan = z.object({
  id: key,
  day: key,
  approved: instant,
  blocks: z.array(Block),
  excluded: z.array(z.string().max(400)),
  reserve: z.int().nonnegative(),
});
export const State = z.object({
  days: z.array(Day),
  tasks: z.array(Task),
  sessions: z.array(Session),
  plans: z.array(Plan),
  settings: Settings,
});
export type State = z.infer<typeof State>;
export const empty = (): State => ({
  days: [],
  tasks: [],
  sessions: [],
  plans: [],
  settings: { anchor: "2027-01-01", retention: 7, target: null },
});
export const current = (s: State) => s.days.find((d) => !d.closed);
export const active = (s: State) => s.sessions.find((v) => !v.end);
export const forDay = (s: State, d: Day) =>
  s.tasks.filter((t) => !t.archived && t.scheduled === date(d.wake));
export const latest = (s: State, d: Day) =>
  s.plans.findLast((p) => p.day === d.id);
export const Command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("day"), value: DayInput, id: key.optional() }),
  z.object({ type: z.literal("close"), at: instant }),
  z.object({
    type: z.literal("task"),
    value: Fields,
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
  }),
  z.object({ type: z.literal("settings"), value: Settings }),
]);
export type Command = z.infer<typeof Command>;
