export type Player = "A" | "B";
export const PLAYERS: readonly Player[] = ["A", "B"];
export const other = (p: Player): Player => (p === "A" ? "B" : "A");

export type Weather = "clear" | "rain" | "wind" | "fog" | "snow";
export type Terrain = "Capital" | "Plains" | "Forest" | "Pass" | "Marsh" | "Hills" | "City";
export type Direct = "press" | "harry" | "holdLine";
export type Indirect = "flank" | "ambush" | "reserve" | "fire";
export type OrderKind = "hold" | "march" | "forced";
export type Instruction = "envoy" | "assault" | "pass";

export type RegionState = { controller: Player | null; ravaged: boolean };

export type Army = {
  id: string;
  owner: Player;
  region: string;
  /** 0 means decoy. */
  strength: number;
  // Season flags, reset at Assess.
  holding: boolean;
  forced: boolean;
  forage: boolean;
  retreated: boolean;
  instruction: Instruction;
  /** Supply set aside for an Envoy. */
  reserved: number;
  /** Regions this army came from when it entered its current region. */
  entries: string[];
};

/** "caught" means lost, but the owner has not been told yet (R9.7). */
export type Spy = { id: string; status: "ready" | "hired" | "caught" | "lost" };

export type LastTactics = { direct: Direct; indirect: Indirect };

export type PlayerState = {
  supply: number;
  unity: number;
  siegeSeasons: number;
  spies: Spy[];
  lastTactics: LastTactics | null;
  strengthLost: number;
};

// ---- Inputs, one kind per decision point ----

export type SetupInput = { kind: "setup"; armies: Record<string, number>; decoy: string };

export type SimpleOrder = { kind: OrderKind; path: string[]; instruction?: Instruction };

export type Mission =
  | { type: "scout"; army: string }
  | { type: "listener"; army: string }
  | { type: "observer"; region: string }
  | { type: "counterspy"; region: string; falseStrength?: number; falseOrder?: SimpleOrder; falseDirect?: Direct }
  | { type: "courier"; strengths: Record<string, number> };

export type SpyInput = { kind: "spy"; missions: Mission[] };

export type ArmyOrder = {
  /** Region the army is in. There is only one piece per player in a region. */
  from: string;
  /** Strength that follows this order. 0 for a decoy. */
  strength: number;
  kind: OrderKind;
  /** Regions entered, in order. Empty for Hold. */
  path: string[];
  forage: boolean;
  instruction: Instruction;
};

export type Plan = {
  recruits: { region: string; amount: number }[];
  /** Strength that has no order simply Holds. */
  orders: ArmyOrder[];
  alliance: { region: string; bid: number } | null;
  restore: string[];
  hireSpy: boolean;
  makeDecoy: string | null;
  offerPeace: boolean;
};
export type PlanInput = { kind: "plan"; plan: Plan };
export type PeaceInput = { kind: "peace"; accept: boolean };
/** Replaces the order at `index` of the locked plan. Its strength stays the same. */
export type ListenerInput = {
  kind: "listener";
  change: { index: number; order: Omit<ArmyOrder, "from" | "strength"> } | null;
};
export type GapInput = { kind: "gap"; open: boolean };
export type Choice = { withdraw: true } | { withdraw: false; direct: Direct; indirect: Indirect };
export type TacticsInput = { kind: "tactics"; choice: Choice };
/** Change one tactic at most. */
export type ObserverInput = { kind: "observer"; direct?: Direct; indirect?: Indirect };

export type Input =
  | SetupInput
  | SpyInput
  | PlanInput
  | PeaceInput
  | ListenerInput
  | GapInput
  | TacticsInput
  | ObserverInput;

/** Phases in which the game waits for a player, plus the end. */
export type Phase = Input["kind"] | "over";

// ---- Battles ----

export type PowerLine = {
  key: "strength" | "desperate" | "direct" | "indirect" | "terrain" | "shaken" | "forced";
  value: number;
  rule: string;
};

export type BattleSide = {
  choice: Choice;
  /** Empty when either side withdrew, because no power is compared. */
  lines: PowerLine[];
  power: number;
  holding: boolean;
  desperate: boolean;
  gapOpened: boolean;
  /** null when hidden from the reader, after a withdrawal. */
  strengthBefore: number | null;
  strengthAfter: number | null;
  unityChange: number;
  retreatedTo: string | null;
};

export type BattleReport = {
  region: string;
  winner: Player | null;
  margin: number | null;
  /** Why the winner won: more power, or a tie broken in its favour. */
  decidedBy: "power" | "holding" | "initiative" | "withdraw";
  sides: Record<Player, BattleSide>;
};

