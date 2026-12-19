import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import Database from "better-sqlite3";
import { migrations, openStore, unpack, pack } from "../src/persistence/store";
import { apply } from "../src/domain/actions";
import {
  empty,
  active,
  forDay,
  type State,
  type Fields,
} from "../src/domain/model";
import { date, parse } from "../src/domain/time";
import { due, starter, starters } from "../src/domain/routines";
import { capacity, impact, propose, review } from "../src/scheduling/plan";
import { recommendations } from "../src/scheduling/recovery";
const wake = parse("2027-01-01T09:00");
function day(s: State, at = wake, mode = "Founder", hours = 16) {
  apply(
    s,
    {
      type: "day",
      value: { wake: at, bed: at + hours * 3600, mode, energy: 3, sleep: null },
    },
    at,
  );
  return s.days.at(-1)!;
}
function add(s: State, title: string, v: Partial<Fields> = {}) {
  apply(
    s,
    {
      type: "task",
      value: {
        title,
        min: 30,
        pref: 30,
        max: 120,
        priority: "P2",
        goal: "",
        deadline: null,
        fixed: null,
        essential: false,
        scheduled: date(wake),
        ...v,
      },
    },
    wake,
  );
  return s.tasks.at(-1)!;
}
test("calendar rules respect weekdays, month ends, annual and custom intervals", () => {
  const r = starter("2027-01-31", "Test");
  assert.ok(due({ ...r, frequency: "Weekdays", weekdays: [1] }, "2027-02-01"));
  assert.ok(due({ ...r, frequency: "Weekly" }, "2027-02-07"));
  assert.ok(!due({ ...r, frequency: "Monthly" }, "2027-02-28"));
  assert.ok(due({ ...r, frequency: "Annual" }, "2028-01-31"));
  assert.ok(due({ ...r, frequency: "Custom", interval: 3 }, "2027-02-03"));
});
test("fixed recurrence after midnight, independent template versions, skips and duplicate prevention", () => {
  const s = empty(),
    d = day(s);
  const r = starter(date(wake), "Read", {
    enabled: true,
    time: "00:15",
    steps: ["Notes"],
  });
  apply(s, { type: "routine", value: r }, wake);
  const first = structuredClone(s.tasks[0]);
  assert.equal(first.fixed, parse("2027-01-02T00:15"));
  const id = s.routines[0].id;
  apply(s, { type: "routine", id, value: { ...r, title: "Updated" } }, wake);
  apply(s, { type: "day", id: d.id, value: d }, wake);
  assert.deepEqual(s.tasks, [first]);
  apply(s, { type: "postpone", id: first.id, to: null, future: false }, wake);
  apply(s, { type: "toggle", action: "disable", id }, wake);
  apply(s, { type: "toggle", action: "enable", id }, wake);
  assert.equal(forDay(s, d).length, 0);
  apply(s, { type: "close", at: d.bed }, d.bed);
  day(s, wake + 86400);
  assert.equal(s.tasks.length, 2);
  assert.equal(s.tasks[1].title, "Updated");
  assert.equal(s.tasks[0].disposition, "skipped");
});
test("postponement keeps identity, missed days group and stay out of the plan", () => {
  const s = empty(),
    d = day(s);
  apply(
    s,
    { type: "routine", value: starter(date(wake), "Run", { enabled: true }) },
    wake,
  );
  const t = s.tasks[0];
  apply(
    s,
    { type: "postpone", id: t.id, to: wake + 3600, future: false },
    wake,
  );
  assert.equal(propose(s, d, wake).blocks[0].start, wake + 3600);
  apply(s, { type: "close", at: d.bed }, d.bed);
  assert.equal(t.disposition, "missed");
  const next = day(s, wake + 31 * 86400);
  assert.equal(s.routines[0].gaps?.[0].count, 30);
  assert.equal(forDay(s, next).length, 1);
  apply(
    s,
    { type: "postpone", id: t.id, to: wake + 32 * 86400, future: true },
    next.wake,
  );
  assert.equal(t.scheduled, date(wake + 32 * 86400));
  assert.equal(t.decisions?.length, 3);
});
test("12-hour job with shortened learning and reduced founder allocation", () => {
  const s = empty(),
    d = day(s, wake, "Job", 15);
  const library = starters(date(wake));
  for (const i of [0, 1, 3])
    apply(
      s,
      { type: "routine", value: { ...library[i], enabled: true } },
      wake,
    );
  const c = capacity(s, d, wake);
  assert.equal(c.essential, 720);
  assert.equal(c.reserve, 18);
  const p = propose(s, d, wake);
  assert.deepEqual(p.errors, []);
  assert.equal(p.blocks.length, 3);
  assert.ok(p.blocks.at(-1)!.end <= d.bed - 18 * 60);
  assert.ok(p.blocks.find((b) => b.title === "Founder work")!.end <= d.bed);
});
test("split across two gaps, lock fragments, reject overlap, respect fixed conflict", () => {
  const s = empty(),
    d = day(s, wake, "Event", 3);
  const t = add(s, "Draft", { split: true, min: 90, pref: 90 });
  const fixed = add(s, "Call", { fixed: wake + 4500 });
  const p = propose(s, d, wake);
  assert.equal(p.blocks.filter((b) => b.task === t.id).length, 2);
  const edits = p.blocks.map((b) => ({ start: b.start, pinned: !b.locked }));
  apply(s, { type: "approve", at: wake, adjustments: edits }, wake);
  assert.equal(propose(s, d, wake).blocks.filter((b) => b.pinned).length, 2);
  edits[0].start = fixed.fixed!;
  assert.ok(review(s, d, p.blocks, wake, edits).errors.length);
  add(s, "Collision", { fixed: wake + 4800 });
  assert.ok(propose(s, d, wake).errors.length);
});
test("two hour event extends to six hours without rewriting actuals or the next appointment", () => {
  const s = empty(),
    d = day(s, wake, "Event");
  const event = add(s, "Conference", { fixed: wake, pref: 120 });
  const call = add(s, "Call", { fixed: wake + 3 * 3600 });
  apply(s, { type: "approve", at: wake }, wake);
  apply(s, { type: "start", id: event.id }, wake);
  apply(
    s,
    {
      type: "unexpected",
      title: "Extension",
      kind: "Event extension",
      start: wake + 7200,
      duration: 240,
    },
    wake + 7200,
  );
  assert.ok(capacity(s, d, wake + 7200).conflicts.length);
  assert.ok(impact(s, d, wake + 21600)!.delay >= 180);
  apply(s, { type: "complete", id: event.id }, wake + 21600);
  assert.equal(s.sessions[0].seconds, 21600);
  assert.equal(s.sessions[0].allocation, 120);
  assert.equal(call.fixed, wake + 10800);
  assert.equal(s.plans.length, 1);
});
test("one hour early advances one approved block, never starts it or moves fixed work", () => {
  const s = empty();
  day(s);
  const t = add(s, "First", { priority: "P0", pref: 120 });
  add(s, "Second");
  const call = add(s, "Meeting", { fixed: wake + 10800 });
  apply(s, { type: "approve", at: wake }, wake);
  apply(s, { type: "start", id: t.id }, wake);
  apply(s, { type: "complete", id: t.id }, wake + 3600);
  assert.equal(s.sessions[0].recovered, 3600);
  assert.equal(s.plans[0].blocks[1].start, wake + 7200);
  assert.equal(s.plans[1].blocks[1].start, wake + 3600);
  assert.equal(s.plans[1].blocks[2].start, call.fixed);
  assert.equal(active(s), undefined);
});
test("ranking, energy, dependency order and blocked backlog", () => {
  const s = empty(),
    d = day(s);
  const a = add(s, "Research");
  add(s, "Write", { dependencies: [a.id], priority: "P0" });
  add(s, "Later", { energy: 5 });
  const p = propose(s, d, wake);
  assert.deepEqual(
    p.blocks.map((b) => b.title),
    ["Research", "Write"],
  );
  assert.match(p.excluded[0], /energy/);
  add(s, "Weekly", { scheduled: null, scope: "Weekly" });
  add(s, "Blocked", { scheduled: null, dependencies: [a.id] });
  add(s, "Urgent", { scheduled: null, alignment: 5, deadline: wake - 60 });
  assert.deepEqual(
    recommendations(s, d, wake).suggestions.map((t) => t.title),
    ["Urgent", "Weekly"],
  );
});
test("outputs, evidence and follow-up preserve one session across shared goals", () => {
  const s = empty();
  day(s);
  const t = add(s, "Read", { goal: "Sprint, Year, Sprint" });
  apply(s, { type: "start", id: t.id }, wake);
  apply(s, { type: "complete", id: t.id }, wake + 1800);
  apply(
    s,
    {
      type: "output",
      id: t.id,
      value: {
        quantity: 25,
        unit: "pages",
        notes: "A",
        learning: "B",
        evidence: "https://example.org",
        followup: "Write summary",
      },
    },
    wake + 1800,
  );
  assert.deepEqual(s.outputs[0].goals, ["Sprint", "Year"]);
  assert.equal(s.tasks[1].scheduled, null);
  assert.equal(
    s.sessions.reduce((n, x) => n + x.seconds, 0),
    1800,
  );
  assert.equal(unpack(pack(s)).outputs[0].quantity, 25);
});
test("upgrade a populated v1 database, verify safety copy and read legacy backups", () => {
  const dir = mkdtempSync(join(tmpdir(), "kiran-v1-"));
  const db = new Database(join(dir, "kiran.sqlite"));
  db.exec(migrations[0]);
  db.pragma("user_version=1");
  const s = empty();
  day(s);
  const t = add(s, "Old");
  apply(s, { type: "approve", at: wake }, wake);
  apply(s, { type: "start", id: t.id }, wake);
  db.prepare("INSERT INTO profile VALUES(1,7,?)").run(
    JSON.stringify(s.settings),
  );
  for (const table of ["days", "tasks", "sessions", "plans"] as const)
    for (const row of s[table])
      db.prepare("INSERT INTO " + table + " VALUES(?,?)").run(
        row.id,
        JSON.stringify(row),
      );
  db.close();
  const store = openStore(dir);
  assert.deepEqual(store.read(), { revision: 7, state: s });
  assert.ok(readdirSync(dir).some((f) => f.startsWith("before-migration")));
  const legacy = {
    days: s.days,
    tasks: s.tasks,
    plans: s.plans,
    sessions: s.sessions,
    settings: s.settings,
  };
  const checksum = createHash("sha256")
    .update(
      JSON.stringify(legacy, (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(
              Object.entries(v).sort(([a], [b]) => a.localeCompare(b)),
            )
          : v,
      ),
    )
    .digest("hex");
  assert.deepEqual(unpack({ version: 1, state: legacy, checksum }), s);
  store.save(
    7,
    { type: "routine", value: starter(date(wake), "New", { enabled: true }) },
    wake,
  );
  store.close();
  const again = openStore(dir);
  assert.equal(again.read().state.tasks.length, 2);
  again.close();
});

test("protected break and sleep deficit survive early finish and a late interruption", () => {
  const s = empty(),
    d = day(s);
  s.settings.target = 8;
  d.sleep = wake - 7 * 3600;
  const work = add(s, "Writing", { pref: 120 });
  const rest = add(s, "Rest", {
    category: "Break",
    essential: true,
    fixed: wake + 7200,
  });
  apply(s, { type: "approve", at: wake }, wake);
  apply(s, { type: "start", id: work.id }, wake);
  apply(s, { type: "complete", id: work.id }, wake + 3600);
  assert.equal(s.plans.length, 1);
  assert.equal(rest.fixed, wake + 7200);
  assert.equal(capacity(s, d, wake + 3600).recovery, 60);
  const interruption = {
    type: "unexpected",
    title: "Meeting",
    kind: "Meeting",
    start: wake + 3600,
    duration: 30,
    completed: true,
  };
  apply(s, interruption, wake + 5400);
  assert.equal(s.sessions[1].seconds, 1800);
  assert.throws(() => apply(s, interruption, wake + 5400));
});
test("switching mode only adapts untouched work and preserves previous approved allocations", () => {
  const s = empty(),
    d = day(s);
  const routine = starters(date(wake))[3];
  apply(s, { type: "routine", value: { ...routine, enabled: true } }, wake);
  apply(s, { type: "day", id: d.id, value: { ...d, mode: "Job" } }, wake);
  assert.equal(s.tasks[0].pref, 30);
  apply(s, { type: "approve", at: wake }, wake);
  apply(s, { type: "day", id: d.id, value: { ...d, mode: "Recovery" } }, wake);
  assert.equal(s.tasks[0].pref, 30);
});
test("fixed event overtime can be replanned while the clock runs", () => {
  const s = empty(),
    d = day(s);
  const t = add(s, "Event", { fixed: wake, pref: 120 });
  add(s, "After");
  apply(s, { type: "start", id: t.id }, wake);
  const at = wake + 3 * 3600;
  const p = propose(s, d, at, 180);
  assert.deepEqual(p.errors, []);
  assert.equal(p.blocks[1].start, wake + 6 * 3600);
  apply(s, { type: "approve", at, remaining: 180 }, at);
  assert.equal(t.pref, 120);
  assert.equal(active(s)?.allocation, 120);
});
