import {
  balance, canAllyWith, canPlaceDecoy, canRecruitIn, CAPITAL, checkPlan, emptyPlan, envoyCost, forcedMarchAllowed, getRegion,
  homeRegions, isCapital, isSupplied, linked, minimumBid, other, recruitPrice, REGION_IDS, RuleError, supplyChain, upkeepOf, viewFor,
  type ArmyOrder, type GameState, type Instruction, type Plan, type Player, type View,
} from "@wai/engine";
import { evaluate, makeLuck, playSeason } from "./world";
import type { Weights } from "./types";

type Random = () => number;

export const isLegal = (view: View, plan: Plan): boolean => {
  try {
    checkPlan(view, plan);
    return true;
  } catch (error) {
    if (error instanceof RuleError) return false;
    throw error;
  }
};

/** Drops the least important parts of a plan until it can be locked. */
export function repair(view: View, plan: Plan): Plan {
  const steps: ((p: Plan) => Plan)[] = [
    (p) => ({ ...p, hireSpy: false, makeDecoy: null }),
    (p) => ({ ...p, recruits: [], orders: p.orders.map((o) => ({ ...o, strength: Math.min(o.strength, view.mine.find((a) => a.region === o.from)?.strength ?? 0) }))
      .filter((o) => view.mine.some((a) => a.region === o.from)) }),
    (p) => ({ ...p, alliance: null, restore: [] }),
    (p) => ({ ...p, orders: p.orders.map((o) => ({ ...o, instruction: "pass" as const })) }),
  ];
  if (isLegal(view, plan)) return plan;
  for (const step of steps) {
    plan = step(plan);
    if (isLegal(view, plan)) return plan;
  }
  return emptyPlan();
}

/**
 * A sensible plan from simple rules with some randomness. `noise` 0 is always the same plan.
 * `strengthAt` is what the planner thinks of an enemy piece in a region.
 */
