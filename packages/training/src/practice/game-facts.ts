import { Chess } from "chess.js";
import type { ChessColor } from "@chess-os/chess-core";
import type { TrainingDatasetRow } from "../dataset/types";
import { winChance } from "../grading/eval-loss-bands";
import { findHungPiece, findThreats, SERIOUS_LOSS } from "./threats";

/** A move that gives away this many points of win chance (0-100) is a costly mistake. */
export const COSTLY_POINTS = 15;
/** Being this far ahead (centipawns) should win the game. */
export const WINNING_CP = 300;
/** The lead has to last two full moves, so a piece about to be taken back doesn't count. */
const LEAD_ROWS = 4;
/** How far before the slip a "Win it from here" position starts, in the player's own moves. */
const MOVES_BEFORE_SLIP = 5;
/** Calm positions kept per game. Plenty for the trainer, and checking every move would be slow. */
const CALM_PER_GAME = 4;

export type PlayerResult = "won" | "lost" | "drawn";

/** A costly mistake the player made. */
export interface CostlyMove {
  positionId: string;
  moveSan: string;
  /** Win chance given away, in points out of 100. */
  pointsLost: number;
  hungPiece: boolean;
  /** Seconds the player thought about it. Null when the game has no clock times. */
  seconds: number | null;
}

/**
 * A position for the safety check trainer:
 *   hung        the player left a piece where it could be won here
 *   threatened  a piece was in danger and the player dealt with it
 *   quiet       nothing was in danger
 */
export type SafetyKind = "hung" | "threatened" | "quiet";

export interface SafetyPosition {
  id: string;
  gameId: string;
  kind: SafetyKind;
  fen: string;
  heroColor: ChessColor;
  playedMove: string;
}

/** A position the player was winning, to be played out against the engine. */
export interface WinningPosition {
  id: string;
  gameId: string;
  fen: string;
  heroColor: ChessColor;
  /** Lead in centipawns from the player's side. */
  leadCp: number;
  gameResult: PlayerResult | null;
}

export interface GameFacts {
  gameId: string;
  heroColor: ChessColor;
  result: PlayerResult | null;
  /** ISO time the game was played, or null when the PGN doesn't say. */
  playedAt: string | null;
  costlyMoves: CostlyMove[];
  safetyPositions: SafetyPosition[];
  winningPosition: WinningPosition | null;
}

function header(pgn: string, name: string): string | null {
  const value = pgn.match(new RegExp(`^\\[${name}\\s+"([^"]*)"\\]`, "m"))?.[1];
  return value && !value.includes("?") ? value : null;
}

/** When a game was played. Chess.com gives UTC; a plain date is read as local noon. */
export function parsePlayedAt(pgn: string): string | null {
  const utcDate = header(pgn, "UTCDate");
  const utcTime = header(pgn, "UTCTime");
  const date = utcDate ?? header(pgn, "Date");
  if (!date || !/^\d{4}\.\d{2}\.\d{2}$/.test(date)) return null;
  const day = date.replace(/\./g, "-");
  const time = utcDate && utcTime ? new Date(`${day}T${utcTime}Z`) : new Date(`${day}T12:00:00`);
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
}

export function parseResult(pgn: string, heroColor: ChessColor): PlayerResult | null {
  const result = header(pgn, "Result");
  if (result === "1/2-1/2") return "drawn";
  if (result === "1-0") return heroColor === "white" ? "won" : "lost";
  if (result === "0-1") return heroColor === "black" ? "won" : "lost";
  return null;
}

/**
 * Seconds spent on each move, by ply, from the clock times Chess.com puts in
 * its PGNs. Null when the clock isn't there for every move, or for daily games.
 */
export function parseMoveSeconds(pgn: string, totalPlies: number): Map<number, number> | null {
  const control = header(pgn, "TimeControl")?.match(/^(\d+)(?:\+(\d+))?$/);
  const clocks = [...pgn.matchAll(/\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/g)].map(
    ([, hours, minutes, seconds]) => Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)
  );
  if (!control || clocks.length === 0 || clocks.length !== totalPlies) return null;
  const start = Number(control[1]);
  const increment = Number(control[2] ?? 0);
  return new Map(
    clocks.map((clock, index) => {
      const before = index < 2 ? start : clocks[index - 2];
      return [index + 1, Math.max(0, before - clock + increment)];
    })
  );
}

