import { expect, it } from "vitest";
import { awaiting, createGame, makeRandom, PLAYERS, randomInput, resolve, viewFor, type Input } from "../src";

function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

it("T1 resolve never changes the state or inputs it is given", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const r = makeRandom(seed);
    let s = freeze(createGame(seed));
    while (s.phase !== "over") {
      const step = PLAYERS.map((p) => (awaiting(s).includes(p) ? freeze(randomInput(viewFor(s, p), r)) : null));
      s = freeze(resolve(s, step[0] as Input | null, step[1] as Input | null).state);
    }
    expect(s.result).not.toBeNull();
  }
});
