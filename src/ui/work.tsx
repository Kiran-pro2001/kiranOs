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
  type Day,
  type Task,
  type State,
  type Session,
  type Block,
} from "../domain/model";
import { digits, duration, time, date } from "../domain/time";
import { impact } from "../scheduling/plan";
import type { Send } from "./forms";
type Props = { s: State; now: number; send: Send; edit: (t: Task) => void };
export function TaskList({
  s,
  tasks,
  now,
  send,
  edit,
  today = false,
}: { tasks: Task[]; today?: boolean } & Props) {
  const [expanded, set] = useState("");
  if (!tasks.length)
    return <p className="py-8 text-center">No tasks here yet.</p>;
  return tasks.map((t) => {
    const a = active(s);
    const open = expanded === t.id;
    const sessions = s.sessions.filter((v) => v.task === t.id);
    const actual = sessions.reduce((n, v) => n + elapsed(v, now), 0);
    return (
      <div className="row" key={t.id}>
        <div className="flex items-center gap-3">
          <button
            className={"box " + (t.done ? "done" : "")}
            disabled={!!t.done}
            aria-label={"Complete " + t.title}
            onClick={() => send({ type: "complete", id: t.id })}
          >
            {t.done && <Check />}
          </button>
          <div className="flex-1 min-w-0">
            <button
              className={"title " + (t.done ? "line-through opacity-60" : "")}
              onClick={() => edit(t)}
            >
              {t.title}
            </button>
            <div className="meta">
              {t.essential && <b>Essential</b>}
              {t.fixed && (
                <span>
                  <Lock />
                  {time(t.fixed)}
                </span>
              )}
              {t.goal && <span>{t.goal}</span>}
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
          <b className={"priority " + t.priority}>{t.priority}</b>
          <div className="text-right text-xs muted">
            {duration(t.pref)}
            {sessions.length > 0 && (
              <div className="accent">{digits(actual)}</div>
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
        {open && (
          <div className="pl-8">
            {t.steps.map((step, index) => (
              <label className="flex items-center gap-2 mt-3" key={index}>
                <input
                  type="checkbox"
                  checked={step.done}
                  onChange={() => send({ type: "step", id: t.id, index })}
                />
                {step.label}
              </label>
            ))}
          </div>
        )}
      </div>
    );
  });
}
export function Focus({
  s,
  d,
  now,
  task: t,
  send,
  add,
  correct,
}: {
  s: State;
  d: Day;
  now: number;
  task?: Task;
  send: Send;
  add: () => void;
  correct: (a: Session) => void;
}) {
  const a = active(s);
  const planned = latest(s, d)?.blocks.find((b) => b.task === t?.id);
  const seconds = a
    ? a.allocation * 60
    : planned
      ? planned.end - planned.start
      : (t?.pref ?? 0) * 60;
  const left = seconds - (a ? elapsed(a, now) : 0);
  const conflict = impact(s, d, now);
  return (
    <section className="focusArea">
      <div className="min-w-0">
        <div className="eyebrow">
          <Timer />{" "}
          {a
            ? left < 0
              ? "Overtime"
              : a.running
                ? "In focus"
                : "Paused"
            : "Focus session"}
        </div>
        <h2 className="mt-4">{t?.title ?? "Choose your first task"}</h2>
        <p className="mt-2">
          {t
            ? [t.priority, t.goal, duration(seconds / 60) + " planned"]
                .filter(Boolean)
                .join("  ·  ")
            : "Add work to your execution list to get started."}
        </p>
        <div className="flex gap-2 mt-5 flex-wrap">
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
        {conflict && (
          <p className={"mt-3 " + (conflict.delay > 0 ? "warn" : "")}>
            {time(conflict.next.start)} · {conflict.next.title}{" "}
            {conflict.delay > 0
              ? " · " + duration(conflict.delay) + " conflict"
              : ""}
          </p>
        )}
        {a && now + Math.max(0, left) > d.bed && (
          <p className="warn">Focus extends past bedtime</p>
        )}
      </div>
      <div className={"dial " + (left < 0 ? "warn" : "")}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="55" stroke="var(--track)" />
          <circle
            cx="60"
            cy="60"
            r="55"
            pathLength="100"
            stroke="currentColor"
            strokeDasharray={
              seconds ? (Math.max(0, left) / seconds) * 100 + " 100" : "0 100"
            }
          />
        </svg>
        <strong className={Math.abs(left) >= 3600 ? "long" : ""}>
          {left < 0 ? "+" : ""}
          {digits(left)}
        </strong>
        <small>{left < 0 ? "OVERTIME" : "REMAINING"}</small>
      </div>
    </section>
  );
}
export function Timeline({
  blocks,
  d,
  now,
}: {
  blocks: Block[];
  d: Day;
  now?: number;
}) {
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
                {time(v.start)} · {duration(v.allocation)} planned ·{" "}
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
