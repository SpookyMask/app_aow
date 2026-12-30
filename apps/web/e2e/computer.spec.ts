import { expect, test } from "@playwright/test";
import { click, randomFrom, step, watchErrors } from "./helpers";

for (const [level, seed] of [["Student", 5], ["General", 6], ["Master", 7]] as const) {
  test(`a whole game against the computer: ${level}`, async ({ page }) => {
    test.setTimeout(150_000);
    watchErrors(page);
    // Times each decision, from the question to the answer.
    await page.addInitScript(() => {
      const times: number[] = [];
      const Original = window.Worker;
      window.Worker = class extends Original {
        postMessage(message: unknown) {
          const from = performance.now();
          this.addEventListener("message", () => times.push(performance.now() - from), { once: true });
          super.postMessage(message);
        }
      };
      Object.assign(window, { times });
    });
    await page.goto(`/?seed=${seed}`);
    await click(page, "New game");
    await page.getByText(level, { exact: true }).click();
    await click(page, "Start game");
    const random = randomFrom(seed);
    for (let i = 0; i < 1500 && !(await page.locator(".final").isVisible()); i++) {
      expect(await step(page, random)).not.toContain("Pass to"); // One person, so nothing to hide.
    }
    await expect(page.locator(".final h1")).toHaveText(/wins|draw/);
    const times = await page.evaluate(() => (window as unknown as { times: number[] }).times);
    expect(times.length).toBeGreaterThan(10);
    console.log(level, "slowest decisions in ms:", times.sort((a, b) => b - a).slice(0, 5).map(Math.round).join(", "));
    expect(times[0]).toBeLessThan(3000); // The limit per phase.
  });
}
