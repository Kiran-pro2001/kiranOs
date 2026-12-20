import { test, expect, type Page } from "@playwright/test";
import { apply } from "../src/domain/actions";
import { empty } from "../src/domain/model";
import { date, parse } from "../src/domain/time";
import { starter } from "../src/domain/routines";
import { pack } from "../src/persistence/store";
const wake = parse("2027-01-04T07:00");
const now = wake + 3 * 3600 + 17 * 60 + 42;
function sample() {
  const s = empty();
  apply(
    s,
    {
      type: "day",
      value: {
        wake,
        sleep: wake - 28800,
        bed: wake + 16 * 3600,
        mode: "Founder",
        energy: 4,
      },
    },
    wake,
  );
  function add(
    title: string,
    goal: string,
    priority: string,
    minutes: number,
    offset?: number,
    steps: string[] = [],
  ) {
    apply(
      s,
      {
        type: "task",
        value: {
          title,
          goal,
          priority,
          min: minutes,
          pref: minutes,
          max: minutes,
          scheduled: date(wake),
          fixed: offset ? atMinute(offset) : null,
          essential: false,
          deadline: null,
        },
        steps,
      },
      wake,
    );
    return s.tasks.at(-1)!.id;
  }
  function atMinute(offset: number) {
    return wake + offset * 60;
  }
  const a = add("Read The Mom Test", "Customer discovery", "P2", 30, 30);
  const b = add("Review interview notes", "Product research", "P1", 60, 75);
  const c = add(
    "Design the onboarding flow",
    "Product development",
    "P0",
    60,
    undefined,
    ["Map first visit", "Sketch key screens", "Test prototype"],
  );
  add("Pilot customer call", "Validation", "P1", 45, 270);
  add("Write a launch update", "Building in public", "P2", 45);
  add("Prepare outreach list", "Distribution", "P2", 60);
  for (const [title, n, category] of [
    ["Lunch break", 45, "Break"],
    ["Evening run", 45, "Fitness"],
  ] as const)
    apply(
      s,
      {
        type: "routine",
        value: starter(date(wake), title, {
          category,
          enabled: true,
          min: n,
          pref: n,
          max: n,
          time: category === "Break" ? "12:15" : "18:00",
        }),
      },
      wake,
    );
  for (const title of [
    "Explore pricing experiments",
    "Plan the next workshop",
    "Compare customer segments",
  ])
    apply(
      s,
      {
        type: "task",
        value: {
          title,
          goal: "Product strategy",
          priority: "P2",
          min: 15,
          pref: 30,
          max: 60,
          scheduled: null,
          fixed: null,
          deadline: null,
          essential: false,
        },
      },
      wake,
    );
  apply(s, { type: "approve", at: atMinute(180) }, atMinute(180));
  for (const [id, start, end] of [
    [a, 30, 60],
    [b, 75, 135],
  ] as const) {
    apply(s, { type: "start", id }, atMinute(start));
    apply(s, { type: "complete", id }, atMinute(end));
  }
  apply(s, { type: "start", id: c }, atMinute(180));
  apply(s, { type: "step", id: c, index: 0 }, now);
  return s;
}
async function inspect(page: Page) {
  const result = await page.evaluate(() => {
    const ctx = document.createElement("canvas").getContext("2d")!;
    function luminance(color: string) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const values = Array.from(ctx.getImageData(0, 0, 1, 1).data)
        .slice(0, 3)
        .map((n) => n / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
    }
    const failures: string[] = [];
    let min = Infinity;
    if (document.documentElement.scrollWidth > innerWidth)
      failures.push("Document overflow");
    for (const el of document.querySelectorAll<HTMLElement>(".shell *")) {
      if (
        !el.clientWidth ||
        !el.getClientRects().length ||
        el.matches("svg *,option,script")
      )
        continue;
      const style = getComputedStyle(el);
      if (
        el.scrollWidth > el.clientWidth + 2 &&
        !el.matches("input,textarea,select")
      )
        failures.push("Overflow " + el.tagName + "." + el.className);
      if (
        !Array.from(el.childNodes).some(
          (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
        )
      )
        continue;
      let bg: Element | null = el;
      while (bg && getComputedStyle(bg).backgroundColor === "rgba(0, 0, 0, 0)")
        bg = bg.parentElement;
      if (!bg) continue;
      const a = luminance(style.color),
        b = luminance(getComputedStyle(bg).backgroundColor);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      min = Math.min(min, ratio);
      if (ratio < 4.5)
        failures.push(
          el.innerText.slice(0, 35) + " contrast " + ratio.toFixed(2),
        );
    }
    return { failures, min };
  });
  return result;
}
test("design system across themes and viewports", async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(90000);
  expect(baseURL).toBe("http://127.0.0.1:4318");
  const replace = async (state: ReturnType<typeof empty>) => {
    const { revision } = await (await request.get("/api/state")).json();
    const r = await request.post("/api/restore", {
      headers: { Origin: baseURL! },
      data: { revision, command: pack(state) },
    });
    expect(r.ok()).toBeTruthy();
  };
  await replace(sample());
  try {
    await page.clock.setFixedTime(new Date(now * 1000));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("Pause").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const errors = new Set<string>();
    for (const theme of ["light", "dark"]) {
      if (theme === "dark") await button("Toggle theme").click();
      let min = Infinity;
      for (const [width, height] of [
        [1440, 900],
        [1366, 768],
        [820, 1180],
        [390, 844],
        [360, 800],
      ]) {
        await page.setViewportSize({ width, height });
        if (width <= 760)
          await expect(page.locator("nav span").first()).toBeVisible();
        for (const screen of [
          "Today",
          "Inbox",
          "History",
          "Settings",
          "Goals",
          "Calendar",
          "Routines",
        ]) {
          await button(screen).click();
          await page.mouse.move(0, 0);
          if (screen === "Today" || width === 1440)
            await page.screenshot({
              path:
                "test-results/" + screen + "-" + theme + "-" + width + ".png",
              fullPage: width < 960,
            });
          if (screen === "Today" && width === 1440) {
            await page.screenshot({
              path: "test-results/Today-" + theme + "-full.png",
              fullPage: true,
            });
          }
          if (screen === "Today")
            await expect(button("Pause")).toBeInViewport();
          if (screen === "Routines" && width === 390) {
            await button("New routine").click();
            const form = await inspect(page);
            for (const msg of form.failures)
              errors.add(theme + " routine drawer " + msg);
            await page.keyboard.press("Escape");
          }
          const result = await inspect(page);
          min = Math.min(min, result.min);
          for (const msg of result.failures)
            errors.add(theme + " " + width + " " + screen + " " + msg);
        }
      }
      console.log(theme, "minimum text contrast", min.toFixed(2));
      await page.setViewportSize({ width: 1366, height: 768 });
      await button("Today").click();
      await button("Collapse navigation").click();
      await page.screenshot({ path: "test-results/compact-" + theme + ".png" });
      await button("Expand navigation").click();
      await button("Edit day").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(button("Edit day")).toBeFocused();
      await button("Replan").click();
      await button("Preview changes").click();
      await expect(
        page.getByRole("dialog", { name: "Review proposed plan" }),
      ).toBeVisible();
      await page.screenshot({ path: "test-results/Replan-" + theme + ".png" });
      await page.keyboard.press("Escape");
      await page.getByLabel("Quick capture to inbox").fill(theme + " capture");
      await button("Save to inbox").click();
      await expect(page.getByLabel("Quick capture to inbox")).toHaveValue("");
      await page.reload();
      await button("Inbox").click();
      await expect(button(theme + " capture")).toBeVisible();
    }
    await button("History").click();
    await page.getByRole("tab", { name: "Execution days" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("tab", { name: "Tasks & routines" }),
    ).toHaveAttribute("aria-selected", "true");
    expect([...errors]).toEqual([]);
  } finally {
    await replace(empty());
  }
});
