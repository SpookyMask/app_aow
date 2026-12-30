import { balance } from "./balance";
import { changeStrength, changeSupply, changeUnity, emit, ravage, removeArmy, type Ctx } from "./events";
import { CAPITAL, distance, getRegion } from "./map";
import type {
  ActiveBattle, Army, BattleReport, BattleSide, Choice, Direct, GameState, Indirect, LastTactics,
  Player, PowerLine, Weather,
} from "./types";
import { other, PLAYERS, RuleError } from "./types";

export const DIRECTS: readonly Direct[] = ["press", "harry", "holdLine"];
export const INDIRECTS: readonly Indirect[] = ["flank", "ambush", "reserve", "fire"];

export const DIRECT_BEATS: Record<Direct, readonly Direct[]> = {
  press: ["harry"],
  harry: ["holdLine"],
  holdLine: ["press"],
};
export const INDIRECT_BEATS: Record<Indirect, readonly Indirect[]> = {
  flank: ["reserve"],
  ambush: ["flank"],
  reserve: ["ambush", "fire"],
  fire: ["flank", "ambush"],
};

type Tactics = { direct: Direct; indirect: Indirect };

/** Bonus of `mine` against `theirs` (R7.1, R7.2, R7.4 and terrain and weather effects). */
export function tacticBonus(
  region: string,
  weather: Weather,
  last: LastTactics | null,
  mine: Tactics,
  theirs: Tactics,
): { direct: number; indirect: number } {
  const t = balance.tactics;
  const { terrain } = getRegion(region);
  let direct = 0;
  let indirect = 0;
  if (DIRECT_BEATS[mine.direct].includes(theirs.direct)) {
    direct = Math.max(0, t.direct - (last?.direct === mine.direct ? t.repeatPenalty : 0));
  }
  if (INDIRECT_BEATS[mine.indirect].includes(theirs.indirect)) {
    indirect = t.indirect;
    if (mine.indirect === "flank" && terrain === "Pass") indirect = t.flankInPass;
    if (mine.indirect === "ambush" && terrain === "Forest") indirect = t.ambushInForest;
    if (mine.indirect === "fire" && weather === "wind") indirect = t.fireInWind;
    indirect = Math.max(0, indirect - (last?.indirect === mine.indirect ? t.repeatPenalty : 0));
  }
  return { direct, indirect };
}

export const fireAllowed = (region: string, weather: Weather): boolean =>
  balance.fire.terrain.includes(getRegion(region).terrain) && balance.fire.weather.includes(weather);

/** The fighting army of a player in a region. Decoys do not fight. */
export function armyAt(state: Pick<GameState, "armies">, region: string, owner: Player): Army {
  const army = state.armies.find((a) => a.region === region && a.owner === owner && a.strength > 0);
  if (!army) throw new Error(`Player ${owner} has no army in ${region}`);
  return army;
}

/** R7.7, or the looser R7.10 rule after a gap. Best retreat first (R7.8). */
export function legalRetreats(state: GameState, region: string, player: Player, gap: boolean): string[] {
  const army = armyAt(state, region, player);
  // The enemy may just have dropped to 0 strength by winning narrowly, so do not ask for a living army.
  const enemyEntries = state.armies.find((a) => a.region === region && a.owner !== player)?.entries ?? [];
  return getRegion(region)
    .links.filter((id) => {
      let friends = 0;
      for (const a of state.armies) {
        if (a.region !== id || a.strength === 0) continue;
        if (a.owner !== player) return false;
        friends += a.strength;
      }
      if (friends + army.strength > balance.limits.armyStrength) return false;
      if (gap) return true;
      const { controller } = state.regions[id];
      return !enemyEntries.includes(id) && (controller === null || controller === player);
    })
    .sort((a, b) => distance(a, CAPITAL[player]) - distance(b, CAPITAL[player]) || (a < b ? -1 : 1));
}

