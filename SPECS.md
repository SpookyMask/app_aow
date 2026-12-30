# Whole and Intact: game specifications

Version 1.0, 30 December 2026. "Whole and Intact" is a working title.

IDs such as AW3.1 refer to principles in `AoW.md`. Rule IDs such as R4.2 are for use in code, tests and bug reports.

## 1. Overview

| Item | Decision |
|---|---|
| Type | Turn-based strategy board game played on the computer |
| Players | 2: human against computer, or two humans |
| Length | Up to 8 seasons, target 45 to 60 minutes |
| Platform | Web browser, desktop first, tablet supported |
| Core skill | Reading the opponent and spending force economically |
| Randomness | Weather only. Battles use hidden choices, never dice |

**Premise.** Two rival states, Azure and Crimson, compete for the lands between them. War costs supplies and public support, and land taken undamaged is worth far more than ruins.

**Design pillars.** If a new feature conflicts with one of these, drop the feature.

1. **Intact beats destroyed** (AW3.1). Ravaged land scores nothing.
2. **Every march has a cost** (AW2.2). Preparing at home is cheap, campaigning is not.
3. **Information wins battles** (AW3.6, AW13.1). Positions are public, strengths are not.
4. **Losses are explainable.** After each battle, the player can see exactly why it was won or lost.

### Winning
- **R1.1 Collapse:** a player whose Unity is 0 at the end of a season loses immediately.
- **R1.2 Siege:** a player who completes a siege of the enemy capital (section 8) wins immediately.
- **R1.3 Score:** after season 8, the higher score wins.
  `score = total value of intact regions you control + floor(Unity / 2)`
- **R1.4** If both players meet R1.1 or R1.2 in the same season, the game is a draw.
- **R1.5** Score ties go to higher Unity, then to less total strength lost, then the game is a draw.
- **R1.6 Peace:** once per season a player may offer peace. If accepted, the game is scored immediately.

## 2. The map

15 regions, 32 connections, mirrored left to right. The capitals are 4 moves apart.

| ID | Name | Terrain | Value | Supply | Connected to |
|---|---|---|---|---|---|
| A1 | Azure Court | Capital | 4 | 3 | A2 A3 A4 |
| A2 | Long Fields | Plains | 2 | 2 | A1 A4 N1 N2 |
| A3 | Cedar Shade | Forest | 2 | 1 | A1 A4 N3 N7 |
| A4 | Stone Gate | Pass | 1 | 1 | A1 A2 A3 N2 N3 |
| N1 | Reed Marsh | Marsh | 1 | 1 | A2 B2 N2 N4 N5 |
| N2 | West Ridge | Hills | 2 | 1 | A2 A4 N1 N4 |
| N3 | West Meadow | Plains | 2 | 2 | A3 A4 N4 N7 |
| N4 | Crossroads | City | 4 | 2 | N1 N2 N3 N5 N6 N7 |
| N5 | East Ridge | Hills | 2 | 1 | B2 B4 N1 N4 |
| N6 | East Meadow | Plains | 2 | 2 | B3 B4 N4 N7 |
| N7 | Old Forest | Forest | 1 | 1 | A3 B3 N3 N4 N6 |
| B1 | Crimson Court | Capital | 4 | 3 | B2 B3 B4 |
| B2 | Broad Fields | Plains | 2 | 2 | B1 B4 N1 N5 |
| B3 | Pine Shade | Forest | 2 | 1 | B1 B4 N6 N7 |
| B4 | Iron Gate | Pass | 1 | 1 | B1 B2 B3 N5 N6 |

A regions are Azure's home, B regions are Crimson's home, and N regions start unclaimed.

- **R2.1** Each region has a controller (Azure, Crimson or none) and a condition (**Intact** or **Ravaged**).
- **R2.2** A Ravaged region gives no supply and no score.
- **R2.3** Control remains when an army leaves.
- **R2.4** Capitals can never be Ravaged, foraged or captured with Envoy or Assault. Only a siege takes them.

| Terrain | Defender bonus | Special rule |
|---|---|---|
| Plains | 0 | Fire allowed |
| Forest | 0 | Fire allowed. A winning Ambush gets +1 |
| Hills, Marsh, City | +1 | None |
| Pass | +2 | A winning Flank gives +1 instead of +3 |
| Capital | +2 | Siege rules apply |

## 3. Resources and pieces

