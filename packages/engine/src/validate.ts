import { balance } from "./balance";
import { CAPITAL, getRegion, isCapital, linked, REGION_IDS } from "./map";
import { envoyCost } from "./supply";
import type {
  ArmyOrder, ListenerInput, Mission, Plan, SetupInput, SimpleOrder, SpyInput,
} from "./types";
import { other, RuleError } from "./types";
import type { View } from "./view";

// Every check works on a View, so the interface and the computer opponent can use it
// and an error never reveals something the player may not know.

const whole = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

export const DEFAULT_SETUP: Record<"A" | "B", SetupInput> = {
  A: { kind: "setup", armies: { A4: 4, A2: 3, A3: 3 }, decoy: "A1" },
  B: { kind: "setup", armies: { B4: 4, B2: 3, B3: 3 }, decoy: "B1" },
};

export function checkSetup(view: View, input: SetupInput): void {
  const { start } = balance;
  const entries = Object.entries(input.armies);
  const home = (id: string) => REGION_IDS.includes(id) && getRegion(id).home === view.player;
  if (!entries.every(([id]) => home(id)) || !home(input.decoy)) throw new RuleError("R3.9", "setupHome");
  if (!entries.every(([, n]) => whole(n, 1, start.maxPerRegion))) {
    throw new RuleError("R3.9", "setupPerRegion", { max: start.maxPerRegion });
  }
  if (entries.length < start.minRegions || entries.length > start.maxRegions) {
    throw new RuleError("R3.9", "setupRegions", { min: start.minRegions, max: start.maxRegions });
  }
  if (sum(entries.map(([, n]) => n)) !== start.strength) {
    throw new RuleError("R3.9", "setupTotal", { total: start.strength });
  }
  if (input.decoy in input.armies) throw new RuleError("R3.9", "setupDecoy");
}

export const missionCost = (view: Pick<View, "weather">, type: Mission["type"]): number =>
  balance.missions[type] + (view.weather === "fog" ? balance.missions.fogExtra : 0);

export const readySpies = (view: View): number => view.spies.filter((s) => s.status === "ready").length;

function checkFalseOrder(region: string, order: SimpleOrder): void {
  const steps = [region, ...order.path];
  const length = order.kind === "hold" ? 0 : order.kind === "march" ? 1 : order.path.length;
  if (order.path.length !== length || length > 2 || !steps.slice(1).every((id, i) => linked(steps[i], id))) {
    throw new RuleError("R9.8", "falseOrder");
  }
}

/** Returns the total supply cost. */
export function checkMissions(view: View, { missions }: SpyInput): number {
  if (missions.length > readySpies(view)) throw new RuleError("R3.8", "notEnoughSpies");
  for (const m of missions) {
    if (m.type === "scout" || m.type === "listener") {
      if (!view.theirs.some((a) => a.id === m.army)) throw new RuleError("R9.1", "noTarget");
    } else if (m.type === "courier") {
      for (const [id, n] of Object.entries(m.strengths)) {
        if (!view.mine.some((a) => a.id === id) || !whole(n, 0, balance.limits.armyStrength)) {
          throw new RuleError("R9.5", "falseStrength");
        }
      }
    } else {
      if (!REGION_IDS.includes(m.region)) throw new RuleError("R9.3", "noTarget");
      if (m.type === "counterspy") {
        if (m.falseStrength !== undefined && !whole(m.falseStrength, 0, balance.limits.armyStrength)) {
          throw new RuleError("R9.4", "falseStrength");
        }
        if (m.falseOrder) checkFalseOrder(m.region, m.falseOrder);
      }
    }
  }
  const cost = sum(missions.map((m) => missionCost(view, m.type)));
  if (cost > view.supply) throw new RuleError("R5.3", "cannotPay", { cost, supply: view.supply });
  return cost;
}

export const emptyPlan = (): Plan => ({
  recruits: [], orders: [], alliance: null, restore: [], hireSpy: false, makeDecoy: null, offerPeace: false,
});

