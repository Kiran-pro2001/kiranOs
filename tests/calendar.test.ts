import test from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, readdirSync } from "node:fs";
import { apply } from "../src/domain/actions";
import { empty, type Fields, type State } from "../src/domain/model";
import { date, parse } from "../src/domain/time";
import { blankGoal, period } from "../src/domain/goals";
import { starter } from "../src/domain/routines";
import {
  forecast,
  assessment,
  projected,
  suggestions,
  feasibility,
  profileFor,
} from "../src/scheduling/calendar";
import { commitments, propose } from "../src/scheduling/plan";
import { openStore, pack, unpack, migrations } from "../src/persistence/store";
const day = "2027-01-31",
  next = "2027-02-01",
  now = parse("2027-01-30T09:00");
const at = (time: string, on = day) => parse(on + "T" + time);
const profile = {
  name: "Studio",
  mode: "Founder",
  wake: "09:00",
  bed: "19:00",
  recovery: 60,
  energy: 4,
  dates: [day, next],
  weekdays: [],
  holds: [],
};
function setup(overrides = {}) {
  const s = empty();
  apply(s, { type: "profile", value: { ...profile, ...overrides } }, now);
  return s;
}
function work(overrides: Partial<Fields> = {}): Fields {
  return {
    title: "Interview",
    goal: "",
    priority: "P1",
    scheduled: day,
    min: 30,
    pref: 60,
    max: 180,
    essential: false,
    deadline: null,
    fixed: null,
    ...overrides,
  };
}
function add(s: State, overrides: Partial<Fields> = {}) {
  apply(s, { type: "task", value: work(overrides) }, now);
  return s.tasks.at(-1)!;
}
function open(s: State, wake = at("09:00"), bed = at("19:00")) {
  apply(
    s,
    {
      type: "day",
      value: { wake, bed, energy: 3, sleep: null, mode: "Event" },
    },
    wake,
  );
  return s.days.at(-1)!;
}
test("forecasts protect fixed, essential, buffers, recovery and reserve without creating execution days", () => {
  const s = setup({ holds: [{ title: "Lunch", start: "13:00", minutes: 30 }] });
  add(s, { fixed: at("11:00"), travel: 20, preparation: 10 });
  add(s, { title: "Break", essential: true, min: 20, pref: 20 });
  const before = structuredClone(s);
  const f = forecast(s, day, now);
  assert.equal(f.source, "Estimated");
  assert.equal(f.reserve, 40);
  assert.equal(f.allocated, 140);
  assert.equal(f.available, 360);
  assert.deepEqual(s, before);
  assert.equal(forecast(s, "2027-02-02", now).available, undefined);
  assert.equal(suggestions(empty(), work(), now).options.length, 0);
  open(s, at("10:00"));
  const actual = forecast(s, day, at("10:00"));
  assert.equal(actual.source, "Confirmed");
  assert.equal(actual.window, 540);
  assert.equal(actual.recovery, 0);
  assert.ok(!actual.entries.some((x) => x.title === "Lunch"));
  assert.ok(
    commitments(s, s.days[0], at("10:00")).some(
      (x) => x.buffer && x.start === at("10:30"),
    ),
  );
});
test("specific days override weekly estimates, crossing midnight projects mode bounds exactly once", () => {
  const s = setup({ wake: "17:00", bed: "03:00" });
  apply(
    s,
    {
      type: "profile",
      value: {
        ...profile,
        name: "Weekend",
        mode: "Weekend",
        weekdays: [0, 6],
        dates: [],
      },
    },
    now,
  );
  assert.equal(profileFor(s, day)?.name, "Studio");
  apply(
    s,
    {
      type: "routine",
      value: starter(day, "Late review", {
        enabled: true,
        time: "01:00",
        overrides: [{ mode: "Founder", min: 10, pref: 20, max: 30 }],
      }),
    },
    now,
  );
  const f = forecast(s, day, now);
  assert.equal(f.entries[0].minutes, 20);
  assert.equal(f.entries[0].start, at("01:00", next));
  assert.deepEqual(projected(s, day), projected(s, day));
  assert.equal(s.tasks.length, 0);
  open(s, at("17:00"), at("03:00", next));
  assert.equal(forecast(s, day, at("20:00")).entries.length, 1);
  const t = s.tasks[0];
  apply(s, { type: "start", id: t.id }, at("01:00", next));
  apply(s, { type: "complete", id: t.id }, at("01:20", next));
  apply(s, { type: "close", at: at("02:00", next) }, at("02:00", next));
  const h = forecast(s, day, at("02:30", next));
  assert.equal(h.source, "History");
  assert.equal(h.actual, 20);
  assert.equal(h.unaccounted, 520);
  assert.equal(date(h.sessions[0].start), next);
  assert.equal(forecast(s, next, at("02:30", next)).sessions.length, 0);
});
test("conflict review exposes prep collisions, alternatives, energy and dependency restrictions", () => {
  const s = setup();
  const t = add(s, { fixed: at("11:00") });
  const candidate = work({
    title: "Demo",
    fixed: at("12:15"),
    travel: 30,
    deadline: at("16:00"),
  });
  const r = assessment(s, candidate, day, now);
  assert.match(r.reasons[0], /Interview/);
  const { options } = suggestions(s, candidate, now);
  assert.ok(options.length);
  assert.ok(
    options.every(
      (p) =>
        (p.start + 3600 <= at("11:00") || p.start >= at("12:30")) &&
        p.start + 3600 <= at("16:00"),
    ),
  );
  assert.equal(
    suggestions(s, { ...candidate, energy: 5 }, now).options.length,
    0,
  );
  assert.equal(
    suggestions(s, { ...candidate, dependencies: [t.id] }, now).options.length,
    0,
  );
  assert.equal(
    suggestions(s, work({ preferredDate: next }), now).options[0].day,
    next,
  );
  assert.throws(
    () => apply(s, { type: "task", value: work({ earliest: next }) }, now),
    /earliest/,
  );
});
test("multi-day proposal is inert, respects the deadline and validates again before committing ordered blocks", () => {
  const s = setup({ bed: "11:00", recovery: 0 });
  const task = work({
    pref: 180,
    max: 240,
    min: 120,
    scheduled: null,
    earliest: day,
    split: true,
    deadline: at("10:30", next),
  });
  const { parts } = suggestions(s, task, now);
  assert.equal(s.tasks.length, 0);
  assert.deepEqual(
    parts.map((p) => p.minutes),
    [108, 72],
  );
  assert.equal(
    suggestions(s, { ...task, deadline: at("09:20", next) }, now).parts.length,
    0,
  );
  const copy = structuredClone(s);
  add(copy, { fixed: at("09:00") });
  assert.throws(
    () => apply(copy, { type: "task", value: task, distribution: parts }, now),
    /Availability/,
  );
  apply(s, { type: "task", value: task, distribution: parts }, now);
  assert.equal(s.tasks.length, 2);
  assert.equal(s.tasks[0].series, s.tasks[1].series);
  assert.equal(s.tasks[1].dependencies![0], s.tasks[0].id);
  assert.equal(s.tasks[1].deadline, task.deadline);
  assert.equal(s.plans.length, 0);
  assert.equal(period("Sprint", next, s.settings.anchor).start, day);
  const d = open(s, at("09:00"), at("11:00"));
  assert.equal(commitments(s, d, d.wake)[0].start, parts[0].start);
});
test("approved slots, move and resize preserve plan versions, timestamps and external IDs", () => {
  const s = setup();
  const d = open(s);
  const external = { provider: "fixture", calendar: "personal", event: "abc" };
  const fixed = add(s, { external, fixed: at("11:00") });
  assert.throws(
    () => add(s, { title: "Other", external, fixed: at("14:00") }),
    /Duplicate external/,
  );
  const t = add(s, { title: "Focus", slot: at("13:00") });
  assert.ok(commitments(s, d, d.wake).some((b) => b.start === at("13:00")));
  apply(s, { type: "approve", at: d.wake }, d.wake);
  apply(s, { type: "start", id: t.id }, d.wake);
  apply(s, { type: "stop", id: t.id }, d.wake + 600);
  const before = structuredClone({ plans: s.plans, sessions: s.sessions });
  apply(
    s,
    {
      type: "task",
      id: fixed.id,
      value: { ...fixed, scheduled: next, fixed: at("11:00", next), pref: 90 },
    },
    d.wake + 600,
  );
  assert.equal(fixed.calendarHistory![0].pref, 60);
  assert.equal(fixed.calendarHistory![0].scheduled, day);
  assert.deepEqual(fixed.external, external);
  assert.deepEqual({ plans: s.plans, sessions: s.sessions }, before);
  assert.equal(forecast(s, day, d.wake + 600).planned, 120);
  assert.equal(
    propose(s, d, d.wake + 600).blocks.some((b) => b.task === fixed.id),
    false,
  );
});
test("goal outlook separates unknown rates, configured estimates, historical throughput and mixed units", () => {
  const s = setup();
  apply(
    s,
    {
      type: "goal",
      value: {
        ...blankGoal("Sprint", day, s.settings.anchor),
        title: "Read",
        target: 100,
        unit: "pages",
        status: "Active",
      },
    },
    now,
  );
  const g = s.goals[0];
  assert.equal(feasibility(s, g, now).required, undefined);
  apply(
    s,
    { type: "goal", id: g.id, value: { ...g, minutesPerUnit: 12 } },
    now,
  );
  const result = feasibility(s, g, now);
  assert.equal(result.required, 1200);
  assert.equal(result.available, 972);
  assert.equal(result.unknown, 1);
  assert.equal(result.gap, 228);
  apply(
    s,
    { type: "goal", id: g.id, value: { ...g, minutesPerUnit: null } },
    now,
  );
  const d = open(s),
    t = add(s, { goalIds: [g.id] });
  apply(s, { type: "start", id: t.id }, d.wake);
  apply(s, { type: "complete", id: t.id }, d.wake + 1800);
  const log = (unit: string) =>
    apply(
      s,
      {
        type: "output",
        id: t.id,
        value: {
          unit,
          quantity: 10,
          notes: "",
          learning: "",
          followup: "",
          evidence: "",
        },
      },
      d.wake + 1801,
    );
  log("pages");
  assert.equal(feasibility(s, g, d.wake + 1810).required, 270);
  log("books");
  assert.equal(feasibility(s, g, d.wake + 1810).required, undefined);
});
test("schema 3 upgrade verifies SQLite copy, preserves prior bytes and round trips templates, external identity and old exports", () => {
  const dir = mkdtempSync(join(tmpdir(), "kiran-v3-")),
    path = join(dir, "kiran.sqlite");
  const db = new Database(path);
  for (const sql of migrations.slice(0, 3)) db.exec(sql);
  db.pragma("user_version=3");
  const s = empty();
  const t = add(s);
  db.prepare("INSERT INTO profile VALUES(1,4,?)").run(
    JSON.stringify(s.settings),
  );
  db.prepare("INSERT INTO tasks VALUES(?,?)").run(t.id, JSON.stringify(t));
  db.close();
  let store = openStore(dir);
  assert.deepEqual(store.read().state, s);
  const upgraded = store.save(4, { type: "profile", value: profile }, now);
  const value = {
    ...t,
    external: { provider: "test", calendar: "work", event: "a" },
    fixed: at("12:00"),
  };
  const saved = store.save(
    upgraded.revision,
    { type: "task", id: t.id, value },
    now,
  );
  store.close();
  store = openStore(dir);
  assert.deepEqual(store.read(), saved);
  assert.deepEqual(unpack(pack(saved.state)), saved.state);
  assert.equal(unpack({ ...pack(s), version: 3 }).profiles.length, 0);
  store.close();
  const backup = new Database(
    join(
      dir,
      readdirSync(dir).find((x) => x.startsWith("before-migration-v3"))!,
    ),
    { readonly: true },
  );
  assert.equal(backup.pragma("integrity_check", { simple: true }), "ok");
  assert.equal(backup.pragma("user_version", { simple: true }), 3);
  assert.equal(
    backup.prepare("SELECT body FROM tasks").pluck().get(),
    JSON.stringify(t),
  );
  backup.close();
});
test("manual edits supersede only their approved blocks and survive early completion until Replan", () => {
  const s = setup(),
    d = open(s);
  const a = add(s, { title: "First", priority: "P0" }),
    b = add(s, { title: "Review", priority: "P2" });
  apply(s, { type: "approve", at: d.wake }, d.wake);
  const original = structuredClone(s.plans);
  apply(
    s,
    { type: "task", id: b.id, value: { ...b, slot: at("16:00") } },
    d.wake,
  );
  apply(s, { type: "start", id: a.id }, d.wake);
  apply(s, { type: "complete", id: a.id }, d.wake + 600);
  assert.deepEqual(s.plans, original);
  assert.deepEqual(
    commitments(s, d, d.wake + 600).map((b) => b.start),
    [at("16:00")],
  );
  assert.equal(forecast(s, day, d.wake + 600).actual, 10);
});
test("postponed overnight occurrence retains wake date, and future recurrence collisions are visible", () => {
  const s = setup({ wake: "18:00", bed: "03:00", recovery: 0 });
  apply(
    s,
    {
      type: "routine",
      value: starter(day, "Late call", { time: "01:00", enabled: true }),
    },
    now,
  );
  const d = open(s, at("18:00"), at("03:00", next));
  const t = s.tasks[0];
  apply(
    s,
    {
      type: "postpone",
      id: t.id,
      to: at("00:30", "2027-02-02"),
      executionDate: next,
      future: true,
    },
    d.wake,
  );
  assert.equal(t.scheduled, next);
  assert.equal(t.original, next);
  const f = forecast(s, next, d.wake);
  assert.equal(f.entries.filter((x) => x.task?.id === t.id).length, 1);
  assert.match(f.conflicts.join(), /Postponed occurrence/);
  assert.equal(s.tasks.length, 1);
});
