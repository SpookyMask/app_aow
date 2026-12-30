import { describe, expect, it } from "vitest";
import { checkPlan, checkSetup, forecast, createGame, DEFAULT_SETUP, emptyPlan, resolve, viewFor, type GameState, type Plan } from "../src";
import { at, board, change, lock, ofType, order, pickTactics, planned, put, run, spying } from "./helpers";

const check = (s: GameState, p: Partial<Plan>) => checkPlan(viewFor(s, "A"), { ...emptyPlan(), ...p });

describe("setup (R3.9)", () => {
  const view = viewFor(createGame(1), "A");
  it("accepts the default", () => expect(() => checkSetup(view, DEFAULT_SETUP.A)).not.toThrow());
  it.each([
    ["one region", { A1: 5 }, "A2"], ["too many in one", { A1: 6, A2: 4 }, "A3"], ["wrong total", { A1: 5, A2: 4 }, "A3"],
    ["enemy home", { A1: 5, B2: 5 }, "A3"], ["decoy on an army", { A1: 5, A2: 5 }, "A2"],
  ])("refuses %s", (_, armies, decoy) => {
    expect(() => checkSetup(view, { kind: "setup", armies: armies as Record<string, number>, decoy })).toThrow("R3.9");
  });
});

describe("plans", () => {
  it("completes a plan: strength without orders Holds", () => {
    const s = board();
    put(s, "A", "A2", 5);
    expect(check(s, { orders: [order("A2", 2, ["N1"])] }).plan.orders).toEqual([order("A2", 2, ["N1"]), order("A2", 3)]);
  });
  it.each<[string, string, Partial<Plan>]>([
    ["more than 8 in one region", "R6.5", { orders: [order("A2", 5, ["A4"])] }],
    ["unconnected march", "R6.1", { orders: [order("A2", 5, ["N3"])] }],
    ["mixed instructions", "R5.2", { orders: [order("A2", 2, ["N2"], { instruction: "envoy" }), order("A2", 2, ["N2"], { instruction: "assault" })] }],
    ["decoy meeting an army", "R3.5", { orders: [order("A3", 0, ["A4"])] }],
    ["bid below value + 2", "R8.2", { alliance: { region: "N2", bid: 3 } }],
    ["alliance far from home", "R8.2", { alliance: { region: "N4", bid: 6 } }],
    ["restoring intact land", "R8.3", { restore: ["A2"] }],
    ["3 recruits in one region", "R5.3", { recruits: [{ region: "A1", amount: 3 }] }],
    ["unaffordable plans", "R5.3", { alliance: { region: "N2", bid: 21 } }],
  ])("refuses %s", (_, rule, p) => {
    const s = board();
    put(s, "A", "A2", 5);
    put(s, "A", "A4", 4);
    put(s, "A", "A3", 0);
    expect(() => check(s, p)).toThrow(rule);
  });
  it("R4.3 no Forced March in rain or snow", () => {
    const s = board({ weather: "snow" });
    put(s, "A", "A2", 5);
    expect(() => check(s, { orders: [order("A2", 5, ["N1", "N4"])] })).toThrow("R4.3");
  });
  it("prices Envoys by region value, doubled in the enemy home", () => {
    const s = board();
    put(s, "A", "N1", 4);
    expect(check(s, { orders: [order("N1", 4, ["N4"], { instruction: "envoy" })] }).cost).toBe(4);
    expect(check(s, { orders: [order("N1", 4, ["B2"], { instruction: "envoy" })] }).cost).toBe(4);
    expect(check(s, { orders: [order("N1", 4, [], { instruction: "envoy" })] }).cost).toBe(1);
  });
  it("recruits can move this season", () => {
    const s = board();
    put(s, "A", "A2", 3);
    const { state } = lock(s, { recruits: [{ region: "A2", amount: 2 }], orders: [order("A2", 5, ["N1"])] });
    expect(at(state, "A", "N1")?.strength).toBe(5);
  });
  it("recruiting costs 3 when Shaken", () => {
    const s = board();
    s.players.A.unity = 3;
    expect(check(s, { recruits: [{ region: "A1", amount: 2 }] }).cost).toBe(6);
  });
});

