import { CONFIG, CAPITALS, regionDef, type Player, type Terrain, type Weather } from './config.js';

// Battle rules, SPECS section 7. Pure: no randomness, no UI.

export type DirectTactic = 'press' | 'harry' | 'holdLine';
export type IndirectTactic = 'flank' | 'ambush' | 'reserve' | 'fire';
export interface Tactics { direct: DirectTactic; indirect: IndirectTactic }
export type Choice = Tactics | 'withdraw';

const DIRECT_BEATS: Record<DirectTactic, DirectTactic> = { press: 'harry', harry: 'holdLine', holdLine: 'press' };
const INDIRECT_BEATS: Record<IndirectTactic, IndirectTactic[]> = {
  flank: ['reserve'],
  ambush: ['flank'],
  reserve: ['ambush', 'fire'],
  fire: ['flank', 'ambush'],
};

export function beatsDirect(a: DirectTactic, b: DirectTactic): boolean {
  return DIRECT_BEATS[a] === b;
}
export function beatsIndirect(a: IndirectTactic, b: IndirectTactic): boolean {
  return INDIRECT_BEATS[a].includes(b);
}

/** R7.3: Fire needs Plains or Forest, and Clear, Wind or Fog weather. */
export function canFire(terrain: Terrain, weather: Weather): boolean {
  return CONFIG.fireTerrain.includes(terrain) && CONFIG.fireWeather.includes(weather);
}

export interface Side {
  player: Player;
  strength: number;
  holding: boolean;
  shaken: boolean;          // R3.1
  forcedMarch: boolean;     // R5 Forced March this season
  choice: Choice;
  previous: Tactics | null; // last battle's tactics, for R7.4
  /** True if a legal retreat exists (R7.7), or the opponent opened a gap (R7.10). False makes the army Desperate. */
  canRetreat: boolean;
  /** Region chosen for retreat (R7.8). Required when the side loses or withdraws. */
  retreatTo: string | null;
}

export interface BattleInput {
  region: string;
  weather: Weather;
  initiative: Player;
  a: Side;
  b: Side;
}

export interface BattleResult {
  kind: 'fought' | 'withdrawal';
  region: string;
  /** Player who holds the region afterwards, or null if nobody does. */
  stayer: Player | null;
  winner: Player | null;
  margin: number;
  power: Record<Player, number>;
  retreats: Partial<Record<Player, string>>;
  destroyed: Player[];
  strengthChange: Record<Player, number>;
  unityChange: Record<Player, number>;
  fireBy: Player[];
  lines: string[];
}

function other(p: Player): Player {
  return p === 'A' ? 'B' : 'A';
}

function sideOf(input: BattleInput, p: Player): Side {
  return p === input.a.player ? input.a : input.b;
}

function emptyRecord(): Record<Player, number> {
  return { A: 0, B: 0 };
}

