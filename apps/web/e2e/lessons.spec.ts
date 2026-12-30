import { expect, test } from "@playwright/test";
import { click, region, watchErrors } from "./helpers";

test.beforeEach(async ({ page }) => {
  watchErrors(page);
  await page.goto("/");
  await click(page, "Tutorial");
});
const hint = "[data-testid=hint]";

test("lesson 1: take land intact", async ({ page }) => {
  await click(page, /^Lesson 1/);
  await click(page, "Continue without missions");
  await expect(page.locator(hint)).toContainText("step 2 of 2");
  await region(page, "A2").click();
  await region(page, "N2").click();
  await page.getByText("Envoy", { exact: true }).click();
  await click(page, "Lock orders");
  await expect(page.locator("h1")).toHaveText("Lesson complete");
  await click(page, "Next lesson");
  await expect(page.locator(hint)).toContainText("Lesson 2");
});

test("lesson 1: a wrong move can be tried again", async ({ page }) => {
  await click(page, /^Lesson 1/);
  await click(page, "Continue without missions");
  await click(page, "Lock orders");
  await expect(page.locator("h1")).toHaveText("End of the lesson");
  await click(page, "Try again");
  await expect(page.locator(hint)).toContainText("step 1");
});

test("lesson 2: battle", async ({ page }) => {
  await click(page, /^Lesson 2/);
  await click(page, "Continue without missions");
  await click(page, "Lock orders");
  await expect(page.locator(hint)).toContainText("step 3 of 3");
  await page.locator("input[name=direct][value=holdLine]").check();
  await page.locator("input[name=indirect][value=ambush]").check();
  await click(page, "Lock tactics");
  // 5 + 2 + 3 + 1 for Hills against 5.
  await expect(page.locator("[data-side=A] [data-power]")).toHaveText("11");
  await expect(page.locator("[data-side=B] [data-power]")).toHaveText("5");
  await click(page, "Continue");
  await expect(page.locator("h1")).toHaveText("Lesson complete");
});

test("lesson 3: upkeep", async ({ page }) => {
  await click(page, /^Lesson 3/);
  await click(page, "Continue without missions");
  await expect(page.getByTestId("verdict")).toContainText("Upkeep of 3 cannot be paid");
  await region(page, "N3").click();
  await region(page, "A4").click();
  await expect(page.getByTestId("verdict")).not.toHaveClass(/problem/);
  await click(page, "Lock orders");
  await expect(page.locator("h1")).toHaveText("Lesson complete");
});

test("lesson 4: spies and decoys", async ({ page }) => {
  await click(page, /^Lesson 4/);
  await region(page, "N3").click();
  await region(page, "N2").click();
  await click(page, "Send spies");
  await region(page, "N3").click();
  await expect(page.getByTestId("enemy")).toContainText("Reported: decoy");
  await region(page, "A4").click();
  await region(page, "N3").click();
  await click(page, "Lock orders");
  await expect(page.locator("h1")).toHaveText("Lesson complete");
});

test("skirmish between two people", async ({ page }) => {
  await page.goto("/?seed=8");
  await click(page, /^Skirmish/);
  await page.getByText("Second player on this computer").click();
  await click(page, "Start battle");
  for (const who of ["Azure", "Crimson"]) { await click(page, `I am ${who}. Show my side`); await click(page, "Scout the enemy"); }
  for (const who of ["Azure", "Crimson"]) { await click(page, `I am ${who}. Show my side`); await click(page, "Lock tactics"); }
  await expect(page.locator("[data-power]")).toHaveCount(2);
  await expect(page.getByText(/^Battles won/)).toContainText("1");
  await click(page, "Another battle");
  await expect(page.locator("h1")).toHaveText("Pass to Azure");
});
