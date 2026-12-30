import { expect, type Page } from "@playwright/test";

/** Fails the test on any error in the page. Call once per test. */
export function watchErrors(page: Page): void {
  page.on("pageerror", (e) => { throw e; });
  page.on("console", (m) => { if (m.type() === "error") throw new Error(m.text()); });
}
export const click = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).first().click();
export const region = (page: Page, id: string) => page.locator(`[data-region=${id}]`);

export async function startTwoPlayers(page: Page, seed = 5): Promise<void> {
  await page.goto(`/?seed=${seed}`);
  await click(page, "New game");
  await page.getByText("Second player on this computer").click();
  await click(page, "Start game");
}

const HEADING = "h1, [data-phase] .bottom h2";
/** Handles whatever screen is shown with a simple action. Returns the heading. */
export async function step(page: Page, random: () => number): Promise<string> {
  const heading = (await page.locator(HEADING).first().innerText()).trim();
  const button = (name: string | RegExp) => page.getByRole("button", { name }).first();
  if (heading.startsWith("Pass to")) await button(/^I am/).click();
  else if (heading.startsWith("Place your armies")) await button("Lock placement").click();
  else if (/report/i.test(heading)) await button("Continue").click();
  else if (heading === "Spies") await button("Continue without missions").click();
  else if (heading === "Peace offer") await button("Refuse").click();
  else if (heading.startsWith("Battle at")) {
    if (await button("Open a way out").isVisible()) await button("Open a way out").click();
    else {
      const names = ["Press", "Harry", "Hold Line"];
      await page.locator("input[name=direct]").nth(Math.floor(random() * names.length)).check();
      await page.locator("input[name=indirect]").nth(Math.floor(random() * 3)).check();
      await button("Lock tactics").click();
    }
  } else if (heading === "Plan") {
    await plan(page, random);
    await button("Lock orders").click();
  } else if (heading.startsWith("The computer is thinking")) await page.waitForTimeout(100);
  else throw new Error(`Unknown screen: ${heading}`);
  return heading;
}

/** Marches some armies through the interface, as a player would. */
async function plan(page: Page, random: () => number): Promise<void> {
  const armies = await page.locator("[data-region][aria-label*='your army']").evaluateAll((n) => n.map((x) => x.getAttribute("data-region")!));
  for (const id of armies) {
    if (random() < 0.4) continue;
    await region(page, id).click();
    const targets = await page.locator(".region.target").evaluateAll((n) => n.map((x) => x.getAttribute("data-region")!));
    if (targets.length === 0) continue;
    await region(page, targets[Math.floor(random() * targets.length)]).click();
    const choice = page.locator("input[name=instruction]").nth(random() < 0.7 ? 0 : 1);
    if (await choice.isVisible()) await choice.check();
    if (await page.getByTestId("verdict").evaluate((n) => n.classList.contains("problem"))) {
      while (await page.getByRole("button", { name: "Undo" }).isEnabled()) await click(page, "Undo");
    }
    await page.keyboard.press("Escape");
  }
  await expect(page.getByRole("button", { name: "Lock orders" })).toBeEnabled();
}
export function randomFrom(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}
