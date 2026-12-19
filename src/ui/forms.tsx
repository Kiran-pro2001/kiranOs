import { Button, Input, Select, Checkbox } from "./components";
import { Preferences, preferences } from "./routines";
import { useState, type ReactNode } from "react";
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
export function TaskForm({
  s,
  task: t,
  inbox,
  send,
}: {
  s: State;
  task?: Task;
  inbox: boolean;
  send: Send;
}) {
  const d = current(s);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const val = (k: string) => String(f.get(k) || "");
        const steps = val("steps")
          .split("\n")
          .map((v) => v.trim())
          .filter(Boolean);
        const fixed = val("fixed") ? parse(val("fixed")) : null;
        const deadline = val("deadline") ? parse(val("deadline")) : null;
        if (
          t &&
          ((t.fixed && fixed !== t.fixed) ||
            (t.deadline && deadline !== t.deadline)) &&
          !confirm("Change the existing fixed time or deadline?")
        )
          return;
        send({
          type: "task",
          id: t?.id,
          value: {
            ...preferences(f),
            dependencies: f.getAll("dependencies").map(String),
            scope: val("scope") as Task["scope"],
            title: val("title"),
            priority: val("priority") as Task["priority"],
            min: +val("min"),
            pref: +val("pref"),
            max: +val("max"),
            scheduled: val("scheduled") || null,
            fixed,
            deadline,
            essential: f.has("essential"),
            goal: val("goal"),
          },
          steps,
        });
      }}
    >
      <label>
        Task name
        <Input autoFocus required name="title" defaultValue={t?.title} />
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
              defaultValue={t?.[k] ?? [15, 30, 60][i]}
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
              t ? (t.scheduled ?? "") : d && !inbox ? date(d.wake) : ""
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
            defaultValue={t?.fixed ? local(t.fixed) : ""}
          />
        </label>
      </div>
      <label className="flex items-center gap-2">
        <Checkbox name="essential" defaultChecked={t?.essential} />
        Protect as essential
      </label>
      <label className="mt-4">
        Parent goal references · comma separated
        <Input name="goal" defaultValue={t?.goal} />
      </label>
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
      <Submit>
        <Check />
        {t ? "Save changes" : "Add task"}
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
