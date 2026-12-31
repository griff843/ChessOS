import { readdir, readFile } from "fs/promises";
import { basename, extname, resolve } from "path";
import { pgnToSnapshots } from "@chess-os/chess-core";
import {
  extractFeatures,
  classifyGameMistakes,
  type MistakeLabel,
} from "../../../../packages/classifier/src/index";
import {
  exportEvaluatedPositions,
  exportTrainingDataset,
  exportTrainingDatasetJsonl,
  getAggregatedDatasetPath,
  getTrainingDatasetPath,
  hashPgn,
  readCurrentAnalysis,
  writeAnalysisMeta,
  initJsonlFile,
  appendJsonlRows,
} from "@chess-os/db";
import {
  createEngine,
  evaluatePosition,
  type AnalysisEngine,
  type EngineMode,
  type EvaluatedPosition,
} from "../../../../packages/engine/src/index";
import {
  buildGameDataset,
  inferHeroColorForGame,
  parsePgnHeaders,
  type TrainingDatasetRow,
} from "@chess-os/training";

/**
 * Deep enough for the mistakes that decide club games, and several times
 * faster than depth 20, which matters when a first import has 60 games.
 */
export const IMPORT_DEPTH = 14;

export interface ImportBatchResult {
  gamesProcessed: number;
  /** Games whose earlier analysis was still valid and was used as is. */
  gamesReused: number;
  totalPositions: number;
  totalRows: number;
  aggregatedPath: string;
}

export async function runImportEvaluationBatch(
  dirPath: string,
  mode: EngineMode = "stockfish",
  depth = IMPORT_DEPTH,
  onProgress?: (done: number, total: number) => Promise<void> | void,
  /** Used instead of starting one. The browser tests replay saved evaluations. */
  providedEngine?: AnalysisEngine
): Promise<ImportBatchResult> {
  const files = (await readdir(dirPath, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && extname(entry.name).toLowerCase() === ".pgn")
    .map((entry) => entry.name)
    .sort();

  if (files.length === 0) {
    return {
      gamesProcessed: 0,
      gamesReused: 0,
      totalPositions: 0,
      totalRows: 0,
      aggregatedPath: getAggregatedDatasetPath(),
    };
  }

  const engineName = mode === "stockfish" ? "stockfish" : "stub-stockfish";
  const engine = providedEngine ?? (await createEngine({ mode }));
  const aggregatedPath = getAggregatedDatasetPath();
  initJsonlFile(aggregatedPath);

  let totalPositions = 0;
  let totalRows = 0;
  let gamesProcessed = 0;
  let gamesReused = 0;

  try {
    for (const [index, file] of files.entries()) {
      await onProgress?.(index, files.length);
      const filePath = resolve(dirPath, file);
      const gameId = basename(file, extname(file));
      const pgn = await readFile(filePath, "utf-8");
      const heroColor = inferHeroColorForGame({
        gameId,
        headers: parsePgnHeaders(pgn),
        preferredPlayerName: process.env.CHESS_OS_PLAYER_NAME ?? null,
      });
      const pgnHash = hashPgn(pgn);

      const previous = mode === "stockfish" ? readCurrentAnalysis(gameId) : null;
      if (
        previous &&
        previous.pgnHash === pgnHash &&
        previous.heroColor === heroColor &&
        previous.depth >= depth
      ) {
        const dataset = JSON.parse(await readFile(getTrainingDatasetPath(gameId), "utf-8")) as {
          rows: TrainingDatasetRow[];
        };
        appendJsonlRows(aggregatedPath, dataset.rows);
        totalPositions += previous.positions;
        totalRows += dataset.rows.length;
        gamesReused += 1;
        continue;
      }

      const { snapshots } = pgnToSnapshots(pgn, gameId);

      const evaluated: EvaluatedPosition[] = [];
      for (const snapshot of snapshots) {
        evaluated.push(await evaluatePosition(snapshot, engine, engineName, depth));
      }

      exportEvaluatedPositions({
        gameId,
        positions: evaluated,
        engineMode: mode,
        engineName,
        depth,
      });

      const features = evaluated.map(extractFeatures);
      const classifications = classifyGameMistakes(evaluated, features);
      const counts: Record<MistakeLabel, number> = {
        best_or_ok: 0,
        inaccuracy: 0,
        mistake: 0,
        blunder: 0,
      };
      for (const classification of classifications) counts[classification.label]++;

      const rows: TrainingDatasetRow[] = buildGameDataset(evaluated, features, classifications, {
        heroColor,
      });
      exportTrainingDataset({
        gameId,
        dataset: {
          gameId,
          source: { format: "pgn" as const },
          engine: { mode, name: engineName, depth },
          createdAt: new Date().toISOString(),
          rowCount: rows.length,
          rows,
        },
      });
      exportTrainingDatasetJsonl({ gameId, rows });
      writeAnalysisMeta(gameId, {
        engineMode: mode,
        depth,
        pgnHash,
        heroColor,
        positions: evaluated.length,
      });
      appendJsonlRows(aggregatedPath, rows);

      totalPositions += evaluated.length;
      totalRows += rows.length;
      gamesProcessed += 1;
    }
  } finally {
    await engine.quit?.();
  }

  return {
    gamesProcessed,
    gamesReused,
    totalPositions,
    totalRows,
    aggregatedPath,
  };
}

