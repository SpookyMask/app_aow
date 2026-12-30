import { battleOptions } from "./battle";
import type {
  ActiveBattle, Army, Choice, Direct, GameResult, GameState, LastTactics, Mission, Phase, Plan,
  Player, RegionState, Spy, SpyReport, Weather,
} from "./types";
import { other } from "./types";

export type OwnArmy = Army;
/** What everyone can see of an enemy piece. It may be an army or a decoy. */
export type EnemyPiece = { id: string; owner: Player; region: string; holding: boolean; forced: boolean };

export type BattleView = {
  region: string;
  desperate: Record<Player, boolean>;
  gaps: Record<Player, boolean>;
  canOpenGap: boolean;
  canWithdraw: boolean;
  canFire: boolean;
  retreats: string[];
  myChoice: Choice | null;
  observed: Direct | "withdraw" | null;
};

export type View = {
  player: Player;
  mode: GameState["mode"];
  season: number;
  phase: Phase;
  weather: Weather;
  initiative: Player;
  regions: Record<string, RegionState>;
  mine: OwnArmy[];
  theirs: EnemyPiece[];
  supply: number;
  unity: Record<Player, number>;
  siegeSeasons: Record<Player, number>;
  lastTactics: Record<Player, LastTactics | null>;
  spies: Spy[];
  missions: Mission[];
  plan: Plan | null;
  planCost: number;
  listened: SpyReport[];
  reports: SpyReport[];
  peaceOffered: boolean;
  /** Regions where battles are still to be fought. */
  battles: string[];
  battle: BattleView | null;
  result: GameResult | null;
};

/** T3: everything `player` may know, and nothing else. Read only: it shares data with the state. */
export function viewFor(state: GameState, player: Player): View {
  const enemy = other(player);
  const me = state.players[player];
  const them = state.players[enemy];
  const byRegion = (a: { region: string }, b: { region: string }) => (a.region < b.region ? -1 : 1);
  return {
    player,
    mode: state.mode,
    season: state.season,
    phase: state.phase,
    weather: state.weather,
    initiative: state.initiative,
    regions: state.regions,
    mine: state.armies.filter((a) => a.owner === player).sort(byRegion),
    theirs: (state.phase === "setup" ? [] : state.armies)
      .filter((a) => a.owner === enemy)
      .map(({ id, owner, region, holding, forced }) => ({ id, owner, region, holding, forced }))
      .sort(byRegion),
    supply: me.supply,
    unity: { [player]: me.unity, [enemy]: them.unity } as Record<Player, number>,
    siegeSeasons: { [player]: me.siegeSeasons, [enemy]: them.siegeSeasons } as Record<Player, number>,
    lastTactics: { [player]: me.lastTactics, [enemy]: them.lastTactics } as View["lastTactics"],
    // R9.7: a caught spy still looks fine until the next Assess.
    spies: me.spies.map((s) => (s.status === "caught" ? { ...s, status: "ready" as const } : s)),
    missions: state.missions[player],
    plan: state.plans[player],
    planCost: state.planCost[player],
    listened: state.listened[player],
    reports: state.reports[player],
    peaceOffered: state.phase === "peace" && state.peaceOffers.includes(enemy),
    battles: state.battles,
    battle: state.battle && battleView(state, state.battle, player),
    result: state.result,
  };
}

function battleView(state: GameState, battle: ActiveBattle, player: Player): BattleView {
  return {
    region: battle.region,
    desperate: battle.desperate,
    gaps: battle.gaps,
    ...battleOptions(state, battle, player),
    myChoice: battle.choices[player],
    observed: battle.observed[player],
  };
}
