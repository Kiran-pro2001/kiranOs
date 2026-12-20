import { test, expect } from "@playwright/test";
import { apply } from "../src/domain/actions";
import { empty } from "../src/domain/model";
import { date, parse, clock } from "../src/domain/time";
import { period, shift, blankGoal } from "../src/domain/goals";
import { starter } from "../src/domain/routines";
import { pack } from "../src/persistence/store";

test("plan, inspect, move and resize future work on a disposable calendar", async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(9000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(baseURL).toBe("http://127.0.0.1:4318");
  const reset = async (state: ReturnType<typeof empty>) => {
    const { revision } = await (await request.get("/api/state")).json();
    const response = await request.post("/api/restore", {
      headers: { Origin: baseURL! },
      data: { revision, command: pack(state) },
    });
    expect(response.ok()).toBeTruthy();
  };
  const now = clock(),
    s = empty();
  const first = shift(period("Weekly", date(now), s.settings.anchor).start, 7);
  const on = (i: number) => shift(first, i);
  const at = (i: number, time: string) => parse(on(i) + "T" + time);
  const base = {
    wake: "08:00",
    bed: "22:00",
    recovery: 60,
    energy: 4,
    dates: [],
    holds: [],
  };
  for (const [mode, weekdays] of [
    ["Founder", [1, 2, 4, 5]],
    ["Event", [3]],
    ["Weekend", [6]],
    ["Recovery", [0]],
  ] as const)
    apply(
      s,
      {
        type: "profile",
        value: {
          ...base,
          mode,
          name: mode,
          weekdays,
          holds:
            mode === "Event"
              ? [{ title: "Founder summit", start: "10:00", minutes: 360 }]
              : [],
        },
      },
      now,
    );
  apply(
    s,
    {
      type: "routine",
      value: starter(first, "Evening walk", {
        enabled: true,
        time: "19:00",
        min: 30,
        pref: 30,
        max: 30,
        category: "Fitness",
      }),
    },
    now,
  );
  apply(
    s,
    {
      type: "goal",
      value: {
        ...blankGoal("Weekly", first, s.settings.anchor),
        title: "Customer discovery",
        status: "Active",
        target: 8,
        unit: "interviews",
        minutesPerUnit: 45,
      },
    },
    now,
  );
  for (const [i, title, hour, minutes, fixed] of [
    [0, "Prototype review", "09:00", 60, false],
    [0, "Customer call", "13:00", 45, true],
    [1, "Onboarding flow", "10:00", 120, false],
    [1, "Design critique", "15:00", 30, true],
    [2, "Follow up", "17:00", 30, false],
    [3, "Market research", "09:30", 90, false],
    [3, "Write launch post", "14:00", 45, false],
    [4, "Beta interviews", "11:00", 90, true],
    [4, "Sprint review", "16:00", 45, false],
    [5, "Trail run", "09:00", 60, true],
    [6, "Family lunch", "12:00", 90, true],
  ] as const)
    apply(
      s,
      {
        type: "task",
        value: {
          title,
          scheduled: on(i),
          min: 15,
          pref: minutes,
          max: 180,
          priority: "P1",
          category: "Product",
          goal: "",
          goalIds: title === "Beta interviews" ? [s.goals[0].id] : [],
          fixed: fixed ? at(i, hour) : null,
          slot: fixed ? null : at(i, hour),
          essential: false,
          deadline: null,
        },
      },
      now,
    );
  await reset(s);
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.locator('[name="' + name + '"]');
  const cell = (n: number) => page.locator('[data-date="' + on(n) + '"]');
  const calendar = async () => {
    await btn("Calendar").click();
    await page.getByLabel("Calendar date").fill(first);
    await cell(0).waitFor();
  };
  try {
    await page.goto("/");
    await calendar();
    await page.evaluate(() => document.fonts.ready);
    for (const theme of ["light", "dark"]) {
      if (theme === "dark") await btn("Toggle theme").click();
      for (const [width, height] of [
        [1366, 768],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        for (const v of ["Week", "Day", "Month"]) {
          await btn(v).click();
          await page.mouse.move(0, 0);
          await expect(page.locator(".calBoard")).toBeVisible();
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width);
          if (v !== "Month" || width === 1366)
            await page.screenshot({
              path:
                "test-results/Calendar-" +
                v +
                "-" +
                theme +
                "-" +
                width +
                ".png",
              fullPage: true,
              animations: "disabled",
            });
        }
        await btn("Week").click();
        await page.getByLabel("Filter category").selectOption("Fitness");
        await expect(
          page.getByText("Prototype review", { exact: true }),
        ).toHaveCount(0);
        await page.getByLabel("Filter category").selectOption("");
      }
    }
    await page.setViewportSize({ width: 1366, height: 900 });
    await cell(0)
      .locator(".entryBody")
      .filter({ hasText: "Prototype review" })
      .dragTo(cell(1));
    await expect(field("scheduled")).toHaveValue(on(1));
    await expect(field("slot")).toHaveValue(on(1) + "T09:00");
    await btn("Save changes").click();
    await expect(cell(1)).toContainText("Prototype review");
    const grip = btn("Resize Prototype review");
    await grip.scrollIntoViewIfNeeded();
    const box = (await grip.boundingBox())!;
    await page.mouse.move(box.x + 8, box.y + 8);
    await page.mouse.down();
    await page.mouse.move(box.x + 8, box.y - 7, { steps: 4 });
    await page.mouse.up();
    await expect(field("pref")).toHaveValue("45");
    await btn("Save changes").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await btn("Add on " + first).click();
    await field("title").fill("Partner meeting");
    await field("fixed").fill(first + "T13:15");
    await field("preparation").fill("15");
    await expect(page.getByText("Overlaps Customer call")).toBeVisible();
    await btn("Find suitable times").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: new RegExp(first + " ") })
      .first()
      .click();
    await btn("Approve schedule").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await calendar();
    await expect(cell(0)).toContainText("Partner meeting");
    await btn("Templates").click();
    await page
      .getByRole("combobox", { name: "Mode", exact: true })
      .selectOption("Job");
    await field("estimateWake").fill("07:00");
    await field("estimateBed").fill("23:00");
    await btn("Include " + first).click();
    await btn("Save template").click();
    await expect(cell(0)).toContainText("Job");
    await page.setViewportSize({ width: 390, height: 844 });
    await btn("Inbox").click();
    await page
      .getByLabel("Quick capture to inbox")
      .fill("Prepare a discussion");
    await btn("Schedule quick capture").click();
    await expect(field("title")).toHaveValue("Prepare a discussion");
    await field("earliest").fill(first);
    await field("preferredDate").fill(on(3));
    await btn("Find suitable times").click();
    await btn("Reject").click();
    await expect(field("scheduled")).toHaveValue("");
    await field("max").fill("1200");
    await field("pref").fill("900");
    await field("min").fill("900");
    await page.getByText("Scheduling and outcomes", { exact: true }).click();
    await field("split").check();
    await btn("Find suitable times").click();
    await page.getByRole("button", { name: /Use .* linked blocks/ }).click();
    await btn("Approve schedule").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const saved = await (await request.get("/api/state")).json();
    const parts = saved.state.tasks.filter(
      (t: { series?: string }) => t.series,
    );
    expect(parts.length).toBeGreaterThan(1);
    expect(
      parts.reduce((n: number, t: { pref: number }) => n + t.pref, 0),
    ).toBe(900);
  } finally {
    await reset(empty());
  }
});