describe("movement", () => {
  it("R3.6 a decoy vanishes when it meets an army, which stops there", () => {
    const s = board();
    put(s, "A", "A2", 4);
    put(s, "B", "N1", 0);
    const { state } = lock(s, { orders: [order("A2", 4, ["N1", "N5"])] });
    expect(at(state, "A", "N1")?.strength).toBe(4);
    expect(state.armies).toHaveLength(1);
  });
  it("R3.6 two decoys remove each other", () => {
    const s = board();
    put(s, "A", "A2", 0);
    put(s, "B", "B2", 0);
    expect(lock(s, { orders: [order("A2", 0, ["N1"])] }, { orders: [order("B2", 0, ["N1"])] }).state.armies).toHaveLength(0);
  });
  it("R6.2 a met army does not move in pulse 2", () => {
    const s = board();
    put(s, "A", "A2", 4);
    put(s, "B", "B2", 4);
    const { state } = lock(s, { orders: [order("A2", 4, ["N1", "N4"])] }, { orders: [order("B2", 4, ["N1"])] });
    expect(state.battle?.region).toBe("N1");
  });
  it("R6.5 blocked movement cannot create more than 8 strength", () => {
    const s = board({ initiative: "B" });
    put(s, "A", "N2", 6);
    put(s, "A", "A2", 4);
    put(s, "B", "N4", 5);
    // Azure is blocked in N2 while its other army arrives there.
    const { state } = lock(s, { orders: [order("N2", 6, ["N4"]), order("A2", 4, ["N2"])] }, { orders: [order("N4", 5, ["N2"])] });
    expect(at(state, "A", "N2")?.strength).toBe(6);
    expect(at(state, "A", "A2")?.strength).toBe(4);
  });
  it("splits and merges", () => {
    const s = board();
    put(s, "A", "A2", 6);
    put(s, "A", "A4", 2);
    const { state } = lock(s, { orders: [order("A2", 2, ["A4"]), order("A2", 4, ["N1"])] });
    expect([at(state, "A", "A4")?.strength, at(state, "A", "N1")?.strength]).toEqual([4, 4]);
  });
});

describe("settle", () => {
  it("Forage ravages, pays no upkeep, and hurts the home owner", () => {
    const s = board();
    put(s, "A", "A2", 4);
    const { state, events } = lock(s, { orders: [order("A2", 4, [], { forage: true })] });
    expect(state.regions.A2.ravaged).toBe(true);
    expect(change(events, "supply", "A", "upkeep")).toBe(0);
    expect(change(events, "unity", "A", "homeRavaged")).toBe(-1);
  });
  it("R8.7 unpaid upkeep costs strength and Unity", () => {
    const s = board({ season: 3 });
    s.players.A.supply = 0;
    put(s, "A", "N3", 5);
    const { state, events } = lock(s);
    expect(at(state, "A", "N3")?.strength).toBe(4);
    expect(change(events, "unity", "A", "unpaid")).toBe(-1);
  });
  it("snow adds 1 to field upkeep", () => {
    const s = board({ season: 4, weather: "snow" });
    put(s, "A", "N3", 5);
    expect(change(lock(s).events, "supply", "A", "upkeep")).toBe(-4);
  });
  it("Restore works on land that was already ravaged", () => {
    const s = board();
    s.regions.A2.ravaged = true;
    expect(lock(s, { restore: ["A2"] }).state.regions.A2.ravaged).toBe(false);
  });
  it("the higher alliance bid wins, the lower is refunded", () => {
    const s = board();
    s.regions.N3.controller = "A";
    s.regions.N6.controller = "B";
    const { state, events } = lock(s, { alliance: { region: "N4", bid: 7 } }, { alliance: { region: "N4", bid: 6 } });
    expect(state.regions.N4.controller).toBe("A");
    expect(change(events, "supply", "B", "refund")).toBe(6);
  });
  it("R1.1 collapse, R1.2 siege, R1.4 both", () => {
    const s = board();
    s.players.B.unity = 1;
    put(s, "A", "N1", 3);
    put(s, "B", "N6", 1);
    const assault = { orders: [order("N1", 3, ["B2"], { instruction: "assault" as const })] };
    expect(lock(s, assault).state.result).toMatchObject({ winner: "A", reason: "collapse" });
    const t = board();
    for (const id of ["N1", "B2"]) t.regions[id].controller = "A";
    t.players.A.siegeSeasons = 2;
    put(t, "A", "B1", 6);
    expect(lock(t).state.result).toMatchObject({ winner: "A", reason: "siege" });
    t.players.A.unity = 0;
    put(t, "A", "N3", 1);
    expect(lock(t).state.result).toMatchObject({ winner: "draw" });
  });
  it("R1.3 scores after season 8 and R1.5 breaks ties", () => {
    const s = board({ season: 8 });
    s.regions.N3.controller = "A";
    expect(lock(s).state.result).toMatchObject({ winner: "A", reason: "score", scores: { A: { regions: 11, unity: 6, total: 17 } } });
    const t = board({ season: 8 });
    t.players.B.strengthLost = 2;
    expect(lock(t).state.result).toMatchObject({ winner: "A", reason: "strengthLost" });
  });
  it("season 6 onward an army in the field costs Unity", () => {
    const s = board({ season: 6 });
    put(s, "A", "N3", 2);
    expect(change(lock(s).events, "unity", "A", "longWar")).toBe(-1);
  });
});

