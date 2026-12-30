import { balance } from "./balance";
import { getRegion } from "./map";
import type { Army, Cause, GameEvent, GameState, Player } from "./types";

/** A working copy of the state plus the events created so far. */
export type Ctx = { s: GameState; events: GameEvent[] };

type Body<T> = T extends unknown ? Omit<T, "rule" | "season" | "only"> : never;

export function emit(ctx: Ctx, rule: string, body: Body<GameEvent>, only?: Player): void {
  ctx.events.push({ rule, season: ctx.s.season, ...(only && { only }), ...body } as GameEvent);
}

/** Supply is secret, so only its owner sees the change. */
export function changeSupply(
  ctx: Ctx, rule: string, player: Player, amount: number, cause: Cause, region?: string,
): void {
  if (amount === 0) return;
  ctx.s.players[player].supply += amount;
  emit(ctx, rule, { type: "supply", player, amount, cause, ...(region && { region }) }, player);
}

export function changeUnity(
  ctx: Ctx, rule: string, player: Player, amount: number, cause: Cause, region?: string,
): void {
  const me = ctx.s.players[player];
  const after = Math.max(0, Math.min(balance.unity.max, me.unity + amount));
  if (after === me.unity) return;
  emit(ctx, rule, { type: "unity", player, amount: after - me.unity, cause, ...(region && { region }) });
  me.unity = after;
}

export function changeStrength(
  ctx: Ctx, rule: string, army: Army, amount: number, cause: Cause, isPublic: boolean,
): void {
  const change = Math.max(amount, -army.strength);
  if (change === 0) return;
  army.strength += change;
  if (change < 0) ctx.s.players[army.owner].strengthLost -= change;
  emit(ctx, rule, { type: "strength", player: army.owner, amount: change, cause, region: army.region },
    isPublic ? undefined : army.owner);
}

export function removeArmy(ctx: Ctx, rule: string, army: Army, type: "destroyed" | "decoyRemoved"): void {
  if (!ctx.s.armies.includes(army)) return;
  ctx.s.armies = ctx.s.armies.filter((a) => a !== army);
  emit(ctx, rule, { type, player: army.owner, region: army.region, army: army.id });
}

export function ravage(ctx: Ctx, rule: string, region: string, cause: "fire" | "assault" | "forage"): void {
  const ground = ctx.s.regions[region];
  if (ground.ravaged) return;
  ground.ravaged = true;
  emit(ctx, rule, { type: "ravaged", region, cause });
  const { home } = getRegion(region);
  if (home) ctx.s.homeRavaged[home].push(region);
}

/** Events that `player` may see. */
export const eventsFor = (events: readonly GameEvent[], player: Player): GameEvent[] =>
  events.filter((e) => !e.only || e.only === player);