/** The last stretch where the player stayed clearly ahead, as start and end row indexes. */
function lastLead(leads: number[]): { start: number; end: number } | null {
  let found: { start: number; end: number } | null = null;
  let start = -1;
  for (let index = 0; index <= leads.length; index++) {
    if (index < leads.length && leads[index] >= WINNING_CP) {
      if (start < 0) start = index;
      continue;
    }
    if (start >= 0 && index - start > LEAD_ROWS) found = { start, end: index - 1 };
    start = -1;
  }
  return found;
}

function findWinningPosition(
  rows: TrainingDatasetRow[],
  heroColor: ChessColor,
  result: PlayerResult | null
): WinningPosition | null {
  const sign = heroColor === "white" ? 1 : -1;
  const stretch = lastLead(rows.map((row) => sign * row.evalCp));
  if (!stretch) return null;

  const turns = rows.slice(stretch.start, stretch.end + 1).filter((row) => row.mover === heroColor);
  // A thrown-away win starts shortly before it slipped; a finished one from where the lead began.
  const row = result === "won" ? turns[0] : turns[Math.max(0, turns.length - MOVES_BEFORE_SLIP)];
  return {
    id: row.positionId,
    gameId: row.gameId,
    fen: row.fen,
    heroColor,
    leadCp: sign * row.evalCp,
    gameResult: result,
  };
}

/** Everything the practice pages and the report card need to know about one analyzed game. */
export function extractGameFacts(args: {
  gameId: string;
  pgn: string;
  heroColor: ChessColor;
  /** The game's training dataset, in move order. */
  rows: TrainingDatasetRow[];
}): GameFacts {
  const { gameId, pgn, heroColor, rows } = args;
  const sign = heroColor === "white" ? 1 : -1;
  const result = parseResult(pgn, heroColor);
  const seconds = parseMoveSeconds(pgn, rows.length + 1);
  const costlyMoves: CostlyMove[] = [];
  const safetyPositions: SafetyPosition[] = [];
  const calmRows: TrainingDatasetRow[] = [];

  for (const row of rows) {
    if (row.mover !== heroColor) continue;
    const before = sign * row.evalCp;
    const pointsLost = winChance(before) - winChance(before - row.swingCp);
    if (pointsLost < COSTLY_POINTS) {
      if (row.label === "best_or_ok" && row.ply > 10 && Math.abs(before) < 700) calmRows.push(row);
      continue;
    }
    const hungPiece = findHungPiece(row.fen, row.moveSan) !== null;
    costlyMoves.push({
      positionId: row.positionId,
      moveSan: row.moveSan,
      pointsLost,
      hungPiece,
      seconds: seconds?.get(row.ply) ?? null,
    });
    if (hungPiece && !new Chess(row.fen).inCheck()) {
      safetyPositions.push({
        id: row.positionId, gameId, kind: "hung", fen: row.fen, heroColor, playedMove: row.moveSan,
      });
    }
  }

  // Spread through the game, so they aren't all from the same phase.
  const step = Math.max(1, Math.floor(calmRows.length / CALM_PER_GAME));
  for (const row of calmRows.filter((_, index) => index % step === 0).slice(0, CALM_PER_GAME)) {
    const threats = findThreats(row.fen);
    if (!threats) continue;
    const threatened = threats.mateMove !== null || threats.pieces.some((piece) => piece.loss >= SERIOUS_LOSS);
    safetyPositions.push({
      id: row.positionId, gameId, kind: threatened ? "threatened" : "quiet",
      fen: row.fen, heroColor, playedMove: row.moveSan,
    });
  }

  return {
    gameId,
    heroColor,
    result,
    playedAt: parsePlayedAt(pgn),
    costlyMoves,
    safetyPositions,
    winningPosition: findWinningPosition(rows, heroColor, result),
  };
}
