/** Builds the browser tests' data folder from the games in this directory. */
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "fs";
import { join } from "path";
import { pgnToSnapshots } from "../../packages/chess-core/src/index";
import type { AnalysisEngine, EngineLine } from "../../packages/engine/src/index";
import { IMPORT_DEPTH, runImportEvaluationBatch } from "../../apps/web/src/lib/import-worker";
import { diagnoseGameLoss, type TrainingDatasetRow } from "../../packages/training/src/index";
import { runTrainingModel } from "../../apps/worker/src/train";
import { generateTrainingTargets } from "../../apps/worker/src/generate-training-targets";
import { generateTrainingExercises } from "../../apps/worker/src/generate-exercises";

type SavedEval = [score: number | string | null, line: string];

const GAMES = join(__dirname, "games");

/** An engine that answers from the saved scores, in the mover's perspective like a real one. */
function savedEngine(): AnalysisEngine {
  const lines = new Map<string, EngineLine>();
  for (const file of readdirSync(GAMES).filter((name) => name.endsWith(".pgn"))) {
    const gameId = file.slice(0, -".pgn".length);
    const { snapshots } = pgnToSnapshots(readFileSync(join(GAMES, file), "utf-8"), gameId);
    const evals = JSON.parse(readFileSync(join(GAMES, `${gameId}.eval.json`), "utf-8")) as SavedEval[];
    if (evals.length !== snapshots.length) {
      throw new Error(`${gameId}: ${evals.length} scores for ${snapshots.length} positions`);
    }
    snapshots.forEach((snapshot, index) => {
      const [score, line] = evals[index];
      const pv = line.split(" ").filter(Boolean);
      const sign = snapshot.sideToMove === "white" ? 1 : -1;
      // Every seed game that ends on the board ends in mate.
      const value =
        score === null
          ? { mateIn: 0 }
          : typeof score === "string"
            ? { mateIn: sign * Number(score.slice(1)) }
            : { scoreCp: sign * score };
      lines.set(snapshot.fen, { move: pv[0], pv, ...value });
    });
  }
  return {
    async analyzePosition({ fen }) {
      const line = lines.get(fen);
      if (!line) throw new Error(`No saved score for ${fen}`);
      return { bestLine: line, candidateLines: [line] };
    },
  };
}

async function main() {
  const out = process.env.CHESS_OS_OUT_DIR;
  const pgnDir = process.env.PGN_DIR;
  if (!out || !pgnDir) throw new Error("Set CHESS_OS_OUT_DIR and PGN_DIR.");

  mkdirSync(pgnDir, { recursive: true });
  for (const file of readdirSync(GAMES).filter((name) => name.endsWith(".pgn"))) {
    // Normalised, because the saved analysis is matched to the file's contents.
    writeFileSync(join(pgnDir, file), readFileSync(join(GAMES, file), "utf-8").replace(/\r\n/g, "\n"));
  }

  await runImportEvaluationBatch(pgnDir, "stockfish", IMPORT_DEPTH, undefined, savedEngine());
  for (const file of readdirSync(GAMES).filter((name) => name.endsWith(".diagnosis.json"))) {
    const gameId = file.slice(0, -".diagnosis.json".length);
    cpSync(join(GAMES, file), join(out, "games", gameId, "diagnosis.json"));
  }

  // game1 is the win the review page tests use for the "nothing went wrong" state.
  const won = JSON.parse(readFileSync(join(out, "games", "game1", "training-dataset.json"), "utf-8")) as {
    rows: TrainingDatasetRow[];
  };
  writeFileSync(join(out, "games", "game1", "diagnosis.json"), JSON.stringify(diagnoseGameLoss(won.rows, "white")));

  runTrainingModel();
  generateTrainingTargets();
  generateTrainingExercises();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
