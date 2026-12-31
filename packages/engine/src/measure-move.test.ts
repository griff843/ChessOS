import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { AnalysisEngine, EngineAnalysisRequest, EngineLine } from "./analysis/types";
import { measureMove } from "./measure-move";

function fakeEngine(best: Partial<EngineLine>, move: Partial<EngineLine>) {
  const calls: EngineAnalysisRequest[] = [];
  const engine: AnalysisEngine = {
    async analyzePosition(input) {
      calls.push(input);
      return { bestLine: { move: "x", ...(input.searchMoves ? move : best) }, candidateLines: [] };
    },
  };
  return { engine, calls };
}

test("scores both searches from the mover's side at the same depth", async () => {
  const { engine, calls } = fakeEngine({ scoreCp: 40 }, { scoreCp: -260, pv: ["e8e7", "e1e2"] });
  const fen = "4k3/8/8/8/8/8/8/4K3 b - - 0 1";
  assert.deepEqual(await measureMove(engine, fen, "e8e7", 12), {
    bestCp: 40, moveCp: -260, bestMove: "x", reply: "e1e2",
  });
  assert.deepEqual(calls, [
    { fen, depth: 12 },
    { fen, depth: 12, searchMoves: ["e8e7"] },
  ]);
});

test("a move that scores above the main search is not a loss", async () => {
  const { engine } = fakeEngine({ scoreCp: 30 }, { scoreCp: 45 });
  assert.deepEqual(await measureMove(engine, "", "a2a3"), {
    bestCp: 45, moveCp: 45, bestMove: "x", reply: null,
  });
});

test("two forced mates count the same", async () => {
  const { engine } = fakeEngine({ mateIn: 2 }, { mateIn: 5 });
  assert.deepEqual(await measureMove(engine, "", "a2a3"), {
    bestCp: 1000, moveCp: 1000, bestMove: "x", reply: null,
  });
});
