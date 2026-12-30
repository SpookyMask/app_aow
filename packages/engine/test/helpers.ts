import type { ArmyOrder, Choice, GameEvent, GameState, Input, Mission, Plan, Player } from "../src";
import { createGame, DEFAULT_SETUP, emptyPlan, resolve } from "../src";
import { newArmy } from "../src/phases/start";

/** A game in the Plan phase with a clean board: no armies, season and weather fixed. */
export function board(options: Partial<Pick<GameState, "season" | "weather" | "initiative" | "phase">> = {}): GameState {
  const s = resolve(createGame(7), DEFAULT_SETUP.A, DEFAULT_SETUP.B).state;
  s.armies = [];
  Object.assign(s, { phase: "plan", season: 1, weather: "clear", initiative: "A", ...options });
  s.players.A.supply = s.players.B.supply = 20;
  return s;
}
export const put = (s: GameState, owner: Player, region: string, strength: number) => newArmy(s, owner, region, strength);

export const order = (from: string, strength: number, to: string[] = [], extra: Partial<ArmyOrder> = {}): ArmyOrder => ({
  from, strength, path: to, kind: to.length === 0 ? "hold" : to.length === 1 ? "march" : "forced",
  forage: false, instruction: "pass", ...extra,
});
export const plan = (...orders: ArmyOrder[]): Plan => ({ ...emptyPlan(), orders });
export const planned = (p: Partial<Plan>): Input => ({ kind: "plan", plan: { ...emptyPlan(), ...p } });
export const spying = (...missions: Mission[]): Input => ({ kind: "spy", missions });
export const pickTactics = (direct: string, indirect: string): Input =>
  ({ kind: "tactics", choice: { withdraw: false, direct, indirect } as Choice });
export const withdraw: Input = { kind: "tactics", choice: { withdraw: true } };

/** Resolves several steps and collects the events. */
export function run(state: GameState, ...steps: [Input | null, Input | null][]): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (const [a, b] of steps) {
    const next = resolve(state, a, b);
    state = next.state;
    events.push(...next.events);
  }
  return { state, events };
}
export const lock = (state: GameState, a: Partial<Plan> = {}, b: Partial<Plan> = {}) => run(state, [planned(a), planned(b)]);
export const at = (s: GameState, owner: Player, region: string) => s.armies.find((a) => a.owner === owner && a.region === region);
export const ofType = <T extends GameEvent["type"]>(events: GameEvent[], type: T) =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
export const change = (events: GameEvent[], type: "supply" | "unity", player: Player, cause?: string) =>
  ofType(events, type).filter((e) => e.player === player && (!cause || e.cause === cause)).reduce((n, e) => n + e.amount, 0);
