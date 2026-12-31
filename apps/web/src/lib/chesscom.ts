/**
 * Chess.com's public games API: read-only, no login, one request at a time.
 * https://www.chess.com/news/view/published-data-api
 */

const DEFAULT_API = "https://api.chess.com/pub";
const REQUEST_TIMEOUT_MS = 20_000;

/** How many recent games the first import brings in. */
export const FIRST_IMPORT_GAMES = 60;

export interface ChessComGame {
  url: string;
  pgn?: string;
  rules: string;
  time_class: string;
  end_time: number;
  white: { username: string };
  black: { username: string };
}

export interface DownloadedGame {
  fileName: string;
  pgn: string;
}

export interface DownloadResult {
  games: DownloadedGame[];
  /** When the most recent useful game ended, saved or not. Null when there was none. */
  newestGameAt: Date | null;
}

export function isValidUsername(username: string): boolean {
  return /^[A-Za-z0-9_-]{2,50}$/.test(username);
}

/** The "<player>_vs_<opponent>_<id>" name is how the rest of the app knows which side is yours. */
export function gameFileName(game: ChessComGame, username: string): string | null {
  const id = game.url.match(/(\d+)\/?$/)?.[1];
  if (!id) return null;
  const isWhite = game.white.username.toLowerCase() === username.toLowerCase();
  const opponent = (isWhite ? game.black : game.white).username.replace(/[^A-Za-z0-9_-]/g, "-");
  return `${username.toLowerCase()}_vs_${opponent}_${id}.pgn`;
}

/** Standard chess with moves in it. Bullet is left out: it is mostly clock mistakes. */
export function isUsefulGame(game: ChessComGame): boolean {
  return (
    game.rules === "chess" &&
    game.time_class !== "bullet" &&
    !!game.pgn &&
    !/^\[(SetUp|FEN) /m.test(game.pgn) &&
    /(^|\s)4\.\s/.test(game.pgn)
  );
}

async function getJson<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": "ChessOS (personal training app)", Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new Error("Couldn't reach Chess.com. Check your internet connection and try again.");
  }
  if (response.status === 404) throw new Error("Chess.com has no player with that username.");
  if (response.status === 429) throw new Error("Chess.com is busy. Wait a minute and try again.");
  if (!response.ok) throw new Error(`Chess.com answered with an error (${response.status}).`);
  return (await response.json()) as T;
}

/**
 * Download games that aren't saved yet, newest first.
 *
 * @param known  File names already saved.
 * @param since  When the newest game from the last import ended. Null fetches
 *               only the most recent games. This is a game's time, not the time
 *               of the import, because Chess.com can list a game hours late.
 */
export async function downloadNewGames(args: {
  username: string;
  known: Set<string>;
  since: Date | null;
  apiUrl?: string;
}): Promise<DownloadResult> {
  const api = args.apiUrl ?? process.env.CHESS_COM_API_URL ?? DEFAULT_API;
  const { archives } = await getJson<{ archives: string[] }>(
    `${api}/player/${args.username.toLowerCase()}/games/archives`
  );
  // Only the "2026/12" part is used, so requests always go to the API host.
  const months = archives
    .map((url) => url.match(/(\d{4}\/\d{2})$/)?.[1])
    .filter((month): month is string => !!month)
    .sort()
    .reverse();
  const sinceMonth = args.since?.toISOString().slice(0, 7).replace("-", "/") ?? null;
  const limit = args.since ? Infinity : FIRST_IMPORT_GAMES;

  const downloaded: DownloadedGame[] = [];
  let seen = 0;
  let newest = 0;
  for (const month of months) {
    if (seen >= limit || (sinceMonth && month < sinceMonth)) break;
    const { games } = await getJson<{ games: ChessComGame[] }>(
      `${api}/player/${args.username.toLowerCase()}/games/${month}`
    );
    for (const game of [...games].sort((a, b) => b.end_time - a.end_time)) {
      if (seen >= limit || (args.since && game.end_time * 1000 < args.since.getTime())) break;
      if (!isUsefulGame(game)) continue;
      const fileName = gameFileName(game, args.username);
      if (!fileName) continue;
      seen += 1;
      newest = Math.max(newest, game.end_time);
      if (!args.known.has(fileName)) downloaded.push({ fileName, pgn: game.pgn! });
    }
  }
  return { games: downloaded, newestGameAt: newest ? new Date(newest * 1000) : null };
}
