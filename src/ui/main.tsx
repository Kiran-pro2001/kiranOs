import { Calendar } from "./calendar";
import type { Seed } from "./forms";
import { Goals, DailyOutcome } from "./goals";
import { freeBudget } from "../scheduling/recovery";
import { RoutineForm, Routines } from "./routines";
import {
  Outputs,
  Postpone,
  Review,
  Unexpected,
  OutputForm,
  Suggestions,
} from "./adaptive";
import { Navigation } from "./navigation";
import {
  Button,
  Dialog,
  Drawer,
  Input,
  Metric,
  Progress,
  Loading,
  ErrorState,
  Notification,
  Tabs,
  EmptyState,
} from "./components";
import type { Routine, Template } from "../domain/model";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Moon,
  Plus,
  SunMedium,
  Inbox,
  SlidersHorizontal,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  BatteryMedium,
  Clock3,
  ClipboardList,
  Hourglass,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import {
  State,
  current,
  active,
  forDay,
  latest,
  elapsed,
  type Task,
  type Session,
  type Day,
} from "../domain/model";
import { date, local, clock, duration, time, parse } from "../domain/time";
import { rank, capacity, propose, commitments } from "../scheduling/plan";
import { DayForm, TaskForm, Settings, Submit, type Send } from "./forms";
import { Focus, TaskList, Timeline, Log } from "./work";

