import { goalNames } from "../domain/goals";
import {
  Badge,
  Checkbox,
  Priority,
  Countdown,
  Completion,
  EmptyState,
} from "./components";
import { Outputs } from "./adaptive";
import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  ListChecks,
  Lock,
  Pause,
  Play,
  Plus,
  Square,
  Timer,
  NotebookPen,
} from "lucide-react";
import {
  active,
  elapsed,
  latest,
  current,
  forDay,
  type Day,
  type Task,
  type State,
  type Session,
  type Block,
} from "../domain/model";
import { digits, duration, time, date } from "../domain/time";
import { impact, commitments } from "../scheduling/plan";
import type { Send } from "./forms";
type Props = {
  output: (t: Task) => void;
  postpone: (t: Task) => void;
  s: State;
  now: number;
  send: Send;
  edit: (t: Task) => void;
};
function Checklist({ task, send }: { task: Task; send: Send }) {
  return (
    <div className="checklist">
      {task.steps.map((step, index) => (
        <label key={index}>
          <Checkbox
            checked={step.done}
            onChange={() => send({ type: "step", id: task.id, index })}
          />
          <span>{step.label}</span>
        </label>
      ))}
    </div>
  );
}
type Selection = { expanded: string; set: (id: string) => void };
export function TaskList({
  tasks,
  selection,
  ...props
}: { tasks: Task[]; today?: boolean; selection?: Selection } & Props) {
  const [expanded, set] = useState("");
  if (!tasks.length) return <EmptyState>No tasks here yet.</EmptyState>;
  return tasks.map((t) => (
    <TaskRow
      key={t.id}
      t={t}
      selection={selection ?? { expanded, set }}
      {...props}
    />
  ));
}
export function TaskRow({
  s,
  t,
  now,
  send,
  edit,
  today,
  output,
  postpone,
  selection: { expanded, set },
}: Props & { t: Task; today?: boolean; selection: Selection }) {
  const a = active(s);
  const open = expanded === t.id;
  const sessions = s.sessions.filter((v) => v.task === t.id);
  const day = current(s);
  const allocation =
    day && today
      ? latest(s, day)
          ?.blocks.filter((b) => b.task === t.id && !b.buffer)
          .reduce((n, b) => n + (b.end - b.start) / 60, 0)
      : 0;
  const actual = sessions.reduce((n, v) => n + elapsed(v, now), 0);
  return (
    <div className={"row taskRow " + (t.done ? "completed" : "")}>
      <div className="taskLine">
        <Completion
          done={!!t.done}
          title={t.title}
          complete={() => send({ type: "complete", id: t.id })}
        />
        <div className="flex-1 min-w-0">
          <button
            className={"title " + (t.done ? "line-through" : "")}
            onClick={() => edit(t)}
          >
            {t.title}
          </button>
          <div className="meta">
            <button onClick={() => output(t)}>Log output</button>
            {t.routine && !t.done && (
              <button className="accent" onClick={() => postpone(t)}>
                Postpone
              </button>
            )}
            {t.essential && <b>Essential</b>}
            {t.fixed && (
              <span>
                <Lock />
                {time(t.fixed)}
              </span>
            )}
            {t.release && t.release > now && (
              <span>Available {time(t.release)}</span>
            )}
            {goalNames(s, t) && <span>{goalNames(s, t)}</span>}
            {!today && t.scheduled && <span>{t.scheduled}</span>}
            {t.deadline && (
              <span className={now > t.deadline && !t.done ? "warn" : ""}>
                Due {date(t.deadline)} · {time(t.deadline)}
              </span>
            )}
            {t.steps.length > 0 && (
              <button
                aria-expanded={open}
                onClick={() => set(open ? "" : t.id)}
              >
                <ListChecks />
                {t.steps.filter((x) => x.done).length}/{t.steps.length}
                {open ? <ChevronDown /> : <ChevronRight />}
              </button>
            )}
          </div>
        </div>
        <Priority value={t.priority} />
        <div className="taskTimes">
          {duration(t.pref)} preferred
          {allocation ? (
            <div className="accent">{duration(allocation)} allocated</div>
          ) : null}
          {sessions.length > 0 && (
            <div className="muted">{digits(actual)} actual</div>
          )}
        </div>
        {today && !t.done && (
          <button
            disabled={!!a}
            className={a?.task === t.id ? "tint icon" : "icon"}
            aria-label={"Start " + t.title}
            onClick={() => send({ type: "start", id: t.id })}
          >
            {a?.task === t.id ? <Timer /> : <Play />}
          </button>
        )}
      </div>
      {t.outcome && <p className="mt-2">{t.outcome}</p>}
      <Outputs t={t} s={s} />
      {open && <Checklist task={t} send={send} />}
    </div>
  );
}
export function Focus({
  s,
  d,
  now,
  task: t,
  checklist,
  send,
  add,
  correct,
}: {
  s: State;
  d: Day;
  now: number;
  task?: Task;
  checklist: boolean;
  send: Send;
  add: () => void;
  correct: (a: Session) => void;
}) {
  const a = active(s);
  const planned = commitments(s, d, now).find(
    (b) => b.task === t?.id && !b.buffer,
  );
  const seconds = a
    ? a.allocation * 60
    : planned
      ? planned.end - planned.start
      : (t?.pref ?? 0) * 60;
  const left = seconds - (a ? elapsed(a, now) : 0);
  const conflict = impact(s, d, now);
  return (
    <section className="panel focusArea" aria-label="Focus session">
      <div className="focusBody">
        <div className="focusCopy">
          <div className="focusStatus">
            <Badge tone={left < 0 ? "warn" : "accent"}>
              <Timer />
              <span role="status">
                {a
                  ? left < 0
                    ? "Overtime"
                    : a.running
                      ? "In focus"
                      : "Paused"
                  : "Focus session"}
              </span>
            </Badge>
            {t && <Priority value={t.priority} />}
          </div>
          <h2>
            {t?.title ??
              (forDay(s, d).length
                ? "No task ready"
                : "Choose your first task")}
          </h2>
          {t && goalNames(s, t) && <p>{goalNames(s, t)}</p>}
          {t && (
            <div className="focusStats">
              <span>{duration(a?.preferred ?? t.pref)} preferred</span>
              {(a || planned) && (
                <span>{duration(seconds / 60)} allocated</span>
              )}
              {a && <span>{digits(elapsed(a, now))} actual</span>}
            </div>
          )}
          <div className="focusActions">
            {!t ? (
              <button className="primary" onClick={add}>
                <Plus />
                Add task
              </button>
            ) : !a ? (
              <button
                className="primary"
                onClick={() => send({ type: "start", id: t.id })}
              >
                <Play fill="currentColor" />
                Start focus
              </button>
            ) : (
              <>
                <button
                  className="primary"
                  onClick={() =>
                    send({ type: a.running ? "pause" : "resume", id: a.task })
                  }
                >
                  {a.running ? (
                    <>
                      <Pause />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play />
                      Resume
                    </>
                  )}
                </button>
                <button
                  className="bordered"
                  onClick={() => send({ type: "complete", id: a.task })}
                >
                  <Check />
                  Finish
                </button>
                <button
                  className="icon"
                  title="Stop without completing"
                  aria-label="Stop without completing"
                  onClick={() => send({ type: "stop", id: a.task })}
                >
                  <Square />
                </button>
                <button
                  className="icon"
                  title="Correct time"
                  aria-label="Correct time"
                  onClick={() => correct(a)}
                >
                  <NotebookPen />
                </button>
              </>
            )}
          </div>
          {conflict && conflict.delay > 0 && (
            <p className="warn mt-2">
              {time(conflict.next.start)} · {conflict.next.title} ·{" "}
              {duration(conflict.delay)} conflict
            </p>
          )}
          {a && now + Math.max(0, left) > d.bed && (
            <p className="warn">Focus extends past bedtime</p>
          )}
        </div>
        {t && <Countdown left={left} total={seconds} />}
      </div>
      {t && checklist && t.steps.length > 0 && (
        <div className="subtasks">
          <Checklist task={t} send={send} />
        </div>
      )}
      {conflict && conflict.delay <= 0 && (
        <p className="upNext">
          <ChevronRight />
          Next · {time(conflict.next.start)} · {conflict.next.title}
        </p>
      )}
    </section>
  );
}
export function Timeline({
  blocks,
  state,
  d,
  now,
}: {
  blocks: Block[];
  state?: State;
  d: Day;
  now?: number;
}) {
  if (state && now)
    return <DailyTimeline s={state} blocks={blocks} d={d} now={now} />;
  return (
    <div className="timeline">
      {[
        { start: d.wake, title: "Wake up", end: 0, locked: false },
        ...blocks,
        {
          start: d.closed ?? d.bed,
          title: d.closed ? "Day closed" : "Bedtime",
          end: 0,
          locked: false,
        },
      ]
        .sort((a, b) => a.start - b.start)
        .map((b, i) => (
          <div
            key={i}
            className={
              "point " +
              (b.end ? "work " : "") +
              (now && now >= b.start && now < b.end ? "live" : "")
            }
          >
            <time>
              {time(b.start)}
              {date(b.start) !== date(d.wake) && " +1"}
            </time>
            <div>
              {b.title} {b.locked && <Lock />}
              {!!b.end && (
                <p>
                  {duration((b.end - b.start) / 60)} · until {time(b.end)}
                </p>
              )}
            </div>
          </div>
        ))}
    </div>
  );
}
export function Log({
  s,
  d,
  now,
  correct,
}: {
  s: State;
  d: Day;
  now: number;
  correct: (v: Session) => void;
}) {
  const sessions = s.sessions.filter((x) => x.day === d.id);
  return (
    <>
      {sessions.map((v) => {
        const seconds = elapsed(v, now);
        return (
          <div className="row flex gap-3 items-center" key={v.id}>
            <div className="flex-1">
              {s.tasks.find((t) => t.id === v.task)?.title}
              <p>
                {time(v.start)} · {duration(v.preferred ?? v.allocation)}{" "}
                preferred · {duration(v.allocation)} allocated ·{" "}
                {digits(seconds)} actual
              </p>
              {seconds > v.allocation * 60 && (
                <p className="warn">
                  +{digits(seconds - v.allocation * 60)} overtime
                </p>
              )}
              {v.events
                .filter((e) => e.type === "correct")
                .map((e, i) => (
                  <p key={i}>
                    Corrected {digits(e.before)} → {digits(e.after)}
                  </p>
                ))}
            </div>
            <button className="bordered" onClick={() => correct(v)}>
              Correct
              <ArrowUpRight />
            </button>
          </div>
        );
      })}
    </>
  );
}
function DailyTimeline({
  s,
  d,
  blocks,
  now,
}: {
  s: State;
  d: Day;
  blocks: Block[];
  now: number;
}) {
  const entries = s.sessions
    .filter((x) => x.day === d.id)
    .map((v) => {
      const task = s.tasks.find((t) => t.id === v.task)!;
      const seconds = elapsed(v, now);
      return {
        title: task.title,
        start: v.start,
        // Occupy the remaining allocation in the view without recording projected time.
        end: v.end ?? now + Math.max(0, v.allocation * 60 - seconds),
        kind: v.end ? "finished" : "active",
        detail: [
          v.end
            ? task.done
              ? "Completed"
              : "Stopped"
            : v.running
              ? "Active"
              : "Paused",
          v.end ? duration(seconds / 60) : digits(seconds) + " elapsed",
          seconds > v.allocation * 60
            ? "Overtime +" + digits(seconds - v.allocation * 60)
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      };
    });
  for (const t of forDay(s, d))
    if (t.done && !s.sessions.some((x) => x.task === t.id))
      entries.push({
        title: t.title,
        start: t.done,
        end: t.done,
        kind: "finished",
        detail: "Completed",
      });
  const a = active(s);
  const activeBlock =
    blocks.find((b) => b.task === a?.task && b.start === a?.blockStart) ??
    blocks.find((b) => b.task === a?.task && b.start <= now && b.end > now);
  for (const b of blocks) {
    if (b === activeBlock) continue;
    const task = s.tasks.find((t) => t.id === b.task)!;
    const kind =
      task.category === "Break"
        ? "break"
        : b.locked
          ? "fixed"
          : b.pinned
            ? "pinned"
            : b.end < now
              ? "past"
              : "upcoming";
    entries.push({
      title: b.title,
      start: b.start,
      end: b.end,
      kind,
      detail:
        kind +
        " · " +
        duration((b.end - b.start) / 60) +
        " · until " +
        time(b.end),
    });
  }
  const shown = entries.sort((a, b) => a.start - b.start);
  let cursor = now;
  return (
    <div className="agenda">
      <p>
        <time>{time(d.wake)}</time>
        <span>Wake up</span>
      </p>
      {shown.map((x, i) => {
        const gap = Math.floor((Math.min(x.start, d.bed) - cursor) / 60);
        cursor = Math.max(cursor, x.end);
        const overlaps = shown.some(
          (y) =>
            y !== x &&
            x.start < y.end &&
            y.start < x.end &&
            x.end > x.start &&
            y.end > y.start,
        );
        return (
          <div key={i}>
            {gap > 0 && <p className="gapLabel">{duration(gap)} open</p>}
            <TimelineBlock entry={x} wake={d.wake} overlaps={overlaps} />
          </div>
        );
      })}
      {cursor + 60 <= d.bed && (
        <p className="gapLabel">{duration((d.bed - cursor) / 60)} open</p>
      )}
      <p>
        <time>
          {time(d.bed)}
          {date(d.bed) !== date(d.wake) && " +1"}
        </time>
        <span>Bedtime</span>
      </p>
      <p className="gapNote">Gaps include reserve and recovery.</p>
    </div>
  );
}

export function TimelineBlock({
  entry: x,
  wake,
  overlaps,
}: {
  entry: { kind: string; title: string; start: number; detail: string };
  wake: number;
  overlaps: boolean;
}) {
  return (
    <div className={"slot " + x.kind}>
      <time>
        {time(x.start)}
        {date(x.start) !== date(wake) && " +1"}
      </time>
      <span className="node" aria-hidden="true">
        {x.kind === "finished" && <Check />}
      </span>
      <div className="slotCopy">
        {x.title}
        <p>{x.detail}</p>
        {overlaps && <b className="warn">Overlap</b>}
      </div>
    </div>
  );
}
