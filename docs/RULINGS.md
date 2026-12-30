# Rulings

`SPECS.md` leaves some situations open. The engine follows these answers. Change one here first, then in the code and tests.

| Topic | Ruling |
|---|---|
| AT13 against U3 | A view never holds the enemy's current strengths. Strengths shown in a finished battle's report stay in both players' event logs |
| Withdrawal | No power is compared, so neither side learns the other's strength |
| Forage (R5.1) | Resolves at the start of Settle, before capture |
| Restore (R8.3) | The region must already be Ravaged when orders lock |
| Recruits | Added when orders lock, before movement |
| Limits (R3.2, R6.5) | Checked on the planned end positions. Decoys do not count toward the 4 armies |
| Blocked merges | They can leave a player with a fifth army. Keeping that number is legal, adding to it is not |
| Merged armies | Terrain bonus if any part was Holding. Forced March penalty if any part force-marched |
| Merging instructions | Must match, or the plan cannot lock. In an unplanned merge the strongest part decides |
| Envoy after a blocked march | The Envoy works where the army really ends, at that region's price, if the player can pay |
| Decoy meets a friendly army | Cannot be ordered. If blocked movement causes it, the decoy is removed |
| Decoys and retreat | An enemy decoy does not block a retreat (R3.7). The retreating army removes it |
| Enemy pieces in your home | You cannot recruit or place a decoy under one, even if it is a decoy. Otherwise the refusal would reveal it |
| Withdraw against an opponent who stays | No battle result applies. The opponent keeps the region and may capture |
| Both sides retreat | The player with initiative goes first, so they cannot choose the same region |
| After a gap | The trapped army may also Withdraw |
| Winner reduced to 0 strength | It is removed too, and nobody captures |
| "Home" and "in the field" | Fixed by the region letter, whoever controls it |
| Strength lost (R1.5) | Counts battle, siege and unpaid upkeep losses |
| Unpaid upkeep (R8.7) | An army is paid in full or not at all. Smaller armies are still paid if supply allows |
| Snow | The extra 1 upkeep is added after doubling for unsupplied armies |
| R1.4 | A draw only if each side has a winning condition over the other. A siege by one side and the collapse of its enemy is one win |
| Peace (R1.6) | Offered with the plan, answered before March. Supply set aside for the plans is returned |
| Several Listeners | Each gives a report, but you still change only one order |
| A Listener's report on a decoy | Shows the order without a capture instruction. Decoys never have one |
| False courier without written strengths | The report uses a random strength |
| `resolve` (T1) | Runs to the next decision, not to the end of the season, because spies and battles need answers in between |

`AoW.md` is not in the project. The rules screen uses the summary in section 16 of the specification.
