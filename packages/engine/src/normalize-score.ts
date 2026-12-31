import type { ChessColor } from "@chess-os/chess-core";
import type { EngineLine } from "./analysis/types";

/**
 * Bump when the meaning of stored scores changes, so analyses made under the
 * old rules are redone instead of mixed with new ones.
 *   1: side-to-move scores stored as White's (wrong), mate stored as 0
 *   2: White's perspective, capped, mate scores the cap
 */
export const SCORE_VERSION = 2;

/**
 * Evals are capped at +/-10 pawns, and a forced mate scores exactly the cap.
 *
 * Beyond this the game is decided, so the cap stops one missed mate from
 * outweighing every other mistake in a game, and stops "mate in 5 instead of
 * mate in 3" from counting as an error.
 */
export const EVAL_CAP_CP = 1000;

export interface WhiteScore {
  /** Centipawns from White's perspective, within +/-EVAL_CAP_CP. */
  evalCp: number;
  /**
   * Moves to mate from White's perspective (positive = White mates).
   * Absent when there is no forced mate, or when mate is already on the board.
   */
  mateIn?: number;
}

/**
 * Convert a raw UCI score to White's perspective.
 *
 * UCI engines report scores from the side to move's point of view, so the sign
 * flips on every ply. Everything downstream of evaluatePosition() assumes
 * White's perspective, so this is the single place the conversion happens.
 */
export function toWhiteScore(
  line: Pick<EngineLine, "scoreCp" | "mateIn">,
  sideToMove: ChessColor
): WhiteScore {
  const sign = sideToMove === "white" ? 1 : -1;

  if (line.mateIn !== undefined) {
    // "mate 0" means the side to move has already been checkmated.
    const moverWins = line.mateIn > 0;
    const evalCp = sign * (moverWins ? EVAL_CAP_CP : -EVAL_CAP_CP);
    return line.mateIn === 0
      ? { evalCp }
      : { evalCp, mateIn: sign * line.mateIn };
  }

  if (line.scoreCp === undefined) {
    throw new Error("[engine] Analysis returned neither a centipawn nor a mate score.");
  }

  const capped = Math.max(-EVAL_CAP_CP, Math.min(EVAL_CAP_CP, line.scoreCp));
  // Avoid -0, which serializes and compares confusingly.
  return { evalCp: capped === 0 ? 0 : sign * capped };
}