describe("peace (R1.6)", () => {
  it("asks the other player, and scores the game if accepted", () => {
    const asked = resolve(board(), planned({ offerPeace: true, hireSpy: true }), planned({})).state;
    expect(asked.phase).toBe("peace");
    expect(viewFor(asked, "B").peaceOffered).toBe(true);
    const over = resolve(asked, null, { kind: "peace", accept: true }).state;
    expect(over.result?.reason).toBe("peace");
    expect(over.players.A.supply).toBe(20);
    expect(resolve(asked, null, { kind: "peace", accept: false }).state.season).toBe(2);
  });
});

describe("spies", () => {
  it("Listener sees the order and may change one of its own", () => {
    const s = board({ phase: "spy" });
    put(s, "A", "A2", 4);
    const enemy = put(s, "B", "B2", 4);
    const { state } = run(s, [spying({ type: "listener", army: enemy.id }), spying()],
      [planned({}), planned({ orders: [order("B2", 4, ["N1"], { instruction: "assault" })] })]);
    expect(state.phase).toBe("listener");
    expect(viewFor(state, "A").listened[0]).toMatchObject({ orders: [{ kind: "march", path: ["N1"], instruction: "assault" }] });
    const next = resolve(state, { kind: "listener", change: { index: 0, order: { kind: "march", path: ["N1"], forage: false, instruction: "pass" } } }, null).state;
    expect(next.battle?.region).toBe("N1");
  });
  it("Listener does not reveal strengths", () => {
    const s = board({ phase: "spy" });
    const enemy = put(s, "B", "B2", 4);
    const { state } = run(s, [spying({ type: "listener", army: enemy.id }), spying()], [planned({}), planned({})]);
    expect(JSON.stringify(viewFor(state, "A").listened)).not.toContain("strength");
  });
  it("Observer sees the Direct tactic and may change one tactic", () => {
    const s = board({ phase: "spy" });
    put(s, "A", "N3", 4);
    put(s, "B", "N4", 4);
    const seen = run(s, [spying({ type: "observer", region: "N3" }), spying()],
      [planned({}), planned({ orders: [order("N4", 4, ["N3"])] })], [pickTactics("harry", "flank"), pickTactics("press", "flank")]).state;
    expect(seen.phase).toBe("observer");
    expect(viewFor(seen, "A").battle?.observed).toBe("press");
    expect(() => resolve(seen, { kind: "observer", direct: "press", indirect: "ambush" }, null)).toThrow("R9.3");
    const { events } = resolve(seen, { kind: "observer", direct: "holdLine" }, null);
    expect(ofType(events, "battle")[0].report.winner).toBe("A");
  });
  it("False courier falsifies every report and is spent", () => {
    const s = board({ phase: "spy" });
    const enemy = put(s, "B", "B2", 4);
    const { state } = run(s, [spying({ type: "scout", army: enemy.id }), spying({ type: "courier", strengths: { [enemy.id]: 0 } })]);
    expect(viewFor(state, "A").reports.at(-1)).toMatchObject({ strength: 0 });
    expect(viewFor(state, "B").spies.filter((x) => x.status === "ready")).toHaveLength(1);
  });
  it("Fog makes missions dearer", () => {
    const s = board({ phase: "spy", weather: "fog" });
    s.players.A.supply = 0;
    const enemy = put(s, "B", "B2", 4);
    expect(() => run(s, [spying({ type: "scout", army: enemy.id }), spying()])).toThrow("R5.3");
  });
});

describe("forecast (R5.4)", () => {
  it("matches what really happens when nothing goes wrong", () => {
    const s = board({ season: 3 });
    put(s, "A", "A2", 5);
    put(s, "A", "A1", 3);
    const p = { orders: [order("A2", 5, ["N2"], { instruction: "envoy" as const })], hireSpy: true, recruits: [{ region: "A1", amount: 1 }] };
    const f = forecast(viewFor(s, "A"), { ...emptyPlan(), ...p });
    expect(f).toMatchObject({ cost: 7, upkeepTotal: 4, left: 9 });
    expect(lock(s, p).state.players.A.supply).toBe(f.left + f.income);
  });
});