export type ActiveBattle = {
  region: string;
  /** Armies that were Desperate when the battle started. */
  desperate: Record<Player, boolean>;
  /** gaps.A is true when Crimson opened a gap for Azure. */
  gaps: Record<Player, boolean>;
  choices: Record<Player, Choice | null>;
  /** What each player's Observer reported. */
  observed: Record<Player, Direct | "withdraw" | null>;
};

// ---- Reports and events ----

export type SpyReport =
  | { type: "scout"; season: number; army: string; region: string; strength: number }
  | { type: "listener"; season: number; army: string; region: string; orders: SimpleOrder[] };

export type Cause =
  | "income" | "mission" | "recruit" | "alliance" | "restore" | "spy" | "decoy" | "forced"
  | "envoy" | "fire" | "refund" | "upkeep" | "unpaid" | "battle" | "desperate" | "withdraw"
  | "siege" | "regionLost" | "homeRavaged" | "longWar" | "rest" | "assault" | "forage";

type ResourceEvent<T extends string> = { type: T; player: Player; amount: number; cause: Cause; region?: string };

export type GameEvent = {
  /** Rule that caused the change (T4). */
  rule: string;
  season: number;
  /** Set when only one player may see the event. */
  only?: Player;
} & (
  | { type: "season"; weather: Weather; initiative: Player }
  | ResourceEvent<"supply">
  | ResourceEvent<"unity">
  | ResourceEvent<"strength">
  | { type: "setup"; player: Player }
  | { type: "spyReady" | "spyMissing" | "spySpent"; player: Player }
  | { type: "mission"; player: Player; mission: Mission["type"] }
  | { type: "report"; player: Player; report: SpyReport }
  | { type: "observed"; player: Player; region: string; direct: Direct | "withdraw" }
  | { type: "locked" | "orderChanged" | "peaceOffer" | "peaceAccepted" | "peaceDeclined"; player: Player }
  | { type: "pieceCreated" | "decoyRemoved" | "destroyed" | "merged"; player: Player; region: string; army: string }
  | { type: "move"; player: Player; army: string; from: string; to: string; pulse: 1 | 2 }
  | { type: "crossing" | "bounced"; player: Player; region: string }
  | { type: "gap"; player: Player; region: string }
  | { type: "battle"; report: BattleReport }
  | { type: "retreat"; player: Player; army: string; from: string; to: string }
  | { type: "ravaged"; region: string; cause: "fire" | "assault" | "forage" }
  | { type: "captured"; player: Player; region: string; by: "envoy" | "assault" | "alliance" }
  | { type: "captureFailed" | "allianceFailed"; player: Player; region: string }
  | { type: "restored"; region: string; player: Player }
  | { type: "siege"; player: Player; count: number }
  | { type: "over"; result: GameResult }
);

export type GameResult = {
  winner: Player | "draw";
  reason: "collapse" | "siege" | "score" | "unity" | "strengthLost" | "tie" | "peace" | "skirmish";
  scores: Record<Player, { regions: number; unity: number; total: number }>;
};

export type GameState = {
  version: number;
  mode: "game" | "skirmish";
  seed: number;
  /** Current generator state. Never shown to players. */
  rng: number;
  season: number;
  phase: Phase;
  weather: Weather;
  initiative: Player;
  regions: Record<string, RegionState>;
  armies: Army[];
  players: Record<Player, PlayerState>;
  nextId: number;
  missions: Record<Player, Mission[]>;
  plans: Record<Player, Plan | null>;
  planCost: Record<Player, number>;
  /** Latest Listener reports, for the order change step. */
  listened: Record<Player, SpyReport[]>;
  reports: Record<Player, SpyReport[]>;
  peaceOffers: Player[];
  battles: string[];
  battle: ActiveBattle | null;
  /** Home regions that changed for the worse this season, for the Unity step. */
  homeLost: Record<Player, string[]>;
  homeRavaged: Record<Player, string[]>;
  result: GameResult | null;
};

export type Save = { version: number; seed: number; inputs: [Input | null, Input | null][] };

/** An input that breaks a rule. `code` is a language file key, `rule` is the rule ID. */
export class RuleError extends Error {
  constructor(
    readonly rule: string,
    readonly code: string,
    readonly detail: Record<string, string | number> = {},
  ) {
    super(`${rule} ${code} ${JSON.stringify(detail)}`);
  }
}
