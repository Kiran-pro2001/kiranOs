import { useState, useRef } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  GripHorizontal,
  SlidersHorizontal,
} from "lucide-react";
import { active, elapsed, type State, type Task } from "../domain/model";
import {
  logicalDay,
  shift,
  period,
  distance,
  progress,
  relevance,
  frozen,
} from "../domain/goals";
import { date, time, local, duration } from "../domain/time";
import {
  forecast,
  sprintLabel,
  type CalendarEntry,
  type Forecast,
} from "../scheduling/calendar";
import { Button, Input, Select, Progress, EmptyState } from "./components";
import { Profiles, Outlook } from "./planning";
import type { Send, Seed } from "./forms";

type Props = {
  s: State;
  now: number;
  send: Send;
  error: string;
  clear: () => void;
  edit: (t?: Task, seed?: Seed) => void;
  postpone: (t: Task) => void;
};
const views = ["Day", "Week", "Month"] as const;
type View = (typeof views)[number];
const nice = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const short = (day: string) => nice(day, { day: "numeric", month: "short" });
const flag = (e: CalendarEntry) =>
  [
    e.task?.routine ? "Recurring" : "",
    e.locked ? "Fixed" : "Flexible",
    e.projected ? "Estimate" : e.approved ? "Approved" : "",
  ]
    .filter(Boolean)
    .join(" · ");
const stamp = (at: number, day: string) =>
  time(at) + (date(at) !== day ? " +1" : "");
const statusOf = (t: Task | undefined, now: number) =>
  t?.done
    ? "Completed"
    : t?.disposition === "skipped"
      ? "Skipped"
      : t?.disposition === "missed"
        ? "Missed"
        : t?.deadline && t.deadline < now
          ? "Overdue"
          : t?.disposition === "rescheduled"
            ? "Rescheduled"
            : "Pending";

