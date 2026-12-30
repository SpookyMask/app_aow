import { makeRandom, randomInput } from "@wai/engine";
import type { Decide } from "./types";

export * from "./types";

export const decide: Decide = (view, _events, options) => randomInput(view, makeRandom(options.seed));
