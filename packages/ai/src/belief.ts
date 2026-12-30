import {
  balance, getRegion, incomeRegions, linked, other, REGIONS, upkeepOf,
  type GameEvent, type RegionState, type View,
} from "@wai/engine";

/** Probability of each strength from 0 (decoy) to 8. */
export type Odds = number[];
export type Belief = {
  /** Per enemy piece on the map. */
  pieces: Map<string, { region: string; odds: Odds }>;
  /** Rough estimate of the enemy's supply. */
  supply: number;
};

const MAX = balance.limits.armyStrength;
const normal = (odds: Odds): Odds => {
  const sum = odds.reduce((a, b) => a + b, 0);
  return sum > 0 ? odds.map((x) => x / sum) : Array(MAX + 1).fill(1 / (MAX + 1));
};
const exactly = (n: number): Odds => Array.from({ length: MAX + 1 }, (_, i) => (i === n ? 1 : 0));
/** Setup: 10 strength in 2 or 3 armies of at most 5, and 1 decoy among 3 or 4 pieces. */
const AT_SETUP: Odds = normal([0.27, 0.03, 0.09, 0.2, 0.21, 0.2, 0, 0, 0]);
const NEW_PIECE: Odds = normal([0.45, 0.15, 0.4, 0, 0, 0, 0, 0, 0]);
const UNKNOWN: Odds = normal([0.2, 0.2, 0.2, 0.15, 0.1, 0.08, 0.04, 0.02, 0.01]);

/** Rules out a decoy, even if a false report made the computer certain of one. */
const notDecoy = (odds: Odds): Odds => normal(odds.map((x, i) => (i === 0 ? 0 : x + 1e-6)));
const shift = (odds: Odds, by: number): Odds => {
  const next = Array<number>(MAX + 1).fill(0);
  odds.forEach((x, i) => { next[Math.max(0, Math.min(MAX, i + by))] += x; });
  return normal(next);
};
/** Sum of two armies. */
const together = (a: Odds, b: Odds): Odds => {
  const next = Array<number>(MAX + 1).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => { next[Math.min(MAX, i + j)] += x * y; }));
  return normal(next);
};
/** One of two parts, when it is unknown how the army was divided. */
const partOf = (odds: Odds): Odds => {
  const next = Array<number>(MAX + 1).fill(0);
  odds.forEach((x, total) => {
    if (total < 2) next[total] += x;
    else for (let i = 1; i < total; i++) next[i] += x / (total - 1);
  });
  return normal(next);
};
/** Armies in intact home regions may have been recruited to, without a visible sign. */
const maybeRecruited = (odds: Odds): Odds => {
  const more = [0.72, 0.08, 0.2];
  const next = Array<number>(MAX + 1).fill(0);
  odds.forEach((x, i) => {
    if (i === 0) next[0] += x;
    else more.forEach((p, n) => { next[Math.min(MAX, i + n)] += x * p; });
  });
  return normal(next);
};

/** How far to believe a Scout report (R10.2). */
export const TRUST = 0.8;
export const afterReport = (odds: Odds, reported: number, trust: number): Odds =>
  normal(odds.map((x, i) => (x + 0.004) * ((i === reported ? trust : 0) + (1 - trust) / (MAX + 1))));

