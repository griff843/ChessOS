/**
 * Eval loss bands for tiered move quality grading.
 *
 * Separate from classifier MISTAKE_THRESHOLDS because:
 *   1. These grade user attempts, not original game moves
 *   2. The two sets of bands can be tuned independently
 */

/**
 * Six-tier move quality grading.
 *
 * - exact:      user played the engine's best move
 * - acceptable:  as good in practice as the best move: eval loss < 50cp, or a
 *                loss that barely changes the chance of winning
 * - inaccuracy:  eval loss 50–149cp
 * - mistake:     eval loss 150–299cp
 * - blunder:     eval loss ≥ 300cp
 * - illegal:     move failed validation (pre-grading)
 */
export type GradingTier =
  | "exact"
  | "acceptable"
  | "inaccuracy"
  | "mistake"
  | "blunder"
  | "illegal";

/** Centipawn thresholds for grading tiers. */
export const EVAL_LOSS_BANDS = {
  /** < 50cp: acceptable */
  acceptable: 50,
  /** 50–149cp: inaccuracy */
  inaccuracy: 150,
  /** 150–299cp: mistake; ≥ 300cp: blunder */
  mistake: 300,
} as const;

/** Default tier when eval loss is unknown (no engine data). */
export const DEFAULT_UNKNOWN_TIER: GradingTier = "inaccuracy";

/** A move losing no more than this many points of win chance is as good as the best move. */
export const EQUAL_WIN_CHANCE_POINTS = 5;
/** ...but giving up this much material-equivalent is never "equal", even when far ahead. */
export const EQUAL_MAX_LOSS_CP = 150;

/** Chance of winning (0-100) for a score from the same player's perspective. */
export function winChance(cp: number): number {
  return 100 / (1 + Math.exp(-0.00368208 * cp));
}

/**
 * Tier for a move that the engine scored but that is not its first choice.
 *
 * Plain centipawns are too strict once a game is lopsided: +7.0 instead of
 * +7.8 is still an easy win. Win chance handles that.
 *
 * @param bestCp  Best score in the position, mover's perspective
 * @param moveCp  Score after the move, mover's perspective
 */
export function tierFromMeasuredMove(bestCp: number, moveCp: number): GradingTier {
  const loss = Math.max(0, bestCp - moveCp);
  if (loss < EVAL_LOSS_BANDS.acceptable) return "acceptable";
  if (
    loss < EQUAL_MAX_LOSS_CP &&
    winChance(bestCp) - winChance(moveCp) <= EQUAL_WIN_CHANCE_POINTS
  ) {
    return "acceptable";
  }
  return tierFromEvalLoss(loss);
}

/**
 * Map a centipawn loss value to a grading tier.
 *
 * @param evalLossCp  Non-negative centipawn loss from mover's perspective
 */
export function tierFromEvalLoss(evalLossCp: number): GradingTier {
  if (evalLossCp === 0) return "exact";
  if (evalLossCp < EVAL_LOSS_BANDS.acceptable) return "acceptable";
  if (evalLossCp < EVAL_LOSS_BANDS.inaccuracy) return "inaccuracy";
  if (evalLossCp < EVAL_LOSS_BANDS.mistake) return "mistake";
  return "blunder";
}