export const orderEnd = (o: Pick<ArmyOrder, "from" | "path">): string => o.path.at(-1) ?? o.from;
export const recruitPrice = (unity: number): number =>
  unity <= balance.unity.shaken ? balance.costs.recruitShaken : balance.costs.recruit;
export const minimumBid = (region: string): number => getRegion(region).value + balance.costs.allianceExtra;
export const forcedMarchAllowed = (view: Pick<View, "weather">): boolean =>
  !balance.weather.noForcedMarch.includes(view.weather);

/** May `player` recruit here? Enemy pieces count as armies, since they might be. */
export function canRecruitIn(view: View, region: string): boolean {
  const r = view.regions[region];
  return (
    getRegion(region).home === view.player && r.controller === view.player && !r.ravaged &&
    !view.theirs.some((a) => a.region === region) &&
    !view.mine.some((a) => a.region === region && a.strength === 0)
  );
}
export function canAllyWith(view: View, region: string): boolean {
  return (
    view.regions[region].controller === null &&
    getRegion(region).links.some((id) => view.regions[id].controller === view.player)
  );
}
export function canPlaceDecoy(view: View, region: string): boolean {
  return (
    getRegion(region).home === view.player && view.regions[region].controller === view.player &&
    ![...view.mine, ...view.theirs].some((a) => a.region === region) &&
    view.mine.filter((a) => a.strength === 0).length < balance.limits.decoys
  );
}

export type CheckedPlan = {
  /** The plan with every army given an order. */
  plan: Plan;
  cost: number;
  /** Supply set aside per Envoy destination. */
  envoys: Record<string, number>;
};

/** Checks a plan against every rule and completes it. Throws a RuleError. */
export function checkPlan(view: View, input: Plan): CheckedPlan {
  const { limits, costs } = balance;
  const { player } = view;
  let cost = 0;

  // Pieces before movement, with recruits already added.
  const strength = new Map(view.mine.map((a) => [a.region, a.strength]));
  const recruited = new Set<string>();
  for (const { region, amount } of input.recruits) {
    if (recruited.has(region) || !whole(amount, 1, limits.recruitPerRegion)) {
      throw new RuleError("R5.3", "recruitAmount", { max: limits.recruitPerRegion });
    }
    if (!REGION_IDS.includes(region) || !canRecruitIn(view, region)) {
      throw new RuleError("R5.3", "recruitWhere", { region });
    }
    recruited.add(region);
    const total = (strength.get(region) ?? 0) + amount;
    if (total > limits.armyStrength) throw new RuleError("R6.5", "tooStrong", { region, max: limits.armyStrength });
    strength.set(region, total);
    cost += amount * recruitPrice(view.unity[player]);
  }
  const total = sum([...strength.values()]);
  if (total > limits.totalStrength) throw new RuleError("R3.2", "totalStrength", { max: limits.totalStrength });

  // Orders.
  const orders: ArmyOrder[] = [];
  for (const order of input.orders) {
    const available = strength.get(order.from);
    if (available === undefined) throw new RuleError("R3.4", "noArmy", { region: order.from });
    if (available === 0 ? order.strength !== 0 : !whole(order.strength, 1, available)) {
      throw new RuleError("R3.4", "split", { region: order.from });
    }
    orders.push(checkOrder(view, order));
  }
  for (const [from, available] of strength) {
    const mine = orders.filter((o) => o.from === from);
    const used = sum(mine.map((o) => o.strength));
    if (used > available || (available === 0 && mine.length > 1)) throw new RuleError("R3.4", "split", { region: from });
    const rest = available - used;
    if (rest === 0 && mine.length > 0) continue;
    const holding = mine.find((o) => o.kind === "hold");
    if (holding) holding.strength += rest;
    else orders.push({ from, strength: rest, kind: "hold", path: [], forage: false, instruction: "pass" });
  }

  // Where everything would end if nothing is blocked.
  const envoys: Record<string, number> = {};
  const ends = Map.groupBy(orders, orderEnd);
  if (input.makeDecoy !== null) {
    if (!REGION_IDS.includes(input.makeDecoy) || !canPlaceDecoy(view, input.makeDecoy) || recruited.has(input.makeDecoy)) {
      throw new RuleError("R3.5", "decoyWhere");
    }
    if (ends.has(input.makeDecoy)) throw new RuleError("R3.5", "decoyMeets", { region: input.makeDecoy });
    cost += costs.decoy;
  }
  let armies = 0;
  for (const [region, parts] of ends) {
    if (parts.length > 1 && parts.some((o) => o.strength === 0)) throw new RuleError("R3.5", "decoyMeets", { region });
    if (sum(parts.map((o) => o.strength)) > limits.armyStrength) {
      throw new RuleError("R6.5", "tooStrong", { region, max: limits.armyStrength });
    }
    if (parts.some((o) => o.instruction !== parts[0].instruction)) throw new RuleError("R5.2", "mixedInstructions", { region });
    if (parts[0].strength > 0) armies++;
    if (parts[0].instruction === "envoy") {
      envoys[region] = envoyCost(view.regions, region, player)!;
      cost += envoys[region];
    }
  }
  // Blocked merges can leave a player with an extra army, so staying at that number is legal.
  const now = view.mine.filter((a) => a.strength > 0).length;
  if (armies > Math.max(limits.armies, now)) throw new RuleError("R3.2", "tooManyArmies", { max: limits.armies });
  cost += orders.filter((o) => o.kind === "forced").length * costs.forcedMarch;

  // State actions.
  if (input.alliance) {
    const { region, bid } = input.alliance;
    if (!REGION_IDS.includes(region) || !canAllyWith(view, region)) throw new RuleError("R8.2", "allianceWhere");
    if (!Number.isInteger(bid) || bid < minimumBid(region)) {
      throw new RuleError("R8.2", "allianceBid", { min: minimumBid(region) });
    }
    cost += bid;
  }
  for (const region of new Set(input.restore)) {
    const r = view.regions[region];
    if (!r?.ravaged || r.controller !== player) throw new RuleError("R8.3", "restoreWhere");
    cost += costs.restore;
  }
  if (input.hireSpy) {
    if (view.spies.filter((s) => s.status !== "lost").length >= limits.spies) {
      throw new RuleError("R3.8", "tooManySpies", { max: limits.spies });
    }
    cost += costs.spy;
  }
  if (cost > view.supply) throw new RuleError("R5.3", "cannotPay", { cost, supply: view.supply });
  return { plan: { ...input, restore: [...new Set(input.restore)], orders }, cost, envoys };
}