/** Rebuilds what the computer believes from the events a player can see (R10.1, R10.2). */
export function believe(view: View, events: readonly GameEvent[], trust = TRUST): Belief {
  const enemy = other(view.player);
  const pieces: Belief["pieces"] = new Map();
  const regions: Record<string, RegionState> = Object.fromEntries(REGIONS.map((r) => [r.id, { controller: r.home, ravaged: false }]));
  let supply = balance.start.supply;
  let season = 0;
  const at = (region: string) => [...pieces.values()].filter((p) => p.region === region);
  const update = (region: string, change: (odds: Odds) => Odds) => { for (const p of at(region)) p.odds = change(p.odds); };
  const track = (id: string, region: string) => {
    let piece = pieces.get(id);
    if (!piece) {
      const parent = [...pieces.values()].find((p) => p.region === region || (season > 1 && linked(p.region, region)));
      const home = getRegion(region).home === enemy;
      piece = { region, odds: season <= 1 && home && at(region).length === 0 ? AT_SETUP : parent ? partOf(parent.odds) : UNKNOWN };
      pieces.set(id, piece);
    }
    return piece;
  };
  // A setup piece is first mentioned when it moves, so this finds where each one started.
  const mentioned = new Set<string>();
  for (const e of events) {
    if (e.type === "pieceCreated") mentioned.add(e.army);
    if (e.type === "season" && e.season > 1) break;
    if ((e.type === "move" || e.type === "decoyRemoved" || e.type === "destroyed") && e.player === enemy && !mentioned.has(e.army)) {
      mentioned.add(e.army);
      const region = e.type === "move" ? e.from : e.region;
      if (at(region).length === 0) track(e.army, region);
    }
  }
  if (view.mode === "game") {
    for (const p of view.theirs) if (!mentioned.has(p.id) && getRegion(p.region).home === enemy && at(p.region).length === 0) track(p.id, p.region);
  }

  for (const e of events) {
    switch (e.type) {
      case "season":
        if (e.season > 1) {
          for (const p of pieces.values()) {
            const known = p.odds.findIndex((x) => x > 0.5);
            supply -= upkeepOf({ region: p.region, strength: known >= 0 ? known : 3 }, enemy, season, "clear", true);
          }
        }
        season = e.season;
        supply = Math.max(0, supply) + incomeRegions(regions, [], enemy).reduce((n, id) => n + getRegion(id).supply, 0);
        for (const p of pieces.values()) {
          if (season > 1 && getRegion(p.region).home === enemy && !regions[p.region].ravaged) p.odds = maybeRecruited(p.odds);
        }
        break;
      case "report":
        if (e.report.type === "scout") {
          const piece = track(e.report.army, e.report.region);
          piece.odds = afterReport(piece.odds, e.report.strength, trust);
        }
        break;
      case "pieceCreated":
        if (e.player === enemy) {
          pieces.set(e.army, { region: e.region, odds: NEW_PIECE });
          supply -= 2;
        }
        break;
      case "move":
        if (e.player === enemy) {
          const known = pieces.has(e.army);
          const piece = track(e.army, e.from);
          if (!known) for (const p of pieces.values()) if (p !== piece && p.region === e.from) p.odds = partOf(p.odds);
          piece.region = e.to;
        }
        break;
      case "merged": {
        if (e.player !== enemy) break;
        const here = [...pieces].filter(([, p]) => p.region === e.region);
        if (here.length > 1) {
          for (const [id] of here) pieces.delete(id);
          pieces.set(e.army, { region: e.region, odds: here.map(([, p]) => notDecoy(p.odds)).reduce(together) });
        }
        break;
      }
      case "bounced":
        break;
      case "decoyRemoved": case "destroyed":
        pieces.delete(e.army);
        break;
      case "battle": {
        const side = e.report.sides[enemy];
        const mine = e.report.sides[view.player].choice;
        const { strengthAfter } = side;
        if (strengthAfter !== null) update(e.report.region, () => exactly(strengthAfter));
        else if (side.choice.withdraw) update(e.report.region, (o) => shift(notDecoy(o), !mine.withdraw && mine.direct === "press" ? -1 : 0));
        else update(e.report.region, notDecoy);
        // The retreat was announced before the report.
        if (side.retreatedTo) update(side.retreatedTo, (o) => (strengthAfter !== null && at(side.retreatedTo!).length === 1 ? exactly(strengthAfter) : o));
        break;
      }
      case "retreat":
        if (e.player === enemy) track(e.army, e.from).region = e.to;
        break;
      case "captured":
        regions[e.region].controller = e.player;
        if (e.player === enemy) {
          const { value, home } = getRegion(e.region);
          if (e.by === "envoy") supply -= home ? value * balance.costs.envoyEnemyHome : value;
          if (e.by === "alliance") supply -= value + balance.costs.allianceExtra;
          else update(e.region, notDecoy);
        }
        break;
      case "ravaged": regions[e.region].ravaged = true; break;
      case "restored":
        regions[e.region].ravaged = false;
        if (e.player === enemy) supply -= balance.costs.restore;
        break;
      case "unity":
        if (e.player === enemy && e.cause === "unpaid" && e.region) {
          update(e.region, (o) => shift(notDecoy(o), -1));
          supply = 0;
        }
        break;
      case "siege":
        if (e.player === enemy && e.count > 0) {
          for (const p of pieces.values()) {
            if (getRegion(p.region).terrain === "Capital" && getRegion(p.region).home === view.player) {
              p.odds = shift(normal(p.odds.map((x, i) => (i >= balance.siege.minStrength ? x + 0.01 : 0))), -balance.siege.attrition);
            }
          }
        }
        break;
      default:
    }
  }

  // The map is always right about which pieces exist and where they are.
  const now: Belief["pieces"] = new Map();
  for (const p of view.theirs) now.set(p.id, { region: p.region, odds: pieces.get(p.id)?.odds ?? (view.mode === "skirmish" ? UNKNOWN_ARMY : UNKNOWN) });
  // Decoys do not fight, so every piece in a battle is an army.
  for (const p of now.values()) if (view.battles.includes(p.region)) p.odds = notDecoy(p.odds);
  // Only a decoy lets an army retreat into its region, so a legal retreat gives it away.
  if (view.battle) for (const p of now.values()) if (view.battle.retreats.includes(p.region)) p.odds = exactly(0);
  return { pieces: now, supply: Math.max(0, Math.round(supply)) };
}
const UNKNOWN_ARMY: Odds = normal([0, 0.05, 0.1, 0.18, 0.2, 0.18, 0.14, 0.09, 0.06]);

export const mean = (odds: Odds): number => odds.reduce((n, x, i) => n + x * i, 0);

/** One possible truth: a strength for every enemy piece that respects the limits. */
export function sample(belief: Belief, random: () => number): Map<string, number> {
  const { totalStrength, armies, decoys } = balance.limits;
  let result = new Map<string, number>();
  for (let attempt = 0; attempt < 20; attempt++) {
    result = new Map([...belief.pieces].map(([id, { odds }]) => {
      let roll = random();
      const n = odds.findIndex((x) => (roll -= x) < 0);
      return [id, n < 0 ? Math.round(mean(odds)) : n];
    }));
    const values = [...result.values()];
    if (values.reduce((a, b) => a + b, 0) <= totalStrength && values.filter((n) => n === 0).length <= decoys &&
      values.filter((n) => n > 0).length <= armies + 1) return result;
  }
  // The beliefs contradict each other. Weaken the strongest armies until the total is legal.
  for (let total = [...result.values()].reduce((a, b) => a + b, 0); total > totalStrength; total--) {
    const [id, n] = [...result].reduce((a, b) => (b[1] > a[1] ? b : a));
    result.set(id, n - 1);
  }
  return result;
}
