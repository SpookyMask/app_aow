import { balance } from "../balance";
import { DIRECTS } from "../battle";
import { changeSupply, emit, type Ctx } from "../events";
import { getRegion } from "../map";
import type { ActiveBattle, Army, Direct, Input, Mission, Player, SimpleOrder, SpyInput, SpyReport } from "../types";
import { other, PLAYERS } from "../types";
import { checkMissions, missionCost } from "../validate";
import { viewFor } from "../view";
import { draw, pick } from "./start";

type Of<T extends Mission["type"]> = Extract<Mission, { type: T }>;
const missionsOf = <T extends Mission["type"]>(ctx: Ctx, p: Player, type: T): Of<T>[] =>
  ctx.s.missions[p].filter((m): m is Of<T> => m.type === type);
const guard = (ctx: Ctx, owner: Player, region: string) =>
  missionsOf(ctx, owner, "counterspy").find((m) => m.region === region);

/** R9.4: the spy is gone, but its owner only learns this at the next Assess. */
function catchSpy(ctx: Ctx, p: Player): void {
  const spy = ctx.s.players[p].spies.find((s) => s.status === "ready");
  if (spy) spy.status = "caught";
}

export function applyMissions(ctx: Ctx, inputs: Record<Player, Input | null>): void {
  const { s } = ctx;
  for (const p of PLAYERS) checkMissions(viewFor(s, p), inputs[p] as SpyInput);
  for (const p of PLAYERS) {
    s.missions[p] = (inputs[p] as SpyInput).missions;
    for (const m of s.missions[p]) {
      emit(ctx, "R9", { type: "mission", player: p, mission: m.type }, p);
      changeSupply(ctx, "R9", p, -missionCost(s, m.type), "mission");
    }
  }
  for (const p of PLAYERS) {
    const enemy = other(p);
    const courier = missionsOf(ctx, enemy, "courier")[0];
    for (const m of missionsOf(ctx, p, "scout")) {
      const target = s.armies.find((a) => a.id === m.army)!;
      const trap = guard(ctx, enemy, target.region);
      const invented = () => Math.floor(draw(ctx) * (balance.limits.armyStrength + 1));
      let { strength } = target;
      if (trap) {
        strength = trap.falseStrength ?? invented();
        catchSpy(ctx, p);
      } else if (courier) {
        strength = courier.strengths[target.id] ?? invented();
      }
      const report: SpyReport = { type: "scout", season: s.season, army: target.id, region: target.region, strength };
      s.reports[p].push(report);
      emit(ctx, "R9.1", { type: "report", player: p, report }, p);
    }
  }
  for (const p of PLAYERS) {
    for (let i = 0; i < missionsOf(ctx, p, "courier").length; i++) {
      s.players[p].spies.find((x) => x.status === "ready")!.status = "lost";
      emit(ctx, "R9.5", { type: "spySpent", player: p }, p);
    }
  }
}

/** R9.2, after both plans are locked. Returns true if somebody listened. */
export function listen(ctx: Ctx): boolean {
  const { s } = ctx;
  for (const p of PLAYERS) {
    const enemy = other(p);
    for (const m of missionsOf(ctx, p, "listener")) {
      const target = s.armies.find((a) => a.id === m.army)!;
      const trap = guard(ctx, enemy, target.region);
      if (trap) catchSpy(ctx, p);
      const orders = trap
        ? [trap.falseOrder ?? inventOrder(ctx, target)]
        : s.plans[enemy]!.orders
            .filter((o) => o.from === target.region)
            // A decoy's instruction would always be Pass and give it away, so say nothing about it.
            .map(({ kind, path, strength, instruction }): SimpleOrder =>
              strength === 0 ? { kind, path } : { kind, path, instruction });
      const report: SpyReport = { type: "listener", season: s.season, army: target.id, region: target.region, orders };
      s.listened[p].push(report);
      s.reports[p].push(report);
      emit(ctx, "R9.2", { type: "report", player: p, report }, p);
    }
  }
  return s.listened.A.length + s.listened.B.length > 0;
}

function inventOrder(ctx: Ctx, army: Army): SimpleOrder {
  const to = pick(ctx, ["", ...getRegion(army.region).links]);
  return to ? { kind: "march", path: [to], instruction: "pass" } : { kind: "hold", path: [], instruction: "pass" };
}

/** R9.3, after both tactics are locked. */
export function observe(ctx: Ctx, battle: ActiveBattle): void {
  for (const p of PLAYERS) {
    if (!missionsOf(ctx, p, "observer").some((m) => m.region === battle.region)) continue;
    const enemy = other(p);
    const choice = battle.choices[enemy]!;
    const trap = guard(ctx, enemy, battle.region);
    if (trap) catchSpy(ctx, p);
    const direct: Direct | "withdraw" = trap
      ? (trap.falseDirect ?? pick(ctx, DIRECTS))
      : choice.withdraw ? "withdraw" : choice.direct;
    battle.observed[p] = direct;
    emit(ctx, "R9.3", { type: "observed", player: p, region: battle.region, direct }, p);
  }
}