export function suggestPlan(view: View, strengthAt: (region: string) => number, w: Weights, random: Random, noise: number): Plan {
  const me = view.player;
  const enemy = other(me);
  const left = balance.seasons - view.season;
  const plan = emptyPlan();
  const jitter = (size = 1) => (random() - 0.5) * 2 * noise * size;
  const chain = supplyChain(view.regions, view.theirs.map((p) => ({ ...p, strength: strengthAt(p.region) })), me);
  const threat = (region: string) => getRegion(region).links.reduce((n, id) => Math.max(n, strengthAt(id)), 0);
  const worth = (region: string) => getRegion(region).value * w.land + getRegion(region).supply * 0.3 * left;
  let supply = view.supply;

  // While buying, keep enough for this season's upkeep. Orders then pay for the place where they end.
  const reserve = view.mine.reduce((n, a) => n + upkeepOf(a, me, view.season, view.weather, true), 0) * 0.9;
  supply -= reserve;

  // Recruit where it helps: near the enemy, while the army is small.
  const strength = new Map(view.mine.map((a) => [a.region, a.strength]));
  let total = [...strength.values()].reduce((a, b) => a + b, 0);
  const price = recruitPrice(view.unity[me]);
  const places = homeRegions(me).filter((id) => canRecruitIn(view, id)).sort((a, b) => threat(b) - threat(a) + jitter(3));
  for (const region of places) {
    const amount = Math.min(balance.limits.recruitPerRegion, balance.limits.totalStrength - total, balance.limits.armyStrength - (strength.get(region) ?? 0));
    if (amount <= 0 || supply < amount * price + 1 || left < 1) continue;
    if (!strength.has(region) && view.mine.filter((a) => a.strength).length >= balance.limits.armies) continue;
    if (0.5 + left * 0.08 - total * 0.05 + threat(region) * 0.06 + supply * 0.05 + jitter(0.6) < 0.5) continue;
    plan.recruits.push({ region, amount });
    strength.set(region, (strength.get(region) ?? 0) + amount);
    total += amount;
    supply -= amount * price;
  }

  // Orders, strongest army first.
  supply += reserve;
  const ends = new Map<string, { strength: number; instruction: Instruction }>();
  const units = [...strength].sort((a, b) => b[1] - a[1]).flatMap(([from, s]) => {
    // Sometimes two smaller armies reach more land than one.
    const room = [...strength.values()].filter((n) => n > 0).length + plan.orders.length < balance.limits.armies;
    if (s >= 4 && room && random() < 0.25 * noise) {
      const part = 1 + Math.floor(random() * (s - 2));
      return [[from, s - part], [from, part]] as const;
    }
    return [[from, s]] as const;
  });
  for (const [from, s] of units) {
    let best: { order: ArmyOrder; score: number; cost: number } | null = null;
    const consider = (path: string[]) => {
      const end = path.at(-1) ?? from;
      const taken = ends.get(end);
      if (taken && (s === 0 || taken.strength === 0 || taken.strength + s > balance.limits.armyStrength)) return;
      const r = getRegion(end);
      const { controller, ravaged } = view.regions[end];
      const foe = strengthAt(end);
      const price = s > 0 ? envoyCost(view.regions, end, me) : null;
      const travel = path.length === 2 ? balance.costs.forcedMarch : 0;
      const field = r.home !== me;
      const supplied = isSupplied(chain, end);
      const options: { instruction: Instruction; gain: number; cost: number }[] = [{ instruction: "pass", gain: 0, cost: 0 }];
      if (price !== null) {
        const hurt = controller === enemy ? worth(end) * 0.8 + (r.home === enemy ? w.unity : 0) : 0;
        if (supply - travel >= price) options.push({ instruction: "envoy", gain: (ravaged ? 0.3 : 1) * worth(end) + hurt - price * 0.4, cost: price });
        options.push({
          instruction: "assault", cost: 0,
          gain: worth(end) * (left > 1 ? 0.3 : 0.05) + hurt + (r.home === enemy && !ravaged ? w.unity : 0),
        });
      }
      for (const o of options) {
        if (taken && taken.instruction !== o.instruction) continue;
        let score = o.gain;
        if (s === 0) {
          score = threat(end) * 0.1 + (path.length ? 0.2 : 0);
        } else {
          if (foe > 0) {
            const chance = 1 / (1 + Math.exp(-(s - foe - balance.terrain[r.terrain] * (path.length ? 1 : -1)) * 0.75));
            score = chance * (score + 1.5 + w.aggression) - (1 - chance) * 3;
          } else if (path.length === 0 || controller === me) {
            score += Math.min(threat(end), 5) * 0.12 * r.value;
          }
          if (threat(end) > s + 1) score -= 0.9;
          if (path.length === 2) score -= 0.5;
          const bill = upkeepOf({ region: end, strength: s }, me, view.season, view.weather, supplied);
          const affordable = supply - o.cost - travel >= bill;
          score -= affordable ? bill * 0.3 : w.unity + 0.8;
          if (field && view.season >= balance.unity.longWarSeason) score -= w.unity;
          if (!field) score += 0.25;
          if (end === CAPITAL[enemy]) score += s >= 7 && supplied && left >= 2 ? 1 + w.aggression * 2 : -4;
        }
        score += jitter(2);
        if (!best || score > best.score) {
          best = { score, cost: o.cost + travel, order: { from, strength: s, kind: path.length === 0 ? "hold" : path.length === 1 ? "march" : "forced", path, forage: false, instruction: o.instruction } };
        }
      }
    };
    consider([]);
    for (const next of getRegion(from).links) consider([next]);
    if (forcedMarchAllowed(view) && s > 0 && supply >= 1) {
      for (const via of getRegion(from).links) {
        if (via === CAPITAL[enemy] || strengthAt(via) > 0) continue;
        for (const end of getRegion(via).links) if (end !== from && !linked(from, end)) consider([via, end]);
      }
    }
    const chosen = best as { order: ArmyOrder; score: number; cost: number } | null;
    if (!chosen) continue;
    const { order } = chosen;
    const end = order.path.at(-1) ?? from;
    // Forage pays only for a large army in land that is lost anyway.
    const bill = upkeepOf({ region: end, strength: s }, me, view.season, view.weather, isSupplied(chain, end));
    if (order.instruction === "assault" && bill >= 2 && random() < 0.5 && !isCapital(end)) order.forage = view.regions[end].controller !== me;
    plan.orders.push(order);
    supply -= chosen.cost;
    if (!order.forage && supply >= bill) supply -= bill;
    ends.set(end, { strength: s + (ends.get(end)?.strength ?? 0), instruction: order.instruction });
  }

  // State actions with what is left.
  for (const region of REGION_IDS) {
    const r = view.regions[region];
    if (r.ravaged && r.controller === me && supply >= balance.costs.restore && !view.theirs.some((p) => p.region === region) &&
      worth(region) - balance.costs.restore * 0.35 + jitter() > 0) {
      plan.restore.push(region);
      supply -= balance.costs.restore;
    }
  }
  const offers = REGION_IDS.filter((id) => canAllyWith(view, id) && !ends.has(id) && strengthAt(id) === 0 && supply >= minimumBid(id))
    .map((id) => ({ id, gain: worth(id) - minimumBid(id) * 0.4 + jitter(2) })).sort((a, b) => b.gain - a.gain);
  if (offers[0]?.gain > 0) {
    const spare = Math.floor(supply - minimumBid(offers[0].id));
    const bid = minimumBid(offers[0].id) + (spare > 0 ? Math.floor(random() * Math.min(3, spare + 1)) : 0);
    plan.alliance = { region: offers[0].id, bid };
    supply -= bid;
  }
  if (supply >= 1 && random() < w.decoy) {
    const spots = homeRegions(me).filter((id) => canPlaceDecoy(view, id) && !ends.has(id) && !plan.recruits.some((r) => r.region === id));
    if (spots.length) {
      plan.makeDecoy = spots[Math.floor(random() * spots.length)];
      supply -= balance.costs.decoy;
    }
  }
  return repair(view, plan);
}

