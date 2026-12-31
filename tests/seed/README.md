# Browser test games

Twelve games Stockfish played against itself at its weakest level, with random
moves mixed in. No real person played them. `griff843` is the player's side, and
the opponent names are placeholders.

| File | Contents |
|---|---|
| `<game>.pgn` | The game |
| `<game>.eval.json` | Per position after each move: Stockfish 14-ply score from White's side (centipawns, `"#n"` for mate, `null` when the game is over) and its line |
| `<game>.diagnosis.json` | A hand-written loss diagnosis for the review page tests. It is sample text, not a real reading of the game |

`build-seed.ts` feeds the saved scores through the app's own import pipeline, so
no engine is needed to build the test data. `tests/global-setup.ts` runs it.
