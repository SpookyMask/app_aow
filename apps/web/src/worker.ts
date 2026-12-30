/// <reference lib="webworker" />
import { decide, type AiOptions } from "@wai/ai";
import type { GameEvent, View } from "@wai/engine";

export type Question = { key: string; view: View; events: GameEvent[]; options: AiOptions };

self.onmessage = ({ data }: MessageEvent<Question>) => {
  self.postMessage({ key: data.key, input: decide(data.view, data.events, data.options) });
};