/** One small change to a plan, for the local search. */
function vary(view: View, plan: Plan, random: Random): Plan {
  const next = structuredClone(plan);
  const roll = random();
  if (roll < 0.62 && next.orders.length) {
    const o = next.orders[Math.floor(random() * next.orders.length)];
    const path = random() < 0.15 ? [] : [getRegion(o.from).links[Math.floor(random() * getRegion(o.from).links.length)]];
    o.path = path;
    o.kind = path.length ? "march" : "hold";
    o.forage = false;
    o.instruction = o.strength === 0 ? "pass" : (["envoy", "assault", "pass"] as const)[Math.floor(random() * 3)];
  } else if (roll < 0.72) {
    next.recruits = [];
    for (const o of next.orders) o.strength = Math.min(o.strength, view.mine.find((a) => a.region === o.from)?.strength ?? 0);
    next.orders = next.orders.filter((o) => view.mine.some((a) => a.region === o.from));
  } else if (roll < 0.86) {
    const spots = REGION_IDS.filter((id) => canAllyWith(view, id));
    next.alliance = spots.length && random() < 0.75 ? ((region) => ({ region, bid: minimumBid(region) + Math.floor(random() * 3) }))(spots[Math.floor(random() * spots.length)]) : null;
  } else {
    const o = next.orders[Math.floor(random() * next.orders.length)];
    if (o && o.strength > 0) o.forage = !o.forage;
  }
  return isLegal(view, next) ? next : plan;
}

export type SearchOptions = {
  worlds: GameState[];
  candidates: number;
  /** Seasons to simulate, including this one. */
  depth: number;
  /** How much each further season counts, compared with the one before. */
  foresight: number;
  weights: Weights;
  random: Random;
  outOfTime: () => boolean;
  /** Orders of enemy armies the computer has heard about, by region. */
  heard?: Map<string, ArmyOrder>;
  /** Plans to compare instead of generating them. */
  given?: Plan[];
};

const trueStrength = (s: GameState, enemy: Player) => (region: string) => s.armies.find((a) => a.region === region && a.owner === enemy)?.strength ?? 0;

