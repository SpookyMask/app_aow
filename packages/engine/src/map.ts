import type { Player, Terrain } from "./types";

export type Region = {
  id: string;
  name: string;
  terrain: Terrain;
  value: number;
  supply: number;
  home: Player | null;
  links: readonly string[];
};

const region = (
  id: string,
  name: string,
  terrain: Terrain,
  value: number,
  supply: number,
  links: string,
): Region => ({
  id,
  name,
  terrain,
  value,
  supply,
  home: id.startsWith("N") ? null : (id[0] as Player),
  links: links.split(" "),
});

export const REGIONS: readonly Region[] = [
  region("A1", "Azure Court", "Capital", 4, 3, "A2 A3 A4"),
  region("A2", "Long Fields", "Plains", 2, 2, "A1 A4 N1 N2"),
  region("A3", "Cedar Shade", "Forest", 2, 1, "A1 A4 N3 N7"),
  region("A4", "Stone Gate", "Pass", 1, 1, "A1 A2 A3 N2 N3"),
  region("N1", "Reed Marsh", "Marsh", 1, 1, "A2 B2 N2 N4 N5"),
  region("N2", "West Ridge", "Hills", 2, 1, "A2 A4 N1 N4"),
  region("N3", "West Meadow", "Plains", 2, 2, "A3 A4 N4 N7"),
  region("N4", "Crossroads", "City", 4, 2, "N1 N2 N3 N5 N6 N7"),
  region("N5", "East Ridge", "Hills", 2, 1, "B2 B4 N1 N4"),
  region("N6", "East Meadow", "Plains", 2, 2, "B3 B4 N4 N7"),
  region("N7", "Old Forest", "Forest", 1, 1, "A3 B3 N3 N4 N6"),
  region("B1", "Crimson Court", "Capital", 4, 3, "B2 B3 B4"),
  region("B2", "Broad Fields", "Plains", 2, 2, "B1 B4 N1 N5"),
  region("B3", "Pine Shade", "Forest", 2, 1, "B1 B4 N6 N7"),
  region("B4", "Iron Gate", "Pass", 1, 1, "B1 B2 B3 N5 N6"),
];

export const CAPITAL: Record<Player, string> = { A: "A1", B: "B1" };

const BY_ID = new Map(REGIONS.map((r) => [r.id, r]));

export function getRegion(id: string): Region {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`Unknown region ${id}`);
  return found;
}

function measure(from: string): Record<string, number> {
  const result: Record<string, number> = { [from]: 0 };
  const queue = [from];
  for (const id of queue) {
    for (const next of getRegion(id).links) {
      if (next in result) continue;
      result[next] = result[id] + 1;
      queue.push(next);
    }
  }
  return result;
}
const DISTANCES = Object.fromEntries(REGIONS.map((r) => [r.id, measure(r.id)]));

/** Number of moves between two regions, ignoring armies. */
export const distance = (from: string, to: string): number => DISTANCES[from][to];

export const REGION_IDS: readonly string[] = REGIONS.map((r) => r.id);
export const homeRegions = (p: Player): string[] =>
  REGIONS.filter((r) => r.home === p).map((r) => r.id);
export const isCapital = (id: string): boolean => getRegion(id).terrain === "Capital";
export const linked = (a: string, b: string): boolean => getRegion(a).links.includes(b);
