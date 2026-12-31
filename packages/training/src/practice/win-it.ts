import type { WinningPosition } from "./game-facts";

/** A lead has slipped once the player's score falls below this... */
const SLIPPED_CP = 150;
/** ...because of a move that gave up at least this much. */
const SLIP_LOSS_CP = 100;

export type WinItOutcome = "won" | "drawn" | "lost" | "gave_up";

/** One finished attempt, as saved in the practice log. */
export interface WinItRecord {
  at: string;
  positionId: string;
  outcome: WinItOutcome;
  /** The player's moves, not counting ones taken back. */
  moves: number;
  takebacks: number;
}

export type WinItStatus = "new" | "won" | "won_with_help" | "not_yet";

export interface WinItEntry extends WinningPosition {
  status: WinItStatus;
  attempts: number;
}

/** True when this move is the one that let the win go. Both scores are from the player's side. */
export function isLeadSlipping(measured: { bestCp: number; moveCp: number }): boolean {
  return (
    measured.bestCp >= SLIPPED_CP &&
    measured.moveCp < SLIPPED_CP &&
    measured.bestCp - measured.moveCp >= SLIP_LOSS_CP
  );
}

function statusOf(attempts: WinItRecord[]): WinItStatus {
  if (attempts.length === 0) return "new";
  const wins = attempts.filter((attempt) => attempt.outcome === "won");
  if (wins.some((attempt) => attempt.takebacks === 0)) return "won";
  return wins.length > 0 ? "won_with_help" : "not_yet";
}

/** Practice list: unfinished positions first, and games that weren't won before games that were. */
export function buildWinItList(positions: WinningPosition[], log: WinItRecord[]): WinItEntry[] {
  const order = (entry: WinItEntry) =>
    (entry.status === "won" ? 2 : 0) + (entry.gameResult === "won" ? 1 : 0);
  return positions
    .map((position) => {
      const attempts = log.filter((record) => record.positionId === position.id);
      return { ...position, status: statusOf(attempts), attempts: attempts.length };
    })
    .sort((a, b) => order(a) - order(b));
}