**Supply** pays for everything. Start with 6. There is no maximum. The opponent cannot see it.

**Unity** (0 to 12) is public support. Start at 12, visible to both players.
- **R3.1 Shaken:** at Unity 3 or less, your armies get -1 power and recruiting costs 3 instead of 2.

**Armies**
- **R3.2** An army has strength 1 to 8. You may have at most 4 armies, 14 total strength, and one army per region.
- **R3.3** The opponent sees where your armies are, but not their strength.
- **R3.4** You may split an army when planning. Each part gets its own order. Friendly armies ending in the same region merge.

**Decoys**
- **R3.5** A decoy looks exactly like an army, moves like one, has strength 0 and costs no upkeep. Maximum 2.
- **R3.6** A decoy that meets an enemy army is removed, and that enemy stops there. Two decoys that meet are both removed.
- **R3.7** Decoys cannot capture regions, block income or fight.

**Spies**
- **R3.8** Start with 2, maximum 3.

### Setup
- **R3.9** Each player secretly places 10 strength in 2 to 4 home regions, with at most 5 in each, plus 1 decoy in another home region.
- **R3.10** Default setup, for quick start: 4 in the Gate, 3 in the Fields, 3 in the Shade, and the decoy in the capital.

## 4. Season structure

Eight seasons: Spring, Summer, Autumn, Winter, played twice. Both players act at the same time.

| Phase | What happens | Player input |
|---|---|---|
| 1. Assess | Reveal weather, collect income | None |
| 2. Spy | Assign spies, receive scouting reports | Yes |
| 3. Plan | Give orders and buy state actions | Yes |
| 4. March | Reveal and move | None |
| 5. Battle | Resolve each battle | Yes, if you are in one |
| 6. Settle | Capture, upkeep, Unity, victory check | None |

**R4.1 Income.** Collect the supply of each Intact region you control that contains no enemy army.

**R4.2 Initiative.** The player with higher Unity has it. If tied, Azure has it in odd seasons and Crimson in even seasons. Fix it at Assess for the whole season.

**R4.3 Weather.** Drawn each season and shown to both players.

| Weather | Spring | Summer | Autumn | Winter | Effect |
|---|---|---|---|---|---|
| Clear | 50% | 55% | 45% | 30% | None |
| Rain | 30% | 15% | 20% | 0% | No Forced March, no Fire |
| Wind | 10% | 30% | 15% | 10% | A winning Fire gets +1 |
| Fog | 10% | 0% | 20% | 10% | Each spy mission costs 1 more supply |
| Snow | 0% | 0% | 0% | 50% | No Forced March, no Fire, +1 upkeep per field army |

## 5. Orders and state actions

### Army orders (one per army)

| Order | Cost | Effect |
|---|---|---|
| **Hold** | 0 | Stay. Gains the terrain bonus if attacked |
| **March** | 0 | Move 1 region |
| **Forced March** | 1 supply | Move up to 2 regions, but -1 power in battle this season |

**R5.1 Forage** can be added to any order. If the army ends in an Intact region that is not a capital, it pays no upkeep and the region becomes Ravaged.

**R5.2 Capture instruction.** Each moving army also gets one instruction for the region where it ends:

| Instruction | Cost | Result |
|---|---|---|
| **Envoy** | Region value, doubled in the enemy's home | You gain control and the region's condition is unchanged |
| **Assault** | 0 | You gain control and the region becomes Ravaged |
| **Pass** | 0 | No change of control |

A Holding army that stands in a region it does not control may also use these.

### State actions

| Action | Cost | Limit | Effect |
|---|---|---|---|
| **Recruit** | 2 per strength | 2 strength per region per season | Add strength in an Intact home region you control that has no enemy army. It can move this season |
| **Alliance** | Your bid, at least value + 2 | 1 per season | Claim an unclaimed region next to one you control, without an army |
| **Restore** | 2 | 1 per region | A Ravaged region you control becomes Intact at Settle, if no enemy army is there |
| **Hire spy** | 3 | 1 per season | The spy is available next season |
| **Make decoy** | 1 | 1 per season | Place it in a home region you control that has no army |

- **R5.3** Costs are paid or reserved when orders are locked. You cannot lock orders you cannot pay for. Unused Envoy costs are refunded.
- **R5.4** The interface must show expected upkeep and warn if it cannot be paid. It does not block the order.
- **R5.5** Once locked, orders cannot be changed, except through the Listener mission (R9.2).