export function moveSeed(t: Task, day: string): Seed {
  const delta = t.scheduled ? distance(t.scheduled, day) * 86400 : 0;
  return {
    scheduled: day,
    fixed: t.fixed ? t.fixed + delta : null,
    slot: t.slot ? t.slot + delta : null,
  };
}
function Activity({
  e,
  day,
  s,
  now,
  edit,
  postpone,
  compact,
}: { e: CalendarEntry; day: string; compact: boolean } & Pick<
  Props,
  "s" | "now" | "edit" | "postpone"
>) {
  const t = e.task;
  const editable =
    t &&
    !e.projected &&
    !t.done &&
    !t.archived &&
    t.disposition !== "skipped" &&
    active(s)?.task !== t.id;
  const change = editable && !t.routine;
  const [size, resize] = useState<number>();
  const origin = useRef(0);
  const status = statusOf(t, now);
  const text = (
    <>
      <span className="calTime">
        {e.start ? stamp(e.start, day) : "Any time"} ·{" "}
        {duration(size ?? e.minutes)}
      </span>
      <strong>{e.title}</strong>
      <span className={status === "Overdue" ? "warn" : "muted"}>
        {flag(e)}
        {status !== "Pending" && " · " + status}
        {e.buffer ? " · " + e.buffer + "m before" : ""}
      </span>
    </>
  );
  return (
    <div
      className={
        "calActivity " +
        (e.locked ? "fixedEntry" : "") +
        (status === "Completed" ? " doneEntry" : "")
      }
    >
      {editable ? (
        <button
          type="button"
          className="entryBody"
          draggable={change}
          onDragStart={(event) => {
            event.dataTransfer.setData("text/plain", t.id);
            event.dataTransfer.effectAllowed = "move";
          }}
          onClick={() => (t.routine ? postpone(t) : edit(t))}
        >
          {text}
        </button>
      ) : (
        <div className="entryBody">{text}</div>
      )}
      {change && !compact && (
        <button
          className="resizeEntry"
          aria-label={"Resize " + t.title}
          title="Drag vertically in 5 minute steps or click to edit"
          onPointerDown={(event) => {
            origin.current = event.clientY;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId))
              resize(
                Math.min(
                  t.max,
                  Math.max(
                    t.min,
                    t.pref +
                      Math.round((event.clientY - origin.current) / 5) * 5,
                  ),
                ),
              );
          }}
          onPointerCancel={() => resize(undefined)}
          onPointerUp={(event) => {
            event.currentTarget.releasePointerCapture(event.pointerId);
            resize(undefined);
            edit(t, { pref: size ?? t.pref });
          }}
          onClick={(event) => {
            if (!event.detail) edit(t);
          }}
        >
          <GripHorizontal />
        </button>
      )}
    </div>
  );
}
function History({
  s,
  f,
  now,
  match,
}: {
  s: State;
  f: Forecast;
  now: number;
  match: (t?: Task) => boolean;
}) {
  const changes = s.tasks.filter(
    (t) => match(t) && t.calendarHistory?.some((x) => x.scheduled === f.day),
  );
  return (
    <>
      {f.d && (
        <section className="panel">
          <div className="heading">
            <h2>Actual execution</h2>
            <p>
              {duration(f.actual)} tracked · {duration(f.unaccounted ?? 0)}{" "}
              unaccounted
            </p>
          </div>
          {f.sessions.map((v) => {
            const t = s.tasks.find((x) => x.id === v.task);
            const minutes = elapsed(v, now) / 60;
            if (!match(t)) return null;
            return (
              <div key={v.id} className="row">
                <strong>{t?.title}</strong>
                <p>
                  {local(v.start).replace("T", " ")} –{" "}
                  {v.end
                    ? local(v.end).replace("T", " ")
                    : v.running
                      ? "Running"
                      : "Paused"}{" "}
                  · {duration(minutes)} worked · {duration(v.allocation)}{" "}
                  allocated
                </p>
                {minutes > v.allocation ? (
                  <p className="warn">
                    Overtime · {duration(minutes - v.allocation)}
                  </p>
                ) : (
                  !!v.recovered && (
                    <p>Finished early · {duration(v.recovered / 60)}</p>
                  )
                )}
              </div>
            );
          })}
          {f.plans.map((p, i) => (
            <details className="row" key={p.id}>
              <summary>
                {i ? "Revised plan " + i : "Original plan"} ·{" "}
                {local(p.approved).replace("T", " ")}
              </summary>
              {p.blocks
                .filter((b) => match(s.tasks.find((t) => t.id === b.task)))
                .map((b, j) => (
                  <p key={j}>
                    {stamp(b.start, f.day)} – {stamp(b.end, f.day)} · {b.title}
                  </p>
                ))}
              {p.excluded.map((x, j) => (
                <p key={j}>{x}</p>
              ))}
            </details>
          ))}
        </section>
      )}
      {!!changes.length && (
        <section className="panel">
          <h2>Previous calendar entries</h2>
          {changes.flatMap((t) =>
            t
              .calendarHistory!.filter((x) => x.scheduled === f.day)
              .map((x, i) => (
                <p key={t.id + i}>
                  {x.title} ·{" "}
                  {x.fixed || x.slot ? time((x.fixed ?? x.slot)!) : "Flexible"}{" "}
                  · {duration(x.pref)} · revised {local(x.at).replace("T", " ")}{" "}
                  · now {t.scheduled ?? "inbox"}
                </p>
              )),
          )}
        </section>
      )}
    </>
  );
}
export function Calendar(props: Props) {
  const { s, now, edit, clear, error, send } = props;
  const today = logicalDay(s, now);
  const [cursor, set] = useState(today),
    [view, switchView] = useState<View>("Week");
  const [category, filter] = useState(""),
    [priority, prioritize] = useState(""),
    [status, select] = useState("");
  const [settings, show] = useState(false);
  const [hover, over] = useState("");
  const range =
    view === "Day"
      ? { start: cursor, deadline: cursor }
      : period(
          view === "Week" ? "Weekly" : "Monthly",
          cursor,
          s.settings.anchor,
        );
  const days = Array.from(
    { length: distance(range.start, range.deadline) + 1 },
    (_, i) => forecast(s, shift(range.start, i), now),
  );
  const known = days.filter((f) => f.available !== undefined);
  const sum = (by: (f: Forecast) => number) =>
    days.reduce((n, f) => n + by(f), 0);
  const selected = days.find((f) => f.day === cursor)!;
  const one = view === "Day",
    month = view === "Month";
  const categories = [
    ...new Set(
      [...s.tasks, ...s.routines]
        .map((t) => t.category)
        .filter((x): x is string => !!x),
    ),
  ].sort();
  const match = (t?: Task) =>
    (!category || t?.category === category) &&
    (!priority || t?.priority === priority) &&
    (!status || statusOf(t, now) === status);
  const go = (day: string) => {
    set(day);
    switchView("Day");
  };
  const add = (day: string) => edit(undefined, { scheduled: day });
  const due = s.tasks
    .filter(
      (t) =>
        match(t) &&
        !t.archived &&
        !t.done &&
        !["missed", "skipped"].includes(t.disposition ?? "") &&
        (!t.scheduled ||
          t.scheduled < today ||
          (t.deadline && t.deadline < now)),
    )
    .sort((a, b) => relevance(s, b, now).bonus - relevance(s, a, now).bonus);
  const goals = s.goals.filter(
    (g) =>
      g.status === "Active" &&
      !frozen(s, g.id) &&
      g.start <= range.deadline &&
      g.deadline >= range.start &&
      progress(s, g, now).remaining > 0,
  );
  const unknown = days.filter((f) => f.source === "Unknown").length;

  return (
    <div className="calendar">
      <div className="heading">
        <div className="dayActions">
          <div className="calSwitch">
            {views.map((v) => (
              <Button
                key={v}
                variant="plain"
                aria-pressed={v === view}
                onClick={() => switchView(v)}
              >
                {v}
              </Button>
            ))}
          </div>
          <div className="dateStep">
            <Button
              variant="icon"
              aria-label="Previous dates"
              onClick={() => set(shift(range.start, -1))}
            >
              <ChevronLeft />
            </Button>
            <Input
              type="date"
              aria-label="Calendar date"
              value={cursor}
              onChange={(e) => e.target.value && set(e.target.value)}
            />
            <Button
              variant="icon"
              aria-label="Next dates"
              onClick={() => set(shift(range.deadline, 1))}
            >
              <ChevronRight />
            </Button>
          </div>
          <Button variant="plain" onClick={() => set(today)}>
            Go to today
          </Button>
        </div>
        <div className="dayActions">
          <Button onClick={() => show(true)}>
            <SlidersHorizontal />
            Templates
          </Button>
          <Button variant="primary" onClick={() => add(cursor)}>
            <Plus />
            Add activity
          </Button>
        </div>
      </div>
      <section className="calBoard">
        <div className="calHeading">
          <h2>
            {one
              ? nice(cursor, { weekday: "long", day: "numeric", month: "long" })
              : month
                ? nice(cursor, { month: "long", year: "numeric" })
                : short(range.start) + " – " + short(range.deadline)}
          </h2>
          <div className="dayActions">
            <Select
              aria-label="Filter category"
              value={category}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
            <Select
              aria-label="Filter priority"
              value={priority}
              onChange={(e) => prioritize(e.target.value)}
            >
              <option value="">All priorities</option>
              {["P0", "P1", "P2", "P3"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
            <Select
              aria-label="Filter status"
              value={status}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">All statuses</option>
              {[
                "Pending",
                "Overdue",
                "Completed",
                "Rescheduled",
                "Skipped",
                "Missed",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
          </div>
        </div>
        <div className="calTotals">
          <div>
            <p>
              Free · {known.length} {known.length === 1 ? "day" : "days"} in
              view
            </p>
            <strong>
              {known.length
                ? duration(sum((f) => f.available ?? 0))
                : "Unknown"}
            </strong>
          </div>
          <div>
            <p>Workload remaining</p>
            <strong>{duration(sum((f) => f.allocated))}</strong>
          </div>
          <div>
            <p>Planned / actual</p>
            <strong>
              {days.some((f) => f.planned !== undefined)
                ? duration(sum((f) => f.planned ?? 0))
                : "—"}{" "}
              / {days.some((f) => f.d) ? duration(sum((f) => f.actual)) : "—"}
            </strong>
          </div>
          <div>
            <p>Flexible reserve</p>
            <strong>
              {known.length ? duration(sum((f) => f.reserve)) : "—"}
            </strong>
          </div>
        </div>
        {!!unknown && (
          <p className="calNote">
            {unknown} {unknown === 1 ? "date needs" : "dates need"} a capacity
            template for slot suggestions.
          </p>
        )}
        <div className={"calGrid " + (one ? "one" : month ? "month" : "week")}>
          {month &&
            Array.from(
              { length: (new Date(range.start).getUTCDay() + 6) % 7 },
              (_, i) => <div className="padDay" key={i} />,
            )}
          {days.map((f) => {
            const visible = f.entries.filter((e) => match(e.task));
            const full = one || !month;
            return (
              <section
                key={f.day}
                className={"calDay" + (hover === f.day ? " dropTarget" : "")}
                data-date={f.day}
                aria-label={f.day}
                onDragOver={(event) => {
                  event.preventDefault();
                  over(f.day);
                }}
                onDragLeave={() => over("")}
                onDrop={(event) => {
                  event.preventDefault();
                  over("");
                  const t = s.tasks.find(
                    (t) => t.id === event.dataTransfer.getData("text/plain"),
                  );
                  if (
                    t &&
                    !t.routine &&
                    !t.done &&
                    !t.archived &&
                    active(s)?.task !== t.id
                  )
                    edit(t, moveSeed(t, f.day));
                }}
              >
                <div className="calDate">
                  <button
                    aria-current={f.day === today ? "date" : undefined}
                    onClick={() => go(f.day)}
                  >
                    {nice(f.day, { weekday: "short", day: "numeric" })}
                  </button>
                  <button
                    aria-label={"Add on " + f.day}
                    onClick={() => add(f.day)}
                  >
                    <Plus />
                  </button>
                </div>
                <div className="calCapacity">
                  <p>
                    {f.source}
                    {full && f.w ? " · " + f.w.mode : ""}
                  </p>
                  {f.available !== undefined && (
                    <>
                      <strong>{duration(f.available)} free</strong>
                      <Progress
                        label={"Capacity used " + f.day}
                        max={f.window}
                        value={f.window - f.available}
                      />
                    </>
                  )}
                  {f.d && (
                    <p>
                      {duration(f.planned ?? 0)} plan · {duration(f.actual)}{" "}
                      actual
                    </p>
                  )}
                  {one && f.w && (
                    <p>
                      {time(f.w.wake)} – {stamp(f.w.bed, f.day)} · Energy{" "}
                      {f.w.energy}/5 · {duration(f.recovery)} protected recovery
                    </p>
                  )}
                  {!!f.shortfall && (
                    <p className="warn">Short by {duration(f.shortfall)}</p>
                  )}
                  {f.conflicts.map((c, i) => (
                    <p key={i} className="warn">
                      {c}
                    </p>
                  ))}
                </div>
                {(full ? visible : visible.slice(0, 2)).map((e, i) => (
                  <Activity
                    key={e.title + i}
                    {...props}
                    e={e}
                    day={f.day}
                    compact={month}
                  />
                ))}
                {!full && visible.length > 2 && (
                  <Button variant="plain" onClick={() => go(f.day)}>
                    + {visible.length - 2} more
                  </Button>
                )}
                {f.deadlines
                  .filter((t) => match(t))
                  .map((t) => (
                    <button
                      className="dueLine"
                      key={t.id}
                      onClick={() => edit(t)}
                    >
                      {t.deadline! < now
                        ? "Overdue"
                        : "Due " + time(t.deadline!)}{" "}
                      · {t.title}
                      {!t.scheduled || t.scheduled > f.day ? " · at risk" : ""}
                    </button>
                  ))}
                {one && !visible.length && (
                  <EmptyState>No matching activities</EmptyState>
                )}
              </section>
            );
          })}
        </div>
      </section>
      <div className="columns mt-5">
        <div className="stack">
          {one && <History s={s} now={now} f={selected} match={match} />}
          <section className="panel">
            <div className="heading">
              <h2>Needs a date · {due.length}</h2>
              <CalendarDays />
            </div>
            {due.length === 0 && (
              <p>No unscheduled, overdue or unfinished past work.</p>
            )}
            {due.map((t) => (
              <div className="row" key={t.id}>
                <button
                  className="title"
                  onClick={() => (t.routine ? props.postpone(t) : edit(t))}
                >
                  {t.title}
                </button>
                <p>
                  {t.priority} · {!t.scheduled ? "Unscheduled" : t.scheduled}
                  {t.deadline && t.deadline < now ? " · Overdue" : ""} ·{" "}
                  {duration(t.pref)} · {relevance(s, t, now).reason}
                </p>
              </div>
            ))}
          </section>
        </div>
        <section className="panel">
          <h2>Goal outlook</h2>
          <p className="mt-2">Sprint · {sprintLabel(s, cursor)}</p>
          {!goals.length && (
            <p className="mt-3">No active targets in this period.</p>
          )}
          {goals.map((g) => (
            <div className="row" key={g.id}>
              <strong>{g.title}</strong>
              <p>
                {+progress(s, g, now).remaining.toFixed(2)} {g.unit} left ·{" "}
                {g.deadline}
              </p>
              <Outlook s={s} g={g} now={now} />
            </div>
          ))}
        </section>
      </div>
      {settings && (
        <Profiles
          s={s}
          day={cursor}
          send={send}
          error={error}
          close={() => {
            show(false);
            clear();
          }}
        />
      )}
    </div>
  );
}
