import express from "express";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { ZodError } from "zod";
import { openStore, pack } from "../persistence/store";
process.umask(0o077);
const port = Number(process.env.PORT || 4317);
const dir = resolve(
  process.env.KIRANOS_HOME || join(homedir(), ".local", "share", "kiran-os"),
);
const store = openStore(dir);
store.daily();
setInterval(() => store.daily(), 60000).unref();
const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  const host = req.headers.host;
  if (
    !["127.0.0.1:" + port, "localhost:" + port].includes(host ?? "") ||
    (req.method !== "GET" &&
      (req.headers.origin !== "http://" + host || !req.is("application/json")))
  ) {
    res.sendStatus(403);
    return;
  }
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'; object-src 'none'",
  );
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "50mb" }));
app.get("/api/state", (_, res) =>
  res.json({ ...store.read(), backupError: store.backupError() }),
);
app.get("/api/export", (_, res) =>
  res.attachment("kiranos-export.json").json(pack(store.read().state)),
);
app.post("/api/:action", (req, res) => {
  try {
    if (!["save", "restore"].includes(req.params.action))
      throw Error("Unknown command");
    const data = store.save.immediate(
      req.body.revision,
      req.body.command,
      undefined,
      req.params.action === "restore",
    );
    store.daily();
    res.json({ ...data, backupError: store.backupError() });
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues[0].message
        : e instanceof Error && e.name === "Error"
          ? e.message
          : "Unable to save. Check disk space and data integrity.";
    res.status(400).json({ message });
  }
});
app.use(express.static("dist"));
app.listen(port, "127.0.0.1", () =>
  console.log("KiranOS · http://127.0.0.1:" + port + " · " + dir),
);
