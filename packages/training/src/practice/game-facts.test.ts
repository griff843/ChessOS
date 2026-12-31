import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { TrainingDatasetRow } from "../dataset/types";
import { extractGameFacts, parseMoveSeconds, parsePlayedAt } from "./game-facts";

const PGN = (headers: string, moves = "") => `${headers}\n\n${moves}`;

test("seconds per move come from the clock, with the increment added back", () => {
  const pgn = PGN(
    '[TimeControl "600+5"]',
    "1. e4 {[%clk 0:10:03]} e5 {[%clk 0:09:55.5]} 2. Nf3 {[%clk 0:09:48]} Nc6 {[%clk 0:09:50.5]}"
  );
  assert.deepEqual([...parseMoveSeconds(pgn, 4)!], [[1, 2], [2, 9.5], [3, 20], [4, 10]]);
});

test("no seconds without a full set of clock times, or for daily games", () => {
  assert.equal(parseMoveSeconds(PGN('[TimeControl "600"]', "1. e4 {[%clk 0:09:59]} e5"), 2), null);
  assert.equal(parseMoveSeconds(PGN('[TimeControl "1/86400"]', "1. e4 {[%clk 0:09:59]}"), 1), null);
});

test("the UTC time wins over the plain date, and unknown dates are null", () => {
  assert.equal(
    parsePlayedAt(PGN('[Date "2026.12.30"]\n[UTCDate "2026.12.31"]\n[UTCTime "01:30:00"]')),
    "2026-12-31T01:30:00.000Z"
  );
  assert.equal(parsePlayedAt(PGN('[Date "????.??.??"]')), null);
});

/** White rows only matter here: `evals` are White's scores before each ply, starting at ply 2. */
function rows(evals: number[]): TrainingDatasetRow[] {
  return evals.map((evalCp, index) => {
    const white = index % 2 === 1;
    return {
      gameId: "g", positionId: `g:${index + 1}`, ply: index + 2, evalCp,
      fen: `4k3/8/3p4/8/8/5N2/8/4K3 ${white ? "w" : "b"} - - 0 1`,
      mover: white ? "white" : "black",
      moveSan: white ? "Ne5" : "Kd8",
      swingCp: white ? evalCp - (evals[index + 1] ?? evalCp) : 0,
      label: "best_or_ok",
    } as TrainingDatasetRow;
  });
}

const facts = (evals: number[], result: string) =>
  extractGameFacts({ gameId: "g", pgn: PGN(`[Result "${result}"]`), heroColor: "white", rows: rows(evals) });

test("a lead must last two full moves to count as winning", () => {
  assert.equal(facts([0, 400, 400, 400, 400, 0, 0], "0-1").winningPosition, null);
  assert.notEqual(facts([0, 400, 400, 400, 400, 400, 0], "0-1").winningPosition, null);
});

test("a thrown-away win starts five moves before the slip, and a won game where the lead began", () => {
  const evals = [0, ...Array(20).fill(400), 0];
  assert.equal(facts(evals, "0-1").winningPosition?.id, "g:12");
  assert.equal(facts(evals, "1-0").winningPosition?.id, "g:2");
});

test("a costly move that leaves a piece hanging becomes a trainer position", () => {
  const result = facts([0, 0, -400, -400], "0-1");
  assert.equal(result.costlyMoves.length, 1);
  assert.equal(result.costlyMoves[0].hungPiece, true);
  assert.deepEqual(result.safetyPositions.map((position) => [position.id, position.kind]), [["g:2", "hung"]]);
});
