import { useEffect, useRef, type Dispatch } from "react";
import { awaiting, viewFor, type Input } from "@wai/engine";
import { logFor, scriptedInput, type Action, type Session } from "./session";
import type { Question } from "./worker";

const THINKING_MS = 2500; // The specification allows 3 seconds per phase.

/** Lets computer and scripted players answer, while the human may still be thinking. */
export function useComputer(session: Session | null, dispatch: Dispatch<Action>): void {
  const worker = useRef<Worker | null>(null);
  const asked = useRef(new Map<string, (input: Input) => void>());

  useEffect(() => {
    if (!session) return;
    const { id, state, config } = session;
    const step = session.save.inputs.length;
    for (const player of awaiting(state)) {
      const seat = config.seats[player];
      const key = `${id}/${step}/${player}`;
      if (seat.type === "human" || session.pending[player] || asked.current.has(key)) continue;
      const answer = (input: Input) => dispatch({ type: "submit", player, input, id, step });
      asked.current.set(key, answer);
      const view = viewFor(state, player);
      if (seat.type === "script") {
        answer(scriptedInput(view, seat.inputs));
        continue;
      }
      if (!worker.current) {
        worker.current = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
        worker.current.onmessage = ({ data }: MessageEvent<{ key: string; input: Input }>) => asked.current.get(data.key)?.(data.input);
      }
      const question: Question = {
        key, view, events: logFor(session, player),
        options: { level: seat.level, personality: seat.personality, seed: state.seed + step * 101, budgetMs: THINKING_MS },
      };
      // If the computer opponent fails, it plays a safe default instead of stopping the game.
      worker.current.onerror = (e) => {
        console.error("Computer opponent failed", e.message);
        answer(scriptedInput(view, {}));
      };
      worker.current.postMessage(question);
    }
  }, [session, dispatch]);

  useEffect(() => () => {
    worker.current?.terminate();
    worker.current = null;
  }, []);
}
