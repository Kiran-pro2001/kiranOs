import { GoalLinks } from "./goalEditor";
import { Switch, EmptyState } from "./components";
import { useState } from "react";
import { Plus, Repeat2, Archive } from "lucide-react";
import {
  current,
  type Task,
  type State,
  type Template,
  type Routine,
} from "../domain/model";
import { date, clock, duration } from "../domain/time";
import { starter, starters } from "../domain/routines";
import { Submit, type Send } from "./forms";

export function preferences(f: FormData) {
  const value = (name: string) => String(f.get(name) ?? "").trim();
  return {
    category: value("category"),
    alignment: +value("alignment"),
    energy: +value("energy"),
    split: f.has("split"),
    outcome: value("outcome"),
    unit: value("unit"),
    target: +value("target") || undefined,
    reminder: +value("reminder"),
  };
}
export function Preferences({ t }: { t?: Template | Task }) {
  return (
    <div className="fields">
      <label>
        Life category
        <input name="category" list="categories" defaultValue={t?.category} />
      </label>
      <datalist id="categories">
        {[
          "Entrepreneurship",
          "Employment",
          "Learning",
          "Break",
          "Reading",
          "Distribution",
          "Fitness",
          "Relationships",
          "Recovery",
          "Personal",
        ].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </datalist>
      <label>
        Vision alignment · 0–5
        <input
          type="number"
          min="0"
          max="5"
          name="alignment"
          defaultValue={t?.alignment ?? 0}
        />
      </label>
      <label>
        Required energy · 1–5
        <input
          required
          type="number"
          min="1"
          max="5"
          name="energy"
          defaultValue={t?.energy ?? 1}
        />
      </label>
      <label>
        Reminder · min before, 0 off
        <input
          type="number"
          min="0"
          max="1440"
          name="reminder"
          defaultValue={t?.reminder ?? 15}
        />
      </label>
      <label>
        Expected outcome
        <input name="outcome" defaultValue={t?.outcome} />
      </label>
      <label>
        Unit
        <input
          name="unit"
          placeholder="pages, calls, posts…"
          defaultValue={t?.unit}
        />
      </label>
      <label>
        Target
        <input
          name="target"
          type="number"
          step="any"
          min="0"
          defaultValue={t?.target}
        />
      </label>
      <label className="flex gap-2 items-center">
        <input type="checkbox" name="split" defaultChecked={t?.split} />
        Allow splitting
      </label>
    </div>
  );
}
function Durations({
  r,
  prefix = "",
}: {
  r: Pick<Template, "min" | "pref" | "max">;
  prefix?: string;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {(["min", "pref", "max"] as const).map((k, i) => (
        <label key={k}>
          {["Min", "Preferred", "Max"][i]} · min
          <input
            name={prefix + k}
            type="number"
            min="1"
            max="1440"
            defaultValue={r[k]}
            required
          />
        </label>
      ))}
    </div>
  );
}
export function RoutineForm({
  s,
  r,
  send,
}: {
  s: State;
  r: Template | Routine;
  send: Send;
}) {
  const [frequency, setFrequency] = useState(r.frequency);
  const [rows, setRows] = useState(
    r.overrides.map((o, i) => ({ ...o, key: i })),
  );
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const val = (name: string) => String(f.get(name) ?? "").trim();
        const list = (name: string, sep: string) =>
          val(name)
            .split(sep)
            .map((x) => x.trim())
            .filter(Boolean);
        const bounds = (prefix = "") => ({
          min: +val(prefix + "min"),
          pref: +val(prefix + "pref"),
          max: +val(prefix + "max"),
        });
        send({
          type: "routine",
          id: "id" in r ? r.id : undefined,
          value: {
            ...preferences(f),
            ...bounds(),
            title: val("title"),
            description: val("description"),
            goal: "",
            goalIds: f.getAll("goalIds").map(String),
            priority: val("priority") as Template["priority"],
            essential: f.has("essential"),
            enabled: f.has("enabled"),
            frequency,
            anchor: val("anchor"),
            time: val("time") || null,
            interval: +val("interval") || r.interval,
            weekdays: f.getAll("weekday").map(Number),
            steps: list("steps", "\n"),
            modes: list("modes", ","),
            overrides: rows.map((o) => ({
              mode: val("mode" + o.key),
              ...bounds(String(o.key)),
            })),
          },
        });
      }}
    >
      <label>
        Routine name
        <input autoFocus name="title" required defaultValue={r.title} />
      </label>
      <label>
        Description
        <input name="description" defaultValue={r.description} />
      </label>
      <div className="fields">
        <label>
          Repeat
          <select
            value={frequency}
            onChange={(e) =>
              setFrequency(e.target.value as Template["frequency"])
            }
          >
            {["Daily", "Weekdays", "Weekly", "Monthly", "Annual", "Custom"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
        </label>
        <label>
          Start date · recurrence anchor
          <input type="date" required name="anchor" defaultValue={r.anchor} />
        </label>
        {frequency === "Custom" && (
          <label>
            Every N days
            <input
              name="interval"
              type="number"
              min="1"
              max="3650"
              defaultValue={r.interval}
            />
          </label>
        )}
        <label>
          Fixed time · blank for flexible
          <input type="time" name="time" defaultValue={r.time ?? ""} />
        </label>
        <label>
          Priority
          <select name="priority" defaultValue={r.priority}>
            {["P0", "P1", "P2", "P3"].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      {frequency === "Weekdays" && (
        <div className="flex flex-wrap gap-3">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name, i) => (
            <label key={name} className="flex gap-1">
              <input
                type="checkbox"
                name="weekday"
                value={(i + 1) % 7}
                defaultChecked={r.weekdays.includes((i + 1) % 7)}
              />
              {name}
            </label>
          ))}
        </div>
      )}
      <Durations r={r} />
      <label className="flex items-center gap-2">
        <input type="checkbox" name="essential" defaultChecked={r.essential} />
        Essential · protect minimum
      </label>
      <Preferences t={r} />
      <GoalLinks s={s} ids={r?.goalIds} />
      <label>
        Subtasks · one per line
        <textarea name="steps" defaultValue={r.steps.join("\n")} />
      </label>
      <label>
        Only in modes · blank for all
        <input
          placeholder="Founder, Job, Event, Recovery or custom names"
          name="modes"
          defaultValue={r.modes.join(", ")}
        />
      </label>
      {rows.map((o) => (
        <div className="inset" key={o.key}>
          <label>
            Mode name
            <input name={"mode" + o.key} required defaultValue={o.mode} />
          </label>
          <Durations r={o} prefix={String(o.key)} />
          <button
            type="button"
            onClick={() => setRows(rows.filter((x) => x !== o))}
          >
            Remove override
          </button>
        </div>
      ))}
      <button
        type="button"
        className="accent"
        onClick={() =>
          setRows([
            ...rows,
            {
              mode: "",
              min: r.min,
              pref: r.pref,
              max: r.max,
              key: (rows.at(-1)?.key ?? 0) + 1,
            },
          ])
        }
      >
        <Plus />
        Mode duration override
      </button>
      <Switch name="enabled" defaultChecked={r.enabled}>
        Enable automatic generation
      </Switch>
      <p>
        Existing occurrences keep their original settings. Enabling generates
        any new occurrence due in the open day.
      </p>
      <Submit>Save routine</Submit>
    </form>
  );
}
export function Routines({
  s,
  send,
  edit,
  postpone,
}: {
  s: State;
  send: Send;
  edit: (r: Template | Routine) => void;
  postpone: (t: Task) => void;
}) {
  const day = date(current(s)?.wake ?? clock());
  const routines = s.routines.filter((r) => !r.archived);
  return (
    <div className="columns">
      <div>
        <section className="panel">
          <div className="heading">
            <h2>Your routines</h2>
            <button className="primary" onClick={() => edit(starter(day, ""))}>
              <Plus />
              New routine
            </button>
          </div>
          {!routines.length && (
            <EmptyState>Create a routine or customize a starter.</EmptyState>
          )}
          {routines.map((r) => {
            const tasks = s.tasks.filter((t) => t.routine === r.id);
            return (
              <div className="row" key={r.id}>
                <div className="heading">
                  <button className="title" onClick={() => edit(r)}>
                    {r.title}
                  </button>
                  <button
                    className={r.enabled ? "tint" : "bordered"}
                    onClick={() =>
                      send({
                        type: "toggle",
                        id: r.id,
                        action: r.enabled ? "disable" : "enable",
                      })
                    }
                  >
                    {r.enabled ? "Disable" : "Enable"}
                  </button>
                </div>
                <p>
                  {[
                    r.frequency,
                    r.time ?? "Flexible",
                    duration(r.pref),
                    r.priority,
                    r.category,
                    r.modes.join(", "),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p>{r.description}</p>
                <details>
                  <summary>Occurrences · {tasks.length}</summary>
                  {r.gaps?.map((g) => (
                    <p key={g.from}>
                      {g.count} missed · {g.from} – {g.to}
                    </p>
                  ))}
                  {tasks
                    .slice()
                    .reverse()
                    .map((t) => (
                      <div key={t.id} className="my-3">
                        <p>
                          {t.original} ·{" "}
                          {t.done ? "completed" : (t.disposition ?? "pending")}{" "}
                          · v{t.version}
                        </p>
                        {!t.done && t.disposition !== "skipped" && (
                          <button
                            className="accent"
                            onClick={() => postpone(t)}
                          >
                            Review occurrence
                          </button>
                        )}
                      </div>
                    ))}
                </details>
                <div className="flex gap-4">
                  <button className="accent" onClick={() => edit(r)}>
                    Edit routine
                  </button>
                  <button
                    className="muted"
                    onClick={() =>
                      confirm(
                        "Archive template? Existing occurrences stay in history.",
                      ) && send({ type: "toggle", action: "archive", id: r.id })
                    }
                  >
                    <Archive />
                    Archive
                  </button>
                </div>
              </div>
            );
          })}
        </section>
        {s.tasks.some((t) => t.disposition === "missed") && (
          <section className="panel mt-5">
            <h2>Missed routines</h2>
            <p>Review or skip instead of accumulating daily workload.</p>
            {s.routines.map((r) => {
              const missed = s.tasks.filter(
                (t) => t.routine === r.id && t.disposition === "missed",
              );
              return missed.length ? (
                <details key={r.id}>
                  <summary>
                    {r.title} · {missed.length}
                  </summary>
                  {missed.map((t) => (
                    <button
                      className="bordered"
                      key={t.id}
                      onClick={() => postpone(t)}
                    >
                      {t.original} · Review
                    </button>
                  ))}
                </details>
              ) : null;
            })}
          </section>
        )}
      </div>
      <section className="panel self-start">
        <div className="eyebrow mb-3">
          <Repeat2 />
          Starter library
        </div>
        <p className="mb-4">Customize a template before enabling it.</p>
        {starters(day).map((r) => (
          <div className="row" key={r.title}>
            <button className="title" onClick={() => edit(r)}>
              {r.title}
            </button>
            <p>
              {duration(r.pref)} · {r.category}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
