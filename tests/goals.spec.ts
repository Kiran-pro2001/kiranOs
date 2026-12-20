import { test, expect } from "@playwright/test";
import { clock, local } from "../src/domain/time";
import { empty } from "../src/domain/model";
import { pack } from "../src/persistence/store";
test("create, link, measure and close a sprint, then review a draft product", async ({
  page,
  request,
  baseURL,
}) => {
  expect(baseURL).toBe("http://127.0.0.1:4318");
  const reset = async () => {
    const { revision } = await (await request.get("/api/state")).json();
    expect(
      (
        await request.post("/api/restore", {
          headers: { Origin: baseURL! },
          data: { revision, command: pack(empty()) },
        })
      ).ok(),
    ).toBeTruthy();
  };
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.locator('[name="' + name + '"]');
  await reset();
  try {
    await page.goto("/");
    const now = clock();
    await field("wake").fill(local(now - 3600));
    await field("bed").fill(local(now + 12 * 3600));
    await button("Open day").click();
    await button("Edit day").waitFor();
    await button("Goals").click();
    await button("New goal").click();
    await field("title").fill("Read for insight");
    await field("status").selectOption("Active");
    await field("target").fill("25");
    await field("unit").fill("pages");
    await button("Save goal").click();
    await button("Read for insight").waitFor();
    await button("Today").click();
    await button("Add task").last().click();
    await field("title").fill("Finish chapter");
    await page.getByText(/Linked goals/).click();
    await field("goalIds").check();
    await page.getByRole("dialog").getByText("Add task").click();
    await button("Log output").click();
    await field("quantity").fill("10");
    await button("Record output").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await button("Goals").click();
    await expect(page.getByText("10 / 25 pages")).toBeVisible();
    await page.screenshot({ path: "test-results/sprint.png" });
    await button("Read for insight").click();
    await expect(page.getByText("Outputs · 1")).toBeVisible();
    await page.keyboard.press("Escape");
    await button("Review sprint").click();
    await page
      .getByRole("dialog")
      .locator("select")
      .selectOption("Carry forward");
    await field("notes").fill("Continue tomorrow");
    await button("Close sprint").click();
    await button("Next period").click();
    await expect(page.getByText("0 / 15 pages")).toBeVisible();
    await page.getByLabel("Time horizon").selectOption("Quarterly");
    await button("Product template").click();
    await field("product").fill("Example concept");
    await button("Create drafts").click();
    await button("Example concept").click();
    await button("Review goal").click();
    await field("decision").selectOption("Pivot");
    await field("notes").fill("Experiment failed");
    await button("Save review").click();
    await expect(
      page.locator("summary").filter({ hasText: "Pivot" }),
    ).toBeVisible();
    await page.setViewportSize({ width: 360, height: 800 });
    await button("Toggle theme").click();
    await button("Market research").click();
    await button("Repeat as draft").click();
    await expect(field("title")).toHaveValue("Market research");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
  } finally {
    await reset();
  }
});
