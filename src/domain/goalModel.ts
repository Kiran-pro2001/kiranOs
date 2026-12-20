import { z } from "zod";

export const horizons = [
  "Sprint",
  "Weekly",
  "Monthly",
  "Quarterly",
  "Annual",
  "Vision",
  "Unassigned",
] as const;
export const methods = [
  "Quantity",
  "Time",
  "Milestones",
  "Binary",
  "Weighted",
  "Manual",
] as const;
export const statuses = [
  "Draft",
  "Active",
  "Paused",
  "Skipped",
  "Discontinued",
] as const;
const label = z.string().trim().min(1).max(300);
const note = z.string().max(5000);
const id = z.uuid();
const dates = { start: z.iso.date(), deadline: z.iso.date() };
export const GoalFields = z
  .object({
    title: label,
    description: note,
    category: z.string().max(120),
    parent: id.nullable(),
    horizon: z.enum(horizons),
    ...dates,
    priority: z.enum(["P0", "P1", "P2", "P3"]),
    alignment: z.int().min(0).max(5),
    status: z.enum(statuses),
    method: z.enum(methods),
    indicator: z.enum(["Leading", "Outcome"]),
    unit: label.max(100),
    minutesPerUnit: z.number().positive().nullable().optional(),
    definition: z.string().trim().max(300),
    target: z.number().positive(),
    baseline: z.number().nonnegative(),
    value: z.number().nonnegative(),
    weight: z.number().positive(),
    milestones: z.array(z.object({ title: label, done: z.boolean() })),
    notes: note,
    evidence: note,
    kind: z.enum(["Goal", "Product", "Stage", "KPI"]),
  })
  .refine((g) => g.start <= g.deadline, "Deadline precedes start")
  .refine((g) => g.target > g.baseline, "Target must exceed baseline")
  .refine(
    (g) => g.method !== "Time" || g.unit === "minutes",
    "Time uses minutes",
  )
  .refine(
    (g) =>
      g.method !== "Binary" ||
      (g.target === 1 && g.baseline === 0 && [0, 1].includes(g.value)),
    "Binary goals use 0 or 1",
  )
  .refine(
    (g) =>
      g.method !== "Milestones" ||
      (g.target === g.milestones.length && g.baseline === 0),
    "Add at least one milestone",
  )
  .refine(
    (g) =>
      g.method !== "Weighted" ||
      (g.baseline === 0 && g.target === 100 && g.unit === "%"),
    "Weighted progress uses 0–100%",
  );
export type GoalFields = z.infer<typeof GoalFields>;
export type Horizon = GoalFields["horizon"];
export const Goal = GoalFields.safeExtend({
  id,
  revisions: z.array(z.object({ at: z.int(), fields: GoalFields })).min(1),
  progress: z.array(
    z.object({
      at: z.int(),
      current: z.number(),
      unit: label,
      target: z.number(),
      reason: label,
    }),
  ),
});
export type Goal = z.infer<typeof Goal>;
export const choices = [
  "Carry forward",
  "Skip",
  "Revise",
  "Discontinue",
  "Complete",
] as const;
export const productChoices = [
  "Continue",
  "Iterate",
  "Pivot",
  "Discontinue",
] as const;
const decision = z.object({
  goal: id,
  action: z.enum(choices),
  target: z.number().positive().optional(),
});
const reviewFields = { notes: note, evidence: note };
export const Review = z.object({
  id,
  ...dates,
  at: z.int(),
  ...reviewFields,
  kind: z.enum(["Sprint", "Quarterly", "Goal"]),
  decision: label,
  goals: z.array(
    z.object({
      goal: id,
      fields: GoalFields,
      original: GoalFields,
      current: z.number(),
      action: label,
      successor: id.optional(),
    }),
  ),
  seconds: z.number(),
  planned: z.number(),
  outputs: z.array(id),
});
export type Review = z.infer<typeof Review>;
export const goalCommands = [
  z.object({ type: z.literal("goal"), id: id.optional(), value: GoalFields }),
  z.object({ type: z.literal("product"), day: z.iso.date(), title: label }),
  z.object({
    type: z.literal("reviewGoal"),
    id,
    decision: z.enum([...productChoices, "Review"]),
    ...reviewFields,
  }),
  z.object({
    type: z.literal("closeSprint"),
    start: z.iso.date(),
    decisions: z.array(decision),
    ...reviewFields,
  }),
] as const;
