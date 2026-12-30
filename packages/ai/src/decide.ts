import {
  balance, canPlaceDecoy, checkListenerChange, checkMissions, DEFAULT_SETUP, distance, emptyPlan, getRegion, makeRandom, missionCost, other,
  readySpies, RuleError, scoreOf, REGION_IDS,
  type ArmyOrder, type Choice, type GameEvent, type GameState, type Input, type Mission, type Plan, type View,
} from "@wai/engine";
import { believe, mean, sample, TRUST, type Belief } from "./belief";
import { isLegal, searchPlans } from "./planner";
import { bestChange, choicesFor, draw, enemyChoices, habits, payoffs, solve } from "./tactics";
import type { AiOptions, Decide, Level, Skill, Weights } from "./types";
import { imagine, WEIGHTS } from "./world";

const SKILL: Record<Level, Skill> = {
  student: { trust: 1, candidates: 14, worlds: 3, depth: 1, foresight: 0.6, mistakes: 0.45, battleWorlds: 3 },
  general: { trust: TRUST, candidates: 48, worlds: 10, depth: 2, foresight: 0.6, mistakes: 0, battleWorlds: 6 },
  master: { trust: TRUST, candidates: 110, worlds: 24, depth: 3, foresight: 0.6, mistakes: 0, battleWorlds: 9 },
};

type Mind = { view: View; events: readonly GameEvent[]; options: AiOptions; skill: Skill; weights: Weights; random: () => number; belief: Belief; outOfTime: () => boolean };

export const decide: Decide = (view, events, options) => {
  const random = makeRandom(options.seed * 31 + view.season * 7 + (view.player === "A" ? 1 : 2));
  const started = Date.now();
  const skill = { ...SKILL[options.level], ...options.skill };
  const mind: Mind = {
    view, events, options, skill, random, weights: { ...WEIGHTS[options.personality], ...options.weights }, belief: believe(view, events, skill.trust),
    outOfTime: () => options.budgetMs !== undefined && Date.now() - started > options.budgetMs,
  };
  switch (view.phase) {
    case "setup": return setup(mind);
    case "spy": return { kind: "spy", missions: missions(mind) };
    case "plan": return { kind: "plan", plan: plan(mind) };
    case "peace": return { kind: "peace", accept: lead(view) > 0 };
    case "listener": return listener(mind);
    case "gap": return gap(mind);
    case "tactics": return { kind: "tactics", choice: tactics(mind) };
    case "observer": return observer(mind);
    case "over": throw new Error("The game is over");
  }
};

const lead = (view: View): number => {
  const enemy = other(view.player);
  return scoreOf(view.regions, view.unity[view.player], view.player).total - scoreOf(view.regions, view.unity[enemy], enemy).total;
};

function worlds(mind: Mind, count: number): GameState[] {
  return Array.from({ length: count }, () =>
    imagine(mind.view, sample(mind.belief, mind.random), mind.belief.supply, Math.floor(mind.random() * 2 ** 31)));
}
const expected = (mind: Mind) => (region: string): number => {
  const piece = [...mind.belief.pieces.values()].find((p) => p.region === region);
  return piece ? mean(piece.odds) : 0;
};

function setup({ view, options, random }: Mind): Input {
  if (options.level === "student") return DEFAULT_SETUP[view.player];
  // Fields, Shade, Gate, Court.
  const layouts: [number, number, number, number][] = [[3, 3, 4, 0], [5, 0, 5, 0], [5, 5, 0, 0], [4, 2, 4, 0], [2, 3, 5, 0], [0, 5, 5, 0], [5, 3, 0, 2]];
  const layout = layouts[Math.floor(random() * layouts.length)];
  const ids = [2, 3, 4, 1].map((n) => view.player + n);
  const free = ids.filter((_, i) => layout[i] === 0);
  return {
    kind: "setup", decoy: free[Math.floor(random() * free.length)],
    armies: Object.fromEntries(ids.flatMap((id, i) => (layout[i] ? [[id, layout[i]]] : []))),
  };
}

