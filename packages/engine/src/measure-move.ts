import type { AnalysisEngine, EngineLine } from "./analysis/types";
import { toWhiteScore } from "./normalize-score";

/** Deep enough to catch short tactics, fast enough to grade while someone waits. */
export const MOVE_CHECK_DEPTH = 14;

export interface MoveMeasurement {
  /** Best score available in the position, from the mover's perspective. */
  bestCp: number;
  /** Score after the given move, from the mover's perspective. */
  moveCp: number;
  /** The engine's first choice, in UCI. */
  bestMove: string;
  /** The opponent's best answer to the given move, in UCI. Null when the game is over. */
  reply: string | null;
}

// The engine already reports from the mover's side; this applies the shared cap and mate rules.
const moverScore = (line: EngineLine): number => toWhiteScore(line, "white").evalCp;

/**
 * Score one move against the best move in the same position.
 *
 * Both searches start from the same position at the same depth, so the two
 * scores are comparable, and moves that end the game need no special case.
 */
export async function measureMove(
  engine: AnalysisEngine,
  fen: string,
  moveUci: string,
  depth: number = MOVE_CHECK_DEPTH
): Promise<MoveMeasurement> {
  const best = await engine.analyzePosition({ fen, depth });
  const moveOnly = await engine.analyzePosition({ fen, depth, searchMoves: [moveUci] });
  const moveCp = moverScore(moveOnly.bestLine);
  return {
    bestCp: Math.max(moverScore(best.bestLine), moveCp),
    moveCp,
    bestMove: best.bestLine.move,
    reply: moveOnly.bestLine.pv?.[1] ?? null,
  };
}
