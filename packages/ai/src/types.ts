import type { GameEvent, Input, View } from "@wai/engine";

export type Level = "student" | "general" | "master";
export type Personality = "patient" | "bold" | "deceptive";
/** What the computer cares about, in points of final score. */
export type Weights = { land: number; unity: number; myStrength: number; theirStrength: number; supply: number; decoy: number; aggression: number };
export type Skill = {
  /** How far to believe Scout reports. */
  trust: number;
  candidates: number;
  worlds: number;
  /** Seasons to simulate, including this one. */
  depth: number;
  /** How much each further season counts, compared with the one before. */
  foresight: number;
  /** Chance to pick a weaker plan. */
  mistakes: number;
  battleWorlds: number;
};
export type AiOptions = {
  level: Level;
  personality: Personality;
  seed: number;
  /** Stop thinking after this many milliseconds. Leave out in tests, so results repeat. */
  budgetMs?: number;
  /** Changes to the level, for experiments. */
  skill?: Partial<Skill>;
  weights?: Partial<Weights>;
};
/** Decides from the same filtered view and events a human player gets (R10.1). */
export type Decide = (view: View, events: readonly GameEvent[], options: AiOptions) => Input;
