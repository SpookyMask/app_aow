import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

/** Leaves a quarter of the processor free, so the computer stays usable. */
export const WORKERS = Math.max(1, Math.min(16, Math.floor(availableParallelism() * 0.75)));

/** Runs `script` in several processes, each with its share of `jobs`, and returns their results. */
export async function share<Result>(script: string, jobs: readonly unknown[], workers = WORKERS): Promise<Result[]> {
  const parts = Array.from({ length: Math.min(workers, jobs.length) }, (_, w) => jobs.filter((_, i) => i % workers === w));
  const tsx = import.meta.resolve("tsx");
  return (await Promise.all(parts.map((part) => new Promise<Result[]>((done, fail) => {
    const child = spawn(process.execPath, ["--import", tsx, fileURLToPath(script), "--worker"], { stdio: ["pipe", "pipe", "inherit"] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.on("close", (code) => (code === 0 ? done(JSON.parse(out) as Result[]) : fail(new Error(`worker exited with ${code}`))));
    child.stdin.end(JSON.stringify(part));
  })))).flat();
}

export async function readJobs<Job>(): Promise<Job[]> {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return JSON.parse(text) as Job[];
}
