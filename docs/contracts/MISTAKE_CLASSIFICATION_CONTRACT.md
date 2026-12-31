# Mistake Classification Contract

Purpose: define the canonical move-quality classification derived from consecutive evaluated positions.

## Suggested types

```ts
type MistakeLabel = "best_or_ok" | "inaccuracy" | "mistake" | "blunder"

type MoverColor = "w" | "b"

type MistakeClassification = {
  gameId: string
  positionId: string
  ply: number
  moveSan: string
  mover: MoverColor

  evalBeforeCp: number
  evalAfterCp: number
  swingCp: number

  label: MistakeLabel
  phase: "opening" | "middlegame" | "endgame"
}
## Thresholds

Both evals are from White's perspective (see `ENGINE_EVAL_CONTRACT.md`), so a perfect move loses about 0cp:

| Label | Centipawn loss |
|-------|----------------|
| best_or_ok | < 50cp |
| inaccuracy | 50-99cp |
| mistake | 100-249cp |
| blunder | >= 250cp |

Known blunders are pinned in `packages/classifier/src/mistakes/known-blunders.test.ts`.

## Rules

- classification must be deterministic
- classification is based on adjacent evaluated positions
- swingCp is measured from the mover's perspective
- threshold logic must be centralized and explicit
- the final move in a game may be omitted if no next position exists