type Data = { state: State; revision: number; backupError: boolean };
function TimeValue({ minutes }: { minutes: number }) {
  const n = Math.round(minutes);
  return (
    <>
      {n >= 60 && (
        <>
          {Math.floor(n / 60)}
          <em>h</em>
        </>
      )}
      {(n % 60 !== 0 || n === 0) && (
        <>
          {n % 60}
          <em>m</em>
        </>
      )}
    </>
  );
}
function Summary({ s, d, now }: { s: State; d: Day; now: number }) {
  const c = capacity(s, d, now);
  const tasks = forDay(s, d);
  const free = freeBudget(s, d, now);
  const done = tasks.filter((t) => t.done).length;
  const actual = s.sessions
    .filter((v) => v.day === d.id)
    .reduce((sum, v) => sum + elapsed(v, now), 0);
  const plan = latest(s, d);
  const planned = plan
    ? plan.blocks.reduce((n, b) => n + (b.end - b.start) / 60, 0)
    : tasks.reduce((n, t) => n + t.pref, 0);
  return (
    <>
      <section className="summary" aria-label="Day metrics">
        <Metric
          label="Available capacity"
          icon={Clock3}
          value={<TimeValue minutes={c.available} />}
        >
          {duration(c.window)} left awake
        </Metric>
        <Metric
          label="Flex reserve"
          icon={Hourglass}
          value={<TimeValue minutes={c.reserve} />}
        >
          {c.fixed + c.essential
            ? duration(c.fixed + c.essential) + " protected"
            : "10% after essentials"}
        </Metric>
        <Metric
          label="Time tracked"
          icon={ClipboardList}
          value={
            actual || tasks.length ? <TimeValue minutes={actual / 60} /> : "—"
          }
        >
          {planned
            ? duration(planned) + (plan ? " planned" : " estimated")
            : "No plan yet"}
        </Metric>
        <Metric
          label="Daily progress"
          icon={CheckCircle2}
          value={
            tasks.length ? (
              <>
                {Math.round((done / tasks.length) * 100)}
                <em>%</em>
              </>
            ) : (
              "—"
            )
          }
        >
          {tasks.length ? (
            <>
              <span>
                {done} of {tasks.length} complete
              </span>
              <Progress
                value={done}
                max={tasks.length}
                label="Tasks completed"
              />
            </>
          ) : (
            "No tasks yet"
          )}
        </Metric>
      </section>
      <div className="meta warnings">
        {plan && free < 0 && (
          <span className="warn">{duration(-free)} over budget · Replan</span>
        )}
        {c.recovery > 0 && (
          <span className="warn">
            Short sleep · {duration(c.recovery)} protected for recovery
          </span>
        )}
        {c.short > 0 && (
          <span className="warn">
            Minimums exceed capacity by {duration(c.short)}. Defer work or
            reduce estimates.
          </span>
        )}
        {c.conflicts.map((m, i) => (
          <span className="warn" key={i}>
            {m}
          </span>
        ))}
        {now > d.bed && (
          <span className="warn">
            Bedtime passed. Close or update your day.
          </span>
        )}
      </div>
    </>
  );
}
function App() {
  const [data, setData] = useState<Data>();
  const [expanded, setExpanded] = useState("");
  const [page, navigate] = useState("Today");
  const [now, tick] = useState(clock);
  const [dark, theme] = useState(localStorage.theme === "dark");
  const [modal, show] = useState("");
  const [routine, setRoutine] = useState<Template | Routine>();
  const [seed, prefill] = useState<Seed>();
  const [task, select] = useState<Task>();
  const [session, correct] = useState<Session>();
  const [preview, setPreview] = useState<
    ReturnType<typeof propose> & { at: number; remaining?: number }
  >();
  const [error, fail] = useState("");
  const [message, tell] = useState("");
  const pending = useRef(false);
  const capture = useRef<HTMLInputElement>(null);
  useEffect(() => {
    fetch("/api/state")
      .then((r) => r.json())
      .then(setData)
      .catch(() =>
        fail("Cannot reach the local service. Restart it and reload."),
      );
    const id = setInterval(() => tick(clock()), 1000);
    function key(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !document.querySelector("dialog") &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement).tagName,
        )
      ) {
        e.preventDefault();
        capture.current?.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(id);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => tell(""), 3500);
      return () => clearTimeout(id);
    }
  }, [message]);
  const s = data?.state;
  const d = s && current(s);
  const blocks = d && s ? commitments(s, d, now) : [];
  const soon = blocks.filter(
    (b) =>
      !b.buffer &&
      b.task !== (s && active(s)?.task) &&
      b.start > now &&
      b.start - now <=
        (s?.tasks.find((t) => t.id === b.task)?.reminder ?? 15) * 60,
  );
  useEffect(() => {
    for (const b of soon) {
      const key = "notice-" + b.task + b.start;
      if (localStorage[key]) continue;
      localStorage[key] = "1";
      if (
        "Notification" in window &&
        window.Notification.permission === "granted"
      )
        try {
          new window.Notification("KiranOS · Upcoming commitment", {
            body: "Starts at " + time(b.start),
          });
        } catch {
          /* In-app banner remains visible */
        }
    }
  }, [soon]);
  if (!s || !data)
    return (
      <div className={dark ? "shell dark" : "shell"}>
        <main>
          {error ? (
            <ErrorState>
              {error}
              <Button onClick={() => location.reload()}>Retry</Button>
            </ErrorState>
          ) : (
            <Loading />
          )}
        </main>
      </div>
    );
  const Modal = ["task", "routine", "plan"].includes(modal) ? Drawer : Dialog;
  const state = s;
  const a = active(s);
  const today = d
    ? forDay(s, d).sort(
        (x, y) =>
          Number(!!x.done) - Number(!!y.done) || rank(x, y, now, d.mode, s),
      )
    : [];
  const backlog = s.tasks
    .filter(
      (t) =>
        !t.archived &&
        !t.done &&
        t.disposition !== "skipped" &&
        t.disposition !== "missed" &&
        !today.includes(t),
    )
    .sort((x, y) => rank(x, y, now, d?.mode, s));
  const ready = (t: Task) =>
    !t.done &&
    (!t.release || t.release <= now) &&
    !t.dependencies?.some((id) => !s.tasks.find((x) => x.id === id)?.done);
  const next =
    today.find((t) => t.id === a?.task) ??
    today.find(
      (t) => ready(t) && t.id === blocks.find((b) => b.end > now)?.task,
    ) ??
    today.find((t) => ready(t) && (!t.fixed || t.fixed <= now));
  const close = () => {
    show("");
    fail("");
  };
  async function save(command: unknown, action = "save") {
    if (pending.current) return false;
    pending.current = true;
    try {
      const r = await fetch("/api/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: data!.revision, command }),
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.message);
      setData(result);
      close();
      tick(clock());
      return true;
    } catch (e) {
      fail(e instanceof Error ? e.message : "Unable to save");
      return false;
    } finally {
      pending.current = false;
    }
  }
  const send: Send = async (cmd) => {
    const ok = await save(cmd);
    if (
      ok &&
      ["task", "complete", "settings", "correct", "approve", "close"].includes(
        cmd.type,
      )
    )
      tell(
        cmd.type === "complete"
          ? "Task completed"
          : cmd.type === "approve"
            ? "Plan approved"
            : "Saved locally",
      );
    if (
      ok &&
      cmd.type === "task" &&
      seed?.title &&
      capture.current?.value === seed.title
    )
      capture.current.value = "";
    if (ok && cmd.type === "start") setExpanded("");
    if (ok && cmd.type === "unexpected")
      tell("Recorded · choose Replan to review changes");
    if (ok && cmd.type === "output") tell("Output recorded");
    return ok;
  };
  const edit = (t?: Task, initial?: Seed) => {
    prefill(initial);
    select(t);
    show("task");
  };
  const fix = (v: Session) => {
    correct(v);
    show("correct");
  };
  const editRoutine = (r: Template | Routine) => {
    setRoutine(r);
    show("routine");
  };
  const postpone = (t: Task) => {
    select(t);
    show("postpone");
  };
  const output = (t: Task) => {
    select(t);
    show("output");
  };
  const work = { s, send, now, edit, postpone, output };
  const quick = (
    <form
      className="quick"
      onSubmit={async (e) => {
        e.preventDefault();
        const input = capture.current!;
        if (
          await send({
            type: "task",
            value: {
              title: input.value,
              min: 15,
              pref: 30,
              max: 60,
              scheduled: null,
              deadline: null,
              essential: false,
              fixed: null,
              goal: "",
              priority: "P2",
            },
          })
        )
          input.value = "";
      }}
    >
      <Plus />
      <Input
        aria-label="Quick capture to inbox"
        ref={capture}
        placeholder="Quick capture to inbox"
        maxLength={300}
        required
      />
      <button
        type="button"
        aria-label="Schedule quick capture"
        title="Schedule quick capture"
        onClick={() => edit(undefined, { title: capture.current?.value ?? "" })}
      >
        <SlidersHorizontal />
      </button>
      <kbd>/</kbd>
      <button title="Save to inbox" aria-label="Save to inbox">
        <ArrowRight />
      </button>
    </form>
  );
  const warning = error && (
    <ErrorState dismiss={() => fail("")}>{error}</ErrorState>
  );
  function history(day: Day) {
    const plans = state.plans.filter((p) => p.day === day.id);
    return (
      <details key={day.id} className="panel mb-4" open={day === d}>
        <summary>
          {date(day.wake)} · {day.mode} · {time(day.wake)} –{" "}
          {time(day.closed ?? day.bed)}
        </summary>
        <p className="my-4">
          {day.sleep
            ? duration((day.wake - day.sleep) / 60) + " sleep"
            : "Sleep unknown"}{" "}
          · Energy {day.energy}/5
        </p>
        {plans.map((p, i) => (
          <details key={p.id}>
            <summary>
              {i ? "Revision " + i : "Original plan"}
              {p.automatic ? " · Early finish" : ""} · {time(p.approved)}
            </summary>
            <Timeline blocks={p.blocks} d={day} />
            {p.excluded.map((m, j) => (
              <p key={j}>{m}</p>
            ))}
          </details>
        ))}
        <h3 className="mt-5">Actual sessions</h3>
        <Log s={state} d={day} now={now} correct={fix} />
      </details>
    );
  }
  return (
    <div className={dark ? "dark shell" : "shell"}>
      <Navigation
        page={page}
        navigate={(name) => {
          setExpanded("");
          navigate(name);
        }}
        count={backlog.length}
        dark={dark}
        toggle={() => {
          localStorage.theme = dark ? "light" : "dark";
          theme(!dark);
        }}
      />
      <main>
        <div className="workspace">
          <header>
            <div>
              <div className="pageTitle">
                <h1>{page === "Goals" ? "Goals and Sprints" : page}</h1>
                <time>
                  {page === "Calendar" && "Execution date · "}
                  {new Date((d?.wake ?? now) * 1000).toLocaleDateString(
                    "en-GB",
                    {
                      timeZone: "Asia/Kolkata",
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    },
                  )}
                </time>
              </div>
              {page === "Today" && d && (
                <div className="meta status">
                  <button onClick={() => show("day")}>
                    <SunMedium />
                    {d.mode} mode
                  </button>
                  <DailyOutcome
                    s={s}
                    now={now}
                    task={next}
                    open={() => navigate("Goals")}
                  />
                  <span>
                    <BatteryMedium />
                    Energy {d.energy}/5
                  </span>
                  <span>
                    <Moon />
                    {d.sleep
                      ? duration((d.wake - d.sleep) / 60) + " sleep"
                      : "Sleep unrecorded"}
                  </span>
                </div>
              )}
            </div>
            {page === "Today" && d && (
              <div className="dayActions">
                <button className="bordered" onClick={() => show("unexpected")}>
                  <Plus />
                  Interruption
                </button>
                <button className="bordered" onClick={() => show("day")}>
                  <SlidersHorizontal />
                  Edit day
                </button>
                <button
                  className="solid"
                  onClick={() => {
                    if (a) {
                      show("remaining");
                      return;
                    }
                    setPreview({ ...propose(s, d, now), at: now });
                    show("plan");
                  }}
                >
                  <RefreshCw />
                  Replan
                </button>
              </div>
            )}
            {page === "Inbox" && (
              <button className="primary" onClick={() => edit()}>
                <Plus />
                Add task
              </button>
            )}
          </header>
          {!modal && warning}
          {data.backupError && (
            <ErrorState>
              Daily backup failed. Check free space and permissions.
            </ErrorState>
          )}
          {soon.map((b) => (
            <Notification key={b.task + b.start}>
              {b.title} starts at {time(b.start)}
            </Notification>
          ))}
          {page === "Today" &&
            (d ? (
              <div className="dayLayout">
                <Summary s={s} d={d} now={now} />
                <div className="columns todayGrid">
                  <div className="min-w-0">
                    <Focus
                      s={s}
                      d={d}
                      checklist={!expanded}
                      task={next}
                      now={now}
                      send={send}
                      add={() => edit()}
                      correct={fix}
                    />
                    {quick}
                    <a className="jump" href="#timeline">
                      View timeline
                    </a>
                    <section className="panel taskPanel">
                      <div className="heading">
                        <h2>Execution list</h2>
                        <button className="accent" onClick={() => edit()}>
                          <Plus />
                          Add task
                        </button>
                      </div>
                      <TaskList
                        {...work}
                        tasks={today}
                        today
                        selection={{ expanded, set: setExpanded }}
                      />
                    </section>
                    {s.sessions.some((v) => v.day === d.id) && (
                      <section className="panel mt-5">
                        <h2>Time log</h2>
                        <Log s={s} d={d} now={now} correct={fix} />
                      </section>
                    )}
                  </div>
                  <div className="min-w-0">
                    <section
                      id="timeline"
                      tabIndex={-1}
                      className="panel timelinePanel"
                    >
                      <div className="heading">
                        <h2>Timeline</h2>
                        <time>{time(now)} IST</time>
                      </div>
                      <Timeline blocks={blocks} d={d} now={now} state={s} />
                      <div className="timelineFoot">
                        <span>
                          {latest(s, d)
                            ? duration(Math.max(0, freeBudget(s, d, now))) +
                              " unallocated"
                            : "Fixed times only"}
                        </span>
                        <Button variant="plain" onClick={() => show("close")}>
                          <Moon />
                          Close day
                        </Button>
                      </div>
                    </section>
                    {!a && <Suggestions s={s} d={d} now={now} send={send} />}
                  </div>
                </div>
              </div>
            ) : (
              <div className="columns">
                <section className="panel">
                  <div className="eyebrow mb-3">
                    <SunMedium /> Daily check-in
                  </div>
                  <h2>Open your day</h2>
                  <p className="mb-6 mt-2">
                    Set your waking hours to see available focus time.
                  </p>
                  <DayForm s={s} send={send} />
                </section>
                <div>
                  <section className="panel">
                    <div className="heading">
                      <h2>Inbox</h2>
                      <Inbox />
                    </div>
                    <TaskList {...work} tasks={backlog.slice(0, 4)} />
                  </section>
                  {quick}
                </div>
              </div>
            ))}
          {page === "Inbox" && (
            <>
              <p>
                Unscheduled, future and unfinished work outside the current day.
                Choose an execution date to move a task to Today.
              </p>
              {quick}
              <section className="panel mt-5">
                <TaskList {...work} tasks={backlog} />
              </section>
            </>
          )}
          {page === "Calendar" && (
            <Calendar
              s={s}
              now={now}
              send={send}
              error={error}
              clear={() => fail("")}
              edit={edit}
              postpone={postpone}
            />
          )}
          {page === "History" && (
            <>
              <Tabs
                label="History views"
                items={[
                  {
                    name: "Execution days",
                    content: (
                      <>
                        {[...s.days].reverse().map(history)}
                        {!s.days.length && (
                          <EmptyState>
                            Open a day to begin recording history.
                          </EmptyState>
                        )}
                      </>
                    ),
                  },
                  {
                    name: "Tasks & routines",
                    content: (
                      <>
                        <details className="panel mt-4" open>
                          <summary>Completed and archived tasks</summary>
                          {s.tasks
                            .filter((t) => t.done || t.archived)
                            .map((t) => (
                              <div key={t.id} className="mt-3">
                                {t.title} · {t.done ? "Completed" : "Archived"}
                                <Outputs s={s} t={t} />
                              </div>
                            ))}
                        </details>
                        <details className="panel mt-4">
                          <summary>Routine decisions</summary>
                          {s.tasks
                            .filter((t) => t.decisions?.length)
                            .map((t) => (
                              <div className="row" key={t.id}>
                                {t.title} · {t.original}
                                {t.decisions?.map((x, i) => (
                                  <p key={i}>
                                    {local(x.at)} · {x.action}{" "}
                                    {x.to && local(x.to)}
                                  </p>
                                ))}
                              </div>
                            ))}
                        </details>
                      </>
                    ),
                  },
                ]}
              />
            </>
          )}
          {page === "Routines" && (
            <Routines
              s={s}
              send={send}
              edit={editRoutine}
              postpone={postpone}
            />
          )}
          {page === "Goals" && (
            <Goals
              s={s}
              now={now}
              send={send}
              error={error}
              clear={() => fail("")}
            />
          )}
          {page === "Settings" && (
            <Settings
              s={s}
              send={send}
              restore={async (file) => {
                try {
                  const payload = JSON.parse(await file.text());
                  const parsed = State.parse(payload.state);
                  if (
                    confirm(
                      "Replace all records with " +
                        parsed.tasks.length +
                        " tasks and " +
                        parsed.days.length +
                        " days?",
                    ) &&
                    (await save(payload, "restore"))
                  )
                    location.reload();
                } catch {
                  fail("Invalid KiranOS export");
                }
              }}
            />
          )}
        </div>
      </main>
      {message && <Notification toast>{message}</Notification>}
      {modal && (
        <Modal
          key={modal}
          title={
            (
              {
                unexpected: "Unexpected activity",
                routine: "Routine template",
                output: "Log output",
                postpone: "Review occurrence",
                task: task ? "Edit task" : "New task",
                day: "Edit day",
                correct: "Correct actual time",
                remaining: "Remaining focus time",
                plan: "Review proposed plan",
                close: "Close execution day",
              } as Record<string, string>
            )[modal]
          }
          close={close}
        >
          {modal === "unexpected" && <Unexpected send={send} />}
          {modal === "routine" && routine && (
            <RoutineForm s={s} r={routine} send={send} />
          )}
          {modal === "output" && task && (
            <OutputForm s={s} t={task} send={send} />
          )}
          {modal === "postpone" && task && (
            <Postpone
              s={s}
              t={task}
              send={send}
              revise={
                s.routines.some((r) => r.id === task.routine && !r.archived)
                  ? () =>
                      editRoutine(
                        s.routines.find((r) => r.id === task.routine)!,
                      )
                  : undefined
              }
            />
          )}
          {modal === "day" && <DayForm s={s} day={d} send={send} />}
          {modal === "task" && (
            <TaskForm
              seed={seed}
              s={s}
              task={task}
              inbox={page === "Inbox"}
              send={send}
            />
          )}
          {modal === "correct" && session && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                send({
                  type: "correct",
                  id: session.id,
                  seconds: Number(f.get("min")) * 60 + Number(f.get("sec")),
                });
              }}
            >
              <p>
                Replace this session’s elapsed time. The original stays in
                history.
              </p>
              <div className="flex gap-3 mt-3">
                <label>
                  Minutes
                  <input
                    name="min"
                    type="number"
                    required
                    min="0"
                    defaultValue={Math.floor(elapsed(session, now) / 60)}
                  />
                </label>
                <label>
                  Seconds
                  <input
                    name="sec"
                    type="number"
                    required
                    min="0"
                    max="59"
                    defaultValue={elapsed(session, now) % 60}
                  />
                </label>
              </div>
              <Submit>Save correction</Submit>
            </form>
          )}
          {modal === "close" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send({
                  type: "close",
                  at: parse(String(new FormData(e.currentTarget).get("at"))),
                });
              }}
            >
              <label>
                Actual sleep start · IST
                <input
                  name="at"
                  type="datetime-local"
                  defaultValue={local(now)}
                  required
                />
              </label>
              <p>Unfinished tasks remain in the backlog.</p>
              <Submit>Close day</Submit>
            </form>
          )}
          {modal === "remaining" && a && d && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const remaining = Number(
                  new FormData(e.currentTarget).get("remaining"),
                );
                setPreview({
                  ...propose(s, d, now, remaining),
                  at: now,
                  remaining,
                });
                show("plan");
              }}
            >
              <label>
                Minutes needed to finish
                <input
                  type="number"
                  required
                  min="1"
                  max="1440"
                  name="remaining"
                  defaultValue={Math.max(
                    1,
                    Math.ceil((a.allocation * 60 - elapsed(a, now)) / 60),
                  )}
                />
              </label>
              <p>The timer continues with its original allocation.</p>
              <Submit>Preview changes</Submit>
            </form>
          )}
          {modal === "plan" && d && preview && (
            <Review s={s} d={d} preview={preview} send={send} />
          )}
          {warning}
        </Modal>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
