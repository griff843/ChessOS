import { Chess } from "chess.js";

/** A board move ("e2e4", "e7e8q") as UCI, or null when it isn't legal, such as a piece dropped off the board. */
export function legalMove(fen: string, input: string): string | null {
  try {
    const move = new Chess(fen).move({ from: input.slice(0, 2), to: input.slice(2, 4), promotion: input[4] });
    return move.from + move.to + (move.promotion ?? "");
  } catch {
    return null;
  }
}
