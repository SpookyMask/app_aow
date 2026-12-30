import { balance } from "../balance";
import { changeStrength, changeSupply, changeUnity, emit, ravage, removeArmy, type Ctx } from "../events";
import { CAPITAL, getRegion, isCapital } from "../map";
import { enemyArmyIn, envoyCost, inField, isSupplied, scoreOf, supplyChain, upkeepOf } from "../supply";
import type { Army, GameResult, GameState, Player } from "../types";
import { other, PLAYERS } from "../types";

export function settle(ctx: Ctx): void {
  const { s } = ctx;
  const foraged = forage(ctx);
  capture(ctx);
  alliances(ctx);
  restore(ctx);
  siege(ctx);
  upkeep(ctx, foraged);
  unity(ctx);
  const result = victory(s);
  if (result) finish(ctx, result.rule, result);
}

export function finish(ctx: Ctx, rule: string, result: Omit<GameResult, "scores">): void {
  const { s } = ctx;
  s.result = { winner: result.winner, reason: result.reason, scores: scores(s) };
  s.phase = "over";
  emit(ctx, rule, { type: "over", result: s.result });
}

const scores = (s: GameState): GameResult["scores"] => ({
  A: scoreOf(s.regions, s.players.A.unity, "A"),
  B: scoreOf(s.regions, s.players.B.unity, "B"),
});

/** Armies are handled in region order, so the result never depends on creation order. */
const inOrder = (s: GameState): Army[] =>
  s.armies.filter((a) => a.strength > 0).sort((a, b) => (a.region < b.region ? -1 : 1));

function forage(ctx: Ctx): Set<Army> {
  const fed = new Set<Army>();
  for (const a of inOrder(ctx.s)) {
    if (!a.forage || isCapital(a.region) || ctx.s.regions[a.region].ravaged) continue;
    ravage(ctx, "R5.1", a.region, "forage");
    fed.add(a);
  }
  return fed;
}

function takeControl(ctx: Ctx, rule: string, region: string, player: Player, by: "envoy" | "assault" | "alliance") {
  const ground = ctx.s.regions[region];
  const { home } = getRegion(region);
  if (home && ground.controller === home && home !== player) ctx.s.homeLost[home].push(region);
  ground.controller = player;
  emit(ctx, rule, { type: "captured", player, region, by });
}

function capture(ctx: Ctx): void {
  const { s } = ctx;
  for (const a of inOrder(s)) {
    const p = a.owner;
    const cost = envoyCost(s.regions, a.region, p);
    // Give back what was set aside, then charge for the region where the army really is.
    changeSupply(ctx, "R5.3", p, a.reserved, "refund", a.region);
    a.reserved = 0;
    if (a.instruction === "pass" || a.retreated || cost === null || enemyArmyIn(s.armies, a.region, p)) continue;
    if (a.instruction === "envoy") {
      if (s.players[p].supply < cost) {
        emit(ctx, "R8.1", { type: "captureFailed", player: p, region: a.region }, p);
        continue;
      }
      changeSupply(ctx, "R8.1", p, -cost, "envoy", a.region);
      takeControl(ctx, "R8.1", a.region, p, "envoy");
    } else {
      takeControl(ctx, "R8.1", a.region, p, "assault");
      ravage(ctx, "R8.1", a.region, "assault");
    }
  }
}

function alliances(ctx: Ctx): void {
  const { s } = ctx;
  const bids = PLAYERS.flatMap((p) => {
    const bid = s.plans[p]?.alliance;
    return bid ? [{ p, ...bid }] : [];
  });
  const valid = bids.filter((b) => s.regions[b.region].controller === null && !enemyArmyIn(s.armies, b.region, b.p));
  for (const b of bids) {
    const wins = valid.includes(b) && !valid.some((x) => x !== b && x.region === b.region && x.bid >= b.bid);
    if (wins) {
      takeControl(ctx, "R8.2", b.region, b.p, "alliance");
    } else {
      changeSupply(ctx, "R8.2", b.p, b.bid, "refund", b.region);
      emit(ctx, "R8.2", { type: "allianceFailed", player: b.p, region: b.region }, b.p);
    }
  }
}

