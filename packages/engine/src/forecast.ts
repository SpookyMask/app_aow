import { getRegion } from "./map";
import { incomeRegions, isSupplied, supplyChain, upkeepOf } from "./supply";
import type { Plan } from "./types";
import { checkPlan, orderEnd } from "./validate";
import type { View } from "./view";

export type Forecast = {
  cost: number;
  upkeep: { region: string; cost: number }[];
  upkeepTotal: number;
  /** Supply left after costs and upkeep. Negative means upkeep cannot be paid in full. */
  left: number;
  /** Income at the start of next season. */
  income: number;
};

/** What the plan leads to if every march, capture and alliance succeeds (R5.4). Throws a RuleError. */
export function forecast(view: View, input: Plan): Forecast {
  const { plan, cost } = checkPlan(view, input);
  const { player } = view;
  const regions = Object.fromEntries(Object.entries(view.regions).map(([id, r]) => [id, { ...r }]));
  const fed = new Set<string>();
  const ends = new Map<string, number>();
  for (const o of plan.orders) {
    const end = orderEnd(o);
    ends.set(end, (ends.get(end) ?? 0) + o.strength);
    if (o.forage) {
      fed.add(end);
      regions[end].ravaged = true;
    }
  }
  for (const o of plan.orders) {
    if (o.instruction === "pass") continue;
    regions[orderEnd(o)].controller = player;
    if (o.instruction === "assault") regions[orderEnd(o)].ravaged = true;
  }
  if (plan.alliance) regions[plan.alliance.region].controller = player;
  for (const id of plan.restore) regions[id].ravaged = false;

  const pieces = [
    ...[...ends].map(([region, strength]) => ({ owner: player, region, strength })),
    ...view.theirs.filter((a) => !ends.has(a.region)),
  ];
  const chain = supplyChain(regions, pieces, player);
  const upkeep = [...ends]
    .filter(([region, strength]) => strength > 0 && !fed.has(region))
    .map(([region, strength]) => ({
      region, cost: upkeepOf({ region, strength }, player, view.season, view.weather, isSupplied(chain, region)),
    }));
  const upkeepTotal = upkeep.reduce((n, u) => n + u.cost, 0);
  const income = incomeRegions(regions, pieces, player).reduce((n, id) => n + getRegion(id).supply, 0);
  return { cost, upkeep, upkeepTotal, left: view.supply - cost - upkeepTotal, income };
}
