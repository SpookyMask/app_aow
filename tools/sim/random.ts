/** M2 gate: random legal games, checking the rules' limits after every step. Usage: npm run sim -- 10000 */
import { isDeepStrictEqual } from "node:util";
import {
  awaiting, balance, createGame, makeRandom, PLAYERS, randomInput, REGION_IDS, replay, resolve, VERSION, viewFor,
  type GameEvent, type GameState, type Input, type Save,
} from "../../packages/engine/src";
import { readJobs, share } from "./pool";

type Outcome = { winner: string; reason: string; seasons: number; seen: string[] };

function assert(ok: boolean, text: string): asserts ok {
  if (!ok) throw new Error(text);
}

function checkState(s: GameState, ledger: Record<string, number>): void {
  for (const p of PLAYERS) {
    const me = s.players[p];
    const mine = s.armies.filter((a) => a.owner === p);
    const armies = mine.filter((a) => a.strength > 0);
    assert(Number.isInteger(me.supply) && me.supply >= 0, `supply ${me.supply}`);
    assert(me.unity >= 0 && me.unity <= balance.unity.max, `unity ${me.unity}`);
    assert(me.supply + s.planCost[p] === ledger[p + "supply"], `${p} supply does not match its events`);
    assert(me.unity === ledger[p + "unity"], `${p} Unity does not match its events`);
    assert(armies.every((a) => Number.isInteger(a.strength) && a.strength <= balance.limits.armyStrength), "army strength");
    assert(armies.reduce((n, a) => n + a.strength, 0) <= balance.limits.totalStrength, "total strength");
    assert(mine.length - armies.length <= balance.limits.decoys, "decoys");
    assert(me.spies.filter((x) => x.status !== "lost").length <= balance.limits.spies, "spies");
    assert(new Set(mine.map((a) => a.region)).size === mine.length, "two pieces in a region");
  }
  if (!s.battle) {
    for (const id of REGION_IDS) assert(new Set(s.armies.filter((a) => a.region === id).map((a) => a.owner)).size < 2, `unfought battle in ${id}`);
  }
}

function play(seed: number): Outcome {
  const r = makeRandom(seed * 7919);
  let s = createGame(seed);
  const inputs: Save["inputs"] = [];
  const seen = new Set<string>();
  const { supply, unity } = balance.start;
  const ledger: Record<string, number> = { Asupply: supply, Bsupply: supply, Aunity: unity, Bunity: unity };
  try {
    while (s.phase !== "over") {
      const waiting = awaiting(s);
      assert(waiting.length > 0, "nobody to act");
      const step = PLAYERS.map((p) => (waiting.includes(p) ? randomInput(viewFor(s, p), r) : null)) as [Input | null, Input | null];
      inputs.push(step);
      seen.add(`phase:${s.phase}`);
      const next: { state: GameState; events: GameEvent[] } = resolve(s, ...step);
      s = next.state;
      for (const e of next.events) {
        seen.add(e.type);
        if (e.type === "supply" || e.type === "unity") ledger[e.player + e.type] += e.amount;
      }
      checkState(s, ledger);
    }
    assert(isDeepStrictEqual(replay({ version: VERSION, seed, inputs }).state, s), "replay differs");
  } catch (error) {
    throw new Error(`Game with seed ${seed} failed in season ${s.season}, phase ${s.phase}`, { cause: error });
  }
  return { winner: s.result!.winner, reason: s.result!.reason, seasons: s.season, seen: [...seen] };
}

if (process.argv.includes("--worker")) {
  process.stdout.write(JSON.stringify((await readJobs<number>()).map(play)));
} else {
  const games = Number(process.argv[2] ?? 10000);
  const started = Date.now();
  const results = await share<Outcome>(import.meta.url, Array.from({ length: games }, (_, i) => i + 1));
  const count = (key: (o: Outcome) => string) =>
    Object.fromEntries([...Map.groupBy(results, key)].map(([k, v]) => [k, `${((v.length / games) * 100).toFixed(1)}%`]).sort());
  console.log(`${results.length} random games finished without errors in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  console.log("winner", count((o) => o.winner));
  console.log("ended by", count((o) => o.reason));
  console.log("seasons", (results.reduce((n, o) => n + o.seasons, 0) / games).toFixed(1));
  console.log("covered:", [...new Set(results.flatMap((o) => o.seen))].sort().join(" "));
}
