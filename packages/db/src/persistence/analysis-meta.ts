import { createHash } from "crypto";
import { existsSync, readFileSync } from "fs";
import { SCORE_VERSION } from "@chess-os/engine";
import type { EngineMode } from "@chess-os/engine";
import { getAnalysisMetaPath, getTrainingDatasetPath } from "./export-paths";
import { writeJsonFile } from "./write-json-file";

/** How a game's stored analysis was made. Written last, so it also marks the analysis complete. */
export interface AnalysisMeta {
  scoreVersion: number;
  engineMode: EngineMode;
  depth: number;
  pgnHash: string;
  heroColor: "white" | "black" | null;
  positions: number;
  analyzedAt: string;
}

export function hashPgn(pgn: string): string {
  return createHash("sha256").update(pgn.replace(/\r\n/g, "\n")).digest("hex");
}

export function writeAnalysisMeta(
  gameId: string,
  meta: Omit<AnalysisMeta, "scoreVersion" | "analyzedAt">
): void {
  writeJsonFile(getAnalysisMetaPath(gameId), {
    scoreVersion: SCORE_VERSION,
    ...meta,
    analyzedAt: new Date().toISOString(),
  } satisfies AnalysisMeta);
}

/**
 * The game's analysis record, or null when there is no complete analysis made
 * with a real engine under the current scoring rules.
 */
export function readCurrentAnalysis(gameId: string): AnalysisMeta | null {
  try {
    if (!existsSync(getTrainingDatasetPath(gameId))) return null;
    const meta = JSON.parse(readFileSync(getAnalysisMetaPath(gameId), "utf-8")) as AnalysisMeta;
    return meta.scoreVersion === SCORE_VERSION && meta.engineMode === "stockfish" ? meta : null;
  } catch {
    return null;
  }
}
