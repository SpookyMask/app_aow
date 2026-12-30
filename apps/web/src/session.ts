import type { Level, Personality } from "@wai/ai";
import {
  awaiting, createGame, DEFAULT_SETUP, emptyPlan, eventsFor, PLAYERS, replay, resolve, VERSION,
  type GameEvent, type GameState, type Input, type Player, type Save, type View,
} from "@wai/engine";

export type Seat =
  | { type: "human" }
  | { type: "computer"; level: Level; personality: Personality }
  /** Plays a fixed script, for the tutorial. */
  | { type: "script"; inputs: Partial<Record<Input["kind"], Input>> };

export type Config = { mode: "game" | "skirmish" | "tutorial"; seats: Record<Player, Seat>; lesson?: number };

export type Session = {
  /** Tells games apart, so a late answer from the computer never reaches another game. */
  id: string;
  config: Config;
  save: Save;
  state: GameState;
  log: GameEvent[];
  /** Inputs that are locked while the other player still decides. */
  pending: Partial<Record<Player, Input>>;
  /** How far into the log each player has read. */
  seen: Record<Player, number>;
  notes: Record<Player, Record<string, string>>;
  /** Whose secrets may be on screen. null shows the pass page. */
  active: Player | null;
};

export const humans = (c: Config): Player[] => PLAYERS.filter((p) => c.seats[p].type === "human");

/** The human who acts next, or null while only the computer is thinking. */
export function turnOf(s: Session): Player | null {
  const waiting = awaiting(s.state);
  return humans(s.config).find((p) => waiting.includes(p) && !s.pending[p]) ?? null;
}

export function newSession(config: Config, state: GameState): Session {
  const people = humans(config);
  return {
    id: crypto.randomUUID(), config, state, save: { version: VERSION, seed: state.seed, inputs: [] }, log: [], pending: {},
    seen: { A: 0, B: 0 }, notes: { A: {}, B: {} }, active: people.length === 1 ? people[0] : null,
  };
}
export const newGame = (config: Config, seed: number): Session => newSession(config, createGame(seed));

export function submit(s: Session, player: Player, input: Input): Session {
  const waiting = awaiting(s.state);
  if (!waiting.includes(player) || s.pending[player]) return s;
  const pending = { ...s.pending, [player]: input };
  let next: Session = { ...s, pending };
  if (waiting.every((p) => pending[p])) {
    const step: [Input | null, Input | null] = [pending.A ?? null, pending.B ?? null];
    const { state, events } = resolve(s.state, ...step);
    next = {
      ...s, state, pending: {}, log: [...s.log, ...events],
      save: { ...s.save, inputs: [...s.save.inputs, step] },
    };
  }
  // Two people share the screen: hide everything unless the same person goes on.
  if (humans(s.config).length === 2 && turnOf(next) !== s.active) next.active = null;
  return next;
}

// ---- News: battle and season reports the player has not read yet ----

export type News = { type: "battle"; event: Extract<GameEvent, { type: "battle" }> } | { type: "season"; season: number };

export function nextNews(s: Session, player: Player): { news: News; upTo: number } | null {
  for (let i = s.seen[player]; i < s.log.length; i++) {
    const e = s.log[i];
    if (e.only && e.only !== player) continue;
    if (e.type === "battle") return { news: { type: "battle", event: e }, upTo: i + 1 };
    if (s.config.mode !== "game") continue;
    if (e.type === "season" && e.season > 1) return { news: { type: "season", season: e.season - 1 }, upTo: i + 1 };
    if (e.type === "over" && e.result.reason !== "peace") return { news: { type: "season", season: e.season }, upTo: i + 1 };
  }
  return null;
}

/** What `player` may know of the log. */
export const logFor = (s: Session, player: Player): GameEvent[] => eventsFor(s.log, player);
/** What both players may know, for screens that two people read together. */
export const publicLog = (s: Session): GameEvent[] => s.log.filter((e) => !e.only);

export type Action =
  | { type: "open"; session: Session | null }
  | { type: "submit"; player: Player; input: Input; id: string; step: number }
  | { type: "ready"; player: Player }
  | { type: "read"; player: Player; upTo: number }
  | { type: "note"; player: Player; army: string; text: string };

export function reduce(s: Session | null, a: Action): Session | null {
  if (a.type === "open") return a.session;
  if (!s) return s;
  switch (a.type) {
    case "submit":
      return a.id === s.id && a.step === s.save.inputs.length ? submit(s, a.player, a.input) : s;
    case "ready":
      return { ...s, active: a.player };
    case "read":
      return { ...s, seen: { ...s.seen, [a.player]: a.upTo } };
    case "note":
      return { ...s, notes: { ...s.notes, [a.player]: { ...s.notes[a.player], [a.army]: a.text } } };
  }
}

/** The script of a tutorial opponent: does nothing unless told otherwise. */
export function scriptedInput(view: View, inputs: Partial<Record<Input["kind"], Input>>): Input {
  const { phase } = view;
  const scripted = phase === "over" ? undefined : inputs[phase];
  if (scripted) return scripted;
  switch (phase) {
    case "setup": return DEFAULT_SETUP[view.player];
    case "spy": return { kind: "spy", missions: [] };
    case "plan": return { kind: "plan", plan: emptyPlan() };
    case "peace": return { kind: "peace", accept: false };
    case "listener": return { kind: "listener", change: null };
    case "gap": return { kind: "gap", open: false };
    case "observer": return { kind: "observer" };
    default: return { kind: "tactics", choice: { withdraw: false, direct: "press", indirect: "flank" } };
  }
}

// ---- Autosave: one slot, in this browser ----

const SLOT = "whole-and-intact.save";
type Stored = Pick<Session, "config" | "save" | "pending" | "seen" | "notes">;

export function store(s: Session | null): void {
  if (s?.config.mode !== "game") return;
  try {
    if (s.state.phase === "over") localStorage.removeItem(SLOT);
    else {
      const { config, save, pending, seen, notes } = s;
      localStorage.setItem(SLOT, JSON.stringify({ config, save, pending, seen, notes } satisfies Stored));
    }
  } catch {
    // Storage can be full or switched off. The game still works, it just cannot be continued later.
  }
}

export function restore(): Session | null {
  try {
    const text = localStorage.getItem(SLOT);
    if (!text) return null;
    const stored = JSON.parse(text) as Stored;
    const { state, events } = replay(stored.save);
    const people = humans(stored.config);
    return { ...stored, id: crypto.randomUUID(), state, log: events, active: people.length === 1 ? people[0] : null };
  } catch {
    return null;
  }
}
