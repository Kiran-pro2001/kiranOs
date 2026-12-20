import { useState } from "react";
import { Button, Input, Select, Checkbox } from "./components";
import {
  horizons,
  methods,
  statuses,
  type Goal,
  type GoalFields,
  type Horizon,
} from "../domain/goalModel";
import { period, descendants, lifecycle } from "../domain/goals";
import type { State } from "../domain/model";
import type { Send } from "./forms";
export function GoalLinks({ s, ids = [] }: { s: State; ids?: string[] }) {
  const [count, setCount] = useState(ids.length);
  return (
    <details className="mt-3">
      <summary>Linked goals · {count}</summary>
      <div className="goalLinks">
        {s.goals.length === 0 && (
          <p>Create a goal in Goals and Sprints first.</p>
        )}
        {s.goals.map((g) => (
          <label key={g.id} className="flex items-center gap-2">
            <Checkbox
              name="goalIds"
              value={g.id}
              defaultChecked={ids.includes(g.id)}
              onChange={(e) =>
                setCount(count + (e.currentTarget.checked ? 1 : -1))
              }
            />
            <span>
              {g.title} · {g.horizon} · {g.start} · {lifecycle(s, g)}
            </span>
          </label>
        ))}
      </div>
    </details>
  );
}
const units = [
  "books completed",
  "pages",
  "podcasts",
  "technical lectures",
  "non-technical lectures",
  "projects",
  "posts",
  "videos",
  "outreach messages",
  "interviews",
  "gym sessions",
  "sports sessions",
  "trips",
  "movies",
  "documentaries",
  "temple visits",
  "running events",
  "bike trips",
];
const options = (values: readonly string[]) =>
  values.map((x) => <option key={x}>{x}</option>);
