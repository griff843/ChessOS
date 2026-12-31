import { tierFromMeasuredMove, winChance } from "../grading/eval-loss-bands";
import { COSTLY_POINTS, type SafetyKind, type SafetyPosition } from "./game-facts";
import { SERIOUS_LOSS, type PieceThreat, type ThreatReport } from "./threats";

export const SAFETY_ROUND_SIZE = 10;
/** At most this many positions per round are the player's own slips, so "nothing" is often the answer. */
const HUNG_PER_ROUND = 5;

/** How the move held up: good, playable but clearly not best, or it gives something away. */
export type SafetyMoveGrade = "good" | "ok" | "bad";

/** One finished position, as saved in the practice log. */
export interface SafetyRecord {
  at: string;
  positionId: string;
  kind: SafetyKind;
  threatsRight: boolean;
  moveGrade: SafetyMoveGrade;
  checkSeconds: number;
  moveSeconds: number;
}

export interface ThreatMarks {
  squares: string[];
  mate: boolean;
}

export interface ThreatCheckResult {
  right: boolean;
  /** Pieces in real danger that weren't marked. */
  missed: PieceThreat[];
  /** Marked squares where nothing can be won. */
  extra: string[];
  missedMate: boolean;
  extraMate: boolean;
}

/** Compare the player's marks with the real threats. A pawn in danger may be marked but doesn't have to be. */
export function gradeThreatMarks(threats: ThreatReport, marks: ThreatMarks): ThreatCheckResult {
  const marked = new Set(marks.squares);
  const missed = threats.pieces.filter((piece) => piece.loss >= SERIOUS_LOSS && !marked.has(piece.square));
  const extra = [...marked].filter((square) => !threats.pieces.some((piece) => piece.square === square));
  const missedMate = threats.mateMove !== null && !marks.mate;
  const extraMate = threats.mateMove === null && marks.mate;
  return { right: !missed.length && !extra.length && !missedMate && !extraMate, missed, extra, missedMate, extraMate };
}

/**
 * Grade the move that follows the check. Without engine scores, only a piece
 * left where it can be won counts against it.
 */
export function gradeSafetyMove(
  measured: { bestCp: number; moveCp: number } | null,
  hungPiece: PieceThreat | null
): SafetyMoveGrade {
  if (!measured) return hungPiece ? "bad" : "good";
  if (tierFromMeasuredMove(measured.bestCp, measured.moveCp) === "acceptable") return "good";
  return winChance(measured.bestCp) - winChance(measured.moveCp) >= COSTLY_POINTS ? "bad" : "ok";
}

export const safetyPassed = (record: Pick<SafetyRecord, "threatsRight" | "moveGrade">): boolean =>
  record.threatsRight && record.moveGrade !== "bad";

function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/**
 * Pick a round: positions not seen yet first, then ones missed last time, then
 * the ones seen longest ago. The order is mixed so it gives nothing away.
 */
export function selectSafetyRound(
  positions: SafetyPosition[],
  log: SafetyRecord[],
  random: () => number = Math.random
): SafetyPosition[] {
  const last = new Map(log.map((record) => [record.positionId, record]));
  const priority = (position: SafetyPosition): string => {
    const record = last.get(position.id);
    if (!record) return "0";
    return `${safetyPassed(record) ? "2" : "1"}${record.at}`;
  };
  const queue = (...kinds: SafetyKind[]) =>
    shuffle(positions.filter((position) => kinds.includes(position.kind)), random).sort((a, b) =>
      priority(a) < priority(b) ? -1 : priority(a) > priority(b) ? 1 : 0
    );

  const hung = queue("hung");
  const threatened = queue("threatened");
  const quiet = queue("quiet");
  const round = hung.splice(0, HUNG_PER_ROUND);
  while (round.length < SAFETY_ROUND_SIZE && (threatened.length || quiet.length)) {
    round.push(...threatened.splice(0, 1));
    if (round.length < SAFETY_ROUND_SIZE) round.push(...quiet.splice(0, 1));
  }
  round.push(...hung.splice(0, SAFETY_ROUND_SIZE - round.length));
  return shuffle(round, random);
}
