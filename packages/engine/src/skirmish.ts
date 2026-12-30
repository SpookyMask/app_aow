import { createGame, newArmy } from "./phases/start";
import type { GameState, Player, Weather } from "./types";
import { PLAYERS } from "./types";

export type SkirmishSetup = {
  region: string;
  weather: Weather;
  strength: Record<Player, number>;
  /** Region each side marched in from. null for the side that Holds. */
  entry: Record<Player, string | null>;
  /** Changes to who controls what, for example to leave an army without a retreat. */
  control?: Record<string, Player | null>;
  initiative?: Player;
};

/** A single battle without the rest of the game: spies, then tactics, then the result. */
export function createSkirmish(seed: number, setup: SkirmishSetup): GameState {
  const s = createGame(seed);
  s.mode = "skirmish";
  s.season = 1;
  s.phase = "spy";
  s.weather = setup.weather;
  s.initiative = setup.initiative ?? "A";
  for (const [id, controller] of Object.entries(setup.control ?? {})) s.regions[id].controller = controller;
  for (const p of PLAYERS) {
    const army = newArmy(s, p, setup.region, setup.strength[p]);
    const from = setup.entry[p];
    army.holding = from === null;
    army.entries = from === null ? [] : [from];
  }
  s.battles = [setup.region];
  return s;
}
