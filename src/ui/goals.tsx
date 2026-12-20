import { Outlook } from "./planning";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Target } from "lucide-react";
import {
  current,
  latest,
  active,
  elapsed,
  type State,
  type Task,
} from "../domain/model";
import { horizons, type Goal, type Horizon } from "../domain/goalModel";
import {
  ancestry,
  blankGoal,
  distance,
  frozen,
  goalNames,
  inPeriod,
  logicalDay,
  matches,
  period,
  progress,
  records,
  shift,
} from "../domain/goals";
import { duration, local, date } from "../domain/time";
import { freeBudget } from "../scheduling/recovery";
import { capacity } from "../scheduling/plan";
import { Suggestions } from "./adaptive";
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  ErrorState,
  Input,
  Priority,
  Progress,
  Select,
} from "./components";
import { GoalEditor } from "./goalEditor";
import { ReviewForm, ReviewLog, fmt } from "./reviews";
import type { Send } from "./forms";

export function DailyOutcome({
  s,
  now,
  task,
  open,
}: {
  s: State;
  now: number;
  task?: Task;
  open: () => void;
}) {
  const day = logicalDay(s, now),
    cycle = period("Sprint", day, s.settings.anchor);
  const primary = s.goals
    .filter(
      (g) =>
        g.horizon === "Sprint" &&
        g.start === cycle.start &&
        g.status === "Active" &&
        !frozen(s, g.id) &&
        progress(s, g, now).remaining > 0,
    )
    .sort(
      (a, b) =>
        a.priority.localeCompare(b.priority) || b.alignment - a.alignment,
    )[0];
  const intent =
    task?.outcome ||
    (task?.target && task.unit ? task.target + " " + task.unit : "");
  const related = task && intent ? goalNames(s, task) : "";
  const outcome = intent || primary?.title;
  return (
    <Button className="dailyGoal" variant="plain" onClick={open}>
      <Target />
      Sprint {distance(cycle.start, day) + 1}/3 · {cycle.start}
      {outcome && (
        <span>
          Outcome · {outcome}
          {related && " · " + related}
        </span>
      )}
    </Button>
  );
}
type Context = { s: State; now: number };
function Result({ g, s, now }: { g: Goal } & Context) {
  const { status, current, remaining, fraction } = progress(s, g, now);
  return (
    <div className="goalResult">
      <div className="heading">
        <strong>
          {fmt(current)} / {g.target} {g.unit}
        </strong>
        <Badge
          tone={
            status === "Achieved"
              ? "success"
              : status === "Overdue" || status === "At risk"
                ? "warn"
                : "neutral"
          }
        >
          {status}
        </Badge>
      </div>
      <Progress value={fraction} max={1} label={g.title + " progress"} />
      <div className="meta">
        {fmt(remaining)} remaining · {g.method} · {g.indicator}
      </div>
    </div>
  );
}
function Detail({
  s,
  g,
  now,
  open,
  edit,
  repeat,
  review,
}: {
  g: Goal;
  open: (g: Goal) => void;
  edit: () => void;
  repeat: () => void;
  review: () => void;
} & Context) {
  const data = records(s, g);
  const history = s.reviews.filter((r) => r.goals.some((v) => v.goal === g.id));
  const parents = ancestry(s, g.parent ? [g.parent] : []).reverse();
  const children = s.goals.filter((x) => x.parent === g.id);
  return (
    <div className="stack">
      <div>
        <div className="meta">
          {g.horizon} · {g.category} · {g.start} – {g.deadline}
        </div>
        <h2>{g.title}</h2>
        <p>{g.description}</p>
      </div>
      <Result g={g} s={s} now={now} />
      {!frozen(s, g.id) && <Outlook g={g} s={s} now={now} />}
      <div>
        <p>
          Baseline {g.baseline} · Weight {g.weight} · Alignment {g.alignment}/5
          · {g.priority}
        </p>
        <p>
          Original target · {g.revisions[0].fields.target}{" "}
          {g.revisions[0].fields.unit}
        </p>
        <p>{g.definition}</p>
        <p>{g.notes}</p>
        <p>{g.evidence}</p>
        {g.milestones.map((m, i) => (
          <p key={i}>
            {m.done ? "Complete" : "Pending"} · {m.title}
          </p>
        ))}
      </div>
      <div className="dayActions">
        {!frozen(s, g.id) && (
          <>
            <Button variant="primary" onClick={edit}>
              Edit goal
            </Button>
            <Button onClick={review}>Review goal</Button>
          </>
        )}
        <Button onClick={repeat}>Repeat as draft</Button>
      </div>
      {parents.length > 0 && (
        <div>
          <h3>Goal path</h3>
          {parents.map((x) => (
            <Button key={x.id} variant="plain" onClick={() => open(x)}>
              {x.title}
            </Button>
          ))}
        </div>
      )}
      {children.length > 0 && (
        <div>
          <h3>Child goals</h3>
          {children.map((x) => (
            <button key={x.id} className="title row" onClick={() => open(x)}>
              {x.title} · {progress(s, x, now).status}
            </button>
          ))}
        </div>
      )}
      <div>
        <h3>Linked work</h3>
        {data.routines.map((r) => (
          <p key={r.id}>
            Routine · {r.title} · {r.enabled ? "Enabled" : "Disabled"}
          </p>
        ))}
        {data.tasks.map((t) => (
          <p key={t.id}>
            {t.scheduled ?? "Inbox"} · {t.title} ·{" "}
            {t.done
              ? "Done"
              : t.archived
                ? "Archived"
                : (t.disposition ?? "Open")}
          </p>
        ))}
        {!data.tasks.length && !data.routines.length && (
          <p>Select Linked goals in a task or routine editor.</p>
        )}
        {data.sessions.map((v) => (
          <p key={v.id}>
            {local(v.start).replace("T", " ")} ·{" "}
            {s.tasks.find((t) => t.id === v.task)?.title} ·{" "}
            {duration(elapsed(v, now) / 60)}
          </p>
        ))}
      </div>
      <div>
        <h3>Outputs · {data.outputs.length}</h3>
        {data.outputs.map((o) => (
          <div key={o.id} className="row">
            <strong>
              {o.logicalDate} · {o.quantity} {o.unit}
            </strong>
            <p>
              {local(o.at).replace("T", " ")} · {o.definition}{" "}
              {g.method === "Quantity" &&
                (matches(o, g) ? "Credited" : "Unit or definition differs")}
            </p>
            <p>
              {o.notes} {o.learning} {o.evidence}
            </p>
          </div>
        ))}
      </div>
      <details>
        <summary>Progress history · {g.progress.length}</summary>
        {g.progress
          .slice()
          .reverse()
          .map((p, i) => (
            <p key={i}>
              {local(p.at).replace("T", " ")} · {p.reason} · {fmt(p.current)} /{" "}
              {p.target} {p.unit}
            </p>
          ))}
      </details>
      <details>
        <summary>Revision history · {g.revisions.length}</summary>
        {g.revisions
          .slice()
          .reverse()
          .map(({ fields: x, at }, i) => (
            <div key={i} className="row">
              <strong>
                {local(at).replace("T", " ")} · {x.title}
              </strong>
              <p>
                {x.status} · {x.start} – {x.deadline} · {x.method} · {x.target}{" "}
                {x.unit}
              </p>
              <p>
                {x.definition} {x.notes} {x.evidence}
              </p>
            </div>
          ))}
      </details>
      <div>
        <h3>Reviews · {history.length}</h3>
        <ReviewLog s={s} reviews={history} />
      </div>
    </div>
  );
}
function SprintDays({ s, now, start }: { start: string } & Context) {
  return (
    <div className="sprintDays" aria-label="Sprint execution days">
      {[0, 1, 2].map((i) => {
        const when = shift(start, i);
        const d = s.days.find((x) => date(x.wake) === when);
        const plan = d && latest(s, d);
        const seconds =
          d &&
          s.sessions
            .filter((v) => v.day === d.id)
            .reduce((sum, v) => sum + elapsed(v, now), 0);
        return (
          <div
            key={when}
            aria-current={logicalDay(s, now) === when ? "date" : undefined}
          >
            <strong>
              {when.slice(5)} ·{" "}
              {d
                ? d.closed
                  ? "Closed"
                  : "Open"
                : when < logicalDay(s, now)
                  ? "No record"
                  : "Unplanned"}
            </strong>
            {d && (
              <p>
                {plan
                  ? duration(
                      plan.blocks.reduce((n, b) => n + b.end - b.start, 0) / 60,
                    ) + " planned"
                  : "No plan"}{" "}
                · {duration(seconds! / 60)} worked
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
function SprintSummary({
  s,
  now,
  send,
  day,
}: { send: Send; day: string } & Context) {
  const d = current(s);
  if (!d) return <p>Open an execution day to measure remaining capacity.</p>;
  const c = capacity(s, d, now),
    session = active(s);
  const free = Math.floor(freeBudget(s, d, now));
  const short = Math.max(c.short, -free);
  return (
    <>
      <section className="panel">
        <div className="eyebrow">
          Day{" "}
          {distance(period("Sprint", day, s.settings.anchor).start, day) + 1} of
          3
        </div>
        <h2 className="mt-2">
          {session
            ? duration(c.available) + " flexible budget"
            : duration(Math.max(0, free)) + " unallocated"}
        </h2>
        <p>
          {session && "Includes allocated work and active focus. "}Open day only
          · {duration(c.reserve)} reserved. Future capacity is unknown.
        </p>
        {short > 0 && (
          <p className="warn">
            Short by {duration(short)} at minimum durations.
          </p>
        )}
        {c.flex
          .filter(
            (t) => t.goalIds?.length && !t.essential && t.min > c.available,
          )
          .map((t) => (
            <p key={t.id}>
              {goalNames(s, t)} · {t.title} needs{" "}
              {duration(t.min - c.available)} more.
            </p>
          ))}
      </section>
      {!session && <Suggestions s={s} d={d} now={now} send={send} />}
    </>
  );
}
export function Goals({
  s,
  now,
  send,
  error,
  clear,
}: Context & { send: Send; error: string; clear: () => void }) {
  const day = logicalDay(s, now);
  const [h, setH] = useState<Horizon>("Sprint"),
    [cursor, set] = useState(day);
  const [id, select] = useState(""),
    [modal, show] = useState("");
  const g = s.goals.find((x) => x.id === id);
  const range = period(h, cursor, s.settings.anchor);
  const cycle = h === "Sprint",
    quarter = h === "Quarterly",
    vision = h === "Vision";
  const closed =
    cycle &&
    s.reviews.find((r) => r.kind === "Sprint" && r.start === range.start);
  const goals = s.goals.filter(
    (x) =>
      x.horizon === h &&
      (cycle
        ? x.start === range.start
        : x.start <= range.deadline && x.deadline >= range.start),
  );
  const other = s.goals.filter((x) => x.horizon === h && !goals.includes(x));
  const close = () => {
    show("");
    clear();
  };
  const open = (goal: Goal) => {
    select(goal.id);
    show("Goal details");
  };
  const switchTo = (value: Horizon, when = day) => {
    setH(value);
    set(when);
  };
  const save: Send = async (cmd) => {
    if (!(await send(cmd))) return false;
    if (cmd.type === "goal") switchTo(cmd.value.horizon, cmd.value.start);
    close();
    return true;
  };
  const rows = (list: Goal[]) =>
    list.map((x) => {
      const parent = s.goals.find((a) => a.id === x.parent);
      return (
        <div className="row goalRow" key={x.id}>
          <div>
            <div className="meta">
              <Priority value={x.priority} />
              {x.kind !== "Goal" && x.kind + " · "}
              {parent?.title ?? x.category}
            </div>
            <button className="title" onClick={() => open(x)}>
              {x.title}
            </button>
            <div className="meta">
              {x.horizon !== "Unassigned" && x.start + " – " + x.deadline}
            </div>
          </div>
          <Result s={s} now={now} g={x} />
        </div>
      );
    });
  const initial =
    modal === "New goal"
      ? blankGoal(h, cursor, s.settings.anchor)
      : modal === "Repeat goal" && g
        ? {
            ...g,
            status: "Draft" as const,
            value: 0,
            milestones: g.milestones.map((m) => ({ ...m, done: false })),
            notes: "",
            evidence: "",
          }
        : g;
  return (
    <>
      <div className="heading goalTools">
        <Select
          aria-label="Time horizon"
          value={h}
          onChange={(e) => switchTo(e.target.value as Horizon)}
        >
          {horizons.map((x) => (
            <option key={x} value={x}>
              {x === "Vision" ? "Five-year vision" : x}
            </option>
          ))}
        </Select>
        {h !== "Unassigned" && !vision && (
          <div className="dayActions">
            <Button
              variant="icon"
              aria-label="Previous period"
              onClick={() => set(shift(range.start, -1))}
            >
              <ChevronLeft />
            </Button>
            <Input
              aria-label="View date"
              type="date"
              value={cursor}
              onChange={(e) => e.target.value && set(e.target.value)}
            />
            <Button
              variant="icon"
              aria-label="Next period"
              onClick={() => set(shift(range.deadline, 1))}
            >
              <ChevronRight />
            </Button>
            <Button variant="plain" onClick={() => set(day)}>
              Current
            </Button>
          </div>
        )}
        <div className="dayActions">
          {quarter && (
            <Button onClick={() => show("Product cycle")}>
              Product template
            </Button>
          )}
          {!closed && (
            <Button
              variant="primary"
              onClick={() => {
                select("");
                show("New goal");
              }}
            >
              <Plus />
              New goal
            </Button>
          )}
        </div>
      </div>
      <div className="columns">
        <section className="panel">
          <div className="heading">
            <div>
              <div className="eyebrow">
                {vision ? "Roadmap" : cycle ? "Three-day sprint" : h + " goals"}
              </div>
              <h2>
                {h === "Unassigned"
                  ? "Choose a horizon"
                  : range.start + " – " + range.deadline}
              </h2>
            </div>
            {cycle && !closed && range.start <= day && (
              <Button onClick={() => show("Sprint review")}>
                Review sprint
              </Button>
            )}
            {closed && <Badge>Closed</Badge>}
          </div>
          {cycle && !closed && (
            <SprintDays s={s} now={now} start={range.start} />
          )}
          {vision && (
            <div className="dayActions mb-4">
              {[2027, 2028, 2029, 2030, 2031].map((y) => (
                <Button
                  key={y}
                  onClick={() => switchTo("Annual", y + "-01-01")}
                >
                  {y} ·{" "}
                  {
                    s.goals.filter(
                      (g) =>
                        g.horizon === "Annual" && g.start.startsWith(String(y)),
                    ).length
                  }
                </Button>
              ))}
            </div>
          )}
          {goals.length ? (
            rows(goals)
          ) : (
            <EmptyState>No objectives for this period.</EmptyState>
          )}
          {closed && <ReviewLog s={s} reviews={[closed]} />}
          {other.length > 0 && (
            <details className="row">
              <summary>Other periods · {other.length}</summary>
              {rows(other)}
            </details>
          )}
        </section>
        <div className="min-w-0">
          {cycle && inPeriod(range, day) && !closed && (
            <SprintSummary s={s} now={now} day={day} send={send} />
          )}
          <section className="panel mt-4">
            <h3>Review history</h3>
            {s.reviews.length ? (
              <ReviewLog reviews={s.reviews} s={s} />
            ) : (
              <p>No saved reviews yet.</p>
            )}
            <details className="row">
              <summary>How progress works</summary>
              <p>
                Active goals are at risk below the share of days elapsed,
                overdue after the deadline and achieved at target. Quantity
                requires the exact unit and definition. Time uses recorded
                minutes. Child weights combine completion percentages.
              </p>
            </details>
            {h !== "Unassigned" &&
              s.goals.some((x) => x.horizon === "Unassigned") && (
                <Button variant="plain" onClick={() => switchTo("Unassigned")}>
                  View unassigned goals
                </Button>
              )}
          </section>
        </div>
      </div>
      {modal && (
        <Drawer key={modal + id} title={modal} close={close}>
          {error && <ErrorState>{error}</ErrorState>}
          {modal === "Goal details" && g && (
            <Detail
              s={s}
              now={now}
              g={g}
              open={open}
              edit={() => show("Edit goal")}
              repeat={() => show("Repeat goal")}
              review={() => show("Goal review")}
            />
          )}
          {["New goal", "Edit goal", "Repeat goal"].includes(modal) &&
            initial && (
              <GoalEditor
                s={s}
                initial={initial}
                day={cursor}
                id={modal === "Edit goal" ? id : undefined}
                send={save}
              />
            )}
          {(modal === "Sprint review" || modal === "Goal review") && (
            <ReviewForm
              s={s}
              now={now}
              goal={modal === "Goal review" ? g : undefined}
              goals={goals}
              start={range.start}
              send={save}
            />
          )}
          {modal === "Product cycle" && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                save({
                  type: "product",
                  day: cursor,
                  title: String(new FormData(e.currentTarget).get("product")),
                });
              }}
            >
              <label>
                Product or hypothesis
                <Input required name="product" />
              </label>
              <p>
                {range.start} – {range.deadline}
              </p>
              <p>
                Creates a draft cycle, 12 stages and 12 KPI drafts. Edit each
                target, definition, weight and date before activation. Stages
                can overlap, repeat or be skipped.
              </p>
              <Button type="submit" variant="primary">
                Create drafts
              </Button>
            </form>
          )}
        </Drawer>
      )}
    </>
  );
}
