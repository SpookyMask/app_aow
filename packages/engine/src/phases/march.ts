import { balance } from "../balance";
import { emit, removeArmy, type Ctx } from "../events";
import { getRegion } from "../map";
import type { Army } from "../types";
import type { Unit } from "./plan";

const idNumber = (a: Army) => Number(a.id.slice(1));

export function march(ctx: Ctx, units: Unit[]): void {
  const { s } = ctx;
  /** Regions each unit left, for undoing moves (R6.5). */
  const trail = new Map<Army, string[]>(units.map((u) => [u.army, []]));
  let active = units;

  const meet = () => {
    const crimson = new Set(active.filter((u) => u.army.owner === "B").map((u) => u.army.region));
    const shared = new Set(active.filter((u) => u.army.owner === "A" && crimson.has(u.army.region)).map((u) => u.army.region));
    for (const region of [...shared].sort()) {
      const here = active.filter((u) => u.army.region === region);
      for (const u of here) u.stopped = true; // R6.2
      // R3.6: a decoy disappears whenever it meets any enemy piece.
      const decoys = here.filter((u) => u.army.strength === 0);
      for (const u of decoys) removeArmy(ctx, "R3.6", u.army, "decoyRemoved");
      active = active.filter((u) => !decoys.includes(u));
    }
  };

  for (const pulse of [1, 2] as const) {
    const moving = active.filter((u) => !u.stopped && u.path.length >= pulse);
    const target = (u: Unit) => u.path[pulse - 1];
    // R6.3: when enemies would swap regions, only the side with initiative moves.
    const blocked = moving.filter((u) =>
      u.army.owner !== s.initiative &&
      moving.some((v) => v.army.owner === s.initiative && v.army.region === target(u) && target(v) === u.army.region));
    for (const u of blocked) {
      u.stopped = true;
      emit(ctx, "R6.3", { type: "crossing", player: u.army.owner, region: u.army.region });
    }
    for (const u of moving) {
      if (u.stopped) continue;
      const from = u.army.region;
      trail.get(u.army)!.push(from);
      u.army.region = target(u);
      u.army.entries = [from];
      emit(ctx, "R6.1", { type: "move", player: u.army.owner, army: u.army.id, from, to: u.army.region, pulse });
    }
    meet();
  }

  // R6.5: undo moves until nothing is too strong. Starting positions are always legal, so this ends.
  for (;;) {
    const crowded = groups(active, (u) => u.army)
      .find((group) => group.length > 1 && group.reduce((sum, u) => sum + u.army.strength, 0) > balance.limits.armyStrength);
    if (!crowded) break;
    const { army } = crowded
      .filter((u) => trail.get(u.army)!.length > 0)
      .sort((a, b) => a.army.strength - b.army.strength || idNumber(a.army) - idNumber(b.army))[0];
    army.region = trail.get(army)!.pop()!;
    const before = trail.get(army)!.at(-1);
    army.entries = before ? [before] : [];
    emit(ctx, "R6.5", { type: "bounced", player: army.owner, region: army.region });
    meet();
  }

  mergeArmies(ctx);
  const crimson = new Set(s.armies.filter((a) => a.owner === "B").map((a) => a.region));
  s.battles = s.armies.filter((a) => a.owner === "A" && crimson.has(a.region)).map((a) => a.region)
    .sort((a, b) => getRegion(b).value - getRegion(a).value || (a < b ? -1 : 1));
}

/** Pieces of one player in one region, ordered by region and then by player. */
function groups<T>(items: readonly T[], piece: (item: T) => Army): T[][] {
  const byPlace = new Map<string, T[]>();
  for (const item of items) {
    const { region, owner } = piece(item);
    const group = byPlace.get(region + owner);
    if (group) group.push(item);
    else byPlace.set(region + owner, [item]);
  }
  return [...byPlace].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, group]) => group);
}

function mergeArmies(ctx: Ctx): void {
  for (const here of groups(ctx.s.armies, (a) => a)) {
    if (here.length > 1) {
      const { region, owner: p } = here[0];
      const armies = here.filter((a) => a.strength > 0);
      const [keep, ...rest] = (armies.length ? armies : here).sort((a, b) => idNumber(a) - idNumber(b));
      for (const a of here) if (a.strength === 0 && a !== keep) removeArmy(ctx, "R3.5", a, "decoyRemoved");
      if (armies.length < 2) continue;
      const strongest = armies.reduce((a, b) => (b.strength > a.strength ? b : a));
      Object.assign(keep, {
        strength: armies.reduce((sum, a) => sum + a.strength, 0),
        holding: armies.some((a) => a.holding),
        forced: armies.some((a) => a.forced),
        forage: armies.some((a) => a.forage),
        instruction: strongest.instruction,
        reserved: armies.reduce((sum, a) => sum + a.reserved, 0),
        entries: [...new Set(armies.flatMap((a) => a.entries))],
      });
      ctx.s.armies = ctx.s.armies.filter((a) => !rest.includes(a));
      emit(ctx, "R3.4", { type: "merged", player: p, region, army: keep.id });
    }
  }
}
