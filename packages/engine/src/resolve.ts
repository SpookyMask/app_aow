import { battleOptions, checkChoice, resolveBattle, startBattle } from "./battle";
import { emit, type Ctx } from "./events";
import { march } from "./phases/march";
import { carryOutPlans, changeOrders, lockPlans } from "./phases/plan";
import { byScore, finish, settle } from "./phases/settle";
import { applyMissions, listen, observe } from "./phases/spy";
import { applySetup, assess, createGame, VERSION } from "./phases/start";
import type {
  GameEvent, GameState, GapInput, Input, ObserverInput, PeaceInput, Player, Save, TacticsInput,
} from "./types";
import { other, PLAYERS, RuleError } from "./types";

/** Players who must give an input before the game can go on. */
export function awaiting(state: GameState): Player[] {
  const { battle } = state;
  switch (state.phase) {
    case "over":
      return [];
    case "peace":
      return PLAYERS.filter((p) => !state.peaceOffers.includes(p));
    case "listener":
      return PLAYERS.filter((p) => state.listened[p].length > 0);
    case "gap":
      return PLAYERS.filter((p) => battleOptions(state, battle!, p).canOpenGap);
    case "observer":
      return PLAYERS.filter((p) => battle!.observed[p] !== null && !battle!.choices[p]!.withdraw);
    default:
      return [...PLAYERS];
  }
}

/**
 * T1: applies the inputs for the current phase and runs to the next decision. Pure, and the
 * same input always gives the same result. Players who are not awaited pass null.
 */
export function resolve(
  state: GameState, inputA: Input | null, inputB: Input | null,
): { state: GameState; events: GameEvent[] } {
  const inputs = { A: inputA, B: inputB };
  const waiting = awaiting(state);
  if (state.phase === "over") throw new RuleError("T1", "gameOver");
  for (const p of PLAYERS) {
    if (waiting.includes(p) ? inputs[p]?.kind !== state.phase : inputs[p] !== null) {
      throw new RuleError("T1", "wrongInput", { player: p, phase: state.phase });
    }
  }
  const ctx: Ctx = { s: copyState(state), events: [] };
  STEPS[state.phase](ctx, inputs); // Inputs are only read. The purity test checks this.
  return { state: ctx.s, events: ctx.events };
}

/** Copies everything the phases change in place. Much faster than structuredClone. */
export function copyState(s: GameState): GameState {
  const both = <T>(pair: Record<Player, T>, copy: (value: T) => T): Record<Player, T> => ({ A: copy(pair.A), B: copy(pair.B) });
  const list = <T>(items: T[]): T[] => [...items];
  return {
    ...s,
    regions: Object.fromEntries(Object.entries(s.regions).map(([id, r]) => [id, { ...r }])),
    armies: s.armies.map((a) => ({ ...a })),
    players: both(s.players, (p) => ({ ...p, spies: p.spies.map((x) => ({ ...x })) })),
    missions: { ...s.missions },
    plans: { ...s.plans },
    planCost: { ...s.planCost },
    listened: both(s.listened, list),
    reports: both(s.reports, list),
    peaceOffers: [...s.peaceOffers],
    battles: [...s.battles],
    battle: s.battle && {
      ...s.battle, desperate: { ...s.battle.desperate }, gaps: { ...s.battle.gaps },
      choices: { ...s.battle.choices }, observed: { ...s.battle.observed },
    },
    homeLost: both(s.homeLost, list),
    homeRavaged: both(s.homeRavaged, list),
  };
}

type Inputs = Record<Player, Input | null>;