export function resolveBattle(input: BattleInput): BattleResult {
  const region = regionDef(input.region);
  const { a, b } = input;
  if (a.player === b.player) throw new Error('Both sides belong to the same player');

  if (a.choice === 'withdraw' || b.choice === 'withdraw') {
    return resolveWithdrawal(input);
  }

  const lines: string[] = [];
  const scoreA = scoreSide(input, a, b, region.terrain, lines);
  const scoreB = scoreSide(input, b, a, region.terrain, lines);
  const power = { [a.player]: scoreA, [b.player]: scoreB } as Record<Player, number>;

  // Who wins: higher power; tie goes to the Holding army, then to initiative (R7.6).
  let winner: Player;
  if (scoreA !== scoreB) {
    winner = scoreA > scoreB ? a.player : b.player;
  } else if (a.holding !== b.holding) {
    winner = a.holding ? a.player : b.player;
    lines.push(`Power tied. ${winner} is Holding and wins the tie (R7.6)`);
  } else {
    winner = input.initiative;
    lines.push('Power tied and neither side was Holding. Initiative decides (R7.6)');
  }
  const loser = other(winner);
  const margin = Math.abs(scoreA - scoreB);
  const W = sideOf(input, winner);
  const L = sideOf(input, loser);

  const strengthChange = emptyRecord();
  const unityChange = emptyRecord();
  // Result table, SPECS section 7.
  if (margin <= 2) {
    strengthChange[loser] -= 1;
    unityChange[loser] -= 1;
    strengthChange[winner] -= 1;
  } else if (margin <= 5) {
    strengthChange[loser] -= 2;
    unityChange[loser] -= 1;
    unityChange[winner] += 1;
  } else {
    strengthChange[loser] -= 4;
    unityChange[loser] -= 2;
    unityChange[winner] += 1;
  }
  lines.push(`Margin ${margin}: ${winner} wins (result table)`);

  // Desperate loser (R7.9): destroyed, owner loses 1 more Unity.
  const destroyed: Player[] = [];
  const retreats: Partial<Record<Player, string>> = {};
  if (!L.canRetreat) {
    destroyed.push(loser);
    unityChange[loser] -= 1;
    lines.push(`${loser} had no legal retreat and is Desperate: the army is destroyed and ${loser} loses 1 more Unity (R7.9)`);
  } else {
    if (!L.retreatTo) throw new Error('Losing side needs a retreatTo region');
    retreats[loser] = L.retreatTo;
    lines.push(`${loser} retreats to ${L.retreatTo} (R7.8)`);
  }

  // Strength 0 means removed. A winner reduced to 0 is removed too (rulings).
  if (W.strength + strengthChange[winner] <= 0) destroyed.push(winner);

  const fireBy: Player[] = [];
  if (a.choice !== 'withdraw' && a.choice.indirect === 'fire') fireBy.push(a.player);
  if (b.choice !== 'withdraw' && b.choice.indirect === 'fire') fireBy.push(b.player);

  return {
    kind: 'fought',
    region: region.id,
    stayer: destroyed.includes(winner) ? null : winner,
    winner,
    margin,
    power,
    retreats,
    destroyed,
    strengthChange,
    unityChange,
    fireBy,
    lines,
  };
}

function scoreSide(
  input: BattleInput,
  me: Side,
  opp: Side,
  terrain: Terrain,
  lines: string[],
): number {
  const c = me.choice as Tactics;
  const oc = opp.choice as Tactics;
  const desperate = !me.canRetreat;
  const base = desperate ? me.strength * 2 : me.strength;
  let total = base;
  const tag = `${me.player}:`;
  lines.push(`${tag} strength ${me.strength}${desperate ? ' doubled (Desperate, R7.9)' : ''} = ${base}`);

  // Direct tactic
  if (beatsDirect(c.direct, oc.direct)) {
    let bonus = CONFIG.tactics.direct;
    if (me.previous && me.previous.direct === c.direct) {
      bonus -= CONFIG.tactics.repeatPenalty;
      lines.push(`${tag} ${c.direct} beats ${oc.direct} (+${CONFIG.tactics.direct}), repeated tactic (R7.4) -${CONFIG.tactics.repeatPenalty}`);
    } else {
      lines.push(`${tag} ${c.direct} beats ${oc.direct} (+${bonus})`);
    }
    total += bonus;
  }

  // Indirect tactic
  if (beatsIndirect(c.indirect, oc.indirect)) {
    let bonus: number = CONFIG.tactics.indirect;
    const notes: string[] = [];
    if (c.indirect === 'flank' && terrain === 'Pass') {
      bonus = CONFIG.tactics.flankInPass;
      notes.push('Flank in a Pass gives +1 instead of +3');
    }
    if (c.indirect === 'ambush' && terrain === 'Forest') {
      bonus = CONFIG.tactics.ambushInForest;
      notes.push('Ambush in Forest (+1 included)');
    }
    if (c.indirect === 'fire' && input.weather === 'wind') {
      bonus += CONFIG.tactics.fireInWindBonus;
      notes.push('Fire in Wind +1');
    }
    if (me.previous && me.previous.indirect === c.indirect) {
      bonus -= CONFIG.tactics.repeatPenalty;
      notes.push('repeated tactic (R7.4) -1');
    }
    lines.push(`${tag} ${c.indirect} beats ${oc.indirect} (+${bonus}${notes.length ? '; ' + notes.join(', ') : ''})`);
    total += bonus;
  }

  // Terrain: only a Holding army gets it (R7.6)
  if (me.holding) {
    const t = CONFIG.terrain[terrain];
    if (t > 0) {
      total += t;
      lines.push(`${tag} Holding on ${terrain} (+${t})`);
    }
  }

  if (me.shaken) {
    total -= CONFIG.shakenPenalty;
    lines.push(`${tag} Shaken (-${CONFIG.shakenPenalty})`);
  }
  if (me.forcedMarch) {
    total -= CONFIG.forcedMarchPenalty;
    lines.push(`${tag} Forced March (-${CONFIG.forcedMarchPenalty})`);
  }

  lines.push(`${tag} power ${total}`);
  return total;
}

