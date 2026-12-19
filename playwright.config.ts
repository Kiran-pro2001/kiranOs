import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const baseURL = "http://127.0.0.1:4318";
export default defineConfig({
  testDir: "tests",
  workers: 1, // One disposable service shared by the browser workflows.
  testMatch: "**/*.spec.ts",
  timeout: 30000,
  use: { channel: "chrome", baseURL, viewport: { width: 1366, height: 900 } },
  webServer: {
    command: "npm start",
    env: {
      PORT: "4318",
      KIRANOS_HOME: mkdtempSync(join(tmpdir(), "kiran-browser-")),
    },
    url: baseURL,
  },
});