## 6. Movement

- **R6.1** Movement is simultaneous, in two pulses. Pulse 1: all Marches and the first step of each Forced March. Pulse 2: the second step.
- **R6.2** An army that meets an enemy army stops and does not move in pulse 2.
- **R6.3 Crossing.** If two enemy armies would swap regions, the army of the player with initiative moves. The other stops where it is and does not count as Holding. They fight there.
- **R6.4** An army must stop when it enters the enemy capital.
- **R6.5** Orders that would put more than 8 strength in one region cannot be locked. If blocked movement creates an excess, the smaller army stays in its previous region.
- **R6.6** After pulse 2, a region holding armies of both players is a battle.

## 7. Battle

Resolve battles one at a time, highest region value first, then by region ID.

### Choosing tactics
**R7.1** Each player secretly picks one **Direct** and one **Indirect** tactic (AW5.2).

| Direct (+2 if it wins) | Beats | Meaning |
|---|---|---|
| **Press** | Harry | Close in before light troops can escape |
| **Harry** | Hold Line | Wear down a static defense |
| **Hold Line** | Press | Absorb the charge |

| Indirect (+3 if it wins) | Beats | Meaning |
|---|---|---|
| **Flank** | Reserve | Go around an army that is waiting |
| **Ambush** | Flank | Catch the flanking force |
| **Reserve** | Ambush, Fire | Stay calm and respond |
| **Fire** | Flank, Ambush | Powerful, but destroys the land |

- **R7.2** The losing or tied tactic gives nothing.
- **R7.3 Fire** needs Plains or Forest, and Clear, Wind or Fog weather. It costs 1 supply. The region becomes Ravaged even if Fire does not win.
- **R7.4 Do not repeat yourself** (AW6.6). A tactic you used in your previous battle gives 1 less when it wins. Both players can see these marked tactics.
- **R7.5 Withdraw** can be chosen instead of tactics if you have a legal retreat. You lose no Unity. You lose 1 strength if the opponent chose Press. If both withdraw, a Holding army stays. If neither was Holding, both retreat.

### Power
**R7.6** `power = strength (doubled if Desperate) + tactic bonuses + terrain bonus - penalties`

- The terrain bonus applies only to an army that was Holding.
- Penalties: -1 if Shaken, -1 after a Forced March.
- Higher power wins. If tied, a Holding army wins. If neither was Holding, the player with initiative wins.

### Result

| Margin | Loser's strength | Loser's Unity | Winner |
|---|---|---|---|
| 0 to 2 | -1 | -1 | -1 strength |
| 3 to 5 | -2 | -1 | +1 Unity |
| 6 or more | -4 | -2 | +1 Unity |

An army at strength 0 is removed. The loser retreats.

### Retreat and Desperate armies
- **R7.7** A legal retreat is a connected region that has no enemy army, was not used by the enemy to enter this battle, is yours or unclaimed, and has room under the 8 strength limit.
- **R7.8** The game picks the legal retreat closest to the loser's capital, then the lowest ID. Armies that retreated cannot capture this season.
- **R7.9 Desperate** (AW11.4). An army with no legal retreat fights with doubled strength. If it loses, it is destroyed and its owner loses 1 more Unity.
- **R7.10 Leave a way out** (AW7.6). When facing a Desperate army, the opponent may open a gap before tactics are chosen. The army is then not Desperate, and may retreat to any connected region without an enemy army. The gap is announced to both players.

### Worked example
Azure (strength 5) Holds West Ridge, which is Hills. Crimson (strength 6) marches in.

- Azure picks Hold Line and Reserve. Crimson picks Press and Flank.
- Hold Line beats Press, so Azure gets +2. Flank beats Reserve, so Crimson gets +3.
- Azure: 5 + 2 + 1 (Hills) = **8**. Crimson: 6 + 3 = **9**.
- Crimson wins by 1. Azure drops to 4 strength, loses 1 Unity and retreats. Crimson drops to 5.

### Chance to win on open ground
If both players pick tactics at random, without Fire:

| Strength advantage | -1 | 0 | +1 | +2 | +3 | +4 | +6 |
|---|---|---|---|---|---|---|---|
| Attacker wins, Plains | 33% | 44% | 56% | 67% | 78% | 89% | 100% |
| Attacker wins, Pass | 7% | 19% | 30% | 44% | 56% | 70% | 93% |