function checkOrder(view: View, order: ArmyOrder): ArmyOrder {
  const { kind, path, from } = order;
  const allowed = kind === "hold" ? [0] : kind === "march" ? [1] : [1, 2];
  if (!allowed.includes(path.length)) throw new RuleError("R6.1", "pathLength", { region: from });
  if (kind === "forced" && !forcedMarchAllowed(view)) throw new RuleError("R4.3", "noForcedMarch");
  const steps = [from, ...path];
  if (path.some((id, i) => !REGION_IDS.includes(id) || !linked(steps[i], id)) || path[1] === from) {
    throw new RuleError("R6.1", "notConnected", { region: from });
  }
  if (path.length === 2 && path[0] === CAPITAL[other(view.player)]) throw new RuleError("R6.4", "capitalStop");
  // Extras that cannot do anything are dropped instead of refused.
  const end = view.regions[orderEnd(order)];
  const capital = isCapital(orderEnd(order));
  const idle = order.strength === 0 || capital;
  return {
    from, strength: order.strength, kind, path: [...path],
    forage: order.forage && !idle && !end.ravaged,
    instruction: idle || end.controller === view.player ? "pass" : order.instruction,
  };
}

/** The locked plan with one order replaced (R9.2), checked with the old cost given back. */
export function checkListenerChange(view: View, input: ListenerInput): CheckedPlan | null {
  if (!input.change) return null;
  const { index, order } = input.change;
  const plan = structuredClone(view.plan!);
  const old = plan.orders[index];
  if (!old) throw new RuleError("R9.2", "noArmy", { region: "" });
  plan.orders[index] = { ...order, from: old.from, strength: old.strength };
  return checkPlan({ ...view, supply: view.supply + view.planCost }, plan);
}
