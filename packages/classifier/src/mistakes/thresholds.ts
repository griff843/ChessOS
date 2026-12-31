import type { MistakeLabel } from "./types";

/**
 * Centipawn-loss thresholds for mistake classification.
 *
 * Both evals are from White's perspective (see toWhiteScore in
 * @chess-os/engine), so a perfect move loses about 0cp and these are plain
 * centipawn losses: half a pawn, a pawn, two and a half pawns.
 */
export const MISTAKE_THRESHOLDS = {
  inaccuracy: 50,
  mistake: 100,
  blunder: 250,
} as const;

/**
 * Map a mover-perspective centipawn swing to a label.
 * Negative swing (opponent lost ground) is clamped to best_or_ok.
 */
export function labelFromSwing(swingCp: number): MistakeLabel {
  if (swingCp >= MISTAKE_THRESHOLDS.blunder) return "blunder";
  if (swingCp >= MISTAKE_THRESHOLDS.mistake) return "mistake";
  if (swingCp >= MISTAKE_THRESHOLDS.inaccuracy) return "inaccuracy";
  return "best_or_ok";
}
