import { existsSync } from "fs";
import { appendFile, mkdir, readFile, readdir } from "fs/promises";
import { basename, extname, join } from "path";
import { Chess } from "chess.js";
import { uciToSan, validateMove } from "@chess-os/chess-core";
import { atomicWriteFile, getGameOutputDir, getTrainingDatasetPath, readCurrentAnalysis } from "@chess-os/db";
import {
  buildReportCard,
  buildWinItList,
  describeThreat,
  extractGameFacts,
  findHungPiece,
  findThreats,
  gradeSafetyMove,
  gradeThreatMarks,
  isLeadSlipping,
  selectSafetyRound,
  type GameFacts,
  type ReportCard,
  type SafetyPosition,
  type SafetyRecord,
  type ThreatMarks,
  type ThreatReport,
  type TrainingDatasetRow,
  type WinItEntry,
  type WinItOutcome,
  type WinItRecord,
  type WinningPosition,
} from "@chess-os/training";
import { checkMove, opponentMove } from "./move-checker";
import { getPgnDir, OUT } from "./paths";
import type { SafetyCard, SafetyCheckReply, SafetyMoveReply, WinItReply } from "./practice-types";
import { loadJsonSafe, safeParseJsonl } from "./safe-parse";

/** Bump when extractGameFacts changes, so saved facts are worked out again. */
const FACTS_VERSION = 1;
const SAFETY_LOG = join(OUT, "practice", "safety-log.jsonl");
const WIN_IT_LOG = join(OUT, "practice", "win-it-log.jsonl");

interface SavedFacts {
  version: number;
  analyzedAt: string;
  facts: GameFacts;
}

async function loadFacts(gameId: string, pgnPath: string): Promise<GameFacts | null> {
  // Only games scored under the current rules: older labels are often wrong.
  const analysis = readCurrentAnalysis(gameId);
  if (!analysis?.heroColor) return null;

  const path = join(getGameOutputDir(gameId), "practice-facts.json");
  const saved = existsSync(path) ? await loadJsonSafe<SavedFacts>(path) : null;
  if (saved?.ok && saved.data.version === FACTS_VERSION && saved.data.analyzedAt === analysis.analyzedAt) {
    return saved.data.facts;
  }

  const dataset = await loadJsonSafe<{ rows: TrainingDatasetRow[] }>(getTrainingDatasetPath(gameId));
  if (!dataset.ok) return null;
  const facts = extractGameFacts({
    gameId,
    pgn: await readFile(pgnPath, "utf-8"),
    heroColor: analysis.heroColor,
    rows: dataset.data.rows,
  });
  const saving: SavedFacts = { version: FACTS_VERSION, analyzedAt: analysis.analyzedAt, facts };
  // The file only saves time, so failing to write it must not lose the game.
  await atomicWriteFile(path, JSON.stringify(saving)).catch((error) => {
    console.warn(`[practice] ${gameId} not cached: ${error instanceof Error ? error.message : error}`);
  });
  return facts;
}

// Kept on globalThis because Next can load this module more than once.
const holder = globalThis as typeof globalThis & { __chessOsFactsLoad?: Promise<GameFacts[]> };

/** Requests that overlap share one load, so they don't write the same files at once. */
function loadAllFacts(): Promise<GameFacts[]> {
  return (holder.__chessOsFactsLoad ??= readAllFacts().finally(() => {
    holder.__chessOsFactsLoad = undefined;
  }));
}

async function readAllFacts(): Promise<GameFacts[]> {
  const dir = getPgnDir();
  const files = (await readdir(dir).catch(() => [])).filter((name) => extname(name).toLowerCase() === ".pgn");
  const games: GameFacts[] = [];
  for (const file of files) {
    const gameId = basename(file, extname(file));
    try {
      const facts = await loadFacts(gameId, join(dir, file));
      if (facts) games.push(facts);
    } catch (error) {
      // One unreadable game shouldn't take the practice pages down.
      console.warn(`[practice] ${gameId} skipped: ${error instanceof Error ? error.message : error}`);
    }
  }
  return games.sort((a, b) => (b.playedAt ?? "").localeCompare(a.playedAt ?? ""));
}

