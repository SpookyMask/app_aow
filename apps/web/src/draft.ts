import {
  checkPlan, emptyPlan, forecast, forcedMarchAllowed, getRegion, linked, orderEnd, other, CAPITAL, envoyCost, RuleError,
  type ArmyOrder, type Forecast, type Plan, type View,
} from "@wai/engine";

// Changes to a plan that is not locked yet. Every function returns a new plan.

const hold = (from: string, strength: number): ArmyOrder =>
  ({ from, strength, kind: "hold", path: [], forage: false, instruction: "pass" });

export const startDraft = (view: View): Plan =>
  ({ ...emptyPlan(), orders: view.mine.map((a) => hold(a.region, a.strength)) });

const edit = (plan: Plan, index: number, change: Partial<ArmyOrder>): Plan =>
  ({ ...plan, orders: plan.orders.map((o, i) => (i === index ? { ...o, ...change } : o)) });

/** Ways to reach `to`: one step, or two steps for a Forced March. */
export function routes(view: View, from: string, to: string): string[][] {
  if (from === to) return [[]];
  if (linked(from, to)) return [[to]];
  if (!forcedMarchAllowed(view)) return [];
  return getRegion(from).links.filter((id) => linked(id, to) && id !== CAPITAL[other(view.player)]).map((id) => [id, to]);
}

export function targets(view: View, from: string): Set<string> {
  return new Set(Object.keys(view.regions).filter((id) => id !== from && routes(view, from, id).length > 0));
}

export function setPath(view: View, plan: Plan, index: number, path: string[]): Plan {
  const order = plan.orders[index];
  const kind = path.length === 0 ? "hold" : path.length === 1 ? "march" : "forced";
  const end = path.at(-1) ?? order.from;
  const canTake = order.strength > 0 && envoyCost(view.regions, end, view.player) !== null;
  // Follow the instruction of armies that already go there, since they must match.
  const partner = plan.orders.find((o, i) => i !== index && o.strength > 0 && orderEnd(o) === end);
  return edit(plan, index, { kind, path, forage: false, instruction: canTake ? (partner?.instruction ?? "pass") : "pass" });
}

export function setInstruction(plan: Plan, index: number, instruction: ArmyOrder["instruction"]): Plan {
  const end = orderEnd(plan.orders[index]);
  return { ...plan, orders: plan.orders.map((o) => (o.strength > 0 && orderEnd(o) === end ? { ...o, instruction } : o)) };
}
export const setForage = (plan: Plan, index: number, forage: boolean): Plan => edit(plan, index, { forage });

export function split(plan: Plan, index: number, amount: number): Plan {
  const order = plan.orders[index];
  const orders = [...plan.orders];
  orders.splice(index, 1, { ...order, strength: order.strength - amount }, hold(order.from, amount));
  return { ...plan, orders };
}
export function join(plan: Plan, region: string): Plan {
  const parts = plan.orders.filter((o) => o.from === region);
  const total = parts.reduce((n, o) => n + o.strength, 0);
  const first = plan.orders.indexOf(parts[0]);
  return { ...plan, orders: plan.orders.flatMap((o, i) => (i === first ? [{ ...o, strength: total }] : o.from === region ? [] : [o])) };
}

export function setRecruits(plan: Plan, region: string, amount: number): Plan {
  const before = plan.recruits.find((r) => r.region === region)?.amount ?? 0;
  const recruits = [...plan.recruits.filter((r) => r.region !== region), ...(amount ? [{ region, amount }] : [])];
  if (!plan.orders.some((o) => o.from === region)) return { ...plan, recruits, orders: [...plan.orders, hold(region, amount)] };
  // Parts are joined, so removing recruits can never leave a part without strength.
  const joined = join({ ...plan, recruits }, region);
  return {
    ...joined,
    orders: joined.orders
      .map((o) => (o.from === region ? { ...o, strength: o.strength + amount - before } : o))
      .filter((o) => o.from !== region || o.strength > 0),
  };
}

export type Verdict = { forecast: Forecast; error: null } | { forecast: null; error: RuleError };
export function judge(view: View, plan: Plan): Verdict {
  try {
    checkPlan(view, plan);
    return { forecast: forecast(view, plan), error: null };
  } catch (error) {
    if (error instanceof RuleError) return { forecast: null, error };
    throw error;
  }
}