function missions({ view, options, random, belief }: Mind): Mission[] {
  const list: Mission[] = [];
  let spies = readySpies(view);
  let money = Math.max(0, view.supply - 3);
  const add = (m: Mission) => {
    const cost = missionCost(view, m.type);
    if (spies === 0 || cost > money) return;
    list.push(m);
    spies--;
    money -= cost;
  };
  const near = (region: string) => Math.min(...view.mine.filter((a) => a.strength).map((a) => distance(a.region, region)), 9);
  const doubt = (odds: number[]) => 1 - Math.max(...odds);
  const targets = [...belief.pieces].map(([army, p]) => ({ army, region: p.region, score: doubt(p.odds) * 3 - near(p.region) + random() * 0.5 }))
    .sort((a, b) => b.score - a.score);
  const wily = options.personality === "deceptive" ? 1.6 : 1;

  if (options.level === "master") {
    const armies = view.mine.filter((a) => a.strength > 0).sort((a, b) => b.strength - a.strength);
    const front = armies.find((a) => view.theirs.some((p) => distance(p.region, a.region) <= 2));
    if (front && random() < 0.22 * wily) {
      add({ type: "counterspy", region: front.region, falseStrength: front.strength >= 5 ? Math.floor(random() * 3) : 6 + Math.floor(random() * 3) });
    }
    if (spies > 1 && random() < 0.06 * wily) {
      add({ type: "courier", strengths: Object.fromEntries(view.mine.map((a) => [a.id, a.strength === 0 ? 5 : a.strength >= 4 ? 1 : 6])) });
    }
    const contested = targets.find((t) => near(t.region) === 1);
    if (contested && random() < 0.25) add({ type: "observer", region: random() < 0.5 ? contested.region : (front?.region ?? contested.region) });
    if (contested && money >= 5 && random() < 0.35) add({ type: "listener", army: contested.army });
  }
  for (const t of targets) if (t.score > -2) add({ type: "scout", army: t.army });
  try {
    checkMissions(view, { kind: "spy", missions: list });
    return list;
  } catch (error) {
    if (error instanceof RuleError) return [];
    throw error;
  }
}

function plan(mind: Mind): Plan {
  const { view, skill, weights, random } = mind;
  const ranked = searchPlans(view, {
    worlds: worlds(mind, skill.worlds), candidates: skill.candidates, depth: skill.depth, foresight: skill.foresight, weights, random, outOfTime: mind.outOfTime,
  }, expected(mind));
  // A Student sometimes prefers a weaker plan.
  const chosen = random() < skill.mistakes ? ranked[Math.floor(random() * ranked.length)] : ranked[0];
  return extras(mind, chosen?.plan ?? emptyPlan());
}

/** Purchases whose use lies beyond what the search can see. */
function extras({ view, options, weights, random }: Mind, plan: Plan): Plan {
  if (options.level === "student") return plan;
  const tries: Partial<Plan>[] = [];
  const spies = view.spies.filter((s) => s.status !== "lost").length;
  const left = balance.seasons - view.season;
  if (spies < (options.personality === "deceptive" ? 3 : 2) && left >= 2 && view.supply >= 9) tries.push({ hireSpy: true });
  const spot = REGION_IDS.find((id) => canPlaceDecoy(view, id) && !plan.orders.some((o) => (o.path.at(-1) ?? o.from) === id) && !plan.recruits.some((r) => r.region === id));
  if (!plan.makeDecoy && spot && left >= 2 && random() < weights.decoy) tries.push({ makeDecoy: spot });
  if (options.personality === "patient" && view.season >= 6 && lead(view) >= 4) tries.push({ offerPeace: true });
  for (const change of tries) {
    const next = { ...plan, ...change };
    // Leave some supply for upkeep.
    if (isLegal({ ...view, supply: view.supply - view.mine.length }, next)) plan = next;
  }
  return plan;
}

