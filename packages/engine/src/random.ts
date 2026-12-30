import { DIRECTS, INDIRECTS } from "./battle";
import { getRegion, homeRegions, REGION_IDS } from "./map";
import type { ArmyOrder, Choice, Input, Mission, OrderKind, Plan, Player } from "./types";
import { RuleError } from "./types";
import {
  canAllyWith, canPlaceDecoy, canRecruitIn, checkMissions, checkPlan, emptyPlan, minimumBid, readySpies,
} from "./validate";
import type { View } from "./view";

type Random = () => number;
const pick = <T>(r: Random, list: readonly T[]): T => list[Math.floor(r() * list.length)];
const int = (r: Random, min: number, max: number) => min + Math.floor(r() * (max - min + 1));

/** A random legal input for the current phase, for automatic testing. */
export function randomInput(view: View, r: Random): Input {
  switch (view.phase) {
    case "setup": return randomSetup(view.player, r);
    case "spy": return { kind: "spy", missions: attempt(() => {
      const missions = Array.from({ length: int(r, 0, readySpies(view)) }, () => randomMission(view, r)).filter((m) => m !== null);
      checkMissions(view, { kind: "spy", missions });
      return missions;
    }, []) };
    case "plan": return { kind: "plan", plan: attempt(() => {
      const plan = randomPlan(view, r);
      checkPlan(view, plan);
      return plan;
    }, emptyPlan()) };
    case "peace": return { kind: "peace", accept: r() < 0.05 };
    case "listener": {
      const index = int(r, 0, view.plan!.orders.length - 1);
      const old = view.plan!.orders[index];
      return attempt<Input>(() => {
        if (!old || r() < 0.2) return { kind: "listener", change: null };
        const order = randomOrder(old.from, old.strength, r);
        const plan = structuredClone(view.plan!);
        plan.orders[index] = order;
        checkPlan({ ...view, supply: view.supply + view.planCost }, plan);
        return { kind: "listener", change: { index, order } };
      }, { kind: "listener", change: null });
    }
    case "gap": return { kind: "gap", open: r() < 0.5 };
    case "tactics": return { kind: "tactics", choice: randomChoice(view, r) };
    case "observer": {
      const roll = r();
      if (roll < 0.4) return { kind: "observer", direct: pick(r, DIRECTS) };
      return roll < 0.8 ? { kind: "observer", indirect: pick(r, INDIRECTS.slice(0, 3)) } : { kind: "observer" };
    }
    case "over": throw new Error("The game is over");
  }
}

function attempt<T>(make: () => T, fallback: T): T {
  for (let i = 0; i < 12; i++) {
    try {
      return make();
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
    }
  }
  return fallback;
}

function shuffled<T>(list: readonly T[], r: Random): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = int(r, 0, i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function randomSetup(p: Player, r: Random): Input {
  const [decoy, ...rest] = shuffled(homeRegions(p), r);
  const armies = Object.fromEntries(rest.slice(0, int(r, 2, 4)).map((id) => [id, 1]));
  let left = 10 - Object.keys(armies).length;
  while (left > 0) {
    const id = pick(r, Object.keys(armies));
    if (armies[id] < 5) {
      armies[id]++;
      left--;
    }
  }
  return { kind: "setup", armies, decoy };
}

function randomMission(view: View, r: Random): Mission | null {
  const target = view.theirs.length ? pick(r, view.theirs).id : null;
  const region = pick(r, REGION_IDS);
  switch (int(r, 0, 4)) {
    case 0: return target ? { type: "scout", army: target } : null;
    case 1: return target ? { type: "listener", army: target } : null;
    case 2: return { type: "observer", region };
    case 3: return { type: "counterspy", region, ...(r() < 0.5 && { falseStrength: int(r, 0, 8), falseDirect: pick(r, DIRECTS) }) };
    default: return { type: "courier", strengths: Object.fromEntries(view.mine.map((a) => [a.id, int(r, 0, 8)])) };
  }
}

function randomOrder(from: string, strength: number, r: Random): ArmyOrder {
  const kind = pick<OrderKind>(r, ["hold", "march", "march", "march", "forced"]);
  const path: string[] = [];
  const steps = kind === "hold" ? 0 : kind === "march" ? 1 : 2;
  for (let i = 0; i < steps; i++) path.push(pick(r, getRegion(path[i - 1] ?? from).links));
  return { from, strength, kind, path, forage: r() < 0.15, instruction: pick(r, ["envoy", "assault", "pass"] as const) };
}

function randomPlan(view: View, r: Random): Plan {
  const plan = emptyPlan();
  const strength = new Map(view.mine.map((a) => [a.region, a.strength]));
  for (const region of homeRegions(view.player)) {
    if (r() < 0.25 && canRecruitIn(view, region)) {
      const amount = int(r, 1, 2);
      plan.recruits.push({ region, amount });
      strength.set(region, (strength.get(region) ?? 0) + amount);
    }
  }
  for (const [region, total] of strength) {
    if (total > 1 && r() < 0.25) {
      const part = int(r, 1, total - 1);
      plan.orders.push(randomOrder(region, part, r), randomOrder(region, total - part, r));
    } else {
      plan.orders.push(randomOrder(region, total, r));
    }
  }
  const allies = REGION_IDS.filter((id) => canAllyWith(view, id));
  if (allies.length && r() < 0.3) {
    const region = pick(r, allies);
    plan.alliance = { region, bid: minimumBid(region) + int(r, 0, 2) };
  }
  plan.restore = REGION_IDS.filter((id) => view.regions[id].ravaged && view.regions[id].controller === view.player && r() < 0.5);
  plan.hireSpy = r() < 0.15;
  const spots = REGION_IDS.filter((id) => canPlaceDecoy(view, id));
  if (spots.length && r() < 0.3) plan.makeDecoy = pick(r, spots);
  plan.offerPeace = r() < 0.01;
  return plan;
}

function randomChoice(view: View, r: Random): Choice {
  const { canWithdraw, canFire } = view.battle!;
  if (canWithdraw && r() < 0.12) return { withdraw: true };
  return { withdraw: false, direct: pick(r, DIRECTS), indirect: pick(r, INDIRECTS.slice(0, canFire ? 4 : 3)) };
}
