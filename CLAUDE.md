# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

"Whole and Intact" is a two-player, simultaneous-turn strategy board game for the browser, for two people on one computer or one against the computer. It has no server; the built app is static files.

## Commands

```
npm run dev                          # Vite dev server
npm run build                        # output in apps/web/dist
npm run typecheck
npm run lint
npm test                             # Vitest: engine and computer opponent
npm run e2e                          # Playwright: builds the web app and serves it on port 4173

npx vitest run packages/engine/test/acceptance.test.ts -t "AT7"   # one unit test
npx playwright test game.spec.ts -g "orders"                      # one browser test

npm run sim -- 10000                               # random legal games, checks limits, ledgers and replay
npm run sim:ai -- general student 200              # computer against computer, win rates
npm run sim:ai -- general:bold general:any:depth=1,unity=4 60 1001   # personality, skill/weight overrides, first seed
```

- Playwright uses the installed Chrome (`channel: "chrome"`), so there is no browser download.
- `WORKERS=n` sets the number of simulator processes. The default of 4 is deliberate: more made it slower.
- `?seed=5` in the game's address fixes the seed, and so the weather.
- When tuning the computer opponent, measure on first seeds that were not used for tuning.

## Sources of truth

- `SPECS.md` holds the rules. Its rule IDs (R7.5, U4, T3, AT13...) are used in events, `RuleError`s, comments and test names, so search for the ID to find the code.
- `docs/RULINGS.md` answers what the spec leaves open. Change a ruling there first, then in the code and tests.
- `packages/engine/src/balance.json` holds every balance number. None belong in code.

## Architecture

npm workspaces, imported as TypeScript source without a build step: `@wai/engine` (rules, no interface code) ← `@wai/ai` (computer opponent) ← `apps/web` (React, SVG map). `tools/sim` runs games without the interface.

**Decision points.** A season is not one step. `resolve(state, inputA, inputB)` applies the inputs for `state.phase` and runs until someone must decide again: `setup, spy, plan, peace, listener, gap, tactics, observer`, then `over`. `awaiting(state)` lists who must answer, and everyone else must pass `null`. A new kind of decision touches `Phase`/`Input` in `types.ts`, `awaiting` and `STEPS` in `resolve.ts`, `random.ts`, `decide.ts` in the AI, `scriptedInput` in `session.ts`, and a screen.

**Purity.** `resolve` copies the state once with the hand-written `copyState`, then phases change the copy through `Ctx`. A new nested field that phases change in place must be added to `copyState`, or the caller's state is changed too. Phases must not change inputs. Randomness comes only from the state's own generator.

**Hidden information.** `viewFor(state, player)` is the only thing a player or the AI may see of the state. It is read only, because it shares data with the state. Events are public unless `only` is set, and `eventsFor` filters them. Anything that shows supply, strengths, decoys or orders needs `only`, or a separate version per player as in battle reports. Even a refused order can leak: see the rulings about enemy pieces in your home.

**Changing resources.** Use `changeSupply`, `changeUnity`, `changeStrength` and the other helpers in `events.ts`, never direct assignment. The season report is built from their events, and `npm run sim` fails if totals and events disagree. The exception is supply set aside for a locked plan (`planCost`).

**Validation.** `checkPlan(view, plan)` and the other checks in `validate.ts` throw `RuleError(rule, code, detail)`. The engine, web app and AI all use the same checks, and `forecast.ts` gives the costs shown while planning.

**Saves.** A save is version + seed + the list of inputs, rebuilt by `replay()`. Changing how the same inputs resolve therefore breaks existing saves: raise `VERSION` in `phases/start.ts`.

**Computer opponent.** `decide(view, events, options)` keeps nothing between calls. It rebuilds its belief about enemy strengths from the events (`belief.ts`), imagines complete states that fit the view (`world.ts`), plays candidate plans against likely enemy plans with the real `resolve` (`planner.ts`), and picks battle tactics from a mixed strategy (`tactics.ts`). An imagined world can make an otherwise legal choice illegal, so `RuleError` is expected and handled there. Every loop that can take long must check `outOfTime`. The web worker passes `budgetMs`; tests and simulators normally leave it out, so results repeat.

**Web app.** `session.ts` is the whole game state on the client: a reducer around `resolve`, with inputs waiting until both players have locked, unread reports, and the autosave. With two people, `active: null` shows the "pass the computer" page, and nothing secret may be on screen then. `draft.ts` has pure functions that edit an unlocked plan. Tutorial opponents are scripts in `lessons.ts`, on positions made with `createScenario`.

**Text.** All interface text goes through `t()` and `i18n/en.json`; the rules screen's text is in `i18n/rules.en.ts`. A missing key shows the key itself. A browser test looks for that, but only on the menu screens.

**Browser tests.** `step()` in `e2e/helpers.ts` plays any screen by its first heading, so a new screen or a second `h1` needs a change there.

## Unused files

`packages/rules/` and `tsconfig.base.json` come from a separate, unfinished build of the same game. They are not in git, not a workspace, and not used by the app. Leave them alone unless the user asks.
