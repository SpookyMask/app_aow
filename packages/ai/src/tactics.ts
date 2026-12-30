import {
  DIRECTS, INDIRECTS, other, resolve, RuleError, type Choice, type Direct, type GameEvent, type GameState, type Indirect, type Player, type View,
} from "@wai/engine";
import { evaluate, finishSeason, makeLuck } from "./world";
import type { Weights } from "./types";

type Fight = Extract<Choice, { withdraw: false }>;
export type Mix = { choices: Choice[]; mine: number[]; theirs: number[]; theirChoices: Choice[]; payoff: number[][]; value: number };

export function choicesFor(options: { canFire: boolean; canWithdraw: boolean }): Choice[] {
  const list: Choice[] = DIRECTS.flatMap((direct) => INDIRECTS.filter((i) => i !== "fire" || options.canFire)
    .map((indirect): Choice => ({ withdraw: false, direct, indirect })));
  return options.canWithdraw ? [...list, { withdraw: true }] : list;
}

const luck = makeLuck(1);
/**
 * Average worth of every pair of choices over the imagined worlds, using the real rules.
 * Stops after a complete world when time is up.
 */
export function payoffs(worlds: GameState[], me: Player, mine: Choice[], theirs: Choice[], w: Weights, outOfTime: () => boolean): number[][] {
  const cells = mine.map(() => theirs.map(() => ({ sum: 0, n: 0 })));
  for (const [i, s] of worlds.entries()) {
    if (i > 0 && outOfTime()) break;
    mine.forEach((a, row) => theirs.forEach((b, col) => {
      const [x, y] = me === "A" ? [a, b] : [b, a];
      try {
        const next = finishSeason(resolve({ ...s, phase: "tactics" }, { kind: "tactics", choice: x }, { kind: "tactics", choice: y }).state, luck, "spy");
        const cell = cells[row][col];
        cell.sum += evaluate(next, me, w) + (s.mode === "skirmish" ? skirmishWorth(next, s, me) : 0);
        cell.n++;
      } catch (error) {
        // In some imagined worlds the enemy has no retreat or cannot pay for Fire. Skip those.
        if (!(error instanceof RuleError)) throw error;
      }
    }));
  }
  // Impossible in every world: the worst result for whoever would choose it.
  return cells.map((line) => line.map(({ sum, n }, col) => {
    const b = theirs[col];
    return n ? sum / n : b.withdraw || b.indirect === "fire" ? 99 : -99;
  }));
}
/** In a skirmish only the battle counts, and holding the field is what wins it. */
function skirmishWorth(after: GameState, before: GameState, me: Player): number {
  const region = before.battle!.region;
  const stays = (p: Player) => after.armies.some((a) => a.owner === p && a.region === region);
  return (stays(me) ? 3 : 0) - (stays(other(me)) ? 3 : 0);
}

/** Mixed strategies for both sides by regret matching (R10.4). */
export function solve(payoff: number[][], rounds = 1500): { mine: number[]; theirs: number[]; value: number } {
  const rows = payoff.length;
  const cols = payoff[0].length;
  const regretRow = new Float64Array(rows);
  const regretCol = new Float64Array(cols);
  const sumRow = new Float64Array(rows);
  const sumCol = new Float64Array(cols);
  const strategy = (regret: Float64Array): number[] => {
    let total = 0;
    for (const r of regret) total += Math.max(0, r);
    return Array.from(regret, (r) => (total > 0 ? Math.max(0, r) / total : 1 / regret.length));
  };
  for (let t = 1; t <= rounds; t++) {
    const p = strategy(regretRow);
    const q = strategy(regretCol);
    const rowValue = payoff.map((row) => row.reduce((n, x, j) => n + x * q[j], 0));
    const colValue = q.map((_, j) => payoff.reduce((n, row, i) => n + row[j] * p[i], 0));
    const now = rowValue.reduce((n, x, i) => n + x * p[i], 0);
    for (let i = 0; i < rows; i++) { regretRow[i] = Math.max(0, regretRow[i] + rowValue[i] - now); sumRow[i] += t * p[i]; }
    for (let j = 0; j < cols; j++) { regretCol[j] = Math.max(0, regretCol[j] + now - colValue[j]); sumCol[j] += t * q[j]; }
  }
  const share = (sum: Float64Array) => { const n = sum.reduce((a, b) => a + b, 0); return Array.from(sum, (x) => x / n); };
  const [mine, theirs] = [share(sumRow), share(sumCol)];
  return { mine, theirs, value: payoff.reduce((n, row, i) => n + mine[i] * row.reduce((m, x, j) => m + x * theirs[j], 0), 0) };
}

/** How often the enemy used each tactic so far, as weights around 1. */
export function habits(events: readonly GameEvent[], enemy: Player): { weight: (c: Choice) => number; battles: number } {
  const used = events.flatMap((e) => (e.type === "battle" && !e.report.sides[enemy].choice.withdraw ? [e.report.sides[enemy].choice as Fight] : []));
  const rate = (n: number, options: number) => ((n + 1) / (used.length + options)) * options;
  return {
    battles: used.length,
    weight: (c) => (c.withdraw ? 1
      : rate(used.filter((u) => u.direct === c.direct).length, DIRECTS.length) * rate(used.filter((u) => u.indirect === c.indirect).length, 3)),
  };
}

export function draw(odds: number[], random: () => number): number {
  let roll = random();
  const i = odds.findIndex((x) => (roll -= x) < 0);
  return i < 0 ? odds.indexOf(Math.max(...odds)) : i;
}

/** The enemy has the same choices, except that nobody knows whether it can pay for Fire. */
export function enemyChoices(world: GameState, view: View): Choice[] {
  const fire = view.battle!.canFire;
  const trapped = view.battle!.desperate[other(view.player)] && !view.battle!.gaps[other(view.player)];
  return choicesFor({ canFire: fire && world.players[other(view.player)].supply > 0, canWithdraw: !trapped });
}

/** Best single change after an Observer's report. */
export function bestChange(payoff: number[][], mine: Choice[], theirs: Choice[], theirMix: number[], now: Fight, seen: Direct, trust: number): { direct?: Direct; indirect?: Indirect } {
  const weights = theirs.map((c, j) => theirMix[j] * (!c.withdraw && c.direct === seen ? 1 + trust * 12 : 1));
  const worth = (c: Fight) => {
    const i = mine.findIndex((x) => !x.withdraw && x.direct === c.direct && x.indirect === c.indirect);
    return payoff[i].reduce((n, x, j) => n + x * weights[j], 0);
  };
  const options = mine.filter((c): c is Fight => !c.withdraw && (c.direct === now.direct || c.indirect === now.indirect));
  const best = options.reduce((a, b) => (worth(b) > worth(a) ? b : a), now);
  if (best.direct !== now.direct) return { direct: best.direct };
  return best.indirect !== now.indirect ? { indirect: best.indirect } : {};
}
