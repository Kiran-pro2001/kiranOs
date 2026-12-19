import { test, expect } from "@playwright/test";
import { clock, local } from "../src/domain/time";
test("local Today lifecycle", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.locator('[name="' + name + '"]');
  const now = clock();
  await page.goto("/");
  await field("sleep").fill(local(now - 9 * 3600));
  await field("wake").fill(local(now - 3600));
  await field("bed").fill(local(now + 15 * 3600));
  await button("Open day").click();
  await button("Edit day").waitFor();
  const add = async (title: string) => {
    await button("Add task").last().click();
    await field("title").fill(title);
    await field("steps").fill("Interview\nSummarize");
    await page.getByRole("dialog").getByText("Add task").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  await add("Validate onboarding flow");
  await add("Review user interviews");
  await button("Replan").click();
  await button("Approve plan").click();
  await button("Start focus").click();
  await button("Pause").waitFor();
  await page.reload();
  await button("Pause").click();
  await button("Resume").waitFor();
  await button("Correct time").click();
  await field("min").fill("40");
  await button("Save correction").click();
  await expect(page.getByText("OVERTIME", { exact: true })).toBeVisible();
  await button("Resume").click();
  await button("Pause").waitFor();
  await page.getByText("0/2", { exact: true }).first().click();
  await page.getByLabel("Interview", { exact: true }).click();
  await expect(page.getByLabel("Interview", { exact: true })).toBeChecked();
  await expect(page.getByText("1/2", { exact: true })).toBeVisible();
  await button("Replan").click();
  await field("remaining").fill("15");
  await button("Preview changes").click();
  await button("Approve plan").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("OVERTIME", { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/today.png" });
  await button("Finish").click();
  await expect(page.getByText("1 of 2 complete")).toBeVisible();
  await page.getByLabel("Quick capture to inbox").fill("Prepare lecture");
  await button("Save to inbox").click();
  await page.locator("nav button").filter({ hasText: "Inbox" }).click();
  await button("Prepare lecture").click();
  await field("title").fill("Read lecture notes");
  await button("Save changes").click();
  await button("Read lecture notes").click();
  page.on("dialog", (dialog) => dialog.accept());
  await button("Archive task").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("Today").click();
  await button("Toggle theme").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".dark")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await button("Settings").click();
  const download = page.waitForEvent("download");
  await page.getByText("Export JSON").click();
  const file = await (await download).path();
  const response = page.waitForResponse("**/api/restore");
  await page.locator("input[type=file]").setInputFiles({
    name: "sample.json",
    mimeType: "application/json",
    buffer: await import("node:fs/promises").then((m) => m.readFile(file)),
  });
  expect((await response).ok()).toBeTruthy();
});

import { pack } from "../src/persistence/store";
import { empty } from "../src/domain/model";
test("routine lifecycle, output and interruption on Today", async ({
  page,
  request,
  baseURL,
}) => {
  const current = await (await request.get("/api/state")).json();
  const restore = await request.post("/api/restore", {
    headers: { Origin: baseURL! },
    data: { revision: current.revision, command: pack(empty()) },
  });
  expect(restore.ok()).toBeTruthy();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.locator('[name="' + name + '"]');
  const now = clock();
  await page.goto("/");
  await field("wake").fill(local(now - 3600));
  await field("bed").fill(local(now + 12 * 3600));
  await button("Open day").click();
  await button("Edit day").waitFor();
  await button("Routines").click();
  await button("Book reading").click();
  await field("title").fill("Read a chapter");
  await field("enabled").check();
  await button("Save routine").click();
  await button("Edit routine").click();
  await field("title").fill("New title");
  await button("Save routine").click();
  await button("New title").waitFor();
  await button("Today").click();
  await page.reload();
  await expect(button("Read a chapter")).toHaveCount(1);
  await button("Replan").click();
  await page.getByLabel("Lock", { exact: true }).check();
  await button("Approve plan").click();
  await expect(page.getByText(/pinned ·/)).toBeVisible();
  await button("Log output").click();
  await field("quantity").fill("13");
  await field("followup").fill("Apply lesson");
  await button("Record output").click();
  await expect(page.getByText("13 / 25 pages")).toBeVisible();
  await button("Postpone").click();
  await page.getByLabel("Decision").selectOption("Skip");
  await button("Skip occurrence").click();
  await expect(button("Read a chapter")).toHaveCount(0);
  await button("Interruption").click();
  await field("title").fill("Unexpected meeting");
  await button("Record interruption").click();
  await expect(button("Unexpected meeting")).toBeVisible();
  await button("Routines").click();
  await button("Disable").click();
  await button("Enable").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "test-results/routines.png" });
});