async function readLog<T>(path: string): Promise<T[]> {
  const raw = await readFile(path, "utf-8").catch(() => "");
  return safeParseJsonl<T>(raw, path).rows;
}

async function appendLog(path: string, record: SafetyRecord | WinItRecord): Promise<void> {
  await mkdir(join(OUT, "practice"), { recursive: true });
  await appendFile(path, JSON.stringify(record) + "\n");
}

// ── Safety check ──

export async function loadSafetyRound(): Promise<SafetyCard[]> {
  const [games, log] = await Promise.all([loadAllFacts(), readLog<SafetyRecord>(SAFETY_LOG)]);
  return selectSafetyRound(games.flatMap((game) => game.safetyPositions), log).map(({ id, fen, heroColor }) => ({
    id, fen, heroColor,
  }));
}

async function getSafetyPosition(id: string): Promise<{ position: SafetyPosition; threats: ThreatReport }> {
  const position = (await loadAllFacts()).flatMap((game) => game.safetyPositions).find((entry) => entry.id === id);
  const threats = position && findThreats(position.fen);
  if (!position || !threats) throw new Error("This position is no longer available. Start a new round.");
  return { position, threats };
}

export async function checkSafetyMarks(id: string, marks: ThreatMarks): Promise<SafetyCheckReply> {
  const { threats } = await getSafetyPosition(id);
  return {
    ...gradeThreatMarks(threats, marks),
    threats: threats.pieces.map((piece) => ({ ...piece, text: describeThreat(piece) })),
    mateMove: threats.mateMove,
  };
}

/** Why a move is bad: the piece it leaves hanging, or else the opponent's best answer. */
function explainBadMove(fen: string, san: string, fenAfter: string, reply: string | null): string | null {
  const hung = findHungPiece(fen, san);
  if (hung) return describeThreat(hung);
  const answer = reply && uciToSan(fenAfter, reply);
  return answer ? `Your opponent's best answer is ${answer}.` : null;
}

function requireLegal(fen: string, move: string): { san: string; uci: string; fenAfter: string } {
  const { valid, san, uci } = validateMove(fen, move);
  if (!valid || !san || !uci) throw new Error("That move isn't legal here.");
  const chess = new Chess(fen);
  chess.move(san);
  return { san, uci, fenAfter: chess.fen() };
}

export async function submitSafetyMove(args: {
  id: string;
  marks: ThreatMarks;
  move: string;
  checkSeconds: number;
  moveSeconds: number;
}): Promise<SafetyMoveReply> {
  const { position, threats } = await getSafetyPosition(args.id);
  const { san, uci, fenAfter } = requireLegal(position.fen, args.move);
  const measured = await checkMove(position.fen, uci);
  const grade = gradeSafetyMove(measured, findHungPiece(position.fen, san));

  await appendLog(SAFETY_LOG, {
    at: new Date().toISOString(),
    positionId: position.id,
    kind: position.kind,
    threatsRight: gradeThreatMarks(threats, args.marks).right,
    moveGrade: grade,
    checkSeconds: Math.round(args.checkSeconds),
    moveSeconds: Math.round(args.moveSeconds),
  });

  return {
    grade,
    moveSan: san,
    fenAfter,
    checked: measured !== null,
    reason: grade === "bad" ? explainBadMove(position.fen, san, fenAfter, measured?.reply ?? null) : null,
    betterMove: grade !== "good" && measured ? (uciToSan(position.fen, measured.bestMove) ?? null) : null,
    gameMove: position.kind === "hung" ? position.playedMove : null,
  };
}

// ── Win it from here ──

export async function loadWinItList(): Promise<WinItEntry[]> {
  const [games, log] = await Promise.all([loadAllFacts(), readLog<WinItRecord>(WIN_IT_LOG)]);
  return buildWinItList(games.flatMap((game) => game.winningPosition ?? []), log);
}

