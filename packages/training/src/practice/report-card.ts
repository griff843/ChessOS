import type { GameFacts } from "./game-facts";
import { safetyPassed, type SafetyRecord } from "./safety-check";
import type { WinItRecord } from "./win-it";

/** With fewer games than this, a week is too small to judge by itself. */
export const ENOUGH_GAMES = 5;
/** Games used to choose the focus when the week is too small. */
const FOCUS_GAMES = 20;
/** Taking less time than this on moves that went wrong counts as rushing. */
export const RUSHED_SECONDS = 15;

export interface WeekStats {
  /** Monday the week starts on, as YYYY-MM-DD. */
  weekStart: string;
  games: number;
  won: number;
  drawn: number;
  lost: number;
  hungPieces: number;
  /** Null when no games were played. */
  hungPerGame: number | null;
  /** Median seconds spent on moves that turned out to be costly mistakes. */
  costlySeconds: number | null;
  /** Games with a clear, lasting lead. */
  winningGames: number;
  winningGamesWon: number;
  safetyPositions: number;
  safetyPassed: number;
  winItTried: number;
  winItWon: number;
}

export type FocusKey = "safety" | "win_it" | "slow_down" | "keep_going";

export interface ReportFocus {
  key: FocusKey;
  title: string;
  why: string;
  plan: string;
  /** What to aim for next week. */
  goal: string;
}

export interface ReportCard {
  /** The newest week with games. Null when no game has a date. */
  week: WeekStats | null;
  /** The last week with games before that one, for comparison. */
  previous: WeekStats | null;
  /** Newest first, only weeks with games or practice. */
  weeks: WeekStats[];
  isCurrentWeek: boolean;
  smallSample: boolean;
  focus: ReportFocus | null;
}

/** Monday of the local week a moment falls in, as YYYY-MM-DD. */
export function weekStartOf(date: Date): string {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const countHung = (game: GameFacts) => game.costlyMoves.filter((move) => move.hungPiece).length;

function summarize(weekStart: string, games: GameFacts[], safety: SafetyRecord[], winIt: WinItRecord[]): WeekStats {
  const winning = games.filter((game) => game.winningPosition && game.result);
  const hungPieces = games.reduce((sum, game) => sum + countHung(game), 0);
  return {
    weekStart,
    games: games.length,
    won: games.filter((game) => game.result === "won").length,
    drawn: games.filter((game) => game.result === "drawn").length,
    lost: games.filter((game) => game.result === "lost").length,
    hungPieces,
    hungPerGame: games.length ? hungPieces / games.length : null,
    costlySeconds: median(
      games.flatMap((game) => game.costlyMoves.flatMap((move) => (move.seconds === null ? [] : [move.seconds])))
    ),
    winningGames: winning.length,
    winningGamesWon: winning.filter((game) => game.result === "won").length,
    safetyPositions: safety.length,
    safetyPassed: safety.filter(safetyPassed).length,
    winItTried: winIt.length,
    winItWon: winIt.filter((record) => record.outcome === "won").length,
  };
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Choose the one habit that cost the most games. */
export function chooseFocus(games: GameFacts[]): ReportFocus {
  const stats = summarize("", games, [], []);
  const notWonWithHung = games.filter(
    (game) => (game.result === "lost" || game.result === "drawn") && countHung(game) > 0
  ).length;
  const thrownAway = stats.winningGames - stats.winningGamesWon;
  const sample = plural(games.length, "game");

  if (notWonWithHung > 0 && notWonWithHung >= thrownAway) {
    const rate = stats.hungPerGame ?? 0;
    return {
      key: "safety",
      title: "Stop leaving pieces where they can be taken",
      why: `In your last ${sample}, it happened in ${notWonWithHung} you didn't win. Nothing else cost you more games.`,
      plan: "Do one safety check round on at least 5 days. In real games, ask \"what can they take?\" before every move.",
      goal: `Get from ${rate.toFixed(1)} pieces a game to ${(rate * 0.75).toFixed(1)} or fewer.`,
    };
  }
  if (thrownAway > 0) {
    return {
      key: "win_it",
      title: "Finish the games you're winning",
      why: `In your last ${sample}, you were clearly ahead in ${stats.winningGames} and won ${stats.winningGamesWon}.`,
      plan: "Play one \"Win it from here\" position to checkmate on at least 5 days. When you're ahead, trade pieces and keep yours safe.",
      goal: "Win at least 3 out of every 4 games where you're clearly ahead.",
    };
  }
  if (stats.costlySeconds !== null && stats.costlySeconds < RUSHED_SECONDS) {
    return {
      key: "slow_down",
      title: "Take longer on the moves that matter",
      why: `You spent about ${Math.round(stats.costlySeconds)} seconds on the moves that went wrong.`,
      plan: "Do one safety check round on at least 5 days, and count to ten before each capture or attack in real games.",
      goal: `Spend at least ${RUSHED_SECONDS} seconds on those moves.`,
    };
  }
  return {
    key: "keep_going",
    title: "Keep doing what you're doing",
    why: `In your last ${sample}, no single habit cost you games.`,
    plan: "Mix safety check rounds with your regular training sessions, and keep playing.",
    goal: "Play at least 5 games, so the next report has enough to go on.",
  };
}

export function buildReportCard(args: {
  games: GameFacts[];
  safety: SafetyRecord[];
  winIt: WinItRecord[];
  now?: Date;
}): ReportCard {
  const dated = args.games
    .filter((game) => game.playedAt !== null)
    .sort((a, b) => b.playedAt!.localeCompare(a.playedAt!));
  const weekOf = (iso: string) => weekStartOf(new Date(iso));
  const starts = new Set([
    ...dated.map((game) => weekOf(game.playedAt!)),
    ...args.safety.map((record) => weekOf(record.at)),
    ...args.winIt.map((record) => weekOf(record.at)),
  ]);
  const weeks = [...starts].sort().reverse().map((start) =>
    summarize(
      start,
      dated.filter((game) => weekOf(game.playedAt!) === start),
      args.safety.filter((record) => weekOf(record.at) === start),
      args.winIt.filter((record) => weekOf(record.at) === start)
    )
  );
  const [week = null, previous = null] = weeks.filter((entry) => entry.games > 0);
  const smallSample = week !== null && week.games < ENOUGH_GAMES;
  const focusGames = week && !smallSample
    ? dated.filter((game) => weekOf(game.playedAt!) === week.weekStart)
    : dated.slice(0, FOCUS_GAMES);

  return {
    week,
    previous,
    weeks,
    isCurrentWeek: week?.weekStart === weekStartOf(args.now ?? new Date()),
    smallSample,
    focus: week ? chooseFocus(focusGames) : null,
  };
}
