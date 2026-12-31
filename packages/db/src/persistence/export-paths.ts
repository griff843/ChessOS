import { resolve, dirname } from "path";
import { existsSync } from "fs";

/**
 * Find the monorepo root by walking up from cwd looking for pnpm-workspace.yaml.
 * Ensures `out/` artifacts land at the project root, not inside individual packages.
 */
function findProjectRoot(): string {
  let dir = process.cwd();
  while (true) {
    if (existsSync(resolve(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break; // reached filesystem root
    dir = parent;
  }
  return process.cwd();
}

/**
 * Folder for everything Chess OS generates. Defaults to `<project-root>/out`;
 * CHESS_OS_OUT_DIR points it elsewhere, which is how the browser tests keep
 * away from real training data.
 */
export function getOutDir(): string {
  const configured = process.env.CHESS_OS_OUT_DIR?.trim();
  return configured ? resolve(configured) : resolve(findProjectRoot(), "out");
}

/**
 * Canonical output directory for a game's artifacts.
 * Resolves to `<project-root>/out/games/<gameId>/`.
 */
export function getGameOutputDir(gameId: string): string {
  return resolve(getOutDir(), "games", gameId);
}

/**
 * Canonical path for the evaluated positions JSON artifact.
 */
export function getEvaluatedPositionsPath(gameId: string): string {
  return resolve(getGameOutputDir(gameId), "evaluated-positions.json");
}

/**
 * Canonical path for the training dataset JSON artifact.
 */
export function getTrainingDatasetPath(gameId: string): string {
  return resolve(getGameOutputDir(gameId), "training-dataset.json");
}

/**
 * Canonical path for the record of how a game was analyzed.
 */
export function getAnalysisMetaPath(gameId: string): string {
  return resolve(getGameOutputDir(gameId), "analysis-meta.json");
}

/**
 * Canonical path for the per-game training dataset JSONL artifact.
 */
export function getTrainingDatasetJsonlPath(gameId: string): string {
  return resolve(getGameOutputDir(gameId), "training-dataset.jsonl");
}

/**
 * Canonical path for the aggregated global dataset.
 * Resolves to `<project-root>/out/datasets/all-games.jsonl`.
 */
export function getAggregatedDatasetPath(): string {
  return resolve(getOutDir(), "datasets", "all-games.jsonl");
}

/**
 * Canonical output directory for intelligence artifacts.
 * Resolves to `<project-root>/out/intelligence/<gameId>/`.
 */
export function getIntelligenceOutputDir(gameId: string): string {
  return resolve(getOutDir(), "intelligence", gameId);
}

/**
 * Canonical path for the models output directory.
 * Resolves to `<project-root>/out/models/`.
 */
export function getModelsOutputDir(): string {
  return resolve(getOutDir(), "models");
}

/**
 * Canonical output directory for exercise artifacts.
 * Resolves to `<project-root>/out/exercises/<gameId>/`.
 */
export function getExercisesOutputDir(gameId: string): string {
  return resolve(getOutDir(), "exercises", gameId);
}

/**
 * Canonical output directory for study session artifacts.
 * Resolves to `<project-root>/out/sessions/<sessionId>/`.
 */
export function getSessionOutputDir(sessionId: string): string {
  return resolve(getOutDir(), "sessions", sessionId);
}

/**
 * Canonical output directory for progress tracking artifacts.
 * Resolves to `<project-root>/out/progress/`.
 */
export function getProgressDir(): string {
  return resolve(getOutDir(), "progress");
}

/**
 * Canonical output directory for puzzle result artifacts.
 * Resolves to `<project-root>/out/results/<sessionId>/`.
 */
export function getResultsOutputDir(sessionId: string): string {
  return resolve(getOutDir(), "results", sessionId);
}

/**
 * Canonical output directory for dashboard/analytics artifacts.
 * Resolves to `<project-root>/out/dashboard/`.
 */
export function getDashboardDir(): string {
  return resolve(getOutDir(), "dashboard");
}

/**
 * Canonical output directory for coach/study-guidance artifacts.
 * Resolves to `<project-root>/out/coach/`.
 */
export function getCoachDir(): string {
  return resolve(getOutDir(), "coach");
}

/**
 * Canonical output directory for curriculum planner artifacts.
 * Resolves to `<project-root>/out/curriculum/`.
 */
export function getCurriculumDir(): string {
  return resolve(getOutDir(), "curriculum");
}

/**
 * Canonical output directory for learning artifacts.
 * Resolves to `<project-root>/out/learning/`.
 */
export function getLearningDir(): string {
  return resolve(getOutDir(), "learning");
}

/**
 * Canonical output directory for concept graph artifacts.
 * Resolves to `<project-root>/out/concepts/`.
 */
export function getConceptsDir(): string {
  return resolve(getOutDir(), "concepts");
}

/**
 * Canonical output directory for opening intelligence artifacts.
 * Resolves to `<project-root>/out/openings/`.
 */
export function getOpeningsDir(): string {
  return resolve(getOutDir(), "openings");
}
