/**
 * M4 gate: computer against computer, sides swapped. Usage: npm run sim:ai -- general student 200
 * A fourth number is the first seed, to measure on games that were not used for tuning.
 * Add a personality or skill settings with "general:bold" or "general:any:depth=1,worlds=20".
 * Uses fixed iteration counts, so results repeat.
 */
import { decide, type Level, type Skill, type Weights, type Personality } from "../../packages/ai/src";
import { awaiting, createGame, eventsFor, PLAYERS, resolve, viewFor, type GameEvent, type Input, type Player } from "../../packages/engine/src";
import { readJobs, share, WORKERS } from "./pool";

type Side = { skill: Partial<Skill>; level: Level; personality: Personality | "any" };
type Job = { seed: number; first: Side; second: Side };
type Outcome = { points: number; winner: string; reason: string; season: number; slowest: Record<string, number>; margin: number; seat: Player; tactics: string[]; unity: Record<string, number> };
const KINDS: Personality[] = ["patient", "bold", "deceptive"];

function play({ seed, first, second }: Job): Outcome {
  let s = createGame(seed);
  let log: GameEvent[] = [];
  const seat: Player = seed % 2 ? "A" : "B"; // Where the first side sits.
  const slowest: Record<string, number> = {};
  const answer = (p: Player): Input => {
    const side = p === seat ? first : second;
    const personality = side.personality === "any" ? KINDS[(seed >> 1) % 3] : side.personality;
    const from = performance.now();
    const input = decide(viewFor(s, p), eventsFor(log, p), { level: side.level, personality, seed: seed * 1009 + log.length, skill: side.skill, weights: side.skill as Partial<Weights> });
    slowest[side.level] = Math.max(slowest[side.level] ?? 0, performance.now() - from);
    return input;
  };
  while (s.phase !== "over") {
    const waiting = awaiting(s);
    const inputs = PLAYERS.map((p) => (waiting.includes(p) ? answer(p) : null));
    const next = resolve(s, inputs[0], inputs[1]);
    s = next.state;
    log = [...log, ...next.events];
  }
  const { winner, reason, scores } = s.result!;
  const them = seat === "A" ? "B" : "A";
  const unity: Record<string, number> = {};
  for (const e of log) if (e.type === "unity") unity[e.cause] = (unity[e.cause] ?? 0) + e.amount;
  return {
    unity,
    points: winner === seat ? 1 : winner === "draw" ? 0.5 : 0, winner, reason, season: s.season, slowest, seat, margin: scores[seat].total - scores[them].total,
    tactics: log.flatMap((e) => (e.type === "battle" && (!e.only || e.only === "A") ? PLAYERS.flatMap((p) => {
      const c = e.report.sides[p].choice;
      return c.withdraw ? ["withdraw"] : [c.direct, c.indirect];
    }) : [])),
  };
}

if (process.argv.includes("--worker")) {
  process.stdout.write(JSON.stringify((await readJobs<Job>()).map(play)));
} else {
  const parse = (text: string): Side => {
    const [level, personality, skill = ""] = text.split(":");
    return {
      skill: Object.fromEntries(skill.split(",").filter(Boolean).map((x) => x.split("=")).map(([k, v]) => [k, Number(v)])),
      level: level as Level, personality: (personality as Personality) ?? "any" };
  };
  const [a = "general", b = "student", n = "200", from = "1"] = process.argv.slice(2);
  const games = Number(n);
  const started = Date.now();
  const results = await share<Outcome>(import.meta.url, Array.from({ length: games }, (_, i): Job => ({ seed: i + Number(from), first: parse(a), second: parse(b) })), WORKERS);
  const rate = (test: (o: Outcome) => boolean) => `${((results.filter(test).length / games) * 100).toFixed(1)}%`;
  const count = (list: string[]) => Object.fromEntries([...Map.groupBy(list, (x) => x)].map(([k, v]) => [k, `${((v.length / list.length) * 100).toFixed(0)}%`]).sort());
  const wins = results.filter((o) => o.points === 1).length / games;
  console.log(`${a} against ${b}: ${rate((o) => o.points === 1)} wins, ${rate((o) => o.points === 0.5)} draws, ${rate((o) => o.points === 0)} losses in ${games} games`);
  console.log(`  95% range for wins: ${((wins - 1.96 * Math.sqrt((wins * (1 - wins)) / games)) * 100).toFixed(0)}% to ${((wins + 1.96 * Math.sqrt((wins * (1 - wins)) / games)) * 100).toFixed(0)}%, average score lead ${(results.reduce((x, o) => x + o.margin, 0) / games).toFixed(1)}`);
  console.log(`  Azure wins ${rate((o) => o.winner === "A")}, Crimson ${rate((o) => o.winner === "B")}. Seasons ${(results.reduce((x, o) => x + o.season, 0) / games).toFixed(1)}`);
  console.log("  ended by", JSON.stringify(count(results.map((o) => o.reason))), "tactics", JSON.stringify(count(results.flatMap((o) => o.tactics))));
  const causes = [...new Set(results.flatMap((o) => Object.keys(o.unity)))].sort();
  console.log("  Unity changes per game", causes.map((c) => `${c} ${(results.reduce((x, o) => x + (o.unity[c] ?? 0), 0) / games).toFixed(1)}`).join(", "));
  const slow = (level: string) => Math.max(...results.map((o) => o.slowest[level] ?? 0)).toFixed(0);
  console.log(`  slowest decision: ${[...new Set([parse(a).level, parse(b).level])].map((l) => `${l} ${slow(l)} ms`).join(", ")}. Took ${((Date.now() - started) / 1000).toFixed(0)} s`);
}
