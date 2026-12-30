/** Rules reference text (English). Numbers come from the balance file, never from here. */
import { balance as b } from "@wai/engine";

export type RulesSection = { title: string; items: string[] };

export const rulesEn: RulesSection[] = [
  {
    title: "Winning",
    items: [
      `After season ${b.seasons}, the higher score wins. Your score is the value of the Intact regions you control, plus half your Unity, rounded down.`,
      "If your Unity is 0 at the end of a season, you lose at once.",
      `You win at once by besieging the enemy capital for ${b.siege.seasons} seasons in a row.`,
      "Once per season you may offer peace. If the enemy accepts, the game is scored immediately.",
    ],
  },
  {
    title: "Seasons",
    items: [
      "Each season has six phases: Assess, Spies, Plan, March, Battle, Settle. Both sides act at the same time.",
      "Each Intact region you control gives its supply, unless an enemy army is there.",
      "The player with higher Unity has initiative. If tied, Azure has it in odd seasons and Crimson in even seasons.",
    ],
  },
  {
    title: "Orders",
    items: [
      "Hold: stay, and use the terrain bonus if attacked.",
      "March: move 1 region.",
      `Forced March: move up to 2 regions for ${b.costs.forcedMarch} supply, with ${-b.battle.forcedMarchPenalty} power in battle. Not in rain or snow.`,
      "Forage: pay no upkeep, but the region where the army ends becomes Ravaged.",
      "Envoy: take a region Intact. It costs the region's value, doubled in the enemy's home.",
      "Assault: take a region for free, but it becomes Ravaged. Ravaged land gives no supply and no score.",
      `An army has at most ${b.limits.armyStrength} strength. You may have ${b.limits.armies} armies and ${b.limits.totalStrength} strength in total.`,
    ],
  },
  {
    title: "State actions",
    items: [
      `Recruit: ${b.costs.recruit} supply per strength, at most ${b.limits.recruitPerRegion} per Intact home region. Recruits can move at once.`,
      `Alliance: bid at least the region's value plus ${b.costs.allianceExtra} for an unclaimed region next to yours. The higher bid wins, and other bids are refunded.`,
      `Restore: ${b.costs.restore} supply makes a Ravaged region Intact.`,
      `Hire a spy: ${b.costs.spy} supply, ready next season. Make a decoy: ${b.costs.decoy} supply.`,
    ],
  },
  {
    title: "Battle",
    items: [
      "Each side secretly picks one Direct and one Indirect tactic.",
      `Direct (+${b.tactics.direct}): Press beats Harry, Harry beats Hold Line, Hold Line beats Press.`,
      `Indirect (+${b.tactics.indirect}): Flank beats Reserve, Ambush beats Flank, Reserve beats Ambush and Fire, Fire beats Flank and Ambush.`,
      `A tactic you used in your previous battle gives ${b.tactics.repeatPenalty} less.`,
      `Holding gives +${b.terrain.Hills} in Hills, Marsh and City, and +${b.terrain.Pass} in a Pass or Capital.`,
      "Fire needs Plains or Forest and dry weather. It costs supply, and it ravages the region even if it does not win.",
      "Equal power: the Holding army wins, or else the player with initiative.",
      "The loser loses strength and Unity, and retreats. A win by 3 or more gives the winner 1 Unity.",
      "An army without a retreat is Desperate: its strength is doubled, but defeat destroys it. The enemy may open a way out first.",
    ],
  },
  {
    title: "Upkeep and Unity",
    items: [
      `An army at home costs ${b.upkeep.home}. In the field it costs ${b.upkeep.fieldEarly}, and from season ${b.upkeep.fieldLateFrom} half its strength, rounded up. Unsupplied armies cost double.`,
      "If upkeep is not paid, the army loses 1 strength and you lose 1 Unity.",
      `You gain ${b.unity.rest} Unity in a season with no army in the field. From season ${b.unity.longWarSeason}, any army in the field costs 1 Unity.`,
      "You lose 1 Unity when a home region is lost, and 1 when it is ravaged.",
      `At Unity ${b.unity.shaken} or less you are Shaken: your armies get -1 power, and recruits cost ${b.costs.recruitShaken}.`,
    ],
  },
  {
    title: "Spies",
    items: [
      `Scout: free. Listener: ${b.missions.listener}. Observer: ${b.missions.observer}. Counterspy: ${b.missions.counterspy}. False courier: free, but you lose the spy.`,
      "Reports can be false. You are not told when they are, but a caught spy is missing next season.",
    ],
  },
  {
    title: "The ideas behind the rules",
    items: [
      "Taking land whole is better than destroying it: Envoy against Assault.",
      "Long wars exhaust a state: upkeep grows, and Unity falls from season 6.",
      "Sieges come last: they are slow and expensive.",
      "Deception decides wars: hidden strength, decoys and false reports.",
      "Do not repeat a method that worked: a repeated tactic is weaker.",
      "Leave a trapped enemy a way out: a desperate army fights twice as hard.",
    ],
  },
];
