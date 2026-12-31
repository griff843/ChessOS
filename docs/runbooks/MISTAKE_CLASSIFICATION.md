## `docs/runbooks/MISTAKE_CLASSIFICATION.md`

```md
# Mistake Classification Runbook

Purpose: document the first deterministic move-quality classification stage for Chess-OS.

## Pipeline

```text
PGN
 -> snapshots
 -> engine evaluation
 -> evaluated position artifact
 -> feature extraction
 -> mistake classification
M2B goals

classify each move using consecutive evaluated positions

keep classification deterministic and explainable

avoid advanced engine replay or tactical explanation in M2B

produce move-quality labels for downstream dataset generation

Core method

Use centipawn loss from the mover's perspective:

White move: evalBefore - evalAfter

Black move: evalAfter - evalBefore

Both evals are from White's perspective, capped at +/-1000cp, with a forced mate scoring the cap.

Then bucket that loss:

| Label | Threshold |
|-------|-----------|
| best_or_ok | < 50cp |
| inaccuracy | 50-99cp |
| mistake | 100-249cp |
| blunder | >= 250cp |

Rules

classification logic belongs in package code, not worker

thresholds must be isolated in one module

no hidden I/O

omit or explicitly skip final position if no next position exists