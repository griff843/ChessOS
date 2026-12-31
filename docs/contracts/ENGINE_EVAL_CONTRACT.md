# Content for `docs/contracts/ENGINE_EVAL_CONTRACT.md`

```md
# Engine Evaluation Contract

Purpose: define the canonical output of engine evaluation.

Suggested shape:

```ts
type EvaluatedPosition = PositionSnapshot & {
  evalCp: number   // White's perspective, capped at +/-1000
  mateIn?: number  // White's perspective, only when a mate is forced
  depth: number
  bestMove?: string
  pv?: string[]
  engineName: string
}
Rules

evaluation must preserve original snapshot fields

UCI scores are from the side to move's perspective and must be converted to White's perspective in evaluatePosition()

a forced mate scores the cap for the winning side, never 0

engine metadata must be explicit

deterministic settings should be used for reproducible tests

optional fields should remain optional unless guaranteed by the engine adapter