export function battleOptions(state: GameState, battle: ActiveBattle, player: Player) {
  const enemy = other(player);
  const retreats = legalRetreats(state, battle.region, player, battle.gaps[player]);
  return {
    retreats,
    canWithdraw: retreats.length > 0,
    canFire:
      fireAllowed(battle.region, state.weather) && state.players[player].supply >= balance.costs.fire,
    canOpenGap:
      battle.desperate[enemy] &&
      !battle.gaps[enemy] &&
      legalRetreats(state, battle.region, enemy, true).length > 0,
  };
}

export function startBattle(state: GameState, region: string): ActiveBattle {
  const trapped = (p: Player) => legalRetreats(state, region, p, false).length === 0;
  return {
    region,
    desperate: { A: trapped("A"), B: trapped("B") },
    gaps: { A: false, B: false },
    choices: { A: null, B: null },
    observed: { A: null, B: null },
  };
}

export function checkChoice(options: { canWithdraw: boolean; canFire: boolean }, choice: Choice): void {
  if (choice.withdraw) {
    if (!options.canWithdraw) throw new RuleError("R7.5", "noRetreat");
    return;
  }
  if (!DIRECTS.includes(choice.direct) || !INDIRECTS.includes(choice.indirect)) {
    throw new RuleError("R7.1", "unknownTactic");
  }
  if (choice.indirect === "fire" && !options.canFire) throw new RuleError("R7.3", "noFire");
}

function powerLines(
  state: GameState, battle: ActiveBattle, player: Player, mine: Tactics, theirs: Tactics,
): PowerLine[] {
  const army = armyAt(state, battle.region, player);
  const { unity, lastTactics } = state.players[player];
  const lines: PowerLine[] = [{ key: "strength", value: army.strength, rule: "R7.6" }];
  const add = (key: PowerLine["key"], value: number, rule: string) => {
    if (value !== 0) lines.push({ key, value, rule });
  };
  if (battle.desperate[player] && !battle.gaps[player]) {
    add("desperate", army.strength * (balance.battle.desperateMultiplier - 1), "R7.9");
  }
  const bonus = tacticBonus(battle.region, state.weather, lastTactics, mine, theirs);
  add("direct", bonus.direct, "R7.1");
  add("indirect", bonus.indirect, "R7.1");
  if (army.holding) add("terrain", balance.terrain[getRegion(battle.region).terrain], "R7.6");
  if (unity <= balance.unity.shaken) add("shaken", -balance.battle.shakenPenalty, "R3.1");
  if (army.forced) add("forced", -balance.battle.forcedMarchPenalty, "R7.6");
  return lines;
}