/** Ranks candidate plans by playing them against likely enemy plans in several imagined worlds (R10.3). */
export function searchPlans(view: View, o: SearchOptions, strengthAt: (region: string) => number): { plan: Plan; score: number }[] {
  const me = view.player;
  const enemy = other(me);
  const { random, weights } = o;
  const settings = o.worlds.map((s, i) => {
    let answer = suggestPlan(viewFor(s, enemy), trueStrength(s, me), weights, random, i % 3 === 0 ? 0.3 : 1);
    if (o.heard) {
      const changed = { ...answer, orders: answer.orders.map((x) => {
        const heard = o.heard!.get(x.from);
        return heard ? { ...heard, from: x.from, strength: x.strength } : x;
      }) };
      if (isLegal(viewFor(s, enemy), changed)) answer = changed;
    }
    return { s, answer, seed: Math.floor(random() * 2 ** 31) };
  });

  const value = (plan: Plan, i: number): number => {
    const { s, answer, seed } = settings[i];
    const luck = makeLuck(seed);
    let next = playSeason(s, { [me]: plan, [enemy]: answer } as Record<Player, Plan>, luck);
    // Later seasons are played by simple rules, so what happens soon counts more.
    let sum = evaluate(next, me, weights);
    let total = 1;
    let share = 1;
    for (let d = 1; d < o.depth; d++) {
      share *= o.foresight;
      if (next.phase === "over") {
        sum += share * evaluate(next, me, weights);
        total += share;
        continue;
      }
      const usual = () => 0.5;
      const plans = { A: suggestPlan(viewFor(next, "A"), trueStrength(next, "B"), weights, usual, 0), B: suggestPlan(viewFor(next, "B"), trueStrength(next, "A"), weights, usual, 0) };
      next = playSeason(next, plans, luck);
      sum += share * evaluate(next, me, weights);
      total += share;
    }
    return sum / total;
  };

  type Entry = { plan: Plan; sum: number; n: number };
  const entry = (plan: Plan): Entry => ({ plan, sum: 0, n: 0 });
  const mean = (e: Entry) => (e.n ? e.sum / e.n : -Infinity);
  // Stops as soon as time is up, but always tests at least one plan.
  let tested = false;
  const test = (entries: Entry[], upTo: number) => {
    for (let i = 0; i < upTo; i++) for (const e of entries) {
      if (e.n > i) continue;
      if (tested && o.outOfTime()) return;
      e.sum += value(e.plan, i);
      e.n++;
      tested = true;
    }
  };
  const total = settings.length;
  // The plain suggestion comes first, so it is the answer when there is time for only one.
  const suggestions = (): Plan[] => {
    const plans = [suggestPlan(view, strengthAt, weights, random, 0), emptyPlan()];
    for (let i = 1; i < o.candidates - 1 && !o.outOfTime(); i++) plans.push(suggestPlan(view, strengthAt, weights, random, 0.4 + (i / o.candidates) * 1.2));
    return plans;
  };
  let pool = (o.given ?? suggestions()).map(entry);
  const seen = new Set<string>();
  pool = pool.filter((e) => { const k = JSON.stringify(e.plan); return !seen.has(k) && !!seen.add(k); });

  // Test all plans a little, and only the better ones thoroughly.
  test(pool, Math.max(1, Math.ceil(total / 4)));
  pool.sort((a, b) => mean(b) - mean(a));
  pool = pool.slice(0, Math.max(4, Math.ceil(pool.length / 3)));
  test(pool, Math.ceil(total / 2));
  pool.sort((a, b) => mean(b) - mean(a));
  if (!o.given) {
    for (let round = 0; round < 2 && !o.outOfTime(); round++) {
      const children = pool.slice(0, 4).flatMap((e) => Array.from({ length: Math.ceil(o.candidates / 12) }, () => entry(vary(view, e.plan, random))))
        .filter((e) => { const k = JSON.stringify(e.plan); return !seen.has(k) && !!seen.add(k); });
      test(children, Math.ceil(total / 2));
      pool = [...pool, ...children].filter((e) => e.n > 0).sort((a, b) => mean(b) - mean(a)).slice(0, 8);
    }
  }
  pool = pool.slice(0, 5);
  test(pool, total);
  return pool.filter((e) => e.n > 0).map((e) => ({ plan: e.plan, score: mean(e) })).sort((a, b) => b.score - a.score);
}
