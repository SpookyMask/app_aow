// All balance numbers and map data live here (spec T5). No rule code.

export type Player = 'A' | 'B';
export type Terrain = 'Capital' | 'Plains' | 'Forest' | 'Hills' | 'Marsh' | 'City' | 'Pass';
export type Weather = 'clear' | 'rain' | 'wind' | 'fog' | 'snow';

export interface RegionDef {
  id: string;
  name: string;
  terrain: Terrain;
  value: number;
  supply: number;
  home: Player | null;
  adj: string[];
}

export const CONFIG = {
  seasons: 8,
  start: { supply: 6, unity: 12, strength: 10, maxPerRegion: 5, spies: 2, decoys: 1 },
  limits: { armyStrength: 8, totalStrength: 14, armies: 4, decoys: 2, spies: 3 },
  costs: { recruit: 2, recruitShaken: 3, allianceExtra: 2, restore: 2, spy: 3, decoy: 1, forcedMarch: 1, fire: 1 },
  tactics: {
    direct: 2,
    indirect: 3,
    flankInPass: 1,
    // Total bonus for a winning Ambush in Forest: the base 3 plus the +1 from SPECS section 2.
    ambushInForest: 4,
    repeatPenalty: 1,
    fireInWindBonus: 1,
  },
  // Defender bonus by terrain. Capital also uses the siege rules (section 8).
  terrain: { Plains: 0, Forest: 0, Hills: 1, Marsh: 1, City: 1, Pass: 2, Capital: 2 } as Record<Terrain, number>,
  fireTerrain: ['Plains', 'Forest'] as Terrain[],
  fireWeather: ['clear', 'wind', 'fog'] as Weather[],
  unity: { shaken: 3, rest: 1, longWarSeason: 6, longWar: -1, max: 12 },
  siege: { minStrength: 6, attrition: 2, seasons: 3 },
  shakenPenalty: 1,
  forcedMarchPenalty: 1,
} as const;

// Map from SPECS section 2. 15 regions, 32 connections.
export const REGIONS: RegionDef[] = [
  { id: 'A1', name: 'Azure Court', terrain: 'Capital', value: 4, supply: 3, home: 'A', adj: ['A2', 'A3', 'A4'] },
  { id: 'A2', name: 'Long Fields', terrain: 'Plains', value: 2, supply: 2, home: 'A', adj: ['A1', 'A4', 'N1', 'N2'] },
  { id: 'A3', name: 'Cedar Shade', terrain: 'Forest', value: 2, supply: 1, home: 'A', adj: ['A1', 'A4', 'N3', 'N7'] },
  { id: 'A4', name: 'Stone Gate', terrain: 'Pass', value: 1, supply: 1, home: 'A', adj: ['A1', 'A2', 'A3', 'N2', 'N3'] },
  { id: 'N1', name: 'Reed Marsh', terrain: 'Marsh', value: 1, supply: 1, home: null, adj: ['A2', 'B2', 'N2', 'N4', 'N5'] },
  { id: 'N2', name: 'West Ridge', terrain: 'Hills', value: 2, supply: 1, home: null, adj: ['A2', 'A4', 'N1', 'N4'] },
  { id: 'N3', name: 'West Meadow', terrain: 'Plains', value: 2, supply: 2, home: null, adj: ['A3', 'A4', 'N4', 'N7'] },
  { id: 'N4', name: 'Crossroads', terrain: 'City', value: 4, supply: 2, home: null, adj: ['N1', 'N2', 'N3', 'N5', 'N6', 'N7'] },
  { id: 'N5', name: 'East Ridge', terrain: 'Hills', value: 2, supply: 1, home: null, adj: ['B2', 'B4', 'N1', 'N4'] },
  { id: 'N6', name: 'East Meadow', terrain: 'Plains', value: 2, supply: 2, home: null, adj: ['B3', 'B4', 'N4', 'N7'] },
  { id: 'N7', name: 'Old Forest', terrain: 'Forest', value: 1, supply: 1, home: null, adj: ['A3', 'B3', 'N3', 'N4', 'N6'] },
  { id: 'B1', name: 'Crimson Court', terrain: 'Capital', value: 4, supply: 3, home: 'B', adj: ['B2', 'B3', 'B4'] },
  { id: 'B2', name: 'Broad Fields', terrain: 'Plains', value: 2, supply: 2, home: 'B', adj: ['B1', 'B4', 'N1', 'N5'] },
  { id: 'B3', name: 'Pine Shade', terrain: 'Forest', value: 2, supply: 1, home: 'B', adj: ['B1', 'B4', 'N6', 'N7'] },
  { id: 'B4', name: 'Iron Gate', terrain: 'Pass', value: 1, supply: 1, home: 'B', adj: ['B1', 'B2', 'B3', 'N5', 'N6'] },
];

export const CAPITALS: Record<Player, string> = { A: 'A1', B: 'B1' };

export function regionDef(id: string): RegionDef {
  const r = REGIONS.find((x) => x.id === id);
  if (!r) throw new Error(`Unknown region ${id}`);
  return r;
}