function restore(ctx: Ctx): void {
  const { s } = ctx;
  for (const p of PLAYERS) {
    for (const region of s.plans[p]?.restore ?? []) {
      const ground = s.regions[region];
      if (ground.controller === p && ground.ravaged && !enemyArmyIn(s.armies, region, p)) {
        ground.ravaged = false;
        emit(ctx, "R8.3", { type: "restored", player: p, region });
      } else {
        changeSupply(ctx, "R8.3", p, balance.costs.restore, "refund", region);
      }
    }
  }
}

function siege(ctx: Ctx): void {
  const { s } = ctx;
  for (const p of PLAYERS) {
    const me = s.players[p];
    const target = CAPITAL[other(p)];
    const army = s.armies.find((a) => a.owner === p && a.region === target && a.strength >= balance.siege.minStrength);
    const counts = army && isSupplied(supplyChain(s.regions, s.armies, p), target);
    const before = me.siegeSeasons;
    me.siegeSeasons = counts ? before + 1 : 0;
    if (me.siegeSeasons !== before) emit(ctx, "R8.4", { type: "siege", player: p, count: me.siegeSeasons });
    if (counts) changeStrength(ctx, "R8.4", army, -balance.siege.attrition, "siege", false);
  }
}

function upkeep(ctx: Ctx, foraged: ReadonlySet<Army>): void {
  const { s } = ctx;
  for (const p of PLAYERS) {
    const chain = supplyChain(s.regions, s.armies, p);
    const mine = inOrder(s).filter((a) => a.owner === p && !foraged.has(a)).sort((a, b) => b.strength - a.strength);
    for (const a of mine) {
      const cost = upkeepOf(a, p, s.season, s.weather, isSupplied(chain, a.region));
      if (cost <= s.players[p].supply) {
        changeSupply(ctx, "R8.5", p, -cost, "upkeep", a.region);
        continue;
      }
      changeStrength(ctx, "R8.7", a, -balance.upkeep.unpaidStrength, "unpaid", false);
      changeUnity(ctx, "R8.7", p, -balance.upkeep.unpaidUnity, "unpaid", a.region);
      if (a.strength === 0) removeArmy(ctx, "R3.2", a, "destroyed");
    }
  }
}

function unity(ctx: Ctx): void {
  const { s } = ctx;
  const u = balance.unity;
  for (const p of PLAYERS) {
    for (const region of s.homeLost[p]) changeUnity(ctx, "R8.8", p, u.regionLost, "regionLost", region);
    for (const region of s.homeRavaged[p]) changeUnity(ctx, "R8.8", p, u.homeRavaged, "homeRavaged", region);
    const abroad = s.armies.some((a) => a.owner === p && a.strength > 0 && inField(a.region, p));
    if (!abroad) changeUnity(ctx, "R8.8", p, u.rest, "rest");
    else if (s.season >= u.longWarSeason) changeUnity(ctx, "R8.8", p, u.longWar, "longWar");
  }
}

/** R1.1 to R1.5. */
function victory(s: GameState): (Omit<GameResult, "scores"> & { rule: string }) | null {
  const { A, B } = s.players;
  const wins = (p: Player): "siege" | "collapse" | null =>
    s.players[p].siegeSeasons >= balance.siege.seasons ? "siege" : s.players[other(p)].unity === 0 ? "collapse" : null;
  const [a, b] = [wins("A"), wins("B")];
  if (a && b) return { rule: "R1.4", winner: "draw", reason: a };
  if (a ?? b) return { rule: (a ?? b) === "siege" ? "R1.2" : "R1.1", winner: a ? "A" : "B", reason: (a ?? b)! };
  if (s.season < balance.seasons) return null;
  return { rule: "R1.3", ...byScore(s, A.strengthLost, B.strengthLost) };
}

export function byScore(s: GameState, lostA: number, lostB: number): Omit<GameResult, "scores"> {
  const total = scores(s);
  const { A, B } = s.players;
  if (total.A.total !== total.B.total) return { winner: total.A.total > total.B.total ? "A" : "B", reason: "score" };
  if (A.unity !== B.unity) return { winner: A.unity > B.unity ? "A" : "B", reason: "unity" };
  if (lostA !== lostB) return { winner: lostA < lostB ? "A" : "B", reason: "strengthLost" };
  return { winner: "draw", reason: "tie" };
}
