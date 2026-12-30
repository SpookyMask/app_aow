# Whole and Intact

A turn-based strategy board game for the browser, for two players on one computer or one player against the computer. The rules are in [SPECS.md](SPECS.md). Where the specification leaves a question open, [docs/RULINGS.md](docs/RULINGS.md) has the answer the game uses.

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



## How it was made

1. Asked Claude App to summarize Sun Tzu's Art of War in MD format.
2. Then told it to generate SPECS.md, the specification for a board game played on computer, based on that game.
3. I put the SPECS.md file in this empty project and asked Claude to build the game according to it.
Tho model was Opus 5.6 high effort
