import { createGame, newArmy } from "./phases/start";
import type { GameState, Player, Weather } from "./types";
import { PLAYERS } from "./types";

export type Scenario = {
  season?: number;
  weather?: Weather;
  supply?: Partial<Record<Player, number>>;
  unity?: Partial<Record<Player, number>>;
  control?: Record<string, Player | null>;
  armies: [owner: Player, region: string, strength: number][];
};

/** A prepared position at the start of a Spy phase, for lessons and experiments. */
export function createScenario(seed: number, scenario: Scenario): GameState {
  const s = createGame(seed);
  s.season = scenario.season ?? 1;
  s.phase = "spy";
  s.weather = scenario.weather ?? "clear";
  for (const p of PLAYERS) {
    s.players[p].supply = scenario.supply?.[p] ?? s.players[p].supply;
    s.players[p].unity = scenario.unity?.[p] ?? s.players[p].unity;
  }
  for (const [id, controller] of Object.entries(scenario.control ?? {})) s.regions[id].controller = controller;
  for (const [owner, region, strength] of scenario.armies) newArmy(s, owner, region, strength);
  return s;
}
