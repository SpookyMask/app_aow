import { expect, test } from "@playwright/test";
import { click, randomFrom, region, startTwoPlayers, step, watchErrors } from "./helpers";

test.beforeEach(({ page }) => watchErrors(page));

for (const seed of [5, 6, 7]) {
  test(`two players finish a whole game (seed ${seed})`, async ({ page }) => {
    await startTwoPlayers(page, seed);
    const random = randomFrom(seed);
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      if (await page.locator(".final").isVisible()) break;
      seen.add((await step(page, random)).replace(/ .*/, ""));
    }
    await expect(page.locator(".final h1")).toHaveText(/wins|draw/);
    await expect(page.locator("[data-score=A]")).toHaveText(/^\d+$/);
    expect([...seen]).toEqual(expect.arrayContaining(["Pass", "Place", "Spies", "Plan", "Season"]));
  });
}

test("the pass page hides every secret (U6)", async ({ page }) => {
  await startTwoPlayers(page);
  await click(page, /^I am Azure/);
  await click(page, "Lock placement");
  await expect(page.locator("h1")).toHaveText("Pass to Crimson");
  await expect(page.locator(".map")).toHaveCount(0);
  await click(page, /^I am Crimson/);
  // During setup nothing of the enemy is on the map.
  await expect(page.locator(".piece-A")).toHaveCount(0);
  await click(page, "Lock placement");
  await click(page, /^I am Azure/);
  await expect(page.locator(".pieces .piece-B text")).toHaveText(["?", "?", "?", "?"]);
  await expect(region(page, "B4")).toHaveAttribute("aria-label", /enemy piece of unknown strength/);
});

test("orders: arrows, costs, undo, split and recruit (U1)", async ({ page }) => {
  await startTwoPlayers(page);
  for (const who of ["Azure", "Crimson"]) { await click(page, `I am ${who}. Show my side`); await click(page, "Lock placement"); }
  for (const who of ["Azure", "Crimson"]) { await click(page, `I am ${who}. Show my side`); await click(page, "Continue without missions"); }
  await click(page, /^I am Azure/);
  const verdict = page.getByTestId("verdict");
  await region(page, "A2").click();
  await region(page, "N2").click();
  await expect(page.locator(".arrow")).toHaveCount(1);
  await page.getByText("Take it intact for 2 supply").click();
  await expect(verdict).toContainText("Cost 2 of");
  await page.keyboard.press("Control+z");
  await expect(verdict).toContainText("Cost 0 of");
  await click(page, "Undo");
  await expect(page.locator(".arrow")).toHaveCount(0);
  // Reading the rules keeps the plan.
  await region(page, "N1").click();
  await page.locator(".topbar").getByRole("button", { name: "Rules" }).click();
  await expect(page.getByRole("dialog")).toContainText("Forced March");
  await page.getByRole("dialog").getByRole("button", { name: "Back" }).first().click();
  await expect(page.locator(".arrow")).toHaveCount(1);
  await click(page, "Undo");
  await click(page, "Recruit +");
  await expect(page.locator(".piece-A text").filter({ hasText: "4" })).toHaveCount(2);
  await click(page, "Split the army");
  await expect(page.getByText("Parts of this army")).toBeVisible();
  // A decoy may not meet an army.
  await region(page, "A1").click(); // Moves the new part onto the decoy.
  await expect(verdict).toHaveClass(/problem/);
  await expect(page.getByRole("button", { name: "Lock orders" })).toBeDisabled();
});

test("a game continues after a reload, and notes stay", async ({ page }) => {
  await startTwoPlayers(page);
  for (const who of ["Azure", "Crimson"]) { await click(page, `I am ${who}. Show my side`); await click(page, "Lock placement"); }
  await click(page, /^I am Azure/);
  await region(page, "B4").click();
  await page.getByLabel("Your note on this piece").fill("probably decoy");
  await click(page, "Send spies");
  await page.reload();
  await click(page, /^Continue game/);
  await expect(page.locator("h1")).toHaveText("Pass to Crimson");
  await click(page, /^I am Crimson/);
  await expect(page.getByText("probably decoy")).toHaveCount(0);
  await click(page, "Continue without missions");
  await click(page, /^I am Azure/);
  await region(page, "B4").click();
  await expect(page.getByLabel("Your note on this piece")).toHaveValue("probably decoy");
  await expect(page.getByTestId("enemy")).toContainText("Reported: strength 4");
});

test("season report lists causes (U4)", async ({ page }) => {
  await startTwoPlayers(page);
  const random = () => 0.1; // Nobody marches.
  for (let i = 0; i < 40 && !(await page.getByRole("heading", { name: "Season 1 report" }).isVisible()); i++) await step(page, random);
  await expect(page.locator(".season-report")).toContainText("Income, Azure Court");
  await expect(page.locator(".season-report")).toContainText("Upkeep, Stone Gate");
});