/** Resolves the active battle once both choices are final. */
export function resolveBattle(ctx: Ctx): void {
  const { s } = ctx;
  const battle = s.battle!;
  const { region } = battle;
  const choices = battle.choices as Record<Player, Choice>;
  const armies = { A: armyAt(s, region, "A"), B: armyAt(s, region, "B") };
  const desperate = {
    A: battle.desperate.A && !battle.gaps.A,
    B: battle.desperate.B && !battle.gaps.B,
  };
  const unityBefore = { A: s.players.A.unity, B: s.players.B.unity };
  const side = (p: Player): BattleSide => ({
    choice: choices[p],
    lines: [],
    power: 0,
    holding: armies[p].holding,
    desperate: battle.desperate[p],
    gapOpened: battle.gaps[p],
    strengthBefore: armies[p].strength,
    strengthAfter: armies[p].strength,
    unityChange: 0,
    retreatedTo: null,
  });
  const report: BattleReport = {
    region, winner: null, margin: null, decidedBy: "withdraw", sides: { A: side("A"), B: side("B") },
  };

  for (const p of PLAYERS) {
    const choice = choices[p];
    if (choice.withdraw || choice.indirect !== "fire") continue;
    changeSupply(ctx, "R7.3", p, -balance.costs.fire, "fire", region);
    ravage(ctx, "R7.3", region, "fire");
  }

  const hurt = (p: Player, rule: string, amount: number, cause: "battle" | "withdraw") =>
    changeStrength(ctx, rule, armies[p], -amount, cause, true);
  const retreat = (p: Player) => {
    if (armies[p].strength === 0) return;
    const to = legalRetreats(s, region, p, battle.gaps[p])[0];
    if (!to) return;
    report.sides[p].retreatedTo = to;
    moveInRetreat(ctx, armies[p], to);
  };

  if (choices.A.withdraw || choices.B.withdraw) {
    for (const p of PLAYERS) {
      const theirs = choices[other(p)];
      if (choices[p].withdraw && !theirs.withdraw && theirs.direct === "press") {
        hurt(p, "R7.5", balance.battle.withdrawPressLoss, "withdraw");
      }
    }
    report.sides.A.strengthAfter = armies.A.strength;
    report.sides.B.strengthAfter = armies.B.strength;
    const both = choices.A.withdraw && choices.B.withdraw;
    // Initiative goes first, so two armies cannot retreat into the same region.
    for (const p of [s.initiative, other(s.initiative)]) {
      if (choices[p].withdraw && !(both && armies[p].holding)) retreat(p);
    }
  } else {
    for (const p of PLAYERS) {
      const lines = powerLines(s, battle, p, choices[p] as Tactics, choices[other(p)] as Tactics);
      report.sides[p].lines = lines;
      report.sides[p].power = lines.reduce((sum, l) => sum + l.value, 0);
    }
    const diff = report.sides.A.power - report.sides.B.power;
    let winner: Player;
    if (diff !== 0) {
      winner = diff > 0 ? "A" : "B";
      report.decidedBy = "power";
    } else if (armies.A.holding || armies.B.holding) {
      winner = armies.A.holding ? "A" : "B";
      report.decidedBy = "holding";
    } else {
      winner = s.initiative;
      report.decidedBy = "initiative";
    }
    const loser = other(winner);
    const margin = Math.abs(diff);
    const result = balance.battle.results.find((r) => margin >= r.minMargin)!;
    report.winner = winner;
    report.margin = margin;
    hurt(loser, desperate[loser] ? "R7.9" : "R7.6",
      desperate[loser] ? armies[loser].strength : result.loserStrength, "battle");
    hurt(winner, "R7.6", result.winnerStrength, "battle");
    changeUnity(ctx, "R7.6", loser, -result.loserUnity, "battle", region);
    if (desperate[loser]) changeUnity(ctx, "R7.9", loser, -balance.battle.desperateUnity, "desperate", region);
    changeUnity(ctx, "R7.6", winner, result.winnerUnity, "battle", region);
    for (const p of PLAYERS) report.sides[p].strengthAfter = armies[p].strength;
    retreat(loser);
  }

  for (const p of PLAYERS) {
    const choice = choices[p];
    report.sides[p].unityChange = s.players[p].unity - unityBefore[p];
    if (!choice.withdraw) s.players[p].lastTactics = { direct: choice.direct, indirect: choice.indirect };
    if (armies[p].strength === 0) removeArmy(ctx, "R7.6", armies[p], "destroyed");
  }
  if (report.winner) {
    emit(ctx, "R7.6", { type: "battle", report: structuredClone(report) });
  } else {
    // No power was compared, so nobody learns the other side's strength.
    for (const p of PLAYERS) {
      const seen = structuredClone(report);
      Object.assign(seen.sides[other(p)], { strengthBefore: null, strengthAfter: null });
      emit(ctx, "R7.5", { type: "battle", report: seen }, p);
    }
  }
}

/** Moves a beaten army. It may merge with a friend, and it chases off any decoy there. */
function moveInRetreat(ctx: Ctx, army: Army, to: string): void {
  const { s } = ctx;
  emit(ctx, "R7.8", { type: "retreat", player: army.owner, army: army.id, from: army.region, to });
  army.region = to;
  army.retreated = true;
  army.holding = false;
  army.entries = [];
  for (const a of s.armies.filter((a) => a.region === to && a !== army)) {
    if (a.strength === 0) {
      removeArmy(ctx, "R3.6", a, "decoyRemoved");
    } else {
      // The army already there keeps its own orders. The newcomer only adds strength.
      a.strength += army.strength;
      s.armies = s.armies.filter((x) => x !== army);
      emit(ctx, "R3.4", { type: "merged", player: a.owner, region: to, army: a.id });
    }
  }
}
