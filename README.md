# Whole and Intact

A turn-based strategy board game for the browser, for two players on one computer or one player against the computer.

## How it was made

The following text is from me. Everything else is gifted by **Cloude**

    I asked Claude App to summarize Sun Tzu's Art of War in MD format. It didn't have the text, but it could do it, because it was trained on itwas train on the book.

    Then I told it to generate the specification for a board game played on computer, that best fits the geist of the summary.

    It did what it did and long story short, here's the game.

    Goodbye Vibe Coding. Welcome Lazy Coding!

    Tho model was Opus 5.6 high effort





 The rules are in [SPECS.md](SPECS.md). Where the specification leaves a question open, [docs/RULINGS.md](docs/RULINGS.md) has the answer the game uses.

![The map in the Plan phase, with arrows for the orders](docs/images/plan.jpg)

## Features

**Plan in secret, move at the same time.** Both players give orders, then everything happens at once. Arrows show your marches, and the bar below adds up the cost and upkeep before you lock. You see where enemy pieces are but not how strong they are, so you can keep a note on each one. Blue stripes and red dots show who controls a region, and cracks show Ravaged land, which gives no supply and no score.

**Spies and deception.** Scout a piece, listen to an order, watch a battle, catch enemy spies or send false reports. A piece may also be a decoy with no army at all.

![Two spies with a mission and a target each](docs/images/spies.jpg)

**Battles without dice.** Each side secretly picks a direct and an indirect tactic. Terrain, weather and what you used last time change what they are worth, and you can also withdraw.

![Choosing tactics at Iron Gate](docs/images/battle.jpg)

**Every result is explained.** The battle report adds up the power line by line, and the season report lists each change in supply and Unity (public support) with its cause.

| Battle report | Season report |
|---|---|
| ![Crimson wins by 2](docs/images/battle-report.jpg) | ![Supply, Unity and events of season 3](docs/images/season-report.jpg) |

**One or two players.** Play against the computer, with three levels and three personalities, or against someone on the same computer. With two players, a page between turns hides each side's secrets. There are also single battles called skirmishes.

| New game | Final score |
|---|---|
| ![Opponent, side, level and personality](docs/images/new-game.jpg) | ![Azure wins because the enemy's Unity collapsed](docs/images/final-score.jpg) |

**A tutorial in four lessons.** Hints above the map explain each step. You can also open the rules over the map without losing your orders.

![Lesson 2, with a hint above the map](docs/images/tutorial.jpg)

## Play

```
npm install
npm run dev
```

Open the address that is shown, usually http://localhost:5173. `npm run build` makes a version in `apps/web/dist` that any web server can host. The game needs no internet connection.

A running game is saved in the browser after every decision. Add `?seed=5` to the address to get the same weather each time.

## Check

| Command | What it does |
|---|---|
| `npm run typecheck`, `npm run lint` | Static checks |
| `npm test` | Rules, acceptance tests AT1 to AT14, and the computer opponent |
| `npm run e2e` | Whole games, lessons, keyboard, text size and tablets in Chrome, which must be installed |
| `npm run sim -- 10000` | Random games that check every limit after every step |
| `npm run sim:ai -- general student 200` | Computer against computer, with win rates |

## Structure

| Folder | Contents |
|---|---|
| `packages/engine` | The rules, with no interface code. `resolve()` is a pure function, and `viewFor()` decides what a player may know |
| `packages/engine/src/balance.json` | Every balance number |
| `packages/ai` | The computer opponent. It gets the same view and events as a human player |
| `apps/web` | The interface. All text is in `src/i18n` |
| `tools/sim` | Automatic games |




