import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { EnrichedExercise } from "../runner/types";
import { gradeAttempt } from "./grade-attempt";

const exercise = {
  exerciseId: "g:10",
  fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
  sideToMove: "white",
  playedMoveSan: "Nxe5",
  playedMoveUci: "f3e5",
  bestMoveSan: "Bb5",
  bestMoveUci: "f1b5",
  evalSwing: 320,
} as EnrichedExercise;

const grade = (uci: string, measured: { bestCp: number; moveCp: number } | null = null) => {
  const a = gradeAttempt(exercise, 0, uci, uci, undefined, measured);
  return [a.gradingTier, a.isCorrect, a.evalLossCp];
};

test("the engine's first choice is exact", () => {
  assert.deepEqual(grade("f1b5"), ["exact", true, 0]);
});

test("an equally good move is correct", () => {
  assert.deepEqual(grade("f1c4", { bestCp: 40, moveCp: 25 }), ["acceptable", true, 15]);
  assert.deepEqual(grade("f1c4", { bestCp: 40, moveCp: 40 }), ["acceptable", true, 0]);
});

test("a slightly slower win is correct, but giving up a piece while winning is not", () => {
  assert.deepEqual(grade("f1c4", { bestCp: 780, moveCp: 700 }), ["acceptable", true, 80]);
  assert.deepEqual(grade("f1c4", { bestCp: 950, moveCp: 650 }), ["blunder", false, 300]);
});

test("a worse move is still wrong", () => {
  assert.deepEqual(grade("f1c4", { bestCp: 40, moveCp: -40 }), ["inaccuracy", false, 80]);
  assert.deepEqual(grade("f1c4", { bestCp: 40, moveCp: -300 }), ["blunder", false, 340]);
});

test("the original mistake keeps its known loss", () => {
  assert.deepEqual(grade("f3e5", { bestCp: 40, moveCp: 30 }), ["blunder", false, 320]);
});

test("without an engine, an unlisted move stays unverified", () => {
  assert.deepEqual(grade("f1c4"), ["inaccuracy", false, null]);
});
