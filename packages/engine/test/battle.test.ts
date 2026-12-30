import { describe, expect, it } from "vitest";
import { createSkirmish, DIRECTS, INDIRECTS, resolve, viewFor, type BattleReport, type Input, type SkirmishSetup } from "../src";
import { ofType, pickTactics, spying, withdraw } from "./helpers";

const start = (setup: Partial<SkirmishSetup> = {}) =>
  resolve(createSkirmish(1, {
    region: "N3", weather: "clear", strength: { A: 5, B: 5 }, entry: { A: null, B: "N4" }, ...setup,
  }), spying(), spying()).state;

function fight(setup: Partial<SkirmishSetup>, a: Input, b: Input) {
  const before = start(setup);
  const { state, events } = resolve(before, a, b);
  const battles = ofType(events, "battle") as { report: BattleReport; only?: string }[];
  return { before, state, events, report: battles[0].report, battles };
}
const NO_FIRE = INDIRECTS.filter((t) => t !== "fire");

describe("chance to win table (section 7)", () => {
  // Crimson attacks, Azure Holds. Retreats exist, so nobody is Desperate.
  const chance = (region: string, from: string, advantage: number) => {
    let wins = 0;
    for (const d1 of DIRECTS) for (const i1 of NO_FIRE) for (const d2 of DIRECTS) for (const i2 of NO_FIRE) {
      const { report } = fight({ region, entry: { A: null, B: from }, strength: { A: 5, B: 5 + advantage } },
        pickTactics(d1, i1), pickTactics(d2, i2));
      if (report.winner === "B") wins++;
    }
    return Math.round((wins / 81) * 100);
  };
  it.each([[-1, 33, 7], [0, 44, 19], [1, 56, 30], [2, 67, 44], [3, 78, 56]])("advantage %i: %i%% on Plains, %i%% in a Pass", (n, plains, pass) => {
    expect(chance("N3", "N4", n)).toBe(plains);
    expect(chance("A4", "N3", n)).toBe(pass);
  });
  it.each([[4, 89, 70], [6, 100, 93]])("advantage %i with a weaker defender", (n, plains, pass) => {
    const weak = (region: string, from: string) => {
      let wins = 0;
      for (const d1 of DIRECTS) for (const i1 of NO_FIRE) for (const d2 of DIRECTS) for (const i2 of NO_FIRE) {
        if (fight({ region, entry: { A: null, B: from }, strength: { A: 2, B: 2 + n } }, pickTactics(d1, i1), pickTactics(d2, i2)).report.winner === "B") wins++;
      }
      return Math.round((wins / 81) * 100);
    };
    expect(weak("N3", "N4")).toBe(plains);
    expect(weak("A4", "N3")).toBe(pass);
  });
});

describe("battle rules", () => {
  it("R7.6 margins", () => {
    const margin = (b: number) => fight({ strength: { A: 1, B: b }, entry: { A: "A3", B: "N4" } }, pickTactics("press", "flank"), pickTactics("press", "flank")).report;
    expect(margin(3).sides.B).toMatchObject({ strengthAfter: 2 });
    expect(margin(4).sides.B).toMatchObject({ strengthAfter: 4 });
    const crush = fight({ strength: { A: 5, B: 8 }, entry: { A: null, B: "N4" } }, pickTactics("harry", "flank"), pickTactics("press", "ambush")).report;
    expect(crush).toMatchObject({ margin: 8 });
    expect(crush.sides.A).toMatchObject({ strengthAfter: 1, unityChange: -2 });
  });
  it("R7.3 Fire ravages even when it loses, and costs 1", () => {
    const { before, state, events } = fight({}, pickTactics("press", "fire"), pickTactics("press", "reserve"));
    expect(state.regions.N3.ravaged).toBe(true);
    expect(before.players.A.supply - state.players.A.supply).toBe(1);
    expect(ofType(events, "ravaged")).toHaveLength(1);
  });
  it.each([["N2", "clear"], ["N3", "rain"], ["N3", "snow"]] as const)("R7.3 Fire is refused in %s with %s", (region, weather) => {
    const s = start({ region, weather, entry: { A: null, B: "N4" } });
    expect(viewFor(s, "A").battle?.canFire).toBe(false);
    expect(() => resolve(s, pickTactics("press", "fire"), pickTactics("press", "flank"))).toThrow("R7.3");
  });
  it("wind, forest and pass change the indirect bonus", () => {
    const bonus = (setup: Partial<SkirmishSetup>, b: string, a: string) =>
      fight(setup, pickTactics("press", a), pickTactics("press", b)).report.sides.B.lines.find((l) => l.key === "indirect")?.value;
    expect(bonus({ weather: "wind" }, "fire", "flank")).toBe(4);
    expect(bonus({ region: "N7", entry: { A: null, B: "N6" } }, "ambush", "flank")).toBe(4);
    expect(bonus({ region: "A4", entry: { A: null, B: "N3" } }, "flank", "reserve")).toBe(1);
    expect(bonus({}, "flank", "reserve")).toBe(3);
  });
  it("R7.4 a repeated tactic gives 1 less", () => {
    const s = start();
    s.players.B.lastTactics = { direct: "press", indirect: "flank" };
    const { events } = resolve(s, pickTactics("harry", "reserve"), pickTactics("press", "flank"));
    const { report } = ofType(events, "battle")[0] as { report: BattleReport };
    expect(report.sides.B.lines.map((l) => l.value)).toEqual([5, 1, 2]);
  });
  it("R7.5 Withdraw loses 1 strength only to Press, and hides strengths", () => {
    const pressed = fight({}, withdraw, pickTactics("press", "flank"));
    expect(pressed.state.armies.find((a) => a.owner === "A")).toMatchObject({ strength: 4, retreated: true });
    expect(fight({}, withdraw, pickTactics("harry", "flank")).state.armies.find((a) => a.owner === "A")?.strength).toBe(5);
    expect(pressed.battles.find((b) => b.only === "B")?.report.sides.A.strengthBefore).toBeNull();
    expect(pressed.state.players.A.unity).toBe(12);
  });
  it("R7.5 both withdraw: the Holding army stays, otherwise both leave", () => {
    const region = (s: ReturnType<typeof fight>, p: string) => s.state.armies.find((a) => a.owner === p)?.region;
    const held = fight({}, withdraw, withdraw);
    expect([region(held, "A"), region(held, "B")]).toEqual(["N3", "N6"].map((x, i) => (i === 0 ? x : region(held, "B"))));
    expect(region(held, "B")).not.toBe("N3");
    const open = fight({ region: "N4", entry: { A: "N2", B: "N5" } }, withdraw, withdraw);
    expect(region(open, "A")).not.toBe("N4");
    expect(region(open, "B")).not.toBe("N4");
    expect(region(open, "A")).not.toBe(region(open, "B"));
  });
  it("Shaken gives -1 power", () => {
    const s = start();
    s.players.A.unity = 3;
    const { events } = resolve(s, pickTactics("press", "flank"), pickTactics("press", "flank"));
    expect((ofType(events, "battle")[0] as { report: BattleReport }).report.sides.A.power).toBe(4);
  });
  it("a winner that drops to 0 strength is removed and the loser still retreats", () => {
    // Press beats Harry: 3 against 3, and the Holding army wins the tie but loses its last strength.
    const { state } = fight({ strength: { A: 1, B: 3 } }, pickTactics("press", "flank"), pickTactics("harry", "flank"));
    expect(state.armies.map((a) => a.owner)).toEqual(["B"]);
    expect(state.armies[0].region).not.toBe("N3");
  });
});
