import {
  awaiting, balance, createGame, emptyPlan, getRegion, incomeRegions, inField, other, PLAYERS, resolve, scoreOf, viewFor,
  type Army, type Choice, type GameState, type Input, type Plan, type Player, type View,
} from "@wai/engine";
import type { Personality, Weights } from "./types";

/** A complete game state built only from the player's view and guessed enemy strengths. */
export function imagine(view: View, strengths: ReadonlyMap<string, number>, enemySupply: number, seed: number): GameState {
  const s = createGame(seed);
  const me = view.player;
  const enemy = other(me);
  s.mode = view.mode;
  s.season = view.season;
  s.phase = view.phase;
  s.weather = view.weather;
  s.initiative = view.initiative;
  s.nextId = 1000;
  s.regions = view.regions;
  s.armies = [
    ...view.mine,
    ...view.theirs.map((p): Army => ({
      ...p, strength: strengths.get(p.id) ?? 3, forage: false, retreated: false, instruction: "pass", reserved: 0, entries: [],
    })),
  ];
  const players: Partial<GameState["players"]> = {
    [me]: { supply: view.supply + view.planCost, unity: view.unity[me], siegeSeasons: view.siegeSeasons[me], spies: [], lastTactics: view.lastTactics[me], strengthLost: 0 },
    [enemy]: { supply: enemySupply, unity: view.unity[enemy], siegeSeasons: view.siegeSeasons[enemy], spies: [], lastTactics: view.lastTactics[enemy], strengthLost: 0 },
  };
  s.players = players as GameState["players"];
  s.battles = [...view.battles];
  if (view.battle) {
    s.battle = {
      region: view.battle.region, desperate: view.battle.desperate, gaps: view.battle.gaps,
      choices: { A: null, B: null }, observed: { A: null, B: null },
    };
  }
  return s;
}

const both = (s: GameState, answer: (p: Player) => Input): GameState => {
  const waiting = awaiting(s);
  const inputs = PLAYERS.map((p) => (waiting.includes(p) ? answer(p) : null));
  return resolve(s, inputs[0], inputs[1]).state;
};

const DIRECT = ["press", "harry", "holdLine"] as const;
const INDIRECT = ["flank", "ambush", "reserve"] as const;

/**
 * Luck for simulations. The same season and region always get the same luck, whatever else
 * happened, so that two plans are compared by what they do and not by different dice.
 */
export type Luck = (season: number, region: string, use: string) => number;
export const makeLuck = (seed: number): Luck => (season, region, use) => {
  let h = seed ^ (season * 0x9e3779b1);
  for (const c of region + use) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Quick answers for battles inside a simulation. */
function quickAnswer(s: GameState, p: Player, luck: Luck): Input {
  switch (s.phase) {
    case "gap": return { kind: "gap", open: true };
    case "peace": return { kind: "peace", accept: false };
    case "listener": return { kind: "listener", change: null };
    case "observer": return { kind: "observer" };
    case "spy": return { kind: "spy", missions: [] };
    case "plan": return { kind: "plan", plan: emptyPlan() };
    default: {
      const { battle } = viewFor(s, p);
      const here = (owner: Player) => s.armies.find((a) => a.region === battle!.region && a.owner === owner)!;
      const mine = here(p);
      const theirs = here(other(p));
      const bonus = theirs.holding ? balance.terrain[getRegion(theirs.region).terrain] : 0;
      if (battle!.canWithdraw && theirs.strength + bonus - mine.strength >= 4) return { kind: "tactics", choice: { withdraw: true } };
      const choice: Choice = { withdraw: false, direct: DIRECT[Math.floor(luck(s.season, theirs.region, p + "direct") * 3)], indirect: INDIRECT[Math.floor(luck(s.season, theirs.region, p + "indirect") * 3)] };
      return { kind: "tactics", choice };
    }
  }
}

/** Finishes the current season, including its battles, up to the given phase of the next one, or the end. */
export function finishSeason(s: GameState, luck: Luck, until: "spy" | "plan" = "plan"): GameState {
  for (let i = 0; i < 40 && s.phase !== "over" && s.phase !== until; i++) s = both(s, (p) => quickAnswer(s, p, luck));
  return s;
}
export function playSeason(s: GameState, plans: Record<Player, Plan>, luck: Luck): GameState {
  return finishSeason(both(s, (p) => ({ kind: "plan", plan: { ...plans[p], offerPeace: false } })), luck);
}

export const WEIGHTS: Record<Personality, Weights> = {
  patient: { land: 1.1, unity: 3.4, myStrength: 0.5, theirStrength: 0.4, supply: 0.25, decoy: 0.2, aggression: 0 },
  bold: { land: 1, unity: 3, myStrength: 0.45, theirStrength: 0.65, supply: 0.2, decoy: 0.15, aggression: 1 },
  deceptive: { land: 1, unity: 3.2, myStrength: 0.5, theirStrength: 0.5, supply: 0.22, decoy: 0.6, aggression: 0.4 },
};

const WIN = 60;
/**
 * How good a position is for `me`, in points of final score. The last points of Unity matter most, because
 * collapse loses the game.
 */
export function evaluate(s: GameState, me: Player, w: Weights): number {
  const enemy = other(me);
  if (s.result && s.result.reason !== "skirmish") {
    const margin = s.result.scores[me].total - s.result.scores[enemy].total;
    return (s.result.winner === me ? WIN : s.result.winner === enemy ? -WIN : 0) + margin;
  }
  const left = Math.max(0, balance.seasons - s.season + 1) / balance.seasons;
  const side = (p: Player, strengthWeight: number) => {
    const { unity, supply, siegeSeasons } = s.players[p];
    const armies = s.armies.filter((a) => a.owner === p && a.strength > 0);
    const strength = armies.reduce((n, a) => n + a.strength, 0);
    let ruined = 0;
    for (const id in s.regions) if (s.regions[id].controller === p && s.regions[id].ravaged) ruined += getRegion(id).value;
    const income = incomeRegions(s.regions, s.armies, p).reduce((n, id) => n + getRegion(id).supply, 0);
    return (
      w.land * scoreOf(s.regions, 0, p).total + w.unity * unity - 22 * Math.exp(-unity / 3) + ruined * 0.7 * left +
      strengthWeight * strength * (0.25 + left) + w.supply * Math.min(supply, 14) * (0.15 + left) + income * 1.6 * left +
      siegeSeasons * siegeSeasons * 3 - armies.filter((a) => inField(a.region, p)).length * 0.3 * left
    );
  };
  return side(me, w.myStrength) - side(enemy, w.theirStrength);
}
