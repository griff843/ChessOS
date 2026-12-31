/**
 * Known-blunder regression tests for the PGN -> eval -> label path.
 *
 * Scores are real Stockfish 16 output (depth 14), recorded exactly as UCI
 * reports them: from the side to move's perspective, one per position after
 * each move. No engine binary is needed.
 *
 * Run: pnpm test:unit
 */

import { strict as assert } from "node:assert";
import { test } from "node:test";
import { pgnToSnapshots } from "@chess-os/chess-core";
import { evaluatePosition, type AnalysisEngine, type EngineLine } from "@chess-os/engine";
import { extractFeatures } from "../features/extract-features";
import { classifyGameMistakes } from "./classify-game-mistakes";

type RawScore = Pick<EngineLine, "scoreCp" | "mateIn">;
const cp = (...scores: number[]): RawScore[] => scores.map((scoreCp) => ({ scoreCp }));
const mate = (...moves: number[]): RawScore[] => moves.map((mateIn) => ({ mateIn }));

async function classify(movetext: string, scores: RawScore[]) {
  const { snapshots } = pgnToSnapshots(`[White "A"]\n[Black "B"]\n\n${movetext}`, "test");
  assert.equal(snapshots.length, scores.length, "one recorded score per position");

  const queue = [...scores];
  const engine: AnalysisEngine = {
    analyzePosition: async () => ({
      bestLine: { move: "0000", pv: [], ...queue.shift() },
      candidateLines: [],
    }),
  };

  const evaluated = [];
  for (const snapshot of snapshots) {
    evaluated.push(await evaluatePosition(snapshot, engine, "recorded", 14));
  }
  return classifyGameMistakes(evaluated, evaluated.map(extractFeatures));
}

const errorsIn = (moves: Awaited<ReturnType<typeof classify>>) =>
  moves.filter((m) => m.label !== "best_or_ok").map((m) => `${m.ply} ${m.moveSan} ${m.label}`);

test("hanging a queen is a blunder, and later sound moves are not", async () => {
  const moves = await classify(
    "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 6. Ng5 O-O 7. Qh5 Nxh5 8. Nc3 Nf6 9. a3 h6 10. Nf3 a6 *",
    cp(-23, 25, -25, 22, -1, 10, -25, 25, -21, 23, 76, -24, 770, -756, 761, -720, 742, -716, 742, -724)
  );

  assert.deepEqual(errorsIn(moves), [
    "11 Ng5 inaccuracy",
    "12 O-O inaccuracy",
    "13 Qh5 blunder",
  ]);
  assert.equal(moves.find((m) => m.ply === 13)?.swingCp, 746);
});

test("walking into mate in one is a blunder; delivering it is not", async () => {
  const moves = await classify("1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0", [
    ...cp(-20, 28, 45, -22, 29),
    ...mate(1, 0),
  ]);

  assert.deepEqual(errorsIn(moves), ["3 Qh5 inaccuracy", "6 Nf6 blunder"]);
});

test("Morphy's Opera Game: Morphy never blunders", async () => {
  const moves = await classify(
    "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 " +
      "10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0",
    [
      ...cp(-33, 28, -22, 60, -68, 76, -94, 171, -178, 141, -111, 192, -226, 277, -194),
      ...cp(192, -219, 305, -324, 468, -508, 505, -522, 580, -546, 573, -582, 718, -758),
      ...mate(2, -1, 1, 0),
    ]
  );

  const white = moves.filter((m) => m.mover === "white");
  assert.ok(white.every((m) => m.label !== "mistake" && m.label !== "blunder"));
  // The queen sacrifice and the mate itself cost nothing.
  assert.deepEqual(white.slice(-2).map((m) => m.swingCp), [0, 0]);
  // Black's final blunder is measured against the cap, not a huge mate score.
  const black = moves.filter((m) => m.label === "mistake" || m.label === "blunder");
  assert.deepEqual(black.map((m) => `${m.moveSan} ${m.label}`), [
    "cxb5 mistake",
    "Qe6 mistake",
    "Nxd7 mistake",
  ]);
});