## 8. Settle

Resolve in this order:

1. **R8.1 Capture.** Carry out capture instructions in regions with no enemy army. If the Envoy target was Ravaged earlier this season, the player still pays.
2. **R8.2 Alliances.** The higher bid wins the region and is paid. A losing or tied bid is refunded in full. An alliance fails, with a refund, if the region is no longer unclaimed or an enemy army is there.
3. **R8.3 Restore** regions.
4. **R8.4 Siege.** A siege season counts if your army in the enemy capital has at least 6 strength and is supplied (R8.6). The army then loses 2 strength. Three counted seasons in a row win the game. Missing a season resets the count.
5. **R8.5 Upkeep.** Pay for each army that did not Forage:

| Army position | Cost |
|---|---|
| In your home regions | 1 |
| In the field, seasons 1 and 2 | 1 |
| In the field, season 3 onward | Half its strength, rounded up |
| In the field and unsupplied | Double the cost above |

6. **R8.6 Supplied** means the army is in, or next to, a chain of regions you control that leads to a home region you control. Enemy armies break the chain.
7. **R8.7 Unpaid upkeep.** The army loses 1 strength and you lose 1 Unity. Pay the largest armies first.
8. **R8.8 Unity changes.** Apply the table below.
9. **R8.9 Victory check,** then the next season.

| Event | Unity |
|---|---|
| You lose control of a home region | -1 |
| One of your home regions becomes Ravaged, by anyone | -1 |
| Season 6 onward, you have any army in the field (AW2.3) | -1 |
| You have no army in the field | +1 |
| Battle results and unpaid upkeep | As listed above |

Unity never goes above 12.

## 9. Spies

Assign each spy to one mission per season (AW13.3). In Fog, each mission costs 1 more.

| Mission | Cost | Effect |
|---|---|---|
| **R9.1 Scout** (local) | 0 | Choose an enemy army. Learn its strength, or that it is a decoy, before planning |
| **R9.2 Listener** (inward) | 2 | Choose an enemy army. After both players lock orders, learn its order. You may then change the order of one of your armies |
| **R9.3 Observer** (surviving) | 1 | Choose a region. If you fight there, see the opponent's Direct tactic after both lock tactics. You may then change one of yours |
| **R9.4 Counterspy** (converted) | 1 | Choose a region. Enemy spies targeting it, or an army there, are caught and receive a false report that you wrote |
| **R9.5 False courier** (doomed) | 0 | Every Scout report the enemy receives this season is false, using strengths you wrote. You lose this spy |

- **R9.6** Reports always appear as "Reported: strength 5", never as fact.
- **R9.7** The opponent is not told that a report was false. A caught spy is reported missing at the next Assess, so its last report becomes suspect.
- **R9.8** A caught Listener or Observer receives a false but legal order or tactic, chosen at random if the defender wrote none.
- **R9.9** If both players use a Listener or Observer on each other, both see the original choice and then change at the same time.

## 10. Computer opponent

- **R10.1 No cheating.** The computer receives the same filtered view as a human player. It gets no extra supply or information.
- **R10.2 Belief model.** It keeps a probability for each possible strength of every enemy army, updated from scouting, battles, recruiting limits and captures. It trusts scouting reports about 80%.
- **R10.3 Planning.** It creates candidate plans, scores them against likely enemy plans, and picks among the best.
- **R10.4 Battles.** It calculates a mixed strategy from the tactic table, so it cannot be predicted.

| Level | Behavior |
|---|---|
| Student | Looks at this season only, ignores deception, sometimes picks a weaker plan |
| General | Looks 1 season ahead, uses scouts, decoys and envoys |
| Master | Looks 2 seasons ahead, uses all spy missions, adapts to the player's tactic habits |

Personalities change its priorities: **Patient**, **Bold** or **Deceptive**.
Maximum thinking time is 3 seconds per phase.

## 11. Screens and interface

**Screens:** main menu, new game, setup, game, battle, season report, final score, rules reference, settings.

**Game screen**
- Center: the map. Color and pattern show the controller, and cracks show Ravaged regions.
- Top: season, weather, both Unity values, your supply and expected income minus upkeep.
- Right: the selected region or army, its orders and costs.
- Bottom: the phase, state actions, spies and the **Lock** button.