async function replay(id: string, moves: string[]): Promise<{ position: WinningPosition; chess: Chess }> {
  const position = (await loadAllFacts()).map((game) => game.winningPosition).find((entry) => entry?.id === id);
  if (!position) throw new Error("This position is no longer available. Go back to the list.");
  // Replayed from the start, so repeated positions are noticed.
  const chess = new Chess(position.fen);
  for (const move of moves) {
    chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
  }
  return { position, chess };
}

function outcomeOf(chess: Chess, heroColor: "white" | "black"): WinItOutcome | null {
  if (chess.isCheckmate()) return (chess.turn() === "w") === (heroColor === "white") ? "lost" : "won";
  return chess.isGameOver() ? "drawn" : null;
}

const heroMoves = (moves: number) => Math.ceil(moves / 2);

async function saveOutcome(position: WinningPosition, outcome: WinItOutcome, moves: number, takebacks: number) {
  await appendLog(WIN_IT_LOG, {
    at: new Date().toISOString(), positionId: position.id, outcome, moves: heroMoves(moves), takebacks,
  });
}

/** The opponent's answer. Records the attempt when it ends the game. */
async function answer(position: WinningPosition, chess: Chess, plies: number, takebacks: number) {
  const uci = await opponentMove(chess.fen());
  if (!uci) throw new Error("Stockfish isn't available, so there is no opponent. Check Import & Analyze for help.");
  const san = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  const outcome = outcomeOf(chess, position.heroColor);
  if (outcome) await saveOutcome(position, outcome, plies, takebacks);
  return { opponent: { uci, san, fenAfter: chess.fen() }, outcome };
}

/** Play one move. `moves` holds every earlier move of both sides, in UCI. */
export async function playWinItMove(args: {
  id: string;
  moves: string[];
  move: string;
  takebacks: number;
}): Promise<WinItReply> {
  const { position, chess } = await replay(args.id, args.moves);
  const fen = chess.fen();
  const { san, uci, fenAfter } = requireLegal(fen, args.move);
  chess.move(san);
  const plies = args.moves.length + 1;

  // The draw or mate is on the board, so no engine is needed to judge it.
  const outcome = outcomeOf(chess, position.heroColor);
  if (outcome) {
    await saveOutcome(position, outcome, plies, args.takebacks);
    return { moveSan: san, fenAfter, leadCp: null, slip: null, opponent: null, outcome };
  }

  const measured = await checkMove(fen, uci);
  const base = { moveSan: san, fenAfter, leadCp: measured?.moveCp ?? null };
  if (measured && isLeadSlipping(measured)) {
    return {
      ...base,
      slip: {
        betterMove: uciToSan(fen, measured.bestMove) ?? null,
        reason: explainBadMove(fen, san, fenAfter, measured.reply),
      },
      opponent: null,
      outcome: null,
    };
  }
  return { ...base, slip: null, ...(await answer(position, chess, plies, args.takebacks)) };
}

/** Let the opponent answer after the player chose to keep a move that let the win slip. */
export async function continueWinIt(args: { id: string; moves: string[]; takebacks: number }) {
  const { position, chess } = await replay(args.id, args.moves);
  return answer(position, chess, args.moves.length, args.takebacks);
}

export async function giveUpWinIt(args: { id: string; moves: string[]; takebacks: number }): Promise<void> {
  const { position } = await replay(args.id, args.moves);
  await saveOutcome(position, "gave_up", args.moves.length, args.takebacks);
}

// ── Report card ──

export async function loadReportCard(): Promise<ReportCard> {
  const [games, safety, winIt] = await Promise.all([
    loadAllFacts(),
    readLog<SafetyRecord>(SAFETY_LOG),
    readLog<WinItRecord>(WIN_IT_LOG),
  ]);
  return buildReportCard({ games, safety, winIt });
}