function resolveWithdrawal(input: BattleInput): BattleResult {
  const { a, b } = input;
  const lines: string[] = [];
  const strengthChange = emptyRecord();
  const retreats: Partial<Record<Player, string>> = {};
  const withdrawing = [a, b].filter((s) => s.choice === 'withdraw');

  for (const s of withdrawing) {
    if (!s.canRetreat || !s.retreatTo) throw new Error(`${s.player} cannot withdraw without a legal retreat (R7.5)`);
    const opp = s.player === a.player ? b : a;
    if (opp.choice !== 'withdraw' && opp.choice.direct === 'press') {
      strengthChange[s.player] -= 1;
      lines.push(`${s.player} withdraws while ${opp.player} chose Press: -1 strength (R7.5)`);
    } else {
      lines.push(`${s.player} withdraws without loss (R7.5)`);
    }
  }

  let stayer: Player | null;
  if (withdrawing.length === 2) {
    if (a.holding || b.holding) {
      stayer = a.holding ? a.player : b.player;
      lines.push('Both withdraw: the Holding army stays (R7.5)');
    } else {
      stayer = null;
      lines.push('Both withdraw and neither was Holding: both retreat (R7.5)');
    }
  } else {
    stayer = withdrawing[0]!.player === a.player ? b.player : a.player;
  }

  for (const s of withdrawing) {
    if (stayer !== s.player && s.retreatTo) retreats[s.player] = s.retreatTo;
  }

  return {
    kind: 'withdrawal',
    region: input.region,
    stayer,
    winner: null,
    margin: 0,
    power: { A: 0, B: 0 },
    retreats,
    destroyed: [],
    strengthChange,
    unityChange: emptyRecord(),
    fireBy: [],
    lines,
  };
}

/**
 * R7.7 and R7.8: pick the retreat. `isLegal` says whether a neighbour is free for this army
 * (no enemy army, not used by the enemy to enter, yours or unclaimed, room under the limit).
 * Among legal neighbours, pick the one closest to the owner's capital, then the lowest ID.
 */
export function chooseRetreat(
  from: string,
  owner: Player,
  isLegal: (regionId: string) => boolean,
): string | null {
  const dist = distancesFrom(CAPITALS[owner]);
  const candidates = regionDef(from).adj.filter(isLegal);
  if (candidates.length === 0) return null;
  candidates.sort((x, y) => {
    const dx = dist.get(x) ?? Infinity;
    const dy = dist.get(y) ?? Infinity;
    if (dx !== dy) return dx - dy;
    return x < y ? -1 : x > y ? 1 : 0;
  });
  return candidates[0]!;
}

function distancesFrom(start: string): Map<string, number> {
  const dist = new Map<string, number>([[start, 0]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i]!;
    for (const n of regionDef(cur).adj) {
      if (!dist.has(n)) {
        dist.set(n, dist.get(cur)! + 1);
        queue.push(n);
      }
    }
  }
  return dist;
}
