import {
  changeGoals,
  checkLinks,
  recordProgress,
  resolveNames,
} from "./goalActions";
import { outputDay } from "./goals";
import {
  Command,
  current,
  active,
  elapsed,
  type State,
  type Task,
} from "./model";
import { date } from "./time";
import { generate, disposition } from "./routines";
import { advance } from "../scheduling/recovery";
import { propose, review, commitments } from "../scheduling/plan";
function requireThat(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
export function apply(s: State, raw: unknown, now: number) {
  const cmd = Command.parse(raw);
  if (
    cmd.type === "goal" ||
    cmd.type === "product" ||
    cmd.type === "reviewGoal" ||
    cmd.type === "closeSprint"
  )
    changeGoals(s, cmd, now);
  else execute(s, cmd, now);
  recordProgress(s, now, cmd.type);
}
function execute(
  s: State,
  cmd: Exclude<
    Command,
    { type: "goal" | "product" | "reviewGoal" | "closeSprint" }
  >,
  now: number,
) {
  if (cmd.type === "task" || cmd.type === "routine") {
    cmd.value.goalIds ??= resolveNames(s, cmd.value.goal.split(","), now);
    checkLinks(s, cmd.value.goalIds);
  }
  const d = current(s),
    a = active(s);
  const id = () => crypto.randomUUID();
  if (cmd.type === "routine") {
    const old = s.routines.find((r) => r.id === cmd.id);
    if (cmd.id) requireThat(old && !old.archived, "Routine unavailable");
    requireThat(
      !s.routines.some(
        (r) =>
          !r.archived &&
          r.id !== cmd.id &&
          r.title.toLowerCase() === cmd.value.title.toLowerCase() &&
          r.time === cmd.value.time &&
          r.frequency === cmd.value.frequency &&
          r.anchor === cmd.value.anchor &&
          JSON.stringify(r.modes) === JSON.stringify(cmd.value.modes) &&
          JSON.stringify(r.weekdays) === JSON.stringify(cmd.value.weekdays) &&
          r.interval === cmd.value.interval,
      ),
      "A routine already uses this name and schedule",
    );
    if (old && !cmd.value.target) delete old.target;
    if (old)
      Object.assign(old, cmd.value, {
        version: old.version + 1,
        lastChecked: undefined,
      });
    else
      s.routines.push({ ...cmd.value, id: id(), version: 1, archived: false });
    generate(s);
    return;
  }
  if (cmd.type === "toggle") {
    const r = s.routines.find((r) => r.id === cmd.id);
    requireThat(r && !r.archived, "Routine unavailable");
    r.enabled = cmd.action === "enable";
    r.archived = cmd.action === "archive";
    r.lastChecked = undefined;
    generate(s);
    return;
  }
  if (cmd.type === "unexpected") {
    requireThat(d && cmd.start >= d.wake, "Start must be in the execution day");
    const minutes = cmd.duration;
    const taskId = id(),
      end = cmd.start + minutes * 60;
    if (cmd.completed) {
      requireThat(end <= now, "Actual work cannot end in the future");
      requireThat(
        !s.sessions.some((v) => v.start < end && (v.end ?? now) > cmd.start),
        "Time already tracked. Correct the existing session to avoid double-counting.",
      );
      s.sessions.push({
        task: taskId,
        goalIds: [],
        id: id(),
        day: d.id,
        start: cmd.start,
        end,
        seconds: minutes * 60,
        allocation: minutes,
        preferred: minutes,
        running: null,
        events: [],
      });
    }
    s.tasks.push({
      title: cmd.title,
      id: taskId,
      min: minutes,
      pref: minutes,
      max: minutes,
      priority: "P0",
      goal: "",
      category: cmd.kind,
      essential: true,
      scheduled: date(d.wake),
      fixed: cmd.start,
      archived: false,
      deadline: null,
      steps: [],
      done: cmd.completed ? end : null,
      unexpected: true,
    });
    return;
  }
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
      if (d.mode !== v.mode) {
        // Only refresh an untouched, unplanned flexible occurrence of the same version.
        for (const t of s.tasks) {
          const r = s.routines.find(
            (r) => r.id === t.routine && r.version === t.version && r.enabled,
          );
          if (
            !r ||
            t.scheduled !== date(d.wake) ||
            t.done ||
            t.fixed ||
            t.edited ||
            t.disposition ||
            t.steps.some((x) => x.done) ||
            s.sessions.some((x) => x.task === t.id) ||
            s.plans.some((p) => p.blocks.some((b) => b.task === t.id))
          )
            continue;
          const bounds = r.overrides.find((o) => o.mode === v.mode) ?? r;
          Object.assign(t, {
            min: bounds.min,
            pref: bounds.pref,
            max: bounds.max,
          });
        }
      }
      Object.assign(d, v);
    } else s.days.push({ ...v, id: id(), closed: null });
    generate(s);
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
    for (const task of s.tasks)
      if (
        task.routine &&
        task.scheduled === date(d.wake) &&
        !task.done &&
        !task.archived &&
        task.disposition !== "skipped"
      ) {
        task.disposition = "missed";
        disposition(task, now, "missed");
      }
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
    const checked = review(s, d, plan.blocks, cmd.at, cmd.adjustments);
    requireThat(!checked.errors.length, checked.errors.join(", "));
    s.plans.push({
      ...plan,
      blocks: checked.blocks,
      id: id(),
      day: d.id,
      approved: now,
    });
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
    if (session.end && session.events.some((e) => e.type === "complete"))
      session.recovered = Math.max(0, session.allocation * 60 - cmd.seconds);
    if (session.running) session.running = now;
    return;
  }
  const t = s.tasks.find((t) => t.id === cmd.id);
  if (cmd.type === "output") {
    requireThat(t, "Unknown task");
    if (cmd.recordId)
      requireThat(
        !s.outputs.some((o) => o.id === cmd.recordId),
        "Output already recorded",
      );
    const v = cmd.value;
    requireThat(v.quantity === undefined || v.unit.trim(), "Provide a unit");
    requireThat(
      v.quantity !== undefined ||
        v.evidence ||
        v.learning ||
        v.notes ||
        v.followup.trim(),
      "Enter an output or note",
    );
    const followupId = v.followup.trim() ? id() : undefined;
    if (followupId)
      s.tasks.push({
        id: followupId,
        title: v.followup.trim(),
        min: 15,
        pref: 30,
        max: 60,
        priority: "P2",
        goal: t.goal,
        goalIds: t.goalIds,
        essential: false,
        scheduled: null,
        fixed: null,
        deadline: null,
        archived: false,
        steps: [],
        done: null,
      });
    s.outputs.push({
      ...v,
      id: cmd.recordId ?? id(),
      task: t.id,
      at: now,
      logicalDate: outputDay(s, now),
      goalIds: t.goalIds ?? [],
      goals: [
        ...new Set(
          (t.goalIds ?? []).map(
            (id) => s.goals.find((g) => g.id === id)!.title,
          ),
        ),
      ],
      followupId,
    });
    return;
  }
  if (cmd.type === "postpone") {
    requireThat(
      t?.routine &&
        !t.done &&
        !t.archived &&
        t.disposition !== "skipped" &&
        a?.task !== t.id,
      "Stop the timer or choose a pending occurrence",
    );
    if (cmd.to === null) {
      disposition(t, now, "skipped");
      t.disposition = "skipped";
      return;
    }
    requireThat(cmd.to > now, "Choose a later time");
    if (cmd.future)
      requireThat(
        date(cmd.to) > date(d?.wake ?? now),
        "Choose a future execution date",
      );
    else requireThat(d && cmd.to < d.bed, "Choose a time before bedtime");
    const target = cmd.future ? date(cmd.to) : date(d!.wake);
    requireThat(
      !s.tasks.some(
        (x) =>
          x !== t &&
          x.routine === t.routine &&
          x.scheduled === target &&
          x.disposition !== "skipped" &&
          !x.done,
      ),
      "Resolve the other occurrence on this date first",
    );
    disposition(t, now, "rescheduled", cmd.to);
    t.disposition = "rescheduled";
    t.scheduled = target;
    t.release = cmd.to;
    if (t.fixed) t.fixed = cmd.to;
    return;
  }
  if (cmd.type === "task") {
    requireThat(
      !cmd.value.dependencies?.includes(cmd.id ?? ""),
      "A task cannot depend on itself",
    );
    if (t?.routine)
      requireThat(
        t.scheduled === cmd.value.scheduled && t.fixed === cmd.value.fixed,
        "Use Postpone to move this occurrence",
      );
    requireThat(
      !s.tasks.some(
        (x) =>
          x.id !== cmd.id &&
          !x.archived &&
          !x.done &&
          x.disposition !== "skipped" &&
          x.disposition !== "missed" &&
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
      if (!cmd.value.target) delete t.target;
      Object.assign(t, cmd.value, { edited: true });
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
  requireThat(
    !t.done && t.disposition !== "skipped" && t.disposition !== "missed",
    "Not a pending task",
  );
  if (cmd.type === "archive") {
    requireThat(!t.routine, "Choose Skip for a routine occurrence");
    requireThat(a?.task !== t.id, "Stop focus first");
    t.archived = true;
    return;
  }
  if (cmd.type === "start") {
    requireThat(
      d && t.scheduled === date(d.wake) && !a,
      "Choose a task for the open day and stop any other timer",
    );
    requireThat(
      !t.dependencies?.some((dep) => !s.tasks.find((x) => x.id === dep)?.done),
      "Complete prerequisites first",
    );
    requireThat(
      !t.release || t.release <= now,
      "This occurrence is postponed until later",
    );
    const block = commitments(s, d, now).find((b) => b.task === t.id);
    const allocation = block ? (block.end - block.start) / 60 : t.pref;
    s.sessions.push({
      task: t.id,
      goalIds: t.goalIds ?? [],
      day: d.id,
      id: id(),
      start: now,
      running: now,
      seconds: 0,
      end: null,
      allocation,
      preferred: t.pref,
      blockStart: block?.start,
      events: [],
    });
    return;
  }
  if (cmd.type === "complete") {
    if (t.routine) disposition(t, now, "completed");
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
  if (cmd.type === "complete" && d && seconds < a.allocation * 60) {
    a.recovered = a.allocation * 60 - seconds;
    const next = advance(s, d, now);
    if (next) {
      const previous = s.plans.findLast((p) => p.day === d.id)!;
      s.plans.push({
        ...previous,
        id: id(),
        approved: now,
        blocks: next.blocks,
        automatic: true,
      });
      a.advanced = next.task;
    }
  }
}
