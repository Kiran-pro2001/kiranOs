import { Choices, Impact } from "./planning";
import { assessment, profileFor } from "../scheduling/calendar";
import type { Placement } from "../domain/calendarModel";
import { Fields } from "../domain/model";
import { GoalLinks } from "./goalEditor";
import { Button, Input, Select, Checkbox } from "./components";
import { Preferences, preferences } from "./routines";
import { useState, useRef, type ReactNode } from "react";
import {
  ArrowRight,
  Archive,
  Sunrise,
  Moon,
  Clock3,
  Check,
} from "lucide-react";
import {
  type Command,
  type Day,
  type Task,
  type State,
  current,
} from "../domain/model";
import { clock, local, parse, date } from "../domain/time";
export type Send = (cmd: Command) => Promise<boolean>;
export function Submit({ children }: { children: ReactNode }) {
  return (
    <Button type="submit" variant="primary" className="mt-5 w-full">
      {children}
    </Button>
  );
}
export function DayForm({
  s,
  day: d,
  send,
}: {
  s: State;
  day?: Day;
  send: Send;
}) {
  const modes = ["Founder", "Job", "Event", "Recovery"];
  const [mode, set] = useState(
    d ? (modes.includes(d.mode) ? d.mode : "Custom") : "Founder",
  );
  const [now] = useState(clock);
  const estimate = !d && profileFor(s, date(now));
  const previous = s.days.findLast((v) => v.closed)?.closed;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const v = (name: string) => String(form.get(name));
        send({
          type: "day",
          id: d?.id,
          value: {
            wake: parse(v("wake")),
            bed: parse(v("bed")),
            sleep: v("sleep") ? parse(v("sleep")) : null,
            energy: Number(v("energy")),
            mode: mode === "Custom" ? v("custom") : mode,
          },
        });
      }}
    >
      {estimate && (
        <p className="inset">
          Calendar estimate · {estimate.mode} · {estimate.wake} – {estimate.bed}{" "}
          · {estimate.recovery} min recovery. Enter actual values below.
          Template holds are estimates only.
        </p>
      )}
      <div className="grid sm:grid-cols-2 gap-4">
        <label>
          <span>
            <Sunrise /> Woke up
          </span>
          <Input
            name="wake"
            type="datetime-local"
            required
            max={local(clock())}
            defaultValue={local(d?.wake ?? now)}
          />
        </label>
        <label>
          <span>
            <Moon /> Intended bedtime
          </span>
          <Input
            name="bed"
            type="datetime-local"
            required
            defaultValue={d ? local(d.bed) : ""}
          />
        </label>
        <label>
          Last fell asleep · optional
          <Input
            name="sleep"
            type="datetime-local"
            defaultValue={
              d?.sleep ? local(d.sleep) : !d && previous ? local(previous) : ""
            }
          />
        </label>
        <label>
          Energy
          <Select name="energy" defaultValue={d?.energy ?? 3}>
            {["Very low", "Low", "Moderate", "High", "Very high"].map(
              (e, i) => (
                <option key={e} value={i + 1}>
                  {i + 1} · {e}
                </option>
              ),
            )}
          </Select>
        </label>
      </div>
      <p className="mt-3">
        Use tomorrow’s date for bedtime after midnight. All times in IST.
      </p>
      <fieldset className="mt-5">
        <legend>Day mode</legend>
        <div className="flex flex-wrap gap-2 mt-2">
          {[...modes, "Custom"].map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              className={mode === m ? "tint" : "bordered"}
              onClick={() => set(m)}
            >
              {m}
            </button>
          ))}
        </div>
      </fieldset>
      {mode === "Custom" && (
        <label className="mt-3">
          Custom mode
          <Input required name="custom" defaultValue={d?.mode} />
        </label>
      )}
      <Submit>
        {d ? "Update day" : "Open day"} <ArrowRight />
      </Submit>
    </form>
  );
}
export type Seed = Partial<Fields>;
function formTask(form: HTMLFormElement, t?: Task): Fields {
  const f = new FormData(form);
  const val = (k: string) => String(f.get(k) || "");
  const at = (k: string) => (val(k) ? parse(val(k)) : null);
  return {
    ...preferences(f),
    title: val("title"),
    priority: val("priority") as Fields["priority"],
    min: +val("min"),
    pref: +val("pref"),
    max: +val("max"),
    scheduled: val("scheduled") || null,
    fixed: at("fixed"),
    deadline: at("deadline"),
    slot: at("slot"),
    earliest: val("earliest") || null,
    preferredDate: val("preferredDate") || null,
    travel: +val("travel"),
    preparation: +val("preparation"),
    purpose: val("purpose"),
    external: t?.external,
    dependencies: f.getAll("dependencies").map(String),
    scope: val("scope") as Fields["scope"],
    essential: f.has("essential"),
    goal: "",
    goalIds: f.getAll("goalIds").map(String),
  };
}
export function TaskForm({
  s,
  task: t,
  inbox,
  send,
  seed,
}: {
  s: State;
  task?: Task;
  inbox: boolean;
  send: Send;
  seed?: Seed;
}) {
  const d = current(s);
  const ref = useRef<HTMLFormElement>(null);
  const [value, set] = useState<Fields | undefined>(
    t ? { ...t, ...seed } : undefined,
  );
  const [choice, find] = useState<Fields>();
  const previous = useRef<Record<string, string>>({});
  const [parts, assign] = useState<Placement[]>();
  const [issue, report] = useState("");
  const now = clock();
  function choose(parts: Placement[]) {
    const form = ref.current!;
    previous.current = Object.fromEntries(
      ["scheduled", "pref", "fixed", "slot"].map((k) => [
        k,
        (form.elements.namedItem(k) as HTMLInputElement).value,
      ]),
    );
    if (parts.length === 1) {
      const p = parts[0];
      const input = (name: string) =>
        form.elements.namedItem(name) as HTMLInputElement;
      input("scheduled").value = p.day;
      input(input("fixed").value ? "fixed" : "slot").value = local(p.start);
      input("pref").value = String(p.minutes);
      set(formTask(form, t));
    }
    assign(parts);
    find(undefined);
  }
  return (
    <form
      ref={ref}
      onChange={(e) => {
        const form = e.currentTarget;
        const target = e.target;
        if (
          target instanceof HTMLInputElement &&
          target.name === "slot" &&
          target.value
        ) {
          const scheduled = form.elements.namedItem(
            "scheduled",
          ) as HTMLInputElement;
          if (!scheduled.value) scheduled.value = target.value.slice(0, 10);
        }
        if (
          target instanceof HTMLInputElement &&
          target.name === "fixed" &&
          target.value
        ) {
          const scheduled = form.elements.namedItem(
            "scheduled",
          ) as HTMLInputElement;
          if (!scheduled.value) scheduled.value = target.value.slice(0, 10);
          const slot = form.elements.namedItem(
            "slot",
          ) as HTMLInputElement | null;
          if (slot) slot.value = "";
        }
        assign(undefined);
        find(undefined);
        report("");
        set(formTask(form, t));
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const v = formTask(form, t);
        if (
          t &&
          ((t.fixed &&
            (v.fixed !== t.fixed ||
              t.pref !== v.pref ||
              t.scheduled !== v.scheduled)) ||
            (t.deadline && v.deadline !== t.deadline)) &&
          !confirm("Change the existing fixed appointment or deadline?")
        )
          return;
        if (v.scheduled && (v.fixed || v.slot) && !parts) {
          const { reasons, displaced, f } = assessment(
            s,
            v,
            v.scheduled,
            now,
            t?.id,
          );
          if (
            (reasons.length ||
              displaced.length ||
              f.conflicts.length ||
              f.available === undefined) &&
            !confirm(
              "Save this commitment with the displayed conflicts or uncertain capacity? No other work will move.",
            )
          )
            return;
        }
        const steps = String(new FormData(form).get("steps") ?? "")
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean);
        send({ type: "task", value: v, id: t?.id, steps, distribution: parts });
      }}
    >
      <label>
        Task name
        <Input
          autoFocus
          required
          name="title"
          defaultValue={seed?.title ?? t?.title}
        />
      </label>
      <div className="grid grid-cols-3 gap-3 mt-4">
        {(["min", "pref", "max"] as const).map((k, i) => (
          <label key={k}>
            {["Min", "Preferred", "Max"][i]} · min
            <Input
              required
              type="number"
              name={k}
              min={1}
              max={1440}
              defaultValue={seed?.[k] ?? t?.[k] ?? [15, 30, 60][i]}
            />
          </label>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-3 my-4">
        <label>
          Priority
          <Select name="priority" defaultValue={t?.priority ?? "P2"}>
            {["P0", "P1", "P2", "P3"].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </label>
        <label>
          Execution date · blank for inbox
          <Input
            name="scheduled"
            type="date"
            defaultValue={
              seed?.scheduled ??
              (t ? (t.scheduled ?? "") : d && !inbox ? date(d.wake) : "")
            }
          />
        </label>
        <label>
          Deadline · IST
          <Input
            name="deadline"
            type="datetime-local"
            defaultValue={t?.deadline ? local(t.deadline) : ""}
          />
        </label>
        <label>
          Fixed start · uses preferred time
          <Input
            name="fixed"
            type="datetime-local"
            defaultValue={
              seed?.fixed ? local(seed.fixed) : t?.fixed ? local(t.fixed) : ""
            }
          />
        </label>
      </div>
      <label className="flex items-center gap-2">
        <Checkbox name="essential" defaultChecked={t?.essential} />
        Protect as essential
      </label>
      {!t?.routine && (
        <>
          <div className="fields mt-3">
            <label>
              Earliest date
              <Input
                name="earliest"
                type="date"
                defaultValue={t?.earliest ?? ""}
              />
            </label>
            <label>
              Preferred date
              <Input
                name="preferredDate"
                type="date"
                defaultValue={t?.preferredDate ?? ""}
              />
            </label>
            <label>
              Flexible start · optional
              <Input
                name="slot"
                type="datetime-local"
                defaultValue={
                  seed?.slot ? local(seed.slot) : t?.slot ? local(t.slot) : ""
                }
              />
            </label>
            <label>
              Purpose
              <Input name="purpose" defaultValue={t?.purpose} />
            </label>
          </div>
          {value?.fixed && (
            <div className="fields mt-3">
              <label>
                Travel before · min
                <Input
                  type="number"
                  name="travel"
                  min="0"
                  defaultValue={t?.travel ?? 0}
                />
              </label>
              <label>
                Preparation · min
                <Input
                  type="number"
                  name="preparation"
                  min="0"
                  defaultValue={t?.preparation ?? 0}
                />
              </label>
            </div>
          )}
        </>
      )}
      <GoalLinks s={s} ids={t?.goalIds} />
      <label className="mt-4">
        Add subtasks · one per line
        <textarea name="steps" rows={3} />
      </label>
      <details className="mt-3">
        <summary>Scheduling and outcomes</summary>
        <Preferences t={t} />
        <label>
          Backlog group
          <Select name="scope" defaultValue={t?.scope ?? "Backlog"}>
            <option>Backlog</option>
            <option>Sprint</option>
            <option>Weekly</option>
          </Select>
        </label>
        <label className="mt-3">
          Prerequisites · Ctrl to select multiple
          <Select
            name="dependencies"
            multiple
            defaultValue={t?.dependencies ?? []}
          >
            {s.tasks
              .filter((x) => x.id !== t?.id && !x.archived)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
          </Select>
        </label>
      </details>
      {value && <Impact s={s} now={now} value={value} id={t?.id} />}
      {!t?.routine && !t?.done && (
        <div className="mt-4">
          <Button
            onClick={() => {
              const form = ref.current!;
              if (!form.reportValidity()) return;
              const result = Fields.safeParse(formTask(form, t));
              if (!result.success) {
                report(result.error.issues[0].message);
                return;
              }
              assign(undefined);
              find(result.data);
            }}
          >
            Find suitable times
          </Button>
          {issue && <p role="alert">{issue}</p>}
          {choice && (
            <Choices
              s={s}
              value={choice}
              now={now}
              id={t?.id}
              choose={choose}
              cancel={() => find(undefined)}
              canDivide={!t?.fixed && !s.sessions.some((x) => x.task === t?.id)}
            />
          )}
          {parts && (
            <div className="inset">
              <strong>Review before saving</strong>
              {parts.map((p) => (
                <p key={p.start}>
                  {local(p.start).replace("T", " ")} · {p.minutes} min
                </p>
              ))}
              {parts.length > 1 && (
                <p>
                  Sequential tasks with the original deadline. Steps and output
                  target stay on the final block.
                </p>
              )}
              <Button
                variant="plain"
                onClick={() => {
                  const form = ref.current!;
                  for (const [name, val] of Object.entries(previous.current))
                    (form.elements.namedItem(name) as HTMLInputElement).value =
                      val;
                  set(formTask(form, t));
                  assign(undefined);
                }}
              >
                Cancel proposal
              </Button>
            </div>
          )}
        </div>
      )}
      <Submit>
        <Check />
        {parts ? "Approve schedule" : t ? "Save changes" : "Add task"}
      </Submit>
      {t && !t.routine && !t.done && (
        <button
          type="button"
          className="mt-2 w-full"
          onClick={() =>
            confirm("Archive this task and remove it from active work?") &&
            send({ type: "archive", id: t.id })
          }
        >
          <Archive />
          Archive task
        </button>
      )}
    </form>
  );
}
export function Settings({
  s,
  send,
  restore,
}: {
  s: State;
  send: Send;
  restore: (file: File) => void;
}) {
  const [permission, showPermission] = useState("");
  return (
    <div className="panel max-w-2xl">
      <h2>Preferences</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          send({
            type: "settings",
            value: {
              anchor: String(f.get("anchor")),
              retention: Number(f.get("retention")),
              target: Number(f.get("target")) || null,
            },
          });
        }}
      >
        <div className="grid sm:grid-cols-2 gap-4 mt-5">
          <label>
            Sleep target · hours
            <Input
              name="target"
              type="number"
              min=".25"
              max="24"
              step=".25"
              placeholder="Optional"
              defaultValue={s.settings.target ?? ""}
            />
          </label>
          <label>
            Sprint anchor
            <Input
              type="date"
              name="anchor"
              required
              defaultValue={s.settings.anchor}
            />
          </label>
          <label>
            Daily backup retention · days
            <Input
              name="retention"
              type="number"
              min={1}
              max={3650}
              required
              defaultValue={s.settings.retention}
            />
          </label>
        </div>
        <p className="mt-3">
          A shorter retention removes older daily backups on save.
        </p>
        <Submit>Save preferences</Submit>
      </form>
      <hr />
      <h2>Local data</h2>
      <p className="my-4">
        Daily backups run while the service is open. Exports contain your
        private records. Restore replaces all current records after a safety
        copy.
      </p>
      <a className="primary" href="/api/export" download>
        Export JSON
      </a>
      <label className="mt-5">
        Restore a KiranOS backup or export
        <Input
          type="file"
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) restore(f);
            e.target.value = "";
          }}
        />
      </label>
      <hr />
      <h2>Reminders</h2>
      <p className="my-3">
        15 minutes before a commitment while this page is awake. In-app alerts
        remain available if notifications are blocked.
      </p>
      {"Notification" in window && (
        <button
          className="bordered"
          onClick={async () =>
            showPermission(
              "Notifications " + (await Notification.requestPermission()),
            )
          }
        >
          <Clock3 />
          Enable browser notifications
        </button>
      )}
      <p role="status">{permission}</p>
    </div>
  );
}
