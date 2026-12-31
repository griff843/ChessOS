import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { GameFacts, SafetyKind, SafetyPosition, WinningPosition } from "./game-facts";
import { buildReportCard, median, weekStartOf } from "./report-card";
import { gradeSafetyMove, gradeThreatMarks, selectSafetyRound, type SafetyRecord } from "./safety-check";
import { findThreats } from "./threats";
import { buildWinItList, isLeadSlipping } from "./win-it";

const threats = findThreats("4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1")!;

test("marks are right only when every danger and nothing else is marked", () => {
  assert.equal(gradeThreatMarks(threats, { squares: ["e4"], mate: false }).right, true);
  assert.deepEqual(gradeThreatMarks(threats, { squares: [], mate: false }).missed.map((piece) => piece.square), ["e4"]);
  assert.deepEqual(gradeThreatMarks(threats, { squares: ["e4", "e1"], mate: false }).extra, ["e1"]);
  assert.equal(gradeThreatMarks(threats, { squares: ["e4"], mate: true }).extraMate, true);
});

test("a pawn in danger may be marked but doesn't have to be", () => {
  const pawn = findThreats("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1")!;
  assert.equal(gradeThreatMarks(pawn, { squares: [], mate: false }).right, true);
  assert.equal(gradeThreatMarks(pawn, { squares: ["e4"], mate: false }).right, true);
});

test("moves are graded by the win chance they cost", () => {
  assert.equal(gradeSafetyMove({ bestCp: 40, moveCp: 20 }, null), "good");
  assert.equal(gradeSafetyMove({ bestCp: 100, moveCp: 20 }, null), "ok");
  assert.equal(gradeSafetyMove({ bestCp: 40, moveCp: -260 }, null), "bad");
  assert.equal(gradeSafetyMove(null, threats.pieces[0]), "bad");
});

const position = (id: string, kind: SafetyKind): SafetyPosition => ({
  id, kind, gameId: "g", fen: "", heroColor: "white", playedMove: "",
});
const record = (positionId: string, passed: boolean, at = "2026-12-01T10:00:00Z"): SafetyRecord => ({
  at, positionId, kind: "hung", threatsRight: passed, moveGrade: "good", checkSeconds: 5, moveSeconds: 5,
});

test("a round mixes own slips with positions where nothing hangs", () => {
  const pool = [
    ...Array.from({ length: 20 }, (_, index) => position(`h${index}`, "hung")),
    ...Array.from({ length: 20 }, (_, index) => position(`t${index}`, "threatened")),
    ...Array.from({ length: 20 }, (_, index) => position(`q${index}`, "quiet")),
  ];
  const round = selectSafetyRound(pool, []);
  assert.equal(new Set(round.map((entry) => entry.id)).size, 10);
  assert.equal(round.filter((entry) => entry.kind === "hung").length, 5);
  assert.ok(round.filter((entry) => entry.kind === "quiet").length >= 2);
});

test("new positions come first, then missed ones, then passed ones", () => {
  const pool = Array.from({ length: 12 }, (_, index) => position(`h${index}`, "hung"));
  const log = [record("h0", true), record("h1", false)];
  const ids = selectSafetyRound(pool, log).map((entry) => entry.id);
  assert.ok(!ids.includes("h0") && !ids.includes("h1"));
  const small = selectSafetyRound(pool.slice(0, 11), log).map((entry) => entry.id);
  assert.ok(!small.includes("h0") && small.includes("h1"));
});

test("a lead slips only when a real mistake takes it below a clear advantage", () => {
  assert.equal(isLeadSlipping({ bestCp: 600, moveCp: 300 }), false);
  assert.equal(isLeadSlipping({ bestCp: 400, moveCp: 0 }), true);
  assert.equal(isLeadSlipping({ bestCp: 160, moveCp: 140 }), false);
  assert.equal(isLeadSlipping({ bestCp: 50, moveCp: -400 }), false);
});

const winning = (id: string, gameResult: WinningPosition["gameResult"]): WinningPosition => ({
  id, gameId: id, fen: "", heroColor: "white", leadCp: 400, gameResult,
});

test("thrown-away games come first, and a win with take-backs stays on the list", () => {
  const at = "2026-12-01T10:00:00Z";
  const list = buildWinItList([winning("a", "won"), winning("b", "lost"), winning("c", "drawn")], [
    { at, positionId: "b", outcome: "won", moves: 9, takebacks: 0 },
    { at, positionId: "c", outcome: "won", moves: 9, takebacks: 2 },
  ]);
  assert.deepEqual(list.map((entry) => `${entry.id}:${entry.status}`), ["c:won_with_help", "a:new", "b:won"]);
});

let nextId = 0;
function game(day: string, result: GameFacts["result"], options: { hung?: number; ahead?: boolean; seconds?: number } = {}): GameFacts {
  const id = `game${nextId++}`;
  return {
    gameId: id, heroColor: "white", result, playedAt: new Date(`${day}T12:00:00`).toISOString(), safetyPositions: [],
    costlyMoves: Array.from({ length: options.hung ?? 0 }, () => ({
      positionId: "", moveSan: "", pointsLost: 30, hungPiece: true, seconds: options.seconds ?? null,
    })),
    winningPosition: options.ahead ? winning(id, result) : null,
  };
}
const card = (games: GameFacts[], now = "2026-12-31") =>
  buildReportCard({ games, safety: [], winIt: [], now: new Date(`${now}T12:00:00`) });

test("weeks start on Monday, across a year end", () => {
  assert.equal(weekStartOf(new Date(2027, 0, 1)), "2026-12-28");
  assert.equal(weekStartOf(new Date(2026, 11, 27)), "2026-12-21");
  assert.equal(median([9, 1, 5, 3]), 4);
});

test("the report compares the newest week with the one before", () => {
  const report = card([
    game("2026-12-29", "won", { ahead: true, hung: 1, seconds: 8 }),
    game("2026-12-30", "lost", { ahead: true, hung: 2, seconds: 12 }),
    game("2026-12-15", "lost"),
  ]);
  assert.equal(report.isCurrentWeek, true);
  assert.equal(report.smallSample, true);
  assert.equal(report.week?.hungPerGame, 1.5);
  assert.equal(report.week?.costlySeconds, 12);
  assert.equal(`${report.week?.winningGamesWon}/${report.week?.winningGames}`, "1/2");
  assert.equal(report.previous?.weekStart, "2026-12-14");
});

test("the focus is the habit that cost the most games", () => {
  assert.equal(card([game("2026-12-29", "lost", { hung: 1 })]).focus?.key, "safety");
  assert.equal(card([game("2026-12-29", "lost", { ahead: true })]).focus?.key, "win_it");
  assert.equal(card([game("2026-12-29", "won", { hung: 1, seconds: 6 })]).focus?.key, "slow_down");
  assert.equal(card([game("2026-12-29", "won")]).focus?.key, "keep_going");
  assert.equal(card([]).focus, null);
});
