import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

/** Usual piece values in pawns. The king is priceless, so it never counts as winnable. */
export const PIECE_VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king",
};

/** Losing at least this much (in pawns) is a threat you must see. A single pawn is optional. */
export const SERIOUS_LOSS = 2;

/** One of the player's pieces that the opponent could win by taking it. */
export interface PieceThreat {
  square: Square;
  piece: PieceSymbol;
  attackerSquare: Square;
  attacker: PieceSymbol;
  /** What the opponent comes out ahead by, in pawns, once the trades on that square are over. */
  loss: number;
  /** Whether the player could take back. */
  defended: boolean;
}

export interface ThreatReport {
  /** Pieces that can be won, biggest loss first. */
  pieces: PieceThreat[];
  /** A move that would checkmate the player at once, in SAN. */
  mateMove: string | null;
}

/** The same position with the other side to move. Null when that isn't legal (the mover is in check). */
export function passTurn(fen: string): string | null {
  if (new Chess(fen).inCheck()) return null;
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  return parts.join(" ");
}

const attackValue = (piece: PieceSymbol): number => (piece === "k" ? 100 : PIECE_VALUES[piece]);

function cheapestCapture(chess: Chess, target: Square): Move | null {
  const color = chess.turn();
  // Asking who attacks the square first skips generating moves when nobody does.
  const captures = chess
    .attackers(target, color)
    .flatMap((square) => chess.moves({ square, verbose: true }))
    .filter((move) => move.to === target && move.captured && (!move.promotion || move.promotion === "q"));
  return captures.sort((a, b) => attackValue(a.piece) - attackValue(b.piece))[0] ?? null;
}

/**
 * What the side to move gains by taking on a square, in pawns, when both sides
 * keep taking with their cheapest piece and stop when it no longer pays.
 * Uses legal moves, so pinned pieces don't count as attackers or defenders.
 */
function captureGain(chess: Chess, target: Square): { gain: number; move: Move; defended: boolean } | null {
  const move = cheapestCapture(chess, target);
  if (!move) return null;
  const promotionGain = move.promotion ? PIECE_VALUES[move.promotion] - PIECE_VALUES.p : 0;
  chess.move(move);
  const reply = captureGain(chess, target);
  chess.undo();
  return {
    gain: PIECE_VALUES[move.captured!] + promotionGain - Math.max(0, reply?.gain ?? 0),
    move,
    defended: reply !== null,
  };
}

/** What the side to move could win right now by taking a piece or giving mate. */
export function findWinnable(fen: string): ThreatReport {
  const chess = new Chess(fen);
  const victim: Color = chess.turn() === "w" ? "b" : "w";
  const pieces: PieceThreat[] = [];

  for (const cell of chess.board().flat()) {
    if (!cell || cell.color !== victim || cell.type === "k") continue;
    const result = captureGain(chess, cell.square);
    if (!result || result.gain < 1) continue;
    pieces.push({
      square: cell.square,
      piece: cell.type,
      attackerSquare: result.move.from,
      attacker: result.move.piece,
      loss: result.gain,
      defended: result.defended,
    });
  }

  const mateMove = chess.moves().find((san) => san.endsWith("#")) ?? null;
  return { pieces: pieces.sort((a, b) => b.loss - a.loss), mateMove };
}

/** What the opponent is threatening while it is the player's turn. Null when the player is in check. */
export function findThreats(fen: string): ThreatReport | null {
  const passed = passTurn(fen);
  return passed ? findWinnable(passed) : null;
}

/**
 * The piece a move leaves for the opponent to win, or null when it leaves none.
 * Anything the move itself captured is subtracted, so a fair trade doesn't count.
 */
export function findHungPiece(fen: string, moveSan: string): PieceThreat | null {
  const chess = new Chess(fen);
  const move = chess.move(moveSan);
  const won = move.captured ? PIECE_VALUES[move.captured] : 0;
  const worst = findWinnable(chess.fen()).pieces[0];
  return worst && worst.loss - won >= SERIOUS_LOSS ? worst : null;
}

const describePiece = (piece: PieceSymbol, square: Square) => `${PIECE_NAMES[piece]} on ${square}`;

/** One sentence on why a piece is in danger. */
export function describeThreat(threat: PieceThreat): string {
  const base = `Your ${describePiece(threat.piece, threat.square)} can be taken by the ${describePiece(threat.attacker, threat.attackerSquare)}.`;
  return threat.defended
    ? `${base} You could take back, but you would still lose material.`
    : `${base} Nothing protects it.`;
}
