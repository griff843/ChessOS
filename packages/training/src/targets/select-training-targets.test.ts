import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { CriticalPosition } from "../intelligence/types";
import { winChanceLost } from "./compute-target-priority";
import { selectTrainingTargets } from "./select-training-targets";

function position(over: Partial<CriticalPosition>): CriticalPosition {
  return {
    gameId: "g", positionId: `g:${over.ply}`, ply: 1, moveSan: "a3", mover: "white",
    heroColor: "white", perspective: "hero", fen: "", evalCp: 0, swingCp: 300,
    phase: "middlegame", predictedRisk: 0.5, predictedClass: 1, actualLabel: "blunder",
    criticalityScore: 0.5, rank: 0, factors: {} as CriticalPosition["factors"],
    ...over,
  };
}
const plies = (positions: CriticalPosition[], n?: number) =>
  selectTrainingTargets(positions, n).targets.map((t) => t.ply);

test("win chance lost is measured from the mover's side", () => {
  assert.equal(winChanceLost(200, 300, "white"), winChanceLost(-200, 300, "black"));
  assert.ok(winChanceLost(100, 300, "white") > winChanceLost(900, 300, "white"));
  assert.equal(winChanceLost(0, -50, "white"), 0);
});

test("the mistake that cost the game ranks above a bigger loss in a won position", () => {
  assert.deepEqual(plies([
    position({ ply: 1, evalCp: 950, swingCp: 500 }),
    position({ ply: 2, evalCp: 100, swingCp: 400 }),
  ]), [2, 1]);
});

test("the opponent's mistakes don't crowd out the player's", () => {
  const opponent = [3, 5, 7].map((ply) => position({ ply, mover: "black", evalCp: 0, swingCp: 600 }));
  assert.ok(plies([...opponent, position({ ply: 2, swingCp: 110, actualLabel: "mistake" })], 2).includes(2));
});

test("errors that changed nothing are skipped", () => {
  assert.deepEqual(plies([position({ ply: 1, evalCp: 1000, swingCp: 60, actualLabel: "inaccuracy" })]), []);
});
