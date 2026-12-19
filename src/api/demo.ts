import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../persistence/store";
import { clock, date } from "../domain/time";

// Use a fresh directory even if the user's shell defines KIRANOS_HOME.
const dir = mkdtempSync(join(tmpdir(), "kiran-example-"));
process.env.KIRANOS_HOME = dir;
process.env.PORT = "4319";
const store = openStore(dir);
const now = Math.floor(clock() / 60) * 60;
const wake = now - 7200;
let revision = 0;
function save(command: unknown) {
  return store.save(revision++, command, now).state;
}
save({
  type: "day",
  value: {
    wake,
    sleep: wake - 28800,
    bed: now + 39600,
    mode: "Example · Founder",
    energy: 4,
  },
});
for (const [i, title] of [
  "Validate the onboarding flow",
  "Talk with a pilot customer",
  "Write a launch update",
  "Read customer feedback",
  "Prepare a workshop",
].entries()) {
  save({
    type: "task",
    value: {
      title,
      goal: i < 3 ? "Example · Product discovery" : "",
      scheduled: i === 4 ? null : date(wake),
      min: 15,
      pref: i ? 30 : 50,
      max: 60,
      priority: ["P0", "P1", "P2", "P3", "P2"][i],
      deadline: null,
      fixed: i === 1 ? now + 4500 : null,
      essential: false,
    },
    steps: i
      ? []
      : ["Review feedback", "Sketch the revised flow", "Share with a tester"],
  });
}
save({ type: "approve", at: now });
store.close();
await import("./server");
