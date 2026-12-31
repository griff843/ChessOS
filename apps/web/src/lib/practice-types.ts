import type {
  PieceThreat,
  SafetyMoveGrade,
  SafetyPosition,
  ThreatCheckResult,
  WinItEntry,
  WinItOutcome,
} from "@chess-os/training";

/** What the trainer shows before the player answers. It doesn't say what kind of position it is. */
export type SafetyCard = Pick<SafetyPosition, "id" | "fen" | "heroColor">;

export interface SafetyCheckReply extends ThreatCheckResult {
  /** Everything the opponent could win, with one sentence on each. */
  threats: (PieceThreat & { text: string })[];
  mateMove: string | null;
}

export interface SafetyMoveReply {
  grade: SafetyMoveGrade;
  moveSan: string;
  fenAfter: string;
  /** Whether Stockfish scored the move. Without it only hanging pieces are noticed. */
  checked: boolean;
  /** Why a bad move is bad. */
  reason: string | null;
  betterMove: string | null;
  /** What was played in the real game, when that was the mistake. */
  gameMove: string | null;
}

export type { WinItEntry };

export interface WinItReply {
  moveSan: string;
  fenAfter: string;
  /** Lead after the move, in centipawns from the player's side. Null when it wasn't measured. */
  leadCp: number | null;
  /** Set when this move let the win slip. The opponent waits until the player decides. */
  slip: { betterMove: string | null; reason: string | null } | null;
  opponent: { uci: string; san: string; fenAfter: string } | null;
  outcome: WinItOutcome | null;
}
