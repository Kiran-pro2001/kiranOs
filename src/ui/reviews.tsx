import { useState } from "react";
import { Button, Input, Select } from "./components";
import {
  choices,
  productChoices,
  type Goal,
  type Review,
} from "../domain/goalModel";
import { progress } from "../domain/goals";
import { duration, local } from "../domain/time";
import type { State } from "../domain/model";
import type { Send } from "./forms";

export const fmt = (n: number) => Number(n.toFixed(2));
function Decision({ g, current }: { g: Goal; current: number }) {
  const [action, set] = useState("");
  return (
    <div className="stack inset">
      <label>
        {g.title} · {fmt(current)} / {g.target} {g.unit}
        <Select
          required
          name={g.id}
          value={action}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">Choose decision</option>
          {choices.map((x) => (
            <option
              disabled={
                x === "Complete"
                  ? current < g.target
                  : x === "Carry forward" && current >= g.target
              }
              key={x}
            >
              {x}
            </option>
          ))}
        </Select>
      </label>
      {action === "Revise" && (
        <label>
          Next target
          <Input
            required
            name={g.id + "Target"}
            type="number"
            min="0"
            step="any"
          />
        </label>
      )}
      {(action === "Carry forward" || action === "Revise") && (
        <p>
          Creates an active next-sprint objective. Link tasks separately.
          Weighted or resized checklist targets use manual assessment.
        </p>
      )}
    </div>
  );
}
export function ReviewForm({
  s,
  now,
  goals,
  start,
  goal,
  send,
}: {
  s: State;
  now: number;
  goals: Goal[];
  start: string;
  goal?: Goal;
  send: Send;
}) {
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const v = (k: string) => String(form.get(k) ?? "").trim();
        const notes = v("notes"),
          evidence = v("evidence");
        if (goal)
          send({
            type: "reviewGoal",
            id: goal.id,
            decision: (v("decision") || "Review") as
              (typeof productChoices)[number] | "Review",
            notes,
            evidence,
          });
        else
          send({
            type: "closeSprint",
            start,
            decisions: goals.map((g) => ({
              goal: g.id,
              action: v(g.id) as (typeof choices)[number],
              target: v(g.id + "Target") ? +v(g.id + "Target") : undefined,
            })),
            notes,
            evidence,
          });
      }}
    >
      {goal ? (
        <>
          <h3>{goal.title}</h3>
          {goal.horizon === "Quarterly" && (
            <label>
              Product decision
              <Select name="decision" required defaultValue="">
                <option value="">Choose decision</option>
                {productChoices.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </Select>
            </label>
          )}
        </>
      ) : (
        <>
          <p>
            Closing freezes results as of now. Only explicitly carried or
            revised goals enter the next sprint. Tasks and routines stay in
            place.
          </p>
          {goals.map((g) => (
            <Decision g={g} current={progress(s, g, now).current} key={g.id} />
          ))}
        </>
      )}
      <label>
        Review notes and rationale
        <textarea
          required
          name="notes"
          placeholder="Results, uncertainty and next steps"
        />
      </label>
      <label>
        Evidence
        <Input name="evidence" />
      </label>
      <Button type="submit" variant="primary">
        {goal ? "Save review" : "Close sprint"}
      </Button>
    </form>
  );
}
export function ReviewLog({ reviews, s }: { reviews: Review[]; s: State }) {
  return (
    <>
      {reviews
        .slice()
        .reverse()
        .map((r) => (
          <details className="row" key={r.id}>
            <summary>
              {r.kind} · {r.start} · {r.decision} ·{" "}
              {local(r.at).replace("T", " ")}
            </summary>
            <p>{r.notes}</p>
            <p>{r.evidence}</p>
            <p>
              {duration(r.planned / 60)} planned · {duration(r.seconds / 60)}{" "}
              worked
            </p>
            {r.goals.map((v) => (
              <div key={v.goal} className="mt-3">
                <strong>
                  {v.fields.title} · {v.action}
                </strong>
                <p>
                  Original {v.original.target} {v.original.unit} · Actual{" "}
                  {fmt(v.current)} / {v.fields.target} {v.fields.unit}
                </p>
                {v.successor && (
                  <p>
                    Next sprint ·{" "}
                    {s.goals.find((g) => g.id === v.successor)?.title}
                  </p>
                )}
              </div>
            ))}
            {r.outputs.map((id) => {
              const o = s.outputs.find((x) => x.id === id)!;
              return (
                <p key={id}>
                  {o.logicalDate} · {o.quantity} {o.unit} {o.notes} {o.evidence}
                </p>
              );
            })}
          </details>
        ))}
    </>
  );
}
