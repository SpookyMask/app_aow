import { balance } from "./balance";
import { CAPITAL, getRegion, homeRegions } from "./map";
import type { Player, RegionState, Weather } from "./types";
import { other } from "./types";

export type Piece = { owner: Player; region: string; strength?: number };
type Regions = Record<string, RegionState>;

/** Is there an enemy army of `player` here? Pieces of unknown strength count as armies. */
export const enemyArmyIn = (pieces: readonly Piece[], region: string, player: Player): boolean =>
  pieces.some((a) => a.region === region && a.owner !== player && a.strength !== 0);

/** R8.6: controlled regions joined to a controlled home region, without enemy armies. */
export function supplyChain(regions: Regions, pieces: readonly Piece[], player: Player): Set<string> {
  const open = (id: string) =>
    regions[id].controller === player && !enemyArmyIn(pieces, id, player);
  const queue = homeRegions(player).filter(open);
  const chain = new Set(queue);
  for (const id of queue) {
    for (const next of getRegion(id).links) {
      if (chain.has(next) || !open(next)) continue;
      chain.add(next);
      queue.push(next);
    }
  }
  return chain;
}

export const isSupplied = (chain: ReadonlySet<string>, region: string): boolean =>
  chain.has(region) || getRegion(region).links.some((id) => chain.has(id));

export const inField = (region: string, player: Player): boolean => getRegion(region).home !== player;

/** R8.5. */
export function upkeepOf(
  army: { region: string; strength: number },
  player: Player,
  season: number,
  weather: Weather,
  supplied: boolean,
): number {
  const u = balance.upkeep;
  if (army.strength === 0) return 0;
  if (!inField(army.region, player)) return u.home;
  const base =
    season < u.fieldLateFrom ? u.fieldEarly : Math.ceil(army.strength * u.fieldLatePerStrength);
  return base * (supplied ? 1 : u.unsuppliedMultiplier) + (weather === "snow" ? balance.weather.snowUpkeep : 0);
}

/** R4.1. */
export function incomeRegions(regions: Regions, pieces: readonly Piece[], player: Player): string[] {
  return Object.keys(regions).filter(
    (id) =>
      regions[id].controller === player &&
      !regions[id].ravaged &&
      !enemyArmyIn(pieces, id, player),
  );
}

/** Envoy price (R5.2), or null where an Envoy is impossible. */
export function envoyCost(regions: Regions, region: string, player: Player): number | null {
  if (region === CAPITAL.A || region === CAPITAL.B || regions[region].controller === player) return null;
  const { value, home } = getRegion(region);
  return home === other(player) ? value * balance.costs.envoyEnemyHome : value;
}

export function scoreOf(regions: Regions, unity: number, player: Player) {
  const land = Object.keys(regions)
    .filter((id) => regions[id].controller === player && !regions[id].ravaged)
    .reduce((sum, id) => sum + getRegion(id).value, 0);
  const fromUnity = Math.floor(unity / balance.score.unityDivisor);
  return { regions: land, unity: fromUnity, total: land + fromUnity };
}
