import { balance } from "../balance";
import { changeSupply, emit, type Ctx } from "../events";
import { getRegion, REGIONS } from "../map";
import { nextRandom } from "../rng";
import { incomeRegions } from "../supply";
import type { Army, GameState, Input, Player, PlayerState, SetupInput, Weather } from "../types";
import { PLAYERS } from "../types";
import { checkSetup } from "../validate";
import { viewFor } from "../view";

export const VERSION = 1;

const newPlayer = (): PlayerState => ({
  supply: balance.start.supply,
  unity: balance.start.unity,
  siegeSeasons: 0,
  spies: Array.from({ length: balance.start.spies }, (_, i) => ({ id: `s${i + 1}`, status: "ready" as const })),
  lastTactics: null,
  strengthLost: 0,
});

export function createGame(seed: number): GameState {
  return {
    version: VERSION,
    mode: "game",
    seed,
    rng: seed | 0,
    season: 0,
    phase: "setup",
    weather: "clear",
    initiative: "A",
    regions: Object.fromEntries(REGIONS.map((r) => [r.id, { controller: r.home, ravaged: false }])),
    armies: [],
    players: { A: newPlayer(), B: newPlayer() },
    nextId: 1,
    missions: { A: [], B: [] },
    plans: { A: null, B: null },
    planCost: { A: 0, B: 0 },
    listened: { A: [], B: [] },
    reports: { A: [], B: [] },
    peaceOffers: [],
    battles: [],
    battle: null,
    homeLost: { A: [], B: [] },
    homeRavaged: { A: [], B: [] },
    result: null,
  };
}

export function newArmy(s: GameState, owner: Player, region: string, strength: number): Army {
  const army: Army = {
    id: `x${s.nextId++}`, owner, region, strength, holding: true, forced: false, forage: false,
    retreated: false, instruction: "pass", reserved: 0, entries: [],
  };
  s.armies.push(army);
  return army;
}

export function draw(ctx: Ctx): number {
  const [value, next] = nextRandom(ctx.s.rng);
  ctx.s.rng = next;
  return value;
}
export const pick = <T>(ctx: Ctx, list: readonly T[]): T => list[Math.floor(draw(ctx) * list.length)];

export function applySetup(ctx: Ctx, inputs: Record<Player, Input | null>): void {
  for (const p of PLAYERS) checkSetup(viewFor(ctx.s, p), inputs[p] as SetupInput);
  for (const p of PLAYERS) {
    const { armies, decoy } = inputs[p] as SetupInput;
    // Created in region order, so an ID says nothing about what the piece is.
    for (const region of [...Object.keys(armies), decoy].sort()) newArmy(ctx.s, p, region, armies[region] ?? 0);
    emit(ctx, "R3.9", { type: "setup", player: p });
  }
}

export const seasonName = (season: number): string =>
  balance.seasonNames[(season - 1) % balance.seasonNames.length];

export function weatherOdds(season: number): Record<Weather, number> {
  return balance.weather.table[seasonName(season) as keyof typeof balance.weather.table];
}

/** Phase 1: weather, initiative, spies and income. */
export function assess(ctx: Ctx): void {
  const { s } = ctx;
  s.season++;
  let roll = draw(ctx) * 100;
  s.weather = "clear";
  for (const [weather, chance] of Object.entries(weatherOdds(s.season)) as [Weather, number][]) {
    if (roll < chance) {
      s.weather = weather;
      break;
    }
    roll -= chance;
  }
  const { A, B } = s.players;
  s.initiative = A.unity !== B.unity ? (A.unity > B.unity ? "A" : "B") : s.season % 2 === 1 ? "A" : "B";
  s.missions = { A: [], B: [] };
  s.plans = { A: null, B: null };
  s.planCost = { A: 0, B: 0 };
  s.listened = { A: [], B: [] };
  s.peaceOffers = [];
  s.homeLost = { A: [], B: [] };
  s.homeRavaged = { A: [], B: [] };
  for (const a of s.armies) {
    Object.assign(a, { holding: true, forced: false, forage: false, retreated: false, instruction: "pass", reserved: 0, entries: [] });
  }
  emit(ctx, "R4.3", { type: "season", weather: s.weather, initiative: s.initiative });
  for (const p of PLAYERS) {
    for (const spy of s.players[p].spies) {
      if (spy.status === "hired") {
        spy.status = "ready";
        emit(ctx, "R3.8", { type: "spyReady", player: p }, p);
      } else if (spy.status === "caught") {
        spy.status = "lost";
        emit(ctx, "R9.7", { type: "spyMissing", player: p }, p);
      }
    }
    for (const region of incomeRegions(s.regions, s.armies, p)) {
      changeSupply(ctx, "R4.1", p, getRegion(region).supply, "income", region);
    }
  }
  s.phase = "spy";
}