const STEPS: Record<Input["kind"], (ctx: Ctx, inputs: Inputs) => void> = {
  setup(ctx, inputs) {
    applySetup(ctx, inputs);
    assess(ctx);
  },
  spy(ctx, inputs) {
    applyMissions(ctx, inputs);
    if (ctx.s.mode === "skirmish") nextBattle(ctx);
    else ctx.s.phase = "plan";
  },
  plan(ctx, inputs) {
    lockPlans(ctx, inputs);
    const offers = ctx.s.peaceOffers.length;
    if (offers === 2) makePeace(ctx);
    else if (offers === 1) ctx.s.phase = "peace";
    else afterLock(ctx);
  },
  peace(ctx, inputs) {
    const p = other(ctx.s.peaceOffers[0]);
    const { accept } = inputs[p] as PeaceInput;
    emit(ctx, "R1.6", { type: accept ? "peaceAccepted" : "peaceDeclined", player: p });
    if (accept) makePeace(ctx);
    else afterLock(ctx);
  },
  listener(ctx, inputs) {
    changeOrders(ctx, inputs);
    marchAndFight(ctx);
  },
  gap(ctx, inputs) {
    const { battle } = ctx.s;
    for (const p of PLAYERS) {
      if (!(inputs[p] as GapInput | null)?.open) continue;
      battle!.gaps[other(p)] = true;
      emit(ctx, "R7.10", { type: "gap", player: p, region: battle!.region });
    }
    ctx.s.phase = "tactics";
  },
  tactics(ctx, inputs) {
    const battle = ctx.s.battle!;
    for (const p of PLAYERS) {
      const { choice } = inputs[p] as TacticsInput;
      checkChoice(battleOptions(ctx.s, battle, p), choice);
      battle.choices[p] = choice;
    }
    observe(ctx, battle);
    ctx.s.phase = "observer";
    if (awaiting(ctx.s).length === 0) endBattle(ctx);
  },
  observer(ctx, inputs) {
    const battle = ctx.s.battle!;
    for (const p of PLAYERS) {
      const input = inputs[p] as ObserverInput | null;
      const choice = battle.choices[p]!;
      if (!input || choice.withdraw) continue;
      if (input.direct && input.indirect) throw new RuleError("R9.3", "oneTactic");
      const changed = {
        withdraw: false as const,
        direct: input.direct ?? choice.direct,
        indirect: input.indirect ?? choice.indirect,
      };
      checkChoice(battleOptions(ctx.s, battle, p), changed);
      battle.choices[p] = changed;
    }
    endBattle(ctx);
  },
};

function makePeace(ctx: Ctx): void {
  const { s } = ctx;
  // The locked plans are never carried out, so what they set aside is given back.
  for (const p of PLAYERS) s.players[p].supply += s.planCost[p];
  s.planCost = { A: 0, B: 0 };
  finish(ctx, "R1.6", { ...byScore(s, s.players.A.strengthLost, s.players.B.strengthLost), reason: "peace" });
}

function afterLock(ctx: Ctx): void {
  if (listen(ctx)) ctx.s.phase = "listener";
  else marchAndFight(ctx);
}

function marchAndFight(ctx: Ctx): void {
  march(ctx, carryOutPlans(ctx));
  nextBattle(ctx);
}

function nextBattle(ctx: Ctx): void {
  const { s } = ctx;
  const region = s.battles[0];
  if (region) {
    s.battle = startBattle(s, region);
    s.phase = "gap";
    if (awaiting(s).length === 0) s.phase = "tactics";
    return;
  }
  s.battle = null;
  if (s.mode === "skirmish") return finish(ctx, "R7.6", { winner: "draw", reason: "skirmish" });
  settle(ctx);
  if ((s.phase as string) !== "over") assess(ctx);
}

function endBattle(ctx: Ctx): void {
  resolveBattle(ctx);
  ctx.s.battles.shift();
  nextBattle(ctx);
}

/** T6: rebuilds a game from its save. */
export function replay(save: Save): { state: GameState; events: GameEvent[] } {
  if (save.version !== VERSION) throw new RuleError("T6", "saveVersion", { version: save.version });
  let state = createGame(save.seed);
  const events: GameEvent[] = [];
  for (const [a, b] of save.inputs) {
    const next = resolve(state, a, b);
    state = next.state;
    events.push(...next.events);
  }
  return { state, events };
}
