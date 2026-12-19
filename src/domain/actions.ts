import {
  Command,
  current,
  active,
  latest,
  elapsed,
  type State,
  type Task,
} from "./model";
import { date } from "./time";
import { propose } from "../scheduling/plan";
function requireThat(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
export function apply(s: State, raw: unknown, now: number) {
  const cmd = Command.parse(raw);
  const d = current(s),
    a = active(s);
  const id = () => crypto.randomUUID();
  if (cmd.type === "settings") {
    s.settings = cmd.value;
    return;
  }
  if (cmd.type === "day") {
    const v = cmd.value;
    requireThat(cmd.id === d?.id, "Execution day has changed");
    requireThat(v.wake <= now, "Wake time cannot be in the future");
    requireThat(
      !s.days.some(
        (x) =>
          x.id !== d?.id &&
          (date(x.wake) === date(v.wake) || x.closed! > v.wake),
      ),
      "This date is already used or overlaps a previous day",
    );
    if (d) {
      requireThat(
        date(v.wake) === date(d.wake) ||
          (!s.tasks.some((t) => t.scheduled === date(d.wake)) &&
            !s.plans.some((p) => p.day === d.id)),
        "Changing the date would detach existing work",
      );
      requireThat(
        !s.sessions.some((x) => x.day === d.id && x.start < v.wake),
        "Wake time is after recorded work",
      );
      Object.assign(d, v);
    } else s.days.push({ ...v, id: id(), closed: null });
    return;
  }
  if (cmd.type === "close") {
    requireThat(
      d &&
        !a &&
        cmd.at > d.wake &&
        cmd.at <= now &&
        !s.sessions.some((x) => x.day === d.id && x.end! > cmd.at),
      "Stop the timer and choose an actual sleep start after recorded work",
    );
    d.closed = cmd.at;
    return;
  }
  if (cmd.type === "approve") {
    requireThat(
      d && cmd.at <= now + 5 && now - cmd.at <= 120,
      "Preview expired. Replan again.",
    );
    const { errors, ...plan } = propose(s, d, cmd.at, cmd.remaining);
    requireThat(!errors.length, errors.join(", "));
    s.plans.push({ ...plan, id: id(), day: d.id, approved: now });
    return;
  }
  if (cmd.type === "correct") {
    const session = s.sessions.find((v) => v.id === cmd.id);
    requireThat(session, "Unknown session");
    const before = elapsed(session, now);
    session.events.push({
      at: now,
      type: "correct",
      before,
      after: cmd.seconds,
    });
    session.seconds = cmd.seconds;
    if (session.running) session.running = now;
    return;
  }
  const t = s.tasks.find((t) => t.id === cmd.id);
  if (cmd.type === "task") {
    requireThat(
      !s.tasks.some(
        (x) =>
          x.id !== cmd.id &&
          !x.archived &&
          !x.done &&
          x.title.toLowerCase() === cmd.value.title.toLowerCase() &&
          x.scheduled === cmd.value.scheduled &&
          x.fixed === cmd.value.fixed,
      ),
      "This task already exists",
    );
    const steps = (cmd.steps ?? []).map((label) => ({ label, done: false }));
    if (cmd.id) {
      requireThat(t && !t.archived, "Unknown task");
      requireThat(
        t.scheduled === cmd.value.scheduled ||
          !s.sessions.some((v) => v.task === t.id && !v.end),
        "Stop the timer before rescheduling",
      );
      Object.assign(t, cmd.value);
      t.steps.push(...steps);
    } else {
      const task: Task = {
        ...cmd.value,
        id: id(),
        steps,
        done: null,
        archived: false,
      };
      s.tasks.push(task);
    }
    return;
  }
  requireThat(t && !t.archived, "Task unavailable");
  if (cmd.type === "step") {
    const step = t.steps[cmd.index];
    requireThat(step, "Unknown subtask");
    step.done = !step.done;
    return;
  }
  requireThat(!t.done, "Already complete");
  if (cmd.type === "archive") {
    requireThat(a?.task !== t.id, "Stop focus first");
    t.archived = true;
    return;
  }
  if (cmd.type === "start") {
    requireThat(
      d && t.scheduled === date(d.wake) && !a,
      "Choose a task for the open day and stop any other timer",
    );
    const block = latest(s, d)?.blocks.find((b) => b.task === t.id);
    const allocation = block ? (block.end - block.start) / 60 : t.pref;
    s.sessions.push({
      task: t.id,
      day: d.id,
      id: id(),
      start: now,
      running: now,
      seconds: 0,
      end: null,
      allocation,
      events: [],
    });
    return;
  }
  if (cmd.type === "complete") {
    t.done = now;
    if (a?.task !== t.id) return;
  }
  requireThat(a && a.task === t.id, "No matching session");
  requireThat(
    now >= (a.running ?? a.start),
    "Clock moved backwards. Check system time.",
  );
  const seconds = elapsed(a, now);
  if (cmd.type === "resume") {
    requireThat(!a.running, "Already running");
    a.running = now;
  } else {
    if (cmd.type === "pause") requireThat(a.running, "Already paused");
    a.running = null;
    a.seconds = seconds;
    if (cmd.type !== "pause") a.end = now;
  }
  a.events.push({ at: now, type: cmd.type, before: seconds, after: seconds });
}
