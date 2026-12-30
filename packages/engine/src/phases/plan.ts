import { balance } from "../balance";
import { changeStrength, changeSupply, emit, type Ctx } from "../events";
import { envoyCost } from "../supply";
import type { Army, ArmyOrder, Input, ListenerInput, PlanInput, Player } from "../types";
import { PLAYERS } from "../types";
import { checkListenerChange, checkPlan, orderEnd, recruitPrice } from "../validate";
import { viewFor } from "../view";
import { newArmy } from "./start";

export function lockPlans(ctx: Ctx, inputs: Record<Player, Input | null>): void {
  const { s } = ctx;
  const checked = {
    A: checkPlan(viewFor(s, "A"), (inputs.A as PlanInput).plan),
    B: checkPlan(viewFor(s, "B"), (inputs.B as PlanInput).plan),
  };
  for (const p of PLAYERS) {
    s.plans[p] = checked[p].plan;
    s.planCost[p] = checked[p].cost;
    s.players[p].supply -= checked[p].cost; // Itemised as events when the plan is carried out.
    emit(ctx, "R5.5", { type: "locked", player: p });
    if (checked[p].plan.offerPeace) {
      s.peaceOffers.push(p);
      emit(ctx, "R1.6", { type: "peaceOffer", player: p });
    }
  }
}

export function changeOrders(ctx: Ctx, inputs: Record<Player, Input | null>): void {
  const { s } = ctx;
  const changes = PLAYERS.map((p) =>
    inputs[p] ? checkListenerChange(viewFor(s, p), inputs[p] as ListenerInput) : null);
  PLAYERS.forEach((p, i) => {
    const change = changes[i];
    if (!change) return;
    s.players[p].supply += s.planCost[p] - change.cost;
    s.plans[p] = change.plan;
    s.planCost[p] = change.cost;
    emit(ctx, "R9.2", { type: "orderChanged", player: p }, p);
  });
}

export type Unit = { army: Army; path: string[]; stopped: boolean };

/** Pays for the plans, creates new pieces and splits armies into marching units. */
export function carryOutPlans(ctx: Ctx): Unit[] {
  const { s } = ctx;
  const { costs } = balance;
  const units: Unit[] = [];
  for (const p of PLAYERS) {
    const plan = s.plans[p]!; // Already checked when it was locked or changed.
    const envoys: Record<string, number> = {};
    for (const o of plan.orders) if (o.instruction === "envoy") envoys[orderEnd(o)] = envoyCost(s.regions, orderEnd(o), p)!;
    s.players[p].supply += s.planCost[p];
    s.planCost[p] = 0;

    // New pieces, in region order so that their IDs do not tell armies from decoys.
    const created = plan.recruits.map((r) => r.region).filter((id) => !s.armies.some((a) => a.region === id && a.owner === p));
    if (plan.makeDecoy) created.push(plan.makeDecoy);
    for (const region of created.sort()) {
      const army = newArmy(s, p, region, 0);
      emit(ctx, "R3.3", { type: "pieceCreated", player: p, region, army: army.id });
    }
    for (const { region, amount } of plan.recruits) {
      const army = s.armies.find((a) => a.region === region && a.owner === p)!;
      changeStrength(ctx, "R5.3", army, amount, "recruit", false);
      changeSupply(ctx, "R5.3", p, -amount * recruitPrice(s.players[p].unity), "recruit", region);
    }
    if (plan.makeDecoy) changeSupply(ctx, "R5.3", p, -costs.decoy, "decoy", plan.makeDecoy);
    if (plan.hireSpy) {
      changeSupply(ctx, "R5.3", p, -costs.spy, "spy");
      s.players[p].spies.push({ id: `s${s.players[p].spies.length + 1}`, status: "hired" });
    }
    if (plan.alliance) changeSupply(ctx, "R8.2", p, -plan.alliance.bid, "alliance", plan.alliance.region);
    for (const region of plan.restore) changeSupply(ctx, "R8.3", p, -costs.restore, "restore", region);
    for (const [region, cost] of Object.entries(envoys)) changeSupply(ctx, "R5.2", p, -cost, "envoy", region);

    const byArmy = Map.groupBy(plan.orders, (o: ArmyOrder) => o.from);
    for (const from of [...byArmy.keys()].sort()) {
      const army = s.armies.find((a) => a.region === from && a.owner === p)!;
      // Parts are numbered by destination, which says nothing about their strength.
      const parts = byArmy.get(from)!.sort((a, b) => (orderEnd(a) < orderEnd(b) ? -1 : 1));
      parts.forEach((order, i) => {
        const part = i === 0 ? army : newArmy(s, p, from, 0);
        const end = orderEnd(order);
        Object.assign(part, {
          strength: order.strength, holding: order.kind === "hold", forced: order.kind === "forced",
          forage: order.forage, instruction: order.instruction,
          reserved: order.instruction === "envoy" ? (envoys[end] ?? 0) : 0,
        });
        if (order.instruction === "envoy") envoys[end] = 0; // Merging parts share one payment.
        if (order.kind === "forced") changeSupply(ctx, "R5.3", p, -costs.forcedMarch, "forced", from);
        units.push({ army: part, path: order.path, stopped: order.kind === "hold" });
      });
    }
    const placed = s.armies.find((a) => a.owner === p && a.region === plan.makeDecoy);
    if (placed) units.push({ army: placed, path: [], stopped: true });
  }
  return units;
}