**Required behavior**
- **U1** Click an army, then a region, to give an order. Planned moves show as arrows and can be undone until locked.
- **U2** Hovering over a region shows every modifier that would apply in a battle there.
- **U3** After a battle, show the full calculation line by line, as in the section 7 example.
- **U4** The season report lists each Supply and Unity change with its cause.
- **U5** Player notes can be attached to enemy armies, such as "probably decoy".
- **U6** Two players on one computer: a full-screen "Pass to Crimson" page hides secrets between turns.
- **U7** Never use color alone to carry meaning. Support keyboard play, 200% text size and reduced motion.
- **U8** Keep all text in language files. English first.

**Visual style:** ink-wash map on paper texture, flat wooden pieces, very little animation. Use original artwork.

**Tutorial:** four short lessons: (1) move and capture intact, (2) battle, (3) upkeep and Unity, (4) spies and decoys.

## 12. Technical design

| Area | Choice |
|---|---|
| Language | TypeScript |
| Interface | React, with an SVG map |
| Rules engine | Separate package with no interface code |
| Computer opponent | Web Worker, so the screen stays responsive |
| Saves | Browser storage, plus export and import as JSON |
| Tests | Vitest for rules, Playwright for screens |
| Version 1 server | None. The game works offline |

**Engine rules**
- **T1** `resolve(state, inputsA, inputsB) -> { state, events }` is a pure function. The same input always gives the same result.
- **T2** Weather and other random choices come from a seed stored in the state.
- **T3** `viewFor(state, player)` removes everything that player may not know. The interface and the computer opponent use only this view.
- **T4** Every state change creates an event with a rule ID. Reports, replays and tests use these events.
- **T5** All balance numbers are in one configuration file, never in code.
- **T6** Saves contain a version number, the seed and all inputs, so a game can be replayed.

**Main data**

```ts
type Player = "A" | "B";
type RegionState = { controller: Player | null; ravaged: boolean };
type Army = {
  id: string; owner: Player; region: string;
  strength: number;            // 0 means decoy
};
type PlayerState = {
  supply: number; unity: number; siegeSeasons: number;
  spies: { id: string; status: "ready" | "hired" | "lost" }[];
  lastTactics: { direct: string; indirect: string } | null;
  strengthLost: number;
};
type GameState = {
  version: number; seed: number; season: number;   // 1 to 8
  phase: "setup" | "assess" | "spy" | "plan" | "march" | "battle" | "settle" | "over";
  weather: "clear" | "rain" | "wind" | "fog" | "snow";
  initiative: Player;
  regions: Record<string, RegionState>;
  armies: Army[];
  players: Record<Player, PlayerState>;
};
```

**Balance configuration**

```json
{
  "seasons": 8,
  "start": { "supply": 6, "unity": 12, "strength": 10, "maxPerRegion": 5, "spies": 2, "decoys": 1 },
  "limits": { "armyStrength": 8, "totalStrength": 14, "armies": 4, "decoys": 2, "spies": 3 },
  "costs": { "recruit": 2, "recruitShaken": 3, "allianceExtra": 2, "restore": 2, "spy": 3, "decoy": 1, "forcedMarch": 1, "fire": 1 },
  "tactics": { "direct": 2, "indirect": 3, "flankInPass": 1, "ambushInForest": 4, "repeatPenalty": 1 },
  "terrain": { "Plains": 0, "Forest": 0, "Hills": 1, "Marsh": 1, "City": 1, "Pass": 2, "Capital": 2 },
  "unity": { "shaken": 3, "rest": 1, "longWarSeason": 6, "longWar": -1 },
  "siege": { "minStrength": 6, "attrition": 2, "seasons": 3 }
}
```

## 13. Balance evidence

A simplified simulation played 1,500 games for each pairing of five simple strategies. It covered the map, movement, basic battles, recruiting, capture, alliances, upkeep, Unity and sieges.

It did **not** include spies, decoys, weather, Fire, Forced March, Withdraw, Restore, splitting armies or repeated-tactic penalties. These parts have no numerical testing yet.

| Finding | Result | Response |
|---|---|---|
| First siege rules (4 strength, 2 seasons) | Rushing the capital won 67% to 93% of games against every other strategy | Current rules: 6 strength, 3 seasons, supplied, -2 strength per season. Starting armies are limited to 5, and Unity starts at 12 instead of 10 |
| Rush with the current rules | Wins 30% against pure defense, 41% against balanced play, 48% against constant attack | Accepted |
| Balanced against balanced | 45% each, 10% draws, 7.8 seasons on average | Neither side has a clear advantage |
| Constant attack against balanced | Attack wins 58%, balanced 32% | **Watch.** Attack may be too strong |
| Pure defense against expansion | Defense loses nearly every game | Intended direction, but may be too harsh |

