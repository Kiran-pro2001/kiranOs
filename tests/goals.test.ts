import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import Database from "better-sqlite3";
import { migrations, openStore, unpack, pack } from "../src/persistence/store";
import { apply } from "../src/domain/actions";
import { empty, type State, type Fields } from "../src/domain/model";
import { parse, date } from "../src/domain/time";
import {
  blankGoal,
  period,
  progress,
  records,
  relevance,
} from "../src/domain/goals";
import type { GoalFields, Horizon } from "../src/domain/goalModel";
import { starter } from "../src/domain/routines";
import { propose } from "../src/scheduling/plan";
import { recommendations, explain } from "../src/scheduling/recovery";
const day = "2027-01-31",
  wake = parse(day + "T23:00"),
  after = wake + 5400;
function start(s: State, at = wake, length = 300) {
  apply(
    s,
    {
      type: "day",
      value: {
        wake: at,
        bed: at + length * 60,
        sleep: null,
        mode: "Founder",
        energy: 4,
      },
    },
    at,
  );
  return s.days.at(-1)!;
}
function goal(
  s: State,
  title: string,
  h: Horizon = "Sprint",
  fields: Partial<GoalFields> = {},
) {
  apply(
    s,
    {
      type: "goal",
      value: {
        ...blankGoal(h, day, s.settings.anchor),
        title,
        status: "Active",
        target: 25,
        unit: "pages",
        ...fields,
      },
    },
    wake,
  );
  return s.goals.at(-1)!;
}
function task(
  s: State,
  title: string,
  ids: string[],
  fields: Partial<Fields> = {},
) {
  apply(
    s,
    {
      type: "task",
      value: {
        title,
        goal: "",
        goalIds: ids,
        min: 30,
        pref: 30,
        max: 60,
        scheduled: day,
        priority: "P2",
        essential: false,
        deadline: null,
        fixed: null,
        ...fields,
      },
    },
    wake,
  );
  return s.tasks.at(-1)!;
}
const measure = (
  id: string,
  quantity = 10,
  unit = "pages",
  definition = "",
) => ({
  type: "output",
  id,
  recordId: crypto.randomUUID(),
  value: {
    unit,
    quantity,
    definition,
    notes: "",
    learning: "",
    evidence: "",
    followup: "",
  },
});
test("fixed cycles support negative offsets, skipped days, year boundaries, Monday weeks and leap months", () => {
  const anchor = "2027-01-01";
  assert.deepEqual(period("Sprint", "2026-12-31", anchor), {
    start: "2026-12-29",
    deadline: "2026-12-31",
  });
  assert.deepEqual(period("Sprint", "2027-01-01", "2026-12-31"), {
    start: "2026-12-31",
    deadline: "2027-01-02",
  });
  assert.deepEqual(period("Sprint", "2027-02-01", anchor), {
    start: day,
    deadline: "2027-02-02",
  });
  assert.deepEqual(period("Weekly", day, anchor), {
    start: "2027-01-25",
    deadline: day,
  });
  assert.equal(period("Monthly", "2028-02-24", anchor).deadline, "2028-02-29");
  assert.equal(period("Vision", day, anchor).deadline, "2031-12-31");
});
test("stable hierarchy rejects cycles, dangling IDs, duplicate links and misaligned sprint dates on write and restore", () => {
  const s = empty(),
    root = goal(s, "Mission", "Vision"),
    annual = goal(s, "Year", "Annual", { parent: root.id }),
    child = goal(s, "Sprint", "Sprint", { parent: annual.id });
  assert.throws(
    () =>
      apply(
        s,
        { type: "goal", id: root.id, value: { ...root, parent: child.id } },
        wake,
      ),
    /Circular/,
  );
  assert.throws(
    () => goal(s, "Self", "Monthly", { parent: crypto.randomUUID() }),
    /Unknown/,
  );
  assert.throws(() => task(s, "Duplicate", [child.id, child.id]), /duplicate/);
  assert.throws(
    () =>
      goal(s, "Shift", "Sprint", {
        start: "2027-02-01",
        deadline: "2027-02-03",
      }),
    /boundary/,
  );
  assert.throws(
    () => goal(s, "Too long", "Sprint", { deadline: "2027-02-04" }),
    /three/,
  );
  assert.equal(unpack(pack(s)).goals[2].parent, annual.id);
  root.parent = child.id;
  assert.throws(() => unpack(pack(s)), /Circular/);
});
test("weekly and monthly quotas share distinct logical-day output IDs, exact units and completion definitions", () => {
  const s = empty();
  start(s);
  const month = goal(s, "Reading", "Monthly", { baseline: 2 });
  const week = goal(s, "Week", "Weekly", { parent: month.id });
  const books = goal(s, "Finish", "Annual", {
    unit: "books",
    definition: "finished",
  });
  const t = task(s, "Reading", [month.id, week.id, books.id]);
  const first = measure(t.id);
  apply(s, first, after);
  assert.throws(() => apply(s, first, after), /already recorded/);
  apply(s, measure(t.id, 1, "books", "started"), after);
  assert.equal(progress(s, books, after).current, 0);
  apply(s, measure(t.id, 1, "books", "finished"), after);
  assert.equal(progress(s, books, after).current, 1);
  assert.equal(s.outputs[0].logicalDate, day);
  assert.equal(date(s.outputs[0].at), "2027-02-01");
  assert.equal(progress(s, month, after).current, 12);
  assert.equal(progress(s, week, after).current, 10);
  apply(s, { type: "close", at: after + 60 }, after + 60);
  start(s, after + 3600);
  apply(s, measure(t.id, 30), after + 3600);
  assert.equal(progress(s, week, after + 3600).current, 10);
  assert.equal(progress(s, month, after + 3600).current, 12);
  assert.equal(progress(s, week, after + 3600).status, "Overdue");
});
test("shared routine and session preserve attribution through renames, corrections, relinks and goal revisions", () => {
  const s = empty();
  start(s);
  const time = { method: "Time", target: 120, unit: "minutes" } as const;
  const parent = goal(s, "Invest", "Monthly", time),
    g = goal(s, "Sprint", "Sprint", { ...time, parent: parent.id });
  apply(
    s,
    {
      type: "routine",
      value: {
        ...starter(day, "Session"),
        goalIds: [g.id, parent.id],
        enabled: true,
      },
    },
    wake,
  );
  const t = s.tasks[0];
  assert.deepEqual(t.goalIds, [g.id, parent.id]);
  apply(s, { type: "start", id: t.id }, wake);
  apply(s, { type: "stop", id: t.id }, after);
  assert.equal(progress(s, parent, after).current, 90);
  assert.equal(records(s, g).sessions.length, 1);
  apply(s, { type: "task", id: t.id, value: { ...t, goalIds: [] } }, after);
  apply(s, { type: "correct", id: s.sessions[0].id, seconds: 3600 }, after);
  apply(
    s,
    { type: "goal", id: g.id, value: { ...g, title: "New name", target: 60 } },
    after,
  );
  assert.equal(progress(s, g, after).status, "Achieved");
  assert.equal(progress(s, parent, after).current, 60);
  assert.equal(g.revisions[0].fields.target, 120);
  assert.equal(g.progress.at(-1)?.current, 60);
  assert.equal(s.sessions.length, 1);
});
test("milestones, manual, binary and weighted children normalize independent units and show pace", () => {
  const s = empty(),
    root = goal(s, "Composite", "Annual", {
      method: "Weighted",
      target: 100,
      unit: "%",
    });
  goal(s, "Ship", "Monthly", {
    parent: root.id,
    method: "Binary",
    target: 1,
    value: 1,
    weight: 2,
  });
  goal(s, "Learn", "Monthly", {
    parent: root.id,
    method: "Milestones",
    target: 2,
    milestones: [
      { title: "A", done: true },
      { title: "B", done: false },
    ],
  });
  const manual = goal(s, "Quality", "Monthly", {
    parent: root.id,
    method: "Manual",
    value: 0,
  });
  assert.equal(progress(s, root, wake).current, 62.5);
  assert.equal(progress(s, manual, wake).status, "At risk");
  apply(
    s,
    { type: "goal", id: manual.id, value: { ...manual, status: "Paused" } },
    wake,
  );
  assert.equal(progress(s, manual, wake).status, "Paused");
});
test("sprint closure freezes actuals and revised targets, carries only requested remaining outcomes", () => {
  const s = empty();
  start(s);
  const g = goal(s, "Read"),
    skip = goal(s, "Skip"),
    revise = goal(s, "Revise"),
    stop = goal(s, "Stop");
  const t = task(s, "Book", [g.id]);
  apply(s, measure(t.id), after);
  apply(s, { type: "goal", id: g.id, value: { ...g, target: 30 } }, after);
  const close = {
    type: "closeSprint",
    start: day,
    notes: "Evidence",
    evidence: "",
    decisions: [
      { goal: g.id, action: "Carry forward" },
      { goal: skip.id, action: "Skip" },
      { goal: revise.id, action: "Revise", target: 5 },
      { goal: stop.id, action: "Discontinue" },
    ],
  };
  apply(s, close, after);
  assert.deepEqual(
    s.goals.slice(4).map((x) => x.target),
    [20, 5],
  );
  assert.equal(s.goals[4].start, "2027-02-03");
  assert.equal(s.tasks.length, 1);
  const review = structuredClone(s.reviews[0]);
  assert.equal(review.goals[0].original.target, 25);
  assert.equal(review.goals[0].fields.target, 30);
  apply(s, measure(t.id), after + 10);
  assert.equal(progress(s, g, after + 10).current, 10);
  assert.deepEqual(unpack(pack(s)).reviews[0], review);
  assert.throws(() => apply(s, close, after), /already closed/);
  assert.throws(
    () => apply(s, { type: "goal", id: g.id, value: g }, after),
    /closed/,
  );
});
test("optional quarterly template stays draft, allows overlapping stages and retains failed experiments and decisions", () => {
  const s = empty();
  apply(s, { type: "product", day, title: "Experiment" }, wake);
  assert.equal(s.goals.length, 25);
  assert.ok(s.goals.every((x) => x.status === "Draft"));
  const [g, stage] = s.goals;
  apply(
    s,
    {
      type: "goal",
      id: stage.id,
      value: { ...stage, status: "Skipped", notes: "Experiment failed" },
    },
    wake,
  );
  for (const decision of ["Continue", "Iterate", "Pivot", "Discontinue"])
    apply(
      s,
      {
        type: "reviewGoal",
        id: g.id,
        decision,
        notes: "Evidence",
        evidence: "",
      },
      wake,
    );
  assert.equal(s.reviews[2].goals[1].fields.notes, "Experiment failed");
  assert.equal(s.reviews[0].goals[0].fields.status, "Draft");
  assert.equal(g.status, "Discontinued");
  assert.deepEqual(unpack(pack(s)).reviews, s.reviews);
});
test("goal-aware placement explains shortfalls, suggests prior same-cycle work, leaves approved blocks unchanged", () => {
  const s = empty();
  const d = start(s, wake, 60);
  const g = goal(s, "Critical", "Sprint", { alignment: 5, priority: "P0" });
  const parent = goal(s, "Interview", "Weekly", { parent: g.id });
  task(s, "Ordinary", []);
  const t = task(s, "Priority", [parent.id]);
  const p = propose(s, d, wake);
  assert.equal(p.blocks[0].task, t.id);
  assert.equal(p.blocks.length, 1);
  apply(s, { type: "approve", at: wake }, wake);
  const original = structuredClone(s.plans);
  apply(s, measure(t.id, 25), wake);
  assert.equal(relevance(s, t, wake).bonus, 0);
  assert.deepEqual(s.plans, original);
  apply(s, { type: "close", at: wake + 3600 }, wake + 3600);
  const next = start(s, wake + 86400);
  assert.ok(recommendations(s, next, next.wake).suggestions.includes(t));
  assert.match(explain(t, next.wake, s), /Unfinished this sprint/);
  const huge = task(s, "Needs hours", [g.id], {
    scheduled: date(next.wake),
    min: 300,
    pref: 300,
    max: 300,
  });
  assert.ok(
    propose(s, next, next.wake).excluded.some(
      (x) => x.includes(huge.title) && x.includes("Critical"),
    ),
  );
});
test("populated v2 migration preserves IDs, original labels, plans and running session, verifies backup and FK joins after restart", () => {
  const dir = mkdtempSync(join(tmpdir(), "kiran-v2-")),
    file = join(dir, "kiran.sqlite");
  const db = new Database(file);
  db.exec(migrations[0] + migrations[1]);
  db.pragma("user_version=2");
  const s = empty();
  start(s);
  const t = task(s, "Legacy", []);
  apply(s, { type: "approve", at: wake }, wake);
  apply(s, { type: "start", id: t.id }, wake);
  apply(s, measure(t.id), after);
  delete t.goalIds;
  t.goal = "Read, Book, Read";
  delete s.sessions[0].goalIds;
  delete s.outputs[0].goalIds;
  delete s.outputs[0].logicalDate;
  s.outputs[0].goals = ["Read", "Book"];
  db.prepare("INSERT INTO profile VALUES(1,9,?)").run(
    JSON.stringify(s.settings),
  );
  for (const table of [
    "days",
    "tasks",
    "sessions",
    "outputs",
    "plans",
  ] as const)
    for (const row of s[table])
      db.prepare("INSERT INTO " + table + " VALUES(?,?)").run(
        row.id,
        JSON.stringify(row),
      );
  db.close();
  let store = openStore(dir);
  const { state, revision } = store.read();
  assert.equal(revision, 9);
  assert.equal(state.goals.length, 2);
  assert.equal(state.goals[0].status, "Draft");
  assert.equal(state.tasks[0].goal, t.goal);
  assert.equal(state.sessions[0].running, wake);
  assert.deepEqual(state.plans, s.plans);
  assert.deepEqual(state.outputs[0].goalIds, state.tasks[0].goalIds);
  assert.equal(state.outputs[0].logicalDate, day);
  const legacy = unpack({ ...pack(s), version: 2 });
  assert.equal(legacy.goals.length, 2);
  store.close();
  store = openStore(dir);
  assert.deepEqual(store.read().state, state);
  store.save(9, pack(state), after, true);
  store.close();
  const check = new Database(file, { readonly: true });
  assert.equal(
    check.pragma("user_version", { simple: true }),
    migrations.length,
  );
  assert.deepEqual(check.pragma("foreign_key_check"), []);
  for (const table of ["tasks", "outputs", "sessions"])
    assert.equal(
      check
        .prepare("select count(*) from " + table + "_goals")
        .pluck()
        .get(),
      2,
    );
  check.close();
  const backup = new Database(
    join(
      dir,
      readdirSync(dir).find((x) => x.startsWith("before-migration-v2"))!,
    ),
    { readonly: true },
  );
  assert.equal(backup.pragma("integrity_check", { simple: true }), "ok");
  assert.equal(backup.pragma("user_version", { simple: true }), 2);
  backup.close();
});
