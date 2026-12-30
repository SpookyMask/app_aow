import { describe, expect, it } from "vitest";
import {
  awaiting, createGame, createSkirmish, eventsFor, makeRandom, PLAYERS, randomInput, resolve, viewFor, type GameEvent, type GameState, type Input,
} from "@wai/engine";
import { afterReport, believe, decide, habits, mean, sample, solve, type Level, type Personality } from "../src";

/** Plays a whole game and calls `look` before every decision. */
function play(seed: number, answer: (s: GameState, p: "A" | "B", log: GameEvent[]) => Input): { state: GameState; log: GameEvent[] } {
  let state = createGame(seed);
  let log: GameEvent[] = [];
  while (state.phase !== "over") {
    const waiting = awaiting(state);
    const inputs = PLAYERS.map((p) => (waiting.includes(p) ? answer(state, p, log) : null));
    const next = resolve(state, inputs[0], inputs[1]);
    state = next.state;
    log = [...log, ...next.events];
  }
  return { state, log };
}

describe("belief", () => {
  it("covers exactly the pieces on the map, with probabilities that add up to 1", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const r = makeRandom(seed);
      play(seed, (s, p, log) => {
        const view = viewFor(s, p);
        const belief = believe(view, eventsFor(log, p));
        expect([...belief.pieces.keys()].sort()).toEqual(view.theirs.map((x) => x.id).sort());
        for (const { odds } of belief.pieces.values()) expect(odds.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
        const total = [...sample(belief, r).values()].reduce((a, b) => a + b, 0);
        expect(total).toBeLessThanOrEqual(14);
        return randomInput(view, r);
      });
    }
  });
  it("knows more than a plain guess", () => {
    let known = 0;
    let guess = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const r = makeRandom(seed);
      play(seed, (s, p, log) => {
        const view = viewFor(s, p);
        for (const [id, { odds }] of believe(view, eventsFor(log, p)).pieces) {
          const truth = s.armies.find((a) => a.id === id)!.strength;
          known += Math.abs(mean(odds) - truth);
          guess += Math.abs(2.5 - truth);
        }
        return randomInput(view, r);
      });
    }
    expect(known).toBeLessThan(guess * 0.85);
  });
  it("trusts a Scout about 80%, and a Student completely", () => {
    const flat = Array(9).fill(1 / 9);
    expect(afterReport(flat, 5, 0.8)[5]).toBeCloseTo(0.8 + 0.2 / 9, 1);
    expect(afterReport(flat, 5, 1)[5]).toBeCloseTo(1);
  });
});

describe("tactics", () => {
  it("solves rock, paper, scissors evenly", () => {
    const { mine, value } = solve([[0, -1, 1], [1, 0, -1], [-1, 1, 0]]);
    for (const x of mine) expect(x).toBeCloseTo(1 / 3, 1);
    expect(value).toBeCloseTo(0, 2);
  });
  it("cannot be predicted: the same battle gets different answers (R10.4)", () => {
    const start = resolve(createSkirmish(1, { region: "N3", weather: "clear", strength: { A: 5, B: 5 }, entry: { A: null, B: "N4" } }),
      { kind: "spy", missions: [] }, { kind: "spy", missions: [] }).state;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      seen.add(JSON.stringify(decide(viewFor(start, "A"), [], { level: "general", personality: "patient", seed })));
    }
    expect(seen.size).toBeGreaterThan(3);
  });
  it("notices habits", () => {
    const side = (direct: "press", indirect: "flank") => ({ choice: { withdraw: false, direct, indirect } });
    const event = { type: "battle", report: { sides: { A: side("press", "flank"), B: side("press", "flank") } } } as unknown as GameEvent;
    const { weight } = habits([event, event, event], "B");
    expect(weight({ withdraw: false, direct: "press", indirect: "flank" })).toBeGreaterThan(weight({ withdraw: false, direct: "harry", indirect: "reserve" }) * 3);
  });
});

describe("decisions", () => {
  const cases: [Level, Personality][] = [["student", "patient"], ["student", "bold"], ["general", "patient"], ["general", "deceptive"], ["master", "deceptive"]];
  it.concurrent.each(cases)("%s, %s: plays a whole legal game against random play", async (level, personality) => {
    const r = makeRandom(5);
    const { state } = play(5, (s, p, log) => (p === "A"
      ? decide(viewFor(s, p), eventsFor(log, p), { level, personality, seed: log.length })
      : randomInput(viewFor(s, p), r)));
    expect(state.result).not.toBeNull();
  }, 60_000);

  it("uses only its own view (R10.1): hidden data does not change a decision", () => {
    const r = makeRandom(9);
    let checked = 0;
    play(9, (s, p, log) => {
      const view = viewFor(s, p);
      if (p === "A" && s.season <= 3 && s.phase !== "setup") {
        const altered = structuredClone(s);
        altered.rng = altered.seed = 1;
        altered.players.B.supply += 9;
        if (!s.battles.length) for (const a of altered.armies) if (a.owner === "B") a.strength = 8 - a.strength;
        const options = { level: "student", personality: "bold", seed: 3 } as const;
        const events = eventsFor(log, p);
        expect(decide(viewFor(altered, p), events, options)).toEqual(decide(view, events, options));
        checked++;
      }
      return randomInput(view, r);
    });
    expect(checked).toBeGreaterThan(4);
  });

  it("keeps to its time budget in every phase, and still plays legally", () => {
    // A tiny budget stands for a slow computer: only the unavoidable work is left.
    const r = makeRandom(4);
    let slowest = 0;
    for (const seed of [4, 5]) {
      play(seed, (s, p, log) => {
        const view = viewFor(s, p);
        if (p === "B") return randomInput(view, r);
        const events = eventsFor(log, p);
        const started = performance.now();
        const input = decide(view, events, { level: "master", personality: "deceptive", seed: log.length, budgetMs: 1 });
        slowest = Math.max(slowest, performance.now() - started);
        return input;
      });
    }
    expect(slowest).toBeLessThan(250);
  });
});
