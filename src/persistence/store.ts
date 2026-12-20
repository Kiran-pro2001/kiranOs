import { upgradeReferences, validateGoals } from "../domain/goalActions";
import Database from "better-sqlite3";
import {
  mkdirSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { State, empty } from "../domain/model";
import { apply } from "../domain/actions";
import { date, clock } from "../domain/time";
import { z } from "zod";
const sources = ["routines", "tasks", "outputs", "sessions"] as const;
const tables = [
  "profiles",
  "goals",
  "reviews",
  "days",
  "routines",
  "tasks",
  "sessions",
  "plans",
  "outputs",
] as const;
export const migrations = [
  `
 CREATE TABLE profile(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, settings TEXT NOT NULL CHECK(json_valid(settings)));
 CREATE TABLE days(id TEXT PRIMARY KEY, body TEXT NOT NULL CHECK(json_valid(body)));
 CREATE UNIQUE INDEX open_day ON days((1)) WHERE json_extract(body,'$.closed') IS NULL;
 CREATE TABLE tasks(id TEXT PRIMARY KEY, body TEXT NOT NULL CHECK(json_valid(body)));
 CREATE TABLE sessions(id TEXT PRIMARY KEY, body TEXT NOT NULL CHECK(json_valid(body)),
 day TEXT GENERATED ALWAYS AS (json_extract(body,'$.day')) REFERENCES days(id),
 task TEXT GENERATED ALWAYS AS (json_extract(body,'$.task')) REFERENCES tasks(id));
 CREATE UNIQUE INDEX open_session ON sessions((1)) WHERE json_extract(body,'$.end') IS NULL;
 CREATE TABLE plans(id TEXT PRIMARY KEY, body TEXT NOT NULL CHECK(json_valid(body)),
 day TEXT GENERATED ALWAYS AS (json_extract(body,'$.day')) REFERENCES days(id));
`,
  `CREATE TABLE routines(id TEXT PRIMARY KEY, body TEXT NOT NULL CHECK(json_valid(body)));
CREATE TABLE outputs(id TEXT PRIMARY KEY,body TEXT NOT NULL CHECK(json_valid(body)),task TEXT GENERATED ALWAYS AS (json_extract(body,'$.task')) REFERENCES tasks(id));
CREATE UNIQUE INDEX occurrence ON tasks(json_extract(body,'$.routine'),json_extract(body,'$.original')) WHERE json_extract(body,'$.routine') IS NOT NULL;`,
  `CREATE TABLE goals(id TEXT PRIMARY KEY,body TEXT NOT NULL CHECK(json_valid(body)),
 parent TEXT GENERATED ALWAYS AS (json_extract(body,'$.parent')) REFERENCES goals(id) DEFERRABLE INITIALLY DEFERRED);
 CREATE INDEX goal_parent ON goals(parent);
 CREATE TABLE reviews(id TEXT PRIMARY KEY,body TEXT NOT NULL CHECK(json_valid(body)));
 CREATE UNIQUE INDEX closed_cycle ON reviews(json_extract(body,'$.start')) WHERE json_extract(body,'$.kind')='Sprint';
 ` +
    sources
      .map(
        (source) => `
 CREATE TABLE ${source}_goals(source TEXT REFERENCES ${source}(id) ON DELETE CASCADE, goal TEXT REFERENCES goals(id),PRIMARY KEY(source,goal));
 CREATE INDEX ${source}_by_goal ON ${source}_goals(goal);
 `,
      )
      .join(""),
  `CREATE TABLE profiles(id TEXT PRIMARY KEY,body TEXT NOT NULL CHECK(json_valid(body)));
  CREATE INDEX execution_date ON tasks(json_extract(body,'$.scheduled'));
  CREATE UNIQUE INDEX external_event ON tasks(json_extract(body,'$.external.provider'),json_extract(body,'$.external.calendar'),json_extract(body,'$.external.event')) WHERE json_extract(body,'$.external.event') IS NOT NULL;`,
];
const checksum = (state: unknown) =>
  createHash("sha256")
    .update(
      JSON.stringify(state, (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(
              Object.entries(v).sort(([a], [b]) => a.localeCompare(b)),
            )
          : v,
      ),
    )
    .digest("hex");
export function pack(state: State) {
  return { version: 4, created: clock(), state, checksum: checksum(state) };
}
export function unpack(data: unknown) {
  const file = z
    .object({
      version: z.union([
        z.literal(1),
        z.literal(2),
        z.literal(3),
        z.literal(4),
      ]),
      state: z.unknown(),
      checksum: z.string(),
    })
    .parse(data);
  const s = State.parse(file.state);
  if (checksum(file.state) !== file.checksum)
    throw Error("Export checksum mismatch");
  for (const table of tables)
    if (new Set(s[table].map((v) => v.id)).size !== s[table].length)
      throw Error("Duplicate records");
  if (
    s.tasks.some(
      (t) => t.routine && !s.routines.some((r) => r.id === t.routine),
    ) ||
    s.outputs.some((o) => !s.tasks.some((t) => t.id === o.task)) ||
    s.days.some((d) => d.closed && d.closed <= d.wake) ||
    s.sessions.some(
      (a) =>
        !s.days.some((d) => d.id === a.day && (a.end || !d.closed)) ||
        !s.tasks.some((t) => t.id === a.task) ||
        (a.end && (a.running || a.end < a.start)),
    ) ||
    s.plans.some((p) =>
      p.blocks.some(
        (b) => b.end <= b.start || !s.tasks.some((t) => t.id === b.task),
      ),
    )
  )
    throw Error("Inconsistent history");
  if (file.version < 3) upgradeReferences(s, clock());
  validateGoals(s);
  return s;
}
export function openStore(dir: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new Database(join(dir, "kiran.sqlite"));
  db.pragma("foreign_keys=ON");
  db.pragma("journal_mode=WAL");
  const version = Number(db.pragma("user_version", { simple: true }));
  if (version > migrations.length) throw Error("Unsupported database version");
  if (version > 0 && version < migrations.length) {
    const copy = join(
      dir,
      "before-migration-v" + version + "-" + crypto.randomUUID() + ".sqlite",
    );
    db.prepare("VACUUM INTO ?").run(copy);
    const verify = new Database(copy, { readonly: true });
    try {
      if (verify.pragma("integrity_check", { simple: true }) !== "ok")
        throw Error("Migration backup failed");
    } finally {
      verify.close();
    }
  }
  db.transaction(() => {
    for (let i = version; i < migrations.length; i++) {
      db.exec(migrations[i]);
      db.pragma("user_version=" + (i + 1));
    }
    db.prepare("INSERT OR IGNORE INTO profile VALUES(1,0,?)").run(
      JSON.stringify(empty().settings),
    );
    if (version > 0 && version < 3) {
      const { state } = read();
      upgradeReferences(state, clock());
      validateGoals(state);
      State.parse(state);
      persist(state);
    }
    if (version > 0 && version < migrations.length) {
      State.parse(read().state);
      if (
        (db.pragma("foreign_key_check") as unknown[]).length ||
        db.pragma("integrity_check", { simple: true }) !== "ok"
      )
        throw Error("Migration verification failed");
    }
  })();
  function persist(s: State) {
    for (const table of tables) {
      const write = db.prepare(
        "INSERT INTO " +
          table +
          " VALUES(?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body WHERE body<>excluded.body",
      );
      for (const item of s[table]) write.run(item.id, JSON.stringify(item));
    }

    for (const source of sources) {
      const remove = db.prepare(
        "DELETE FROM " +
          source +
          "_goals WHERE source=? AND goal NOT IN (SELECT value FROM json_each(?))",
      );
      const link = db.prepare(
        "INSERT OR IGNORE INTO " + source + "_goals VALUES(?,?)",
      );
      for (const row of s[source]) {
        remove.run(row.id, JSON.stringify(row.goalIds ?? []));
        for (const goal of row.goalIds ?? []) link.run(row.id, goal);
      }
    }
  }
  function read() {
    const profile = db.prepare("SELECT * FROM profile").get() as {
      revision: number;
      settings: string;
    };
    const s = empty();
    s.settings = JSON.parse(profile.settings);
    for (const table of tables) {
      const rows = db
        .prepare("SELECT body FROM " + table + " ORDER BY rowid")
        .all() as { body: string }[];
      Object.assign(s, { [table]: rows.map((r) => JSON.parse(r.body)) });
    }
    return { revision: profile.revision, state: s };
  }
  const folder = join(dir, "backups");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  function snapshot(s: State, name: string) {
    const path = join(folder, name + ".json");
    writeFileSync(path + ".tmp", JSON.stringify(pack(s)), { mode: 0o600 });
    unpack(JSON.parse(readFileSync(path + ".tmp", "utf8")));
    renameSync(path + ".tmp", path);
  }
  let backupError = false;
  function daily(now = clock()) {
    try {
      const { state, revision } = read();
      if (!revision) return;
      const files = readdirSync(folder).filter((f) =>
        /^daily-\d{4}-\d\d-\d\d\.json$/.test(f),
      );
      const name = "daily-" + date(now);
      if (!files.includes(name + ".json")) snapshot(state, name);
      for (const f of files)
        if (f.slice(6, 16) < date(now - (state.settings.retention - 1) * 86400))
          unlinkSync(join(folder, f));
      backupError = false;
    } catch {
      backupError = true;
    }
  }
  const save = db.transaction(
    (revision: number, command: unknown, now = clock(), restore = false) => {
      const existing = read();
      if (existing.revision !== revision)
        throw Error("Data changed in another tab. Refresh before saving.");
      const s = restore ? unpack(command) : existing.state;
      if (restore) {
        snapshot(existing.state, "before-restore-" + crypto.randomUUID());
        for (const table of [...tables].reverse())
          db.exec("DELETE FROM " + table);
      } else apply(s, command, now);
      persist(s);
      db.prepare("UPDATE profile SET revision=revision+1,settings=?").run(
        JSON.stringify(s.settings),
      );
      return read();
    },
  );
  return {
    read,
    save,
    daily,
    backupError: () => backupError,
    close: () => db.close(),
  };
}
