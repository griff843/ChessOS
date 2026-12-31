import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const out = mkdtempSync(join(tmpdir(), "chess-os-archive-"));
process.env.CHESS_OS_OUT_DIR = out; // read when the module loads, so import it afterwards
after(() => rmSync(out, { recursive: true, force: true }));

function put(path: string, text: string) {
  mkdirSync(join(out, path, ".."), { recursive: true });
  writeFileSync(join(out, path), text);
}

test("old score-based data is moved, never deleted, and only once", async () => {
  const { archiveLegacyAnalysis } = await import("./legacy-archive");
  put("games/old/training-dataset.json", "old game");
  put("progress/exercise-progress.json", "old progress");
  put("repertoire/repertoire-drill-events.jsonl", "drills");

  const target = await archiveLegacyAnalysis();
  assert.ok(target);
  assert.equal(readFileSync(join(target, "games/old/training-dataset.json"), "utf-8"), "old game");
  assert.equal(readFileSync(join(target, "progress/exercise-progress.json"), "utf-8"), "old progress");
  assert.ok(!existsSync(join(out, "progress")));
  assert.ok(existsSync(join(out, "repertoire/repertoire-drill-events.jsonl")), "repertoire stays");

  assert.equal(await archiveLegacyAnalysis(), null);
});

test("data made under the current scoring is left alone", async () => {
  const { archiveLegacyAnalysis } = await import("./legacy-archive");
  put("games/new/training-dataset.json", "new game");
  put("games/new/analysis-meta.json", "{}");
  assert.equal(await archiveLegacyAnalysis(), null);
  assert.ok(existsSync(join(out, "games/new/training-dataset.json")));
});
