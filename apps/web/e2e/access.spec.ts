import { expect, test, type Page } from "@playwright/test";
import { click, region, startTwoPlayers, watchErrors } from "./helpers";

test.beforeEach(({ page }) => watchErrors(page));

async function toPlan(page: Page) {
  await startTwoPlayers(page);
  for (const who of ["Azure", "Crimson"]) { await click(page, `I am ${who}. Show my side`); await click(page, "Lock placement"); }
  for (const who of ["Azure", "Crimson"]) { await click(page, `I am ${who}. Show my side`); await click(page, "Continue without missions"); }
  await click(page, /^I am Azure/);
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("a turn with the keyboard only (U7)", async ({ page }) => {
  await toPlan(page);
  for (let i = 0; i < 40 && (await page.evaluate(() => document.activeElement?.getAttribute("data-region"))) !== "A1"; i++) await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight"); // Azure Court to Stone Gate
  await expect(region(page, "A4")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("orders")).toContainText("Army, strength 4");
  await page.keyboard.press("ArrowRight");
  const target = await page.evaluate(() => document.activeElement!.getAttribute("data-region")!);
  expect(["N2", "N3", "N4"]).toContain(target);
  await region(page, "N3").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".arrow")).toHaveCount(1);
  for (let i = 0; i < 60 && (await page.evaluate(() => document.activeElement?.textContent)) !== "Lock orders"; i++) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("h1")).toHaveText("Pass to Crimson");
});

test("200% text stays usable", async ({ page }) => {
  await page.goto("/");
  await click(page, "Settings");
  await page.getByText("200%").click();
  await click(page, "Back");
  await toPlan(page);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await region(page, "A2").click();
  await expect(page.getByRole("button", { name: "Lock orders" })).toBeEnabled();
  await page.getByRole("button", { name: "Lock orders" }).click();
  await expect(page.locator("h1")).toHaveText("Pass to Crimson");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

for (const [name, width, height] of [["tablet upright", 820, 1180], ["tablet sideways", 1180, 820]] as const) {
  test(`${name}: nothing is cut off`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await toPlan(page);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await region(page, "A4").click();
    await region(page, "N3").click();
    await expect(page.locator(".arrow")).toHaveCount(1);
  });
}

test("reduced motion setting is applied", async ({ page }) => {
  await page.goto("/");
  await click(page, "Settings");
  await page.getByText("Reduce motion").click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
});

test("no text is missing from the language file", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Rules", "Settings", "Tutorial", /^Skirmish/, "New game"]) {
    await click(page, name);
    expect(await page.locator("body").innerText()).not.toMatch(/\b[a-z]+\.[a-z]+[A-Za-z.]*\b|\{\w+\}/);
    await click(page, "Back");
  }
});
