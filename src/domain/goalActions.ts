import { elapsed, latest, type State, type Command } from "./model";
import { date } from "./time";
import { GoalFields, type Goal, type Review } from "./goalModel";
import {
  ancestry,
  blankGoal,
  descendants,
  distance,
  frozen,
  inPeriod,
  logicalDay,
  outputDay,
  period,
  progress,
  shift,
} from "./goals";

function insert(s: State, value: GoalFields, at: number) {
  const fields = GoalFields.parse(value);
  const goal: Goal = {
    ...fields,
    id: crypto.randomUUID(),
    revisions: [{ fields, at }],
    progress: [],
  };
  s.goals.push(goal);
  return goal;
}
function revise(g: Goal, fields: GoalFields, at: number) {
  const clean = GoalFields.parse(fields);
  g.revisions.push({ fields: clean, at });
  Object.assign(g, clean);
}

export function resolveNames(s: State, labels: string[], now: number) {
  const titles = [...new Set(labels.map((v) => v.trim()).filter(Boolean))];
  return titles.map((title) => {
    const candidates = s.goals.filter((g) => g.title === title);
    if (candidates.length > 1)
      throw Error("Ambiguous goal name. Select a goal by ID.");
    return (
      candidates[0] ??
      insert(
        s,
        {
          ...blankGoal("Unassigned", date(now), s.settings.anchor),
          title,
          method: "Manual",
          unit: "%",
          target: 100,
        },
        now,
      )
    ).id;
  });
}
export function upgradeReferences(s: State, now: number) {
  for (const item of [...s.tasks, ...s.routines]) {
    if (!item.goalIds && item.goal.trim())
      item.goalIds = resolveNames(s, item.goal.split(","), now);
  }
  for (const o of s.outputs) {
    o.goalIds ??= resolveNames(s, o.goals, now);
    o.logicalDate ??= outputDay(s, o.at);
  }
  for (const v of s.sessions)
    v.goalIds ??= s.tasks.find((t) => t.id === v.task)?.goalIds ?? [];
  validateGoals(s);
  recordProgress(s, now, "Migration");
}
export function checkLinks(s: State, ids: string[] = []) {
  if (
    new Set(ids).size !== ids.length ||
    ids.some((id) => !s.goals.some((g) => g.id === id))
  )
    throw Error("Unknown or duplicate goal association");
}
function checkGoal(s: State, g: GoalFields, id?: string) {
  if (g.parent) {
    checkLinks(s, [g.parent]);
    if (ancestry(s, [g.parent]).some((x) => x.id === id))
      throw Error("Circular parent relationship");
  }
  if (g.horizon === "Sprint" && distance(g.start, g.deadline) !== 2)
    throw Error("A sprint lasts three calendar days");
  if (g.kind === "Product" && g.horizon !== "Quarterly")
    throw Error("Products use the quarterly horizon");
}
export function validateGoals(s: State) {
  for (const g of s.goals) checkGoal(s, g, g.id);
  for (const item of [...s.tasks, ...s.sessions, ...s.outputs, ...s.routines])
    checkLinks(s, item.goalIds);
  for (const review of s.reviews) {
    if (
      review.kind === "Sprint" &&
      distance(review.start, review.deadline) !== 2
    )
      throw Error("Invalid sprint review");
    checkLinks(
      s,
      review.goals.map((x) => x.goal),
    );
    for (const v of review.goals)
      checkLinks(s, [v.goal, ...(v.successor ? [v.successor] : [])]);
    if (review.outputs.some((id) => !s.outputs.some((o) => o.id === id)))
      throw Error("Missing reviewed output");
  }
}
export function recordProgress(s: State, at: number, reason: string) {
  for (const g of s.goals) {
    const { current } = progress(s, g, at);
    const last = g.progress.at(-1);
    if (
      !last ||
      last.current !== current ||
      last.target !== g.target ||
      last.unit !== g.unit
    )
      g.progress.push({ at, current, unit: g.unit, target: g.target, reason });
  }
}
const stages = [
  "Domain exploration",
  "Market research",
  "Competitor analysis",
  "Problem discovery",
  "Customer validation",
  "Opportunity assessment",
  "MVP development",
  "Launch",
  "Distribution",
  "Traction and revenue",
  "Accelerator readiness",
  "Quarter-end review",
];
const metrics = [
  "Outreach attempts",
  "Qualified responses",
  "Customer interviews",
  "Experiments",
  "Waitlist or signups",
  "Active customers",
  "Paying customers",
  "Revenue",
  "Recurring revenue",
  "Retention",
  "Conversion rates",
  "Validation evidence",
];
function product(s: State, title: string, day: string, now: number) {
  const base = {
    ...blankGoal("Quarterly", day, s.settings.anchor),
    category: "Entrepreneurship",
  };
  const root = insert(
    s,
    {
      ...base,
      title,
      kind: "Product",
      method: "Weighted",
      target: 100,
      unit: "%",
    },
    now,
  );
  for (const title of stages)
    insert(
      s,
      {
        ...base,
        parent: root.id,
        title,
        kind: "Stage",
        method: "Binary",
        unit: "stage",
      },
      now,
    );
  for (const [i, title] of metrics.entries())
    insert(
      s,
      {
        ...base,
        parent: root.id,
        title,
        kind: "KPI",
        method: i >= 5 && i <= 10 ? "Manual" : "Quantity",
        indicator: i < 5 || i === 11 ? "Leading" : "Outcome",
        unit: i === 9 || i === 10 ? "%" : title,
      },
      now,
    );
}
function snapshot(
  s: State,
  goals: Goal[],
  kind: Review["kind"],
  range: { start: string; deadline: string },
  decision: string,
  notes: string,
  evidence: string,
  now: number,
): Review {
  const { start, deadline } = range;
  const days = s.days.filter((d) => inPeriod(range, date(d.wake)));
  const ids = new Set(goals.flatMap((g) => [...descendants(s, g)]));
  const include = (x: { goalIds?: string[] }) =>
    kind === "Sprint" || x.goalIds?.some((id) => ids.has(id));
  return {
    id: crypto.randomUUID(),
    kind,
    start,
    deadline,
    decision,
    notes,
    evidence,
    at: now,
    goals: goals.map((g) => ({
      goal: g.id,
      fields: GoalFields.parse(g),
      original: g.revisions[0].fields,
      current: progress(s, g, now).current,
      action: decision,
    })),
    planned: days
      .flatMap((d) => latest(s, d)?.blocks ?? [])
      .reduce(
        (n, b) =>
          n +
          (include(s.tasks.find((t) => t.id === b.task)!)
            ? b.end - b.start
            : 0),
        0,
      ),
    seconds: s.sessions
      .filter((v) => days.some((d) => d.id === v.day) && include(v))
      .reduce((total, v) => total + elapsed(v, now), 0),
    outputs: s.outputs
      .filter(
        (o) =>
          inPeriod(range, o.logicalDate ?? outputDay(s, o.at)) && include(o),
      )
      .map((o) => o.id),
  };
}
type GoalCommand = Extract<
  Command,
  { type: "goal" | "product" | "reviewGoal" | "closeSprint" }
