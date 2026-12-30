import type { GameEvent, Input, View } from "@wai/engine";

export type Level = "student" | "general" | "master";
export type Personality = "patient" | "bold" | "deceptive";
export type AiOptions = {
  level: Level;
  personality: Personality;
  seed: number;
  /** Stop thinking after this many milliseconds. Leave out in tests, so results repeat. */
  budgetMs?: number;
};
/** Decides from the same filtered view and events a human player gets (R10.1). */
export type Decide = (view: View, events: readonly GameEvent[], options: AiOptions) => Input;