function listener(mind: Mind): Input {
  const { view, weights, random, skill } = mind;
  const heard = new Map<string, ArmyOrder>();
  for (const r of view.listened) {
    const o = r.type === "listener" ? r.orders[0] : null;
    if (o && random() < TRUST) heard.set(r.region, { from: r.region, strength: 0, kind: o.kind, path: o.path, forage: false, instruction: o.instruction ?? "pass" });
  }
  const now = view.plan!;
  const rich = { ...view, supply: view.supply + view.planCost, planCost: 0 };
  const changes: { index: number; plan: Plan }[] = [];
  now.orders.forEach((o, index) => {
    for (const path of [[], ...getRegion(o.from).links.map((id) => [id])]) {
      for (const instruction of o.strength ? (["envoy", "assault", "pass"] as const) : (["pass"] as const)) {
        const orders = [...now.orders];
        orders[index] = { ...o, path, kind: path.length ? "march" : "hold", instruction, forage: false };
        const next = { ...now, orders };
        if (isLegal(rich, next)) changes.push({ index, plan: next });
      }
    }
  });
  const imagined = worlds(mind, skill.worlds).map((s): GameState => ({ ...s, phase: "plan" }));
  const [best] = searchPlans(rich, {
    worlds: imagined, candidates: 0, depth: Math.min(2, skill.depth), foresight: skill.foresight, weights, random, outOfTime: mind.outOfTime,
    heard, given: [now, ...changes.map((c) => c.plan)],
  }, expected(mind));
  const change = changes.find((c) => c.plan === best.plan);
  if (!change) return { kind: "listener", change: null };
  const input: Input = { kind: "listener", change: { index: change.index, order: change.plan.orders[change.index] } };
  checkListenerChange(view, input);
  return input;
}

function table(mind: Mind, imagined: GameState[], view = mind.view) {
  const mine = choicesFor(view.battle!);
  const theirs = enemyChoices(imagined[0], view);
  const payoff = payoffs(imagined, view.player, mine, theirs, mind.weights, mind.outOfTime);
  return { mine, theirs, payoff, ...renamed(solve(payoff)) };
}
const renamed = (r: ReturnType<typeof solve>) => ({ myMix: r.mine, theirMix: r.theirs, value: r.value });

function tactics(mind: Mind): Choice {
  const { view, events, options, random, skill } = mind;
  const { mine, theirs, payoff, myMix, theirMix } = table(mind, worlds(mind, skill.battleWorlds));
  if (options.level === "student" && random() < 0.35) return mine[Math.floor(random() * mine.length)];
  if (options.level === "master") {
    // Lean against the player's habits, more so after more battles.
    const habit = habits(events, other(view.player));
    const trust = habit.battles / (habit.battles + 8);
    const guess = theirs.map((c, j) => theirMix[j] * (1 - trust + trust * habit.weight(c)));
    const worth = payoff.map((row) => row.reduce((n, x, j) => n + x * guess[j], 0));
    const best = worth.indexOf(Math.max(...worth));
    if (random() < trust) return mine[best];
  }
  return mine[draw(myMix, random)];
}

function gap(mind: Mind): Input {
  const { view, skill } = mind;
  const enemy = other(view.player);
  const imagined = worlds(mind, skill.battleWorlds);
  const open = (s: GameState): GameState => ({ ...s, battle: { ...s.battle!, gaps: { ...s.battle!.gaps, [enemy]: true } } });
  const closed = table(mind, imagined).value;
  const opened = table(mind, imagined.map(open), { ...view, battle: { ...view.battle!, gaps: { ...view.battle!.gaps, [enemy]: true } } }).value;
  return { kind: "gap", open: opened > closed };
}

function observer(mind: Mind): Input {
  const { view, skill } = mind;
  const { observed, myChoice } = view.battle!;
  if (!observed || observed === "withdraw" || !myChoice || myChoice.withdraw) return { kind: "observer" };
  const { mine, theirs, payoff, theirMix } = table(mind, worlds(mind, skill.battleWorlds));
  return { kind: "observer", ...bestChange(payoff, mine, theirs, theirMix, myChoice, observed, TRUST) };
}