The test strategies are simple, so these numbers show large problems, not fine balance.

**Targets for playtesting**
- Each side wins 47% to 53% of games between equal players, not counting draws.
- No strategy wins more than 60% against every other strategy.
- 50% to 70% of games reach final scoring, and fewer than 10% are draws.
- Players use every tactic in at least 10% of battles where it is allowed.

**First adjustments to try if attack stays too strong:** start the season 6 Unity loss in season 5, or raise the Hills, Marsh and City bonus to +2.

## 14. Delivery plan

| Milestone | Contents | Finished when |
|---|---|---|
| M1 Battle prototype | Tactics, power, retreat, Scout | 10 test players want to play again |
| M2 Rules engine | All rules, no graphics | Acceptance tests pass, and 10,000 automatic games finish without errors |
| M3 Playable game | Map, all phases, two players on one computer | Two new players finish a game using only the tutorial |
| M4 Computer opponent | Three levels | General beats Student in at least 70% of games |
| M5 Version 1 | Art, sound, saves, accessibility | Balance targets met |
| Later | Online play, more maps, uneven states | Not part of version 1 |

**Stop and rethink** if M1 is not fun. More map and features will not fix it.

## 15. Acceptance tests

| ID | Situation | Expected result |
|---|---|---|
| AT1 | The section 7 worked example | Crimson 9, Azure 8. Strengths become 5 and 4 |
| AT2 | Equal power, one army Holding | The Holding army wins |
| AT3 | Enemy armies swap A2 and N2, Azure has initiative | Battle in N2, with no terrain bonus |
| AT4 | Strength 3 with no legal retreat | Fights with strength 6. If it loses, it is destroyed |
| AT5 | As AT4, but the opponent opens a gap | Fights with strength 3 and may retreat |
| AT6 | Both players bid 6 for N4 | Nobody gets it, and both are refunded |
| AT7 | Envoy captures N3 | Costs 2 supply. N3 is Intact and worth 2 |
| AT8 | Assault captures B2 | Free. B2 is Ravaged. Crimson loses 2 Unity |
| AT9 | Supplied field army, strength 5, season 3, Clear | Upkeep is 3 |
| AT10 | The same army, unsupplied | Upkeep is 6 |
| AT11 | Strength 6 in the enemy capital, supplied | Siege count becomes 1, strength becomes 4 |
| AT12 | Scout targets an army guarded by Counterspy | The false report is shown. The spy is missing next season |
| AT13 | `viewFor(state, "A")` at any time | Contains no Crimson supply, strengths, orders or spies |
| AT14 | Same seed and inputs played twice | Identical final states |

AT11 shows that a siege needs reinforcements: a single army of 6 cannot finish it alone. Even an army of 8 falls to 6 and then 4, so it must be reinforced before the third season.

## 16. Where the principles appear

| Principle | In the game |
|---|---|
| AW1.5 Deception | Hidden strength, decoys, false reports |
| AW2.2, AW2.3 Avoid long wars | Field upkeep, Unity loss from season 6 |
| AW2.4 Use the opponent's supplies | Forage |
| AW3.1 Take it whole | Envoy against Assault, Ravaged land |
| AW3.2 Sieges come last | Expensive, slow siege rules |
| AW5.2 Direct and indirect | The two tactic choices |
| AW6.6 Do not repeat a method | Weaker repeated tactics |
| AW7.6, AW11.4 Desperate enemies | Doubled strength, opening a gap |
| AW12.2 Fire needs conditions | Terrain and weather limits |
| AW13.3 Five kinds of spies | Five missions |

**Where the game departs from the book:** both sides start equal so the game is fair, and strength is limited to 14. The book prefers to win through superior preparation and concentration (AW3.3, AW4.4), which players must create during the game.

## 17. Assumptions to confirm

I chose these without instructions. Each can still change.

1. Two players only, with the computer opponent in version 1 and online play later.
2. Runs in a web browser and works offline.
3. Fictional states, not historical ones.
4. No dice in battles.
5. Games of about one hour.