>;
export function changeGoals(s: State, cmd: GoalCommand, now: number) {
  if (cmd.type === "product") {
    product(s, cmd.title, cmd.day, now);
    return;
  }
  if (cmd.type === "goal") {
    const g = s.goals.find((x) => x.id === cmd.id);
    if (cmd.id && (!g || frozen(s, g.id)))
      throw Error("Goal missing or sprint already closed");
    const value = cmd.value;
    checkGoal(s, value, cmd.id);
    if (value.horizon === "Sprint") {
      if (
        (g?.horizon !== "Sprint" || value.start !== g.start) &&
        period("Sprint", value.start, s.settings.anchor).start !== value.start
      )
        throw Error("Choose a sprint boundary");
      if (s.reviews.some((r) => r.kind === "Sprint" && r.start === value.start))
        throw Error("Sprint already closed");
    }
    if (g) revise(g, value, now);
    else insert(s, value, now);
    return;
  }
  if (cmd.type === "reviewGoal") {
    const g = s.goals.find((x) => x.id === cmd.id);
    if (!g || frozen(s, g.id)) throw Error("Goal unavailable");
    const quarter = g.horizon === "Quarterly";
    if (!quarter && cmd.decision !== "Review")
      throw Error("Only quarterly reviews support product decisions");
    const ids = descendants(s, g);
    s.reviews.push(
      snapshot(
        s,
        [g, ...s.goals.filter((x) => x !== g && ids.has(x.id))],
        quarter ? "Quarterly" : "Goal",
        g,
        cmd.decision,
        cmd.notes,
        cmd.evidence,
        now,
      ),
    );
    if (cmd.decision === "Discontinue")
      revise(g, { ...g, status: "Discontinued" }, now);
    return;
  }
  const cycle = period("Sprint", cmd.start, s.settings.anchor);
  if (cycle.start !== cmd.start || cycle.start > logicalDay(s, now))
    throw Error("Choose a current or past sprint");
  if (s.reviews.some((r) => r.kind === "Sprint" && r.start === cmd.start))
    throw Error("Sprint already closed");
  const goals = s.goals.filter(
    (g) => g.horizon === "Sprint" && g.start === cycle.start,
  );
  const review = snapshot(
    s,
    goals,
    "Sprint",
    cycle,
    "Closed",
    cmd.notes,
    cmd.evidence,
    now,
  );
  if (cmd.decisions.length !== goals.length)
    throw Error("Review each objective");
  for (const entry of review.goals) {
    const d = cmd.decisions.find((x) => x.goal === entry.goal);
    if (!d) throw Error("Missing sprint decision");
    const left = entry.fields.target - entry.current;
    if (d.action === "Complete" && left > 0)
      throw Error("Unfinished objective. Choose how to handle it.");
    if (d.action === "Revise" && !d.target)
      throw Error("Enter a revised target");
    if (d.action === "Carry forward" && left <= 0)
      throw Error("This objective is already achieved");
    entry.action = d.action;
  }
  for (const entry of review.goals) {
    if (entry.action !== "Carry forward" && entry.action !== "Revise") continue;
    const d = cmd.decisions.find((x) => x.goal === entry.goal)!;
    const g = entry.fields;
    const next = period("Sprint", shift(cycle.start, 3), s.settings.anchor);
    if (s.reviews.some((r) => r.kind === "Sprint" && r.start === next.start))
      throw Error("Next sprint already closed");
    const milestones = g.milestones.filter((m) => !m.done);
    const target = d.action === "Revise" ? d.target! : g.target - entry.current;
    const manual =
      g.method === "Weighted" ||
      (g.method === "Milestones" && target !== milestones.length) ||
      (g.method === "Binary" && target !== 1);
    const successor = insert(
      s,
      {
        ...g,
        ...next,
        target,
        baseline: 0,
        value: 0,
        milestones,
        method: manual ? "Manual" : g.method,
        parent: goals.some((x) => x.id === g.parent) ? null : g.parent,
        status: "Active",
        notes: "",
        evidence: "",
      },
      now,
    );
    entry.successor = successor.id;
  }
  s.reviews.push(review);
}
