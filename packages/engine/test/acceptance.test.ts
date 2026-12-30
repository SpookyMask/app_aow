import { describe, expect, it } from "vitest";
import { createGame, makeRandom, randomInput, replay, resolve, awaiting, viewFor, VERSION, type Input, type Save } from "../src";
import { at, board, change, lock, ofType, order, pickTactics, put, run, spying } from "./helpers";

const battleOf = (events: Parameters<typeof ofType>[0]) => {
  const e = ofType(events, "battle")[0];
  if (e?.type !== "battle") throw new Error("no battle");
  return e.report;
};

describe("acceptance tests (section 15)", () => {
  it("AT1 worked example", () => {
    const s = board();
    s.regions.N2.controller = "A";
    put(s, "A", "N2", 5);
    s.regions.N5.controller = "B";
    s.regions.N4.controller = "B";
    put(s, "B", "N4", 6);
    const { events } = run(lock(s, {}, { orders: [order("N4", 6, ["N2"])] }).state,
      [pickTactics("holdLine", "reserve"), pickTactics("press", "flank")]);
    const report = battleOf(events);
    expect(report).toMatchObject({ winner: "B", margin: 1 });
    expect(report.sides.A).toMatchObject({ power: 8, strengthAfter: 4, unityChange: -1 });
    expect(report.sides.A.lines.map((l) => l.value)).toEqual([5, 2, 1]);
    expect(report.sides.B).toMatchObject({ power: 9, strengthAfter: 5 });
    expect(report.sides.A.retreatedTo).toBe("A2");
  });

  it("AT2 equal power: the Holding army wins", () => {
    const s = board({ initiative: "B" });
    put(s, "A", "N3", 5);
    put(s, "B", "N4", 5);
    const { events } = run(lock(s, {}, { orders: [order("N4", 5, ["N3"])] }).state,
      [pickTactics("press", "flank"), pickTactics("press", "flank")]);
    expect(battleOf(events)).toMatchObject({ winner: "A", margin: 0, decidedBy: "holding" });
  });

  it("AT3 crossing armies fight where initiative goes, without terrain bonus", () => {
    const s = board({ initiative: "A" });
    put(s, "A", "A2", 4);
    put(s, "B", "N2", 4);
    const locked = lock(s, { orders: [order("A2", 4, ["N2"])] }, { orders: [order("N2", 4, ["A2"])] });
    expect(locked.state.battle?.region).toBe("N2");
    const { events } = run(locked.state, [pickTactics("press", "flank"), pickTactics("press", "flank")]);
    const report = battleOf(events);
    expect([...report.sides.A.lines, ...report.sides.B.lines].map((l) => l.key)).toEqual(["strength", "strength"]);
    expect(report).toMatchObject({ winner: "A", decidedBy: "initiative" });
  });

  const trapped = () => {
    const s = board();
    put(s, "A", "B2", 3);
    put(s, "B", "B4", 8);
    return lock(s, {}, { orders: [order("B4", 8, ["B2"])] }).state;
  };
  it("AT4 no legal retreat: doubled strength, destroyed on defeat", () => {
    const s = trapped0();
    const { state, events } = run(s, [null, { kind: "gap", open: false }],
      [pickTactics("press", "flank"), pickTactics("holdLine", "ambush")]);
    const { A } = battleOf(events).sides;
    expect(A).toMatchObject({ desperate: true, power: 6, strengthAfter: 0 });
    expect(state.armies.some((a) => a.owner === "A")).toBe(false);
    expect(change(events, "unity", "A", "desperate")).toBe(-1);
  });
  it("AT5 with a gap: normal strength, may retreat", () => {
    const { events } = run(trapped0(), [null, { kind: "gap", open: true }],
      [pickTactics("press", "flank"), pickTactics("holdLine", "ambush")]);
    const { A } = battleOf(events).sides;
    expect(A).toMatchObject({ power: 3, gapOpened: true });
  });
  /** Reed Marsh is the only open neighbour of B2, so close it. */
  function trapped0() {
    const s = board();
    s.regions.N1.controller = "B";
    s.regions.N5.controller = "B";
    put(s, "A", "B2", 3);
    put(s, "B", "B4", 8);
    return lock(s, {}, { orders: [order("B4", 8, ["B2"])] }).state;
  }
  it("AT4b an open neighbour means the army is not Desperate", () => {
    expect(trapped().battle?.desperate.A).toBe(false);
  });

  it("AT6 tied alliance bids are refunded", () => {
    const s = board();
    s.regions.N3.controller = "A";
    s.regions.N6.controller = "B";
    const bid = { alliance: { region: "N4", bid: 6 } };
    const { state, events } = lock(s, bid, bid);
    expect(state.regions.N4.controller).toBeNull();
    for (const p of ["A", "B"] as const) {
      expect(change(events, "supply", p, "alliance") + change(events, "supply", p, "refund")).toBe(0);
    }
  });

  it("AT7 Envoy captures N3 intact for 2", () => {
    const s = board();
    put(s, "A", "A3", 3);
    const { state, events } = lock(s, { orders: [order("A3", 3, ["N3"], { instruction: "envoy" })] });
    expect(state.regions.N3).toEqual({ controller: "A", ravaged: false });
    expect(change(events, "supply", "A", "envoy") + change(events, "supply", "A", "refund")).toBe(-2);
  });

  it("AT8 Assault captures B2 for free, ravaged, and Crimson loses 2 Unity", () => {
    const s = board();
    put(s, "A", "N1", 3);
    put(s, "B", "N6", 1); // In the field, so Crimson gets no +1 for resting.
    const { state, events } = lock(s, { orders: [order("N1", 3, ["B2"], { instruction: "assault" })] });
    expect(state.regions.B2).toEqual({ controller: "A", ravaged: true });
    expect(change(events, "supply", "A", "envoy")).toBe(0);
    expect(state.players.B.unity).toBe(10);
  });

  it.each([["AT9 supplied", "N3", 3], ["AT10 unsupplied", "N6", 6]])("%s field upkeep, strength 5, season 3", (_, region, cost) => {
    const s = board({ season: 3 });
    put(s, "A", region, 5);
    const { events } = lock(s);
    expect(change(events, "supply", "A", "upkeep")).toBe(-cost);
  });

  it("AT11 siege", () => {
    const s = board();
    for (const id of ["N1", "B2"]) s.regions[id].controller = "A";
    put(s, "A", "B1", 6);
    const { state } = lock(s);
    expect(state.players.A.siegeSeasons).toBe(1);
    expect(at(state, "A", "B1")?.strength).toBe(4);
  });

  it("AT12 Counterspy feeds a false Scout report", () => {
    const s = board({ phase: "spy" });
    const target = put(s, "B", "B2", 4);
    const spied = run(s, [spying({ type: "scout", army: target.id }), spying({ type: "counterspy", region: "B2", falseStrength: 8 })]);
    expect(spied.state.reports.A.at(-1)).toMatchObject({ strength: 8 });
    const ready = (p: "A" | "B", st = spied.state) => viewFor(st, p).spies.filter((x) => x.status === "ready").length;
    expect(ready("A")).toBe(2); // Azure does not know yet.
    const next = lock(spied.state);
    expect(ready("A", next.state)).toBe(1);
    expect(ofType(next.events, "spyMissing")).toHaveLength(1);
  });

  it("AT13 views never depend on hidden enemy data", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = makeRandom(seed);
      let s = createGame(seed);
      while (s.phase !== "over") {
        const view = viewFor(s, "A");
        const altered = structuredClone(s);
        altered.seed = altered.rng = 12345;
        const b = altered.players.B;
        b.strengthLost += 3;
        b.spies = [];
        altered.missions.B = [{ type: "observer", region: "N4" }];
        altered.reports.B = altered.listened.B = [];
        altered.planCost.B = 99;
        if (altered.plans.B) altered.plans.B = { ...altered.plans.B, orders: [], hireSpy: true };
        altered.homeLost.B = ["B2"];
        for (const a of altered.armies) {
          if (a.owner === "B") Object.assign(a, { instruction: "assault", forage: true, reserved: 5, retreated: true });
        }
        if (altered.battle) altered.battle.choices.B = null;
        // Battle options depend on where real armies stand, so strengths change only outside battles.
        if (!s.battle) for (const a of altered.armies) if (a.owner === "B") a.strength = 8 - a.strength;
        b.supply += 50;
        expect(viewFor(altered, "A")).toEqual(view);
        expect(view.theirs.every((a) => !("strength" in a))).toBe(true);
        const inputs = (["A", "B"] as const).map((p) => (awaiting(s).includes(p) ? randomInput(viewFor(s, p), r) : null));
        s = resolve(s, inputs[0], inputs[1]).state;
      }
    }
  });

  it("AT14 same seed and inputs give identical games", () => {
    const r = makeRandom(3);
    let s = createGame(99);
    const inputs: Save["inputs"] = [];
    while (s.phase !== "over") {
      const step = (["A", "B"] as const).map((p) => (awaiting(s).includes(p) ? randomInput(viewFor(s, p), r) : null)) as [Input | null, Input | null];
      inputs.push(step);
      s = resolve(s, ...step).state;
    }
    const save = JSON.parse(JSON.stringify({ version: VERSION, seed: 99, inputs })) as Save;
    expect(replay(save).state).toEqual(s);
    expect(replay(save).state).toEqual(replay(save).state);
  });
});