function NumberField({
  label,
  name,
  value,
  min = 0,
  max,
}: {
  label: string;
  name: string;
  value: number;
  min?: number;
  max?: number;
}) {
  return (
    <label>
      {label}
      <Input
        type="number"
        min={min}
        max={max}
        step={name === "alignment" ? 1 : "any"}
        required
        name={name}
        defaultValue={value}
      />
    </label>
  );
}
export function GoalEditor({
  s,
  initial,
  send,
  id,
  day,
}: {
  s: State;
  initial: GoalFields;
  send: Send;
  id?: string;
  day: string;
}) {
  const [method, setMethod] = useState(initial.method),
    [h, setH] = useState(initial.horizon);
  const [range, setRange] = useState({
    start: initial.start,
    deadline: initial.deadline,
  });
  const [steps, setSteps] = useState(initial.milestones);
  const excluded = id
    ? descendants(s, s.goals.find((x) => x.id === id) as Goal)
    : new Set<string>();
  const fixed =
    method === "Binary" || method === "Weighted" || method === "Milestones";
  const usePeriod = (h: Horizon, day: string) =>
    setRange(period(h, day, s.settings.anchor));
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const v = (k: string) => String(form.get(k) ?? "").trim();
        const value: GoalFields = {
          ...initial,
          title: v("title"),
          description: v("description"),
          parent: v("parent") || null,
          category: v("category"),
          horizon: h,
          ...range,
          priority: v("priority") as GoalFields["priority"],
          alignment: +v("alignment"),
          status: v("status") as GoalFields["status"],
          weight: +v("weight"),
          method,
          indicator: v("indicator") as GoalFields["indicator"],
          milestones: steps,
          target:
            method === "Weighted"
              ? 100
              : method === "Binary"
                ? 1
                : method === "Milestones"
                  ? steps.length
                  : +v("target"),
          unit:
            method === "Time"
              ? "minutes"
              : method === "Weighted"
                ? "%"
                : method === "Binary"
                  ? "completion"
                  : method === "Milestones"
                    ? "milestones"
                    : v("unit"),
          definition: v("definition"),
          minutesPerUnit: v("minutesPerUnit") ? +v("minutesPerUnit") : null,
          baseline: +v("baseline"),
          value: method === "Binary" ? Number(form.has("done")) : +v("value"),
          notes: v("notes"),
          evidence: v("evidence"),
        };
        send({ type: "goal", id, value });
      }}
    >
      <label>
        Goal title
        <Input
          name="title"
          defaultValue={initial.title}
          maxLength={300}
          required
        />
      </label>
      <div className="fields">
        <label>
          Horizon
          <Select
            value={h}
            onChange={(e) => {
              const x = e.target.value as Horizon;
              setH(x);
              usePeriod(x, day);
            }}
          >
            {options(horizons)}
          </Select>
        </label>
        <label>
          Status
          <Select name="status" defaultValue={initial.status}>
            {options(statuses)}
          </Select>
        </label>
        <label>
          Start date
          <Input
            required
            type="date"
            value={range.start}
            onChange={(e) => {
              const start = e.target.value;
              if (h === "Sprint" && start) usePeriod(h, start);
              else setRange({ ...range, start });
            }}
          />
        </label>
        <label>
          Deadline
          <Input
            required
            type="date"
            readOnly={h === "Sprint"}
            min={range.start}
            value={range.deadline}
            onChange={(e) => setRange({ ...range, deadline: e.target.value })}
          />
        </label>
      </div>
      <label>
        Parent goal
        <Select name="parent" defaultValue={initial.parent ?? ""}>
          <option value="">No parent</option>
          {s.goals
            .filter((g) => !excluded.has(g.id))
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.title} · {g.horizon} · {g.start}
              </option>
            ))}
        </Select>
      </label>
      <div className="fields">
        <label>
          Measurement
          <Select
            value={method}
            onChange={(e) => setMethod(e.target.value as GoalFields["method"])}
          >
            {options(methods)}
          </Select>
        </label>
        <label>
          Indicator
          <Select name="indicator" defaultValue={initial.indicator}>
            {options(["Outcome", "Leading"])}
          </Select>
        </label>
        {!fixed && (
          <>
            <NumberField
              label={method === "Time" ? "Target minutes" : "Target"}
              name="target"
              value={initial.target}
            />
            {method !== "Time" && (
              <label>
                Unit
                <Input
                  name="unit"
                  list="quota-units"
                  required
                  defaultValue={initial.unit}
                />
                <datalist id="quota-units">{options(units)}</datalist>
              </label>
            )}
            <NumberField
              label="Baseline"
              name="baseline"
              value={initial.baseline}
            />
          </>
        )}
        {method === "Manual" && (
          <NumberField
            label="Current value"
            name="value"
            value={initial.value}
          />
        )}
      </div>
      {method === "Binary" && (
        <label className="flex gap-2 items-center">
          <Checkbox name="done" defaultChecked={!!initial.value} />
          Completed
        </label>
      )}
      {method === "Weighted" && (
        <p>
          Progress uses the weights of direct children. Draft, skipped and
          discontinued children are excluded.
        </p>
      )}
      {method === "Quantity" && (
        <p>
          Log a matching unit and definition on a linked task. Use Manual for
          rates and snapshots.
        </p>
      )}
      <label>
        Completion definition · optional
        <Input name="definition" defaultValue={initial.definition} />
      </label>
      {method !== "Time" && (
        <label>
          Estimated minutes per unit · optional
          <Input
            type="number"
            step="any"
            min="0.001"
            name="minutesPerUnit"
            defaultValue={initial.minutesPerUnit ?? ""}
          />
        </label>
      )}
      <fieldset className="stack">
        <legend>Milestones</legend>
        {steps.map((step, i) => (
          <div key={i} className="flex gap-2 items-center">
            <Checkbox
              aria-label={"Complete milestone " + (i + 1)}
              checked={step.done}
              onChange={(e) =>
                setSteps(
                  steps.map((x, k) =>
                    i === k ? { ...x, done: e.target.checked } : x,
                  ),
                )
              }
            />
            <Input
              aria-label={"Milestone " + (i + 1)}
              required
              value={step.title}
              onChange={(e) =>
                setSteps(
                  steps.map((x, k) =>
                    i === k ? { ...x, title: e.target.value } : x,
                  ),
                )
              }
            />
            <Button
              variant="plain"
              onClick={() => setSteps(steps.filter((_, k) => k !== i))}
            >
              Remove
            </Button>
          </div>
        ))}
        <Button
          onClick={() => setSteps([...steps, { title: "", done: false }])}
        >
          Add milestone
        </Button>
      </fieldset>
      <div className="fields">
        <label>
          Life category
          <Input name="category" defaultValue={initial.category} />
        </label>
        <label>
          Priority
          <Select name="priority" defaultValue={initial.priority}>
            {options(["P0", "P1", "P2", "P3"])}
          </Select>
        </label>
        <NumberField
          label="Vision alignment · 0–5"
          name="alignment"
          value={initial.alignment}
          max={5}
        />
        <NumberField
          label="Weight in parent"
          name="weight"
          value={initial.weight}
        />
      </div>
      <label>
        Description
        <textarea name="description" defaultValue={initial.description} />
      </label>
      <label>
        Notes
        <textarea name="notes" defaultValue={initial.notes} />
      </label>
      <label>
        Evidence
        <Input name="evidence" defaultValue={initial.evidence} />
      </label>
      <Button variant="primary" type="submit">
        Save goal
      </Button>
    </form>
  );
}
