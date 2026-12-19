import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore, pack } from "../src/persistence/store";
import { apply } from "../src/domain/actions";
import { date, parse } from "../src/domain/time";
import {
  active,
  current,
  elapsed,
  empty,
  type Fields,
  type State,
} from "../src/domain/model";
import { capacity, propose, impact } from "../src/scheduling/plan";
const wake = parse("2027-01-01T09:00");
const day = {
  type: "day",
  value: {
    wake,
    sleep: wake - 7 * 3600,
    bed: parse("2027-01-02T01:00"),
    energy: 4,
    mode: "Founder",
  },
};
function task(title: string, opts: Partial<Fields> = {}) {
  return {
    type: "task",
    value: {
      title,
      min: 15,
      pref: 30,
      max: 60,
      priority: "P1",
      goal: "",
      fixed: null,
      scheduled: date(wake),
      essential: false,
      deadline: null,
      ...opts,
    },
    steps: ["Example"],
  };
}
function fixture() {
  const s = empty();
  apply(s, day, wake);
  return s;
}
const cap = (s: State) => capacity(s, s.days[0], wake);
test("midnight preserves execution and caps work at sleep", () => {
  const s = fixture(),
    d = current(s)!;
  assert.equal(cap(s).window, 960);
  assert.equal(capacity(s, d, parse("2027-01-02T00:00")).window, 60);
  assert.equal(capacity(s, d, d.bed + 50).available, 0);
  s.settings.target = 8;
  assert.equal(cap(s).recovery, 60);
  assert.equal(cap(s).available, 810);
});
test("job, nested lunch, essentials, reserve and shortfall", () => {
  const s = fixture();
  apply(s, task("Job", { fixed: wake, pref: 720, max: 720 }), wake);
  apply(s, task("Essential", { essential: true, min: 60, pref: 60 }), wake);
  apply(s, task("Founder", { min: 180, pref: 180, max: 180 }), wake);
  const c = cap(s);
  assert.deepEqual(
    [c.fixed, c.reserve, c.available, c.short],
    [720, 18, 162, 18],
  );
  assert.equal(propose(s, s.days[0], wake).excluded.length, 1);
  apply(s, task("Lunch", { fixed: wake + 3600 }), wake);
  assert.equal(cap(s).fixed, 720);
  assert.equal(cap(s).conflicts.length, 1);
});
test("invalid day, duration, duplicate task, duplicate day and timer", () => {
  const s = fixture();
  for (const command of [
    day,
    { ...day, id: s.days[0].id, value: { ...day.value, bed: wake } },
    task("Bad", { min: 40 }),
    task("Zero", { min: 0 }),
  ])
    assert.throws(() => apply(s, command, wake));
  apply(s, task("Research"), wake);
  assert.throws(() => apply(s, task("Research"), wake));
  const start = { type: "start", id: s.tasks[0].id };
  apply(s, start, wake);
  assert.throws(() => apply(s, start, wake));
});
test("manual plans, actuals and task progress stay independent", () => {
  const s = fixture(),
    d = s.days[0];
  apply(s, task("Work"), wake);
  const id = s.tasks[0].id;
  apply(s, { type: "approve", at: wake }, wake);
  const first = structuredClone(s.plans[0]);
  apply(s, task("Call", { fixed: wake + 2400 }), wake);
  assert.equal(s.plans.length, 1);
  apply(s, { type: "approve", at: wake }, wake);
  apply(s, { type: "start", id }, wake);
  apply(s, { type: "pause", id }, wake + 1200);
  assert.equal(elapsed(active(s)!, wake + 1500), 1200);
  apply(s, { type: "resume", id }, wake + 1500);
  const session = active(s)!;
  assert.equal(elapsed(session, wake + 2400) - session.allocation * 60, 300);
  assert.equal(impact(s, d, wake + 2460)?.delay, 1);
  apply(s, { type: "correct", id: session.id, seconds: 2040 }, wake + 2460);
  apply(s, { type: "step", id, index: 0 }, wake + 2460);
  apply(s, { type: "complete", id }, wake + 2460);
  assert.equal(session.seconds, 2040);
  assert.equal(session.events[2].before, 2160);
  assert.ok(s.tasks[0].steps[0].done && s.tasks[0].done);
  assert.equal(active(s), undefined);
  assert.deepEqual(s.plans[0], first);
  assert.equal(s.plans.length, 2);
});
test("SQLite restart, stale writes, daily retention and transactional restore", () => {
  const dir = mkdtempSync(join(tmpdir(), "kiran-store-"));
  let store = openStore(dir);
  store.save(0, day, wake);
  const id = store.save(1, task("Interview"), wake).state.tasks[0].id;
  store.save(2, { type: "start", id }, wake);
  store.close();
  store = openStore(dir);
  const original = store.read();
  assert.equal(elapsed(active(original.state)!, wake + 23), 23);
  assert.throws(() => store.save(2, { type: "complete", id }, wake));
  store.daily(wake);
  store.daily(wake);
  store.daily(wake + 86400 * 7);
  assert.deepEqual(readdirSync(join(dir, "backups")), [
    "daily-2027-01-08.json",
  ]);
  store.save(3, { type: "complete", id }, wake + 70);
  const backup = pack(original.state);
  assert.throws(() =>
    store.save(4, { ...backup, checksum: "broken" }, wake, true),
  );
  assert.equal(store.read().revision, 4);
  store.save(4, backup, wake, true);
  assert.deepEqual(store.read().state, original.state);
  store.close();
});
test("preferred durations expand together, active replan respects the next lock", () => {
  const s = fixture(),
    d = s.days[0];
  apply(s, task("First", { priority: "P0" }), wake);
  apply(s, task("Second"), wake);
  apply(s, task("Appointment", { fixed: wake + 3600 }), wake);
  const initial = propose(s, d, wake);
  assert.deepEqual(
    initial.blocks.map((b) => b.end - b.start),
    [1800, 1800, 1800],
  );
  apply(s, { type: "start", id: s.tasks[0].id }, wake);
  const revision = propose(s, d, wake + 600, 45);
  assert.equal(revision.blocks[0].end, wake + 3300);
  assert.equal(revision.blocks[1].start, wake + 3600);
  assert.equal(revision.blocks[2].start, wake + 5400);
  assert.equal(s.tasks[0].fixed, null);
  assert.equal(active(s)?.allocation, 30);
});
