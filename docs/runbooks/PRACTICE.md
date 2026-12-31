# Practice: Safety check, Win it from here, Report card

All three read analyzed games only (`Get my games` or `Analyze PGNs` on `/import`). Games scored before M-EVAL-FIX-01 are ignored.

| Page | What it does |
|---|---|
| `/safety` | Ten positions. Mark what the opponent could win, then make a move. |
| `/win-it` | Play a position you were winning to checkmate against Stockfish at its lowest rated level (about 1320). |
| `/report` | Hanging pieces per game, time on costly moves, winning games won, and one focus for the next week. |

## Definitions

Rules live in `packages/training/src/practice/`.

- **Costly move:** gives away 15 or more points of win chance.
- **In danger:** the opponent comes out at least 2 pawns ahead after all trades on that square, using legal moves only. A piece in danger of losing just a pawn is shown but optional. Forks and longer tactics are not covered.
- **Hanging piece (report card):** a costly move that leaves a piece in danger, after subtracting what the move captured.
- **Winning game:** at least 3 pawns ahead for two full moves. The practice position starts up to five of your moves before the lead slipped, or where the lead began if you won.
- **The win slips:** a move that costs at least 1 pawn and drops the lead below 1.5 pawns.
- **Time on costly moves:** from the clock times in Chess.com PGNs. Shown as `--` when they are missing.
- **Focus:** hanging pieces or thrown-away wins, whichever cost more games; then rushing (under 15 seconds). Weeks with fewer than 5 games use the last 20 games.

## Files

- `out/games/<gameId>/practice-facts.json`: worked out once per analysis. Safe to delete. Bump `FACTS_VERSION` in `apps/web/src/lib/practice-server.ts` when the rules change.
- `out/practice/safety-log.jsonl`, `out/practice/win-it-log.jsonl`: your practice history. Don't delete.
