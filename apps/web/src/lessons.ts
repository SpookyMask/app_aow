import { createScenario, emptyPlan, type GameEvent, type GameState, type Input } from "@wai/engine";
import type { Session } from "./session";

export type Lesson = {
  start: () => GameState;
  script?: Partial<Record<Input["kind"], Input>>;
  /** Number of steps with a hint: spies, plan and tactics. */
  steps: number;
  goal: (state: GameState, log: GameEvent[]) => boolean;
};

export const LESSONS: Lesson[] = [
  {
    start: () => createScenario(11, { armies: [["A", "A2", 4], ["B", "B4", 4]] }),
    steps: 2,
    goal: (s) => s.regions.N2.controller === "A" && !s.regions.N2.ravaged,
  },
  {
    start: () => {
      const s = createScenario(12, { armies: [["A", "N2", 5], ["B", "N4", 5]], control: { N2: "A", N4: "B" } });
      s.players.B.lastTactics = { direct: "press", indirect: "flank" };
      return s;
    },
    script: {
      plan: { kind: "plan", plan: { ...emptyPlan(), orders: [{ from: "N4", strength: 5, kind: "march", path: ["N2"], forage: false, instruction: "assault" }] } },
      tactics: { kind: "tactics", choice: { withdraw: false, direct: "press", indirect: "flank" } },
    },
    steps: 3,
    goal: (_, log) => log.some((e) => e.type === "battle"),
  },
  {
    start: () => createScenario(13, { season: 3, supply: { A: 1 }, unity: { A: 10 }, armies: [["A", "N3", 5], ["B", "B4", 4]], control: { N3: "A" } }),
    steps: 2,
    goal: (s) => s.armies.every((a) => a.owner !== "A" || a.region.startsWith("A")),
  },
  {
    start: () => createScenario(14, { armies: [["A", "A4", 5], ["B", "N3", 0], ["B", "N2", 7]] }),
    steps: 2,
    goal: (_, log) => log.some((e) => e.type === "decoyRemoved" && e.player === "B"),
  },
];

/** A lesson lasts one season. */
export function lessonResult(s: Session): "running" | "done" | "failed" {
  const lesson = LESSONS[s.config.lesson!];
  if (s.state.phase !== "over" && s.state.season === lesson.start().season) return "running";
  return lesson.goal(s.state, s.log) ? "done" : "failed";
}

export function lessonStep(s: Session): number {
  return { spy: 0, plan: 1 }[s.state.phase as string] ?? 2;
}
