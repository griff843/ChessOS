import type { PositionSnapshot } from "@chess-os/chess-core";
import type { AnalysisEngine, EvaluatedPosition } from "./analysis/types";
import { toWhiteScore } from "./normalize-score";

const DEFAULT_DEPTH = 20;

/**
 * Evaluate a single position through an engine adapter.
 * This is the core seam between the snapshot pipeline and engine analysis.
 * Engine scores are converted to White's perspective here.
 */
export async function evaluatePosition(
  snapshot: PositionSnapshot,
  engine: AnalysisEngine,
  engineName: string,
  depth: number = DEFAULT_DEPTH
): Promise<EvaluatedPosition> {
  const result = await engine.analyzePosition({
    fen: snapshot.fen,
    depth,
  });

  return {
    ...snapshot,
    ...toWhiteScore(result.bestLine, snapshot.sideToMove),
    depth,
    bestMove: result.bestLine.move,
    pv: result.bestLine.pv,
    engineName,
  };
}
