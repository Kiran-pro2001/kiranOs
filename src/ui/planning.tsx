import { useState } from "react";
import {
  Button,
  Input,
  Select,
  Checkbox,
  Drawer,
  ErrorState,
} from "./components";
import {
  forecast,
  assessment,
  suggestions,
  feasibility,
  sprintLabel,
} from "../scheduling/calendar";
import { progress, ancestry } from "../domain/goals";
import { duration, local, time } from "../domain/time";
import type { State, Fields } from "../domain/model";
import type { Goal } from "../domain/goalModel";
import type { Profile, Placement } from "../domain/calendarModel";
import type { Send } from "./forms";

const number = (n: number) => Number(n.toFixed(2));
export function Outlook({ s, g, now }: { s: State; g: Goal; now: number }) {
  const [show, set] = useState(false);
  const x = show ? feasibility(s, g, now) : null;
  return (
    <details onToggle={(e) => set(e.currentTarget.open)}>
      <summary>Capacity before deadline</summary>
      {x && (
        <div className="inset">
          <strong>
            {number(x.remaining)} {g.unit} remaining
          </strong>
          <p>
            {x.required === undefined
              ? "Required time unknown. Set minutes per unit or record comparable work."
              : duration(x.required) + " estimated · " + x.basis}
          </p>
          <p>
            {duration(x.available)} free · {duration(x.committed)} linked
            workload
          </p>
          {x.gap !== undefined && (
            <p>Gap against known capacity · {duration(x.gap)}</p>
          )}
          {x.unknown > 0 && (
            <p>
              {x.unknown} dates unknown or conflicted, including any beyond 90
              days.
            </p>
          )}
          {x.dates.length > 0 && <p>Check {x.dates.join(", ")} in Calendar.</p>}
        </div>
      )}
    </details>
  );
}

