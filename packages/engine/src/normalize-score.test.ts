/**
 * Run: pnpm test:unit
 */

import { strict as assert } from "node:assert";
import { test } from "node:test";
import { EVAL_CAP_CP, toWhiteScore } from "./normalize-score";

test("keeps White's scores and flips Black's", () => {
  assert.deepEqual(toWhiteScore({ scoreCp: 33 }, "white"), { evalCp: 33 });
  assert.deepEqual(toWhiteScore({ scoreCp: -33 }, "black"), { evalCp: 33 });
  assert.deepEqual(toWhiteScore({ scoreCp: 770 }, "black"), { evalCp: -770 });
});

test("never produces -0", () => {
  assert.ok(Object.is(toWhiteScore({ scoreCp: 0 }, "black").evalCp, 0));
});

test("caps decided positions", () => {
  assert.equal(toWhiteScore({ scoreCp: 2400 }, "white").evalCp, EVAL_CAP_CP);
  assert.equal(toWhiteScore({ scoreCp: 2400 }, "black").evalCp, -EVAL_CAP_CP);
});

test("scores forced mates for the winning side", () => {
  assert.deepEqual(toWhiteScore({ mateIn: 2 }, "white"), { evalCp: EVAL_CAP_CP, mateIn: 2 });
  assert.deepEqual(toWhiteScore({ mateIn: -1 }, "black"), { evalCp: EVAL_CAP_CP, mateIn: 1 });
  assert.deepEqual(toWhiteScore({ mateIn: 3 }, "black"), { evalCp: -EVAL_CAP_CP, mateIn: -3 });
});

test("mate 0 means the side to move has been checkmated", () => {
  assert.deepEqual(toWhiteScore({ mateIn: 0 }, "black"), { evalCp: EVAL_CAP_CP });
  assert.deepEqual(toWhiteScore({ mateIn: 0 }, "white"), { evalCp: -EVAL_CAP_CP });
});

test("fails loudly when the engine gives no score", () => {
  assert.throws(() => toWhiteScore({}, "white"), /neither a centipawn nor a mate score/);
});
