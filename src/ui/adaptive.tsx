import { Choices } from "./planning";
import { ancestry, relevance } from "../domain/goals";
import { Input, Chart, Progress } from "./components";
import { useState } from "react";
import {
  active,
  current,
  latest,
  type State,
  type Day,
  type Task,
} from "../domain/model";
import {
  date,
  clock,
  digits,
  time,
  local,
  parse,
  duration,
} from "../domain/time";
import { review, propose, capacity } from "../scheduling/plan";
import { recommendations, explain } from "../scheduling/recovery";
import { Submit, type Send } from "./forms";

export function Review({
  s,
  d,
  preview,
  send,
}: {
  s: State;
  d: Day;
  preview: ReturnType<typeof propose> & { at: number; remaining?: number };
  send: Send;
}) {
  const [edits, set] = useState(
    preview.blocks.map((b) => ({ start: b.start, pinned: !!b.pinned })),
  );
  const checked = review(s, d, preview.blocks, preview.at, edits);
  const previous = latest(s, d)?.blocks ?? [];
  const errors = [...new Set([...preview.errors, ...checked.errors])];
  return (
    <>
      <p>
        {duration(preview.reserve)} protected flexibility. Adjust starts and pin
        work to keep it in the next replan. Fixed appointments stay in place.
      </p>
      {preview.blocks.map((b, i) => {
        const t = s.tasks.find((t) => t.id === b.task)!;
        const previousBlock = previous.filter((x) => x.task === b.task)[
          preview.blocks.slice(0, i).filter((x) => x.task === b.task).length
        ];
        const locked = b.locked || active(s)?.task === b.task;
        const reason = locked ? "" : relevance(s, t, preview.at).reason;
        return (
          <div className="row" key={i}>
            <h3>{b.title}</h3>
            {reason && <p>{reason}</p>}
            <p>
              {previousBlock
                ? time(previousBlock.start) + "–" + time(previousBlock.end)
                : "New"}{" "}
              → {time(edits[i].start)}–{time(edits[i].start + b.end - b.start)}{" "}
              · {duration((b.end - b.start) / 60)} allocated ·{" "}
              {duration(t.pref)} preferred
            </p>
            {locked ? (
              <p>{b.locked ? "Fixed" : "Active session"}</p>
            ) : (
              <div className="flex flex-wrap gap-3 items-center">
                <label>
                  Proposed start
                  <input
                    type="datetime-local"
                    value={local(edits[i].start)}
                    onChange={(e) => {
                      if (e.target.value)
                        set(
                          edits.map((v, n) =>
                            i === n
                              ? { ...v, start: parse(e.target.value) }
                              : v,
                          ),
                        );
                    }}
                  />
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={edits[i].pinned}
                    onChange={(e) =>
                      set(
                        edits.map((v, n) =>
                          preview.blocks[n].task === b.task
                            ? { ...v, pinned: e.target.checked }
                            : v,
                        ),
                      )
                    }
                  />
                  Lock
                </label>
              </div>
            )}
          </div>
        );
      })}
      {previous
        .filter((b) => !preview.blocks.some((x) => x.task === b.task))
        .map((b, i) => (
          <p key={i}>
            Previous only · {time(b.start)} {b.title}
          </p>
        ))}
      {[...errors, ...preview.excluded].map((m, i) => (
        <p className="warn" key={i}>
          {m}
        </p>
      ))}
      <button
        className="primary w-full mt-4"
        disabled={!!errors.length}
        onClick={() =>
          send({
            type: "approve",
            at: preview.at,
            remaining: preview.remaining,
            adjustments: edits,
          })
        }
      >
        {preview.excluded.length
          ? "Accept omissions and approve"
          : "Approve plan"}
      </button>
    </>
  );
}
export function OutputForm({ s, t, send }: { s: State; t: Task; send: Send }) {
  const [recordId] = useState(() => crypto.randomUUID());
  const measures = ancestry(s, t.goalIds).filter(
    (g) => g.method === "Quantity",
  );
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const val = (name: string) => String(form.get(name)).trim();
        send({
          type: "output",
          recordId,
          id: t.id,
          value: {
            definition: val("definition"),
            quantity: val("quantity") ? +val("quantity") : undefined,
            unit: val("unit"),
            notes: val("notes"),
            learning: val("learning"),
            evidence: val("evidence"),
            followup: val("followup"),
          },
        });
      }}
    >
      <h3>{t.title}</h3>
      <p>
        {t.outcome} {t.target && "Target · " + t.target + " " + (t.unit ?? "")}
      </p>
      <div className="fields">
        <label>
          Actual output
          <input type="number" name="quantity" step="any" min="0" />
        </label>
        <label>
          Measurement unit
          <input name="unit" defaultValue={t.unit || measures[0]?.unit} />
        </label>
      </div>
      <label>
        Completion definition · optional
        <Input
          name="definition"
          list="definitions"
          defaultValue={measures.length === 1 ? measures[0].definition : ""}
        />
      </label>
      <datalist id="definitions">
        {measures.map((g) => (
          <option key={g.id} value={g.definition}>
            {g.title}
          </option>
        ))}
      </datalist>
      {measures.map((g) => (
        <p key={g.id}>
          {g.title} · {g.unit} · {g.definition || "No definition"}
        </p>
      ))}
      <label>
        Notes
        <textarea name="notes" />
      </label>
      <label>
        Learnings
        <textarea name="learning" />
      </label>
      <label>
        Evidence URL
        <input name="evidence" type="url" />
      </label>
      <label>
        Follow-up task · inbox
        <input name="followup" />
      </label>
      <Submit>Record output</Submit>
    </form>
  );
}
export function Outputs({ s, t }: { s: State; t: Task }) {
  const items = s.outputs.filter((o) => o.task === t.id);
  const measured = items.some(
    (o) => o.unit === t.unit && o.quantity !== undefined,
  );
  const total = items.reduce(
    (n, o) => n + (o.unit === t.unit ? (o.quantity ?? 0) : 0),
    0,
  );
  return (
    <>
      {t.target && !measured && (
        <p>
          Target · {t.target} {t.unit}
        </p>
      )}
      {t.target && measured && (
        <Chart label={"Outcome for " + t.title}>
          <p>
            {total} / {t.target} {t.unit}
          </p>
          <Progress
            value={total}
            max={t.target}
            label={"Outcome in " + (t.unit ?? "units")}
          />
        </Chart>
      )}
      {items.length > 0 && (
        <details>
          <summary>Outputs · {items.length}</summary>
          {items.map((o) => (
            <div key={o.id} className="inset">
              <p>
                {date(o.at)} · {o.quantity} {o.unit} · {o.goals.join(", ")}
              </p>
              <p>{o.notes}</p>
              <p>{o.learning}</p>
              {o.evidence && (
                <a
                  className="accent"
                  rel="noreferrer"
                  target="_blank"
                  href={o.evidence}
                >
                  Evidence
                </a>
              )}
              {o.followup && <p>Follow-up · {o.followup}</p>}
            </div>
          ))}
        </details>
      )}
    </>
  );
}
export function Postpone({
  s,
  t,
  send,
  revise,
}: {
  t: Task;
  send: Send;
  s: State;
  revise?: () => void;
}) {
  const [choice, set] = useState("Later today");
  const [lookup, show] = useState(false);
  const [when, setWhen] = useState("");
  const [executionDate, setExecution] = useState<string>();
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const to =
          choice === "Skip"
            ? null
            : parse(String(new FormData(e.currentTarget).get("to")));
        send({
          type: "postpone",
          id: t.id,
          to,
          future: choice === "Future day",
          executionDate,
        });
      }}
    >
      <h3>
        {t.title} · {t.original}
      </h3>
      <label>
        Decision
        <select
          value={choice}
          onChange={(e) => {
            set(e.target.value);
            show(false);
            setWhen("");
            setExecution(undefined);
          }}
        >
          {["Later today", "Future day", "Skip"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {choice !== "Skip" && (
        <label>
          {t.fixed ? "New fixed start" : "Available from"} · IST
          <input
            required
            type="datetime-local"
            name="to"
            value={when}
            onChange={(e) => {
              setWhen(e.target.value);
              setExecution(undefined);
            }}
          />
        </label>
      )}
      {choice === "Future day" && (
        <>
          <button type="button" className="bordered" onClick={() => show(true)}>
            Find future times
          </button>
          {lookup && (
            <Choices
              s={s}
              now={clock()}
              value={{
                ...t,
                scheduled: date((current(s)?.wake ?? clock()) + 86400),
                min: t.pref,
              }}
              id={t.id}
              choose={(parts) => {
                setWhen(local(parts[0].start));
                setExecution(parts[0].day);
                show(false);
              }}
              cancel={() => show(false)}
              canDivide={false}
            />
          )}
        </>
      )}
      <p>
        Only this occurrence changes. A deadline stays unchanged. Replan to
        allocate a new flexible time.
      </p>
      <Submit>
        {choice === "Skip" ? "Skip occurrence" : "Reschedule occurrence"}
      </Submit>
      {revise && (
        <button type="button" className="accent" onClick={revise}>
          Revise routine or future target
        </button>
      )}
    </form>
  );
}
export function Unexpected({ send }: { send: Send }) {
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const val = (k: string) => String(f.get(k));
        send({
          type: "unexpected",
          kind: val("kind"),
          completed: f.has("completed"),
          title: val("title"),
          start: parse(val("start")),
          duration: +val("duration"),
        });
      }}
    >
      <label>
        Activity
        <input name="title" required />
      </label>
      <label>
        Type
        <select name="kind">
          <option>Meeting</option>
          <option>Event extension</option>
          <option>Opportunity</option>
        </select>
      </label>
      <label>
        Start · IST
        <input
          required
          type="datetime-local"
          name="start"
          defaultValue={local(clock())}
        />
      </label>
      <label>
        Duration · additional minutes
        <input
          required
          type="number"
          name="duration"
          min="1"
          max="1440"
          defaultValue="30"
        />
      </label>
      <p>
        Creates a fixed commitment without changing the plan or timer. For an
        extension use the original end as its start. Leave unchecked to track
        actual time separately.
      </p>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="completed" />
        Already finished · log this interval as actual work
      </label>
      <Submit>Record interruption</Submit>
    </form>
  );
}
export function Suggestions({
  s,
  d,
  now,
  send,
}: {
  s: State;
  d: Day;
  now: number;
  send: Send;
}) {
  const last = s.sessions.findLast((v) => v.day === d.id);
  const { minutes, suggestions } = recommendations(s, d, now);
  const founder = d.mode === "Job" && capacity(s, d, now).available < 180;
  if (!last?.recovered && !founder && !suggestions.length) return null;
  return (
    <section className="panel mt-5">
      <h2>
        {last?.recovered
          ? digits(last.recovered) + " recovered"
          : "Next options"}
      </h2>
      {last?.advanced && (
        <p>
          Advanced {s.tasks.find((t) => t.id === last.advanced)?.title}. Start
          manually when ready.
        </p>
      )}
      <p>{duration(minutes)} free before protected time. Rest or reflect.</p>
      {founder && (
        <p className="mt-2">
          No three-hour founder slot here.{" "}
          {minutes >= 15
            ? "Consider one 15-minute customer follow-up."
            : "Save a short customer follow-up for a later gap."}
        </p>
      )}
      {suggestions.map((t) => (
        <div className="row" key={t.id}>
          <button
            className="title"
            onClick={() =>
              send({
                type: "task",
                id: t.id,
                value: { ...t, scheduled: date(d.wake), slot: null },
              })
            }
          >
            Add to Today · {t.title}
          </button>
          <p>{explain(t, now, s)}</p>
        </div>
      ))}
    </section>
  );
}