export function Impact({
  s,
  value,
  now,
  id,
}: {
  s: State;
  value: Fields;
  now: number;
  id?: string;
}) {
  if (!value.scheduled) return null;
  const { f, reasons, displaced, impacted } = assessment(
    s,
    value,
    value.scheduled,
    now,
    id,
  );
  const linked = ancestry(s, value.goalIds);
  const remaining =
    f.available === undefined
      ? undefined
      : f.available -
        value.pref -
        (value.travel ?? 0) -
        (value.preparation ?? 0);
  return (
    <div className="inset" aria-live="polite">
      <strong>
        {f.source} ·{" "}
        {f.available === undefined
          ? "No capacity estimate"
          : duration(f.available) + " free before this task"}
      </strong>
      <p>
        {f.w &&
          f.w.mode + " · " + time(f.w.wake) + " – " + time(f.w.bed) + " · "}
        {duration(value.travel ?? 0)} travel ·{" "}
        {duration(value.preparation ?? 0)} prep
      </p>
      {remaining !== undefined && remaining >= 0 && (
        <p>{duration(remaining)} left at preferred duration</p>
      )}
      {[...reasons, ...f.conflicts].map((r, i) => (
        <p className="warn" key={i}>
          {r}
        </p>
      ))}
      {!!displaced.length && (
        <p className="warn">At risk · {displaced.join(", ")}</p>
      )}
      {impacted.map((g) => (
        <p key={g.id}>
          {g.horizon} · {g.title} · {number(progress(s, g, now).remaining)}{" "}
          {g.unit} left
          {linked.includes(g)
            ? " · linked work"
            : remaining !== undefined
              ? " · " +
                duration(
                  value.pref + (value.travel ?? 0) + (value.preparation ?? 0),
                ) +
                " less for other work"
              : ""}
          {remaining !== undefined && remaining < 0
            ? " · capacity pressure"
            : ""}
        </p>
      ))}
    </div>
  );
}
export function Choices({
  s,
  value,
  now,
  id,
  choose,
  cancel,
  canDivide,
}: {
  s: State;
  value: Fields;
  now: number;
  id?: string;
  choose: (p: Placement[]) => void;
  cancel: () => void;
  canDivide: boolean;
}) {
  const [{ options, parts }] = useState(() =>
    suggestions(s, value, now, id, value.scheduled ?? undefined),
  );
  return (
    <div className="inset">
      <div className="heading">
        <strong>Proposed times · IST</strong>
        <Button variant="plain" onClick={cancel}>
          Reject
        </Button>
      </div>
      {!options.length && !(parts.length > 0 && canDivide) && (
        <p>
          No suitable time in the next 90 dates before the deadline. Check
          energy, prerequisites, minimum duration and Calendar templates.
        </p>
      )}
      {options.map((p) => {
        const f = forecast(s, p.day, now, id);
        return (
          <div key={p.start} className="row">
            <Button onClick={() => choose([p])}>
              {local(p.start).replace("T", " ")} · {duration(p.minutes)}
            </Button>
            <p>
              {f.source} · {f.w?.mode} · {duration(f.available!)} free · energy{" "}
              {f.w?.energy}/5
              {p.day === value.preferredDate ? " · preferred date" : ""}
              {value.deadline ? " · before deadline" : ""}
            </p>
            <p>Sprint {sprintLabel(s, p.day)} · reserve protected</p>
          </div>
        );
      })}
      {canDivide && parts.length > 0 && (
        <div className="row">
          <Button onClick={() => choose(parts)}>
            Use {parts.length} linked blocks
          </Button>
          {parts.map((p) => (
            <p key={p.day}>
              {local(p.start).replace("T", " ")} · {duration(p.minutes)}
            </p>
          ))}
          <p>
            Creates sequential tasks. Each block depends on the previous one.
            The final block keeps the checklist and output target.
          </p>
        </div>
      )}
    </div>
  );
}
const types = ["Founder", "Job", "Weekend", "Event", "Recovery", "Custom"];
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function Profiles({
  s,
  day,
  send,
  error,
  close,
}: {
  s: State;
  day: string;
  send: Send;
  error: string;
  close: () => void;
}) {
  const [id, select] = useState("");
  const p = s.profiles.find((x) => x.id === id);
  return (
    <Drawer title="Capacity templates" close={close}>
      <label>
        Template
        <Select value={id} onChange={(e) => select(e.target.value)}>
          <option value="">Create a template</option>
          {s.profiles.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
      </label>
      <ProfileForm
        key={id}
        p={p}
        day={day}
        send={send}
        close={close}
        error={error}
      />
    </Drawer>
  );
}
function ProfileForm({
  p,
  day,
  send,
  error,
  close,
}: {
  p?: Profile;
  day: string;
  send: Send;
  error: string;
  close: () => void;
}) {
  const [kind, set] = useState(
    p && types.includes(p.mode) ? p.mode : p ? "Custom" : "Founder",
  );
  const [holds, update] = useState(p?.holds ?? []);
  const [dates, setDates] = useState(p?.dates.join(", ") ?? "");
  return (
    <form
      className="stack mt-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const v = (k: string) => String(form.get(k) ?? "").trim();
        const mode = kind === "Custom" ? v("custom") : kind;
        if (
          await send({
            type: "profile",
            id: p?.id,
            value: {
              name: v("name") || mode,
              mode,
              wake: v("estimateWake"),
              bed: v("estimateBed"),
              energy: +v("energy"),
              recovery: +v("recovery"),
              weekdays: form.getAll("weekdays").map(Number),
              dates: [
                ...new Set(
                  dates
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                ),
              ],
              holds,
            },
          })
        )
          close();
      }}
    >
      <div className="fields">
        <label>
          Mode
          <Select value={kind} onChange={(e) => set(e.target.value)}>
            {types.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </label>
        {kind === "Custom" && (
          <label>
            Custom mode
            <Input name="custom" required defaultValue={p?.mode} />
          </label>
        )}
        <label>
          Template name
          <Input name="name" placeholder={kind} defaultValue={p?.name} />
        </label>
        <label>
          Estimated wake
          <Input
            name="estimateWake"
            type="time"
            required
            defaultValue={p?.wake}
          />
        </label>
        <label>
          Estimated bedtime
          <Input
            name="estimateBed"
            type="time"
            required
            defaultValue={p?.bed}
          />
        </label>
        <label>
          Recovery · min
          <Input
            type="number"
            min="0"
            max="1440"
            required
            name="recovery"
            defaultValue={p?.recovery ?? 0}
          />
        </label>
        <label>
          Energy · 1–5
          <Input
            type="number"
            name="energy"
            min="1"
            max="5"
            required
            defaultValue={p?.energy ?? 3}
          />
        </label>
      </div>
      <fieldset>
        <legend>Default weekdays</legend>
        <div className="dayActions mt-2">
          {[1, 2, 3, 4, 5, 6, 0].map((i) => (
            <label key={i} className="flex items-center gap-1">
              <Checkbox
                name="weekdays"
                value={i}
                defaultChecked={p?.weekdays.includes(i)}
              />
              {weekdays[i]}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Specific dates override weekdays
        <Input
          placeholder="YYYY-MM-DD, YYYY-MM-DD"
          value={dates}
          onChange={(e) => setDates(e.target.value)}
        />
      </label>
      <Button onClick={() => setDates([dates, day].filter(Boolean).join(", "))}>
        Include {day}
      </Button>
      <div>
        <h3>Estimated commitments</h3>
        <p>
          Enabled routines matching this mode are included automatically. Use
          holds for additional time only. Opening an actual day replaces these
          estimates.
        </p>
      </div>
      {holds.map((h, i) => (
        <div className="fields" key={i}>
          <label>
            Commitment
            <Input
              required
              value={h.title}
              onChange={(e) =>
                update(
                  holds.map((x, k) =>
                    k === i ? { ...x, title: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <label>
            Start
            <Input
              type="time"
              required
              value={h.start}
              onChange={(e) =>
                update(
                  holds.map((x, k) =>
                    k === i ? { ...x, start: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <label>
            Minutes
            <Input
              type="number"
              min="1"
              max="1440"
              required
              value={h.minutes || ""}
              onChange={(e) =>
                update(
                  holds.map((x, k) =>
                    k === i ? { ...x, minutes: +e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <Button
            variant="plain"
            onClick={() => update(holds.filter((_, k) => i !== k))}
          >
            Remove hold
          </Button>
        </div>
      ))}
      <Button
        onClick={() => update([...holds, { title: "", start: "", minutes: 0 }])}
      >
        Add time hold
      </Button>
      {error && <ErrorState>{error}</ErrorState>}
      <Button variant="primary" type="submit">
        Save template
      </Button>
    </form>
  );
}
