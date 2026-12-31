import type { PositionSnapshot } from "@chess-os/chess-core";

export interface EngineAnalysisRequest {
  fen: string;
  depth?: number;
  multiPv?: number;
  /** Restrict the search to these moves (UCI). The score is then the score of the best of them. */
  searchMoves?: string[];
}

/** Raw engine output: scores are from the side to move's perspective (UCI). */
export interface EngineLine {
  move: string;
  scoreCp?: number;
  mateIn?: number;
  pv?: string[];
}

export interface EngineAnalysisResult {
  bestLine: EngineLine;
  candidateLines: EngineLine[];
}

export interface AnalysisEngine {
  analyzePosition(input: EngineAnalysisRequest): Promise<EngineAnalysisResult>;
  quit?(): Promise<void>;
}

/**
 * Engine evaluation output per ENGINE_EVAL_CONTRACT.md.
 * Preserves all original snapshot fields, adds engine metadata.
 */
export interface EvaluatedPosition extends PositionSnapshot {
  /** White's perspective, capped at +/-1000. A forced mate scores the cap. */
  evalCp: number;
  /** Moves to a forced mate, White's perspective (positive = White mates). */
  mateIn?: number;
  depth: number;
  bestMove?: string;
  pv?: string[];
  engineName: string;
}


