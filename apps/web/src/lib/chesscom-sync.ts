import { existsSync } from "fs";
import { mkdir, readdir, rename, writeFile } from "fs/promises";
import { join } from "path";
import { atomicWriteFile } from "@chess-os/db";
import { runImportAnalysis } from "@/app/actions/import-analysis";
import { generateNewSession, refreshInsights } from "@/app/actions/generation";
import { downloadNewGames } from "./chesscom";
import type { ChessComSyncStatus } from "./chesscom-types";
import { getImportAnalysisOverview, getImportSourceDir } from "./import-analysis";
import { OUT } from "./paths";
import { loadJsonSafe } from "./safe-parse";

const STATUS_PATH = join(OUT, "import", "chesscom.json");

// One sync per server, even when Next loads this module more than once.
const holder = globalThis as typeof globalThis & { __chessOsSyncActive?: boolean };

const IDLE: ChessComSyncStatus = {
  username: null, state: "idle", message: null, newGames: 0, sessionId: null, lastSyncedAt: null,
};

async function save(status: ChessComSyncStatus): Promise<void> {
  await atomicWriteFile(STATUS_PATH, JSON.stringify(status, null, 2));
}

export async function loadChessComStatus(): Promise<ChessComSyncStatus> {
  const stored = await loadJsonSafe<ChessComSyncStatus>(STATUS_PATH);
  const status = stored.ok ? stored.data : { ...IDLE };
  status.username ??= process.env.CHESS_OS_PLAYER_NAME?.trim() || null;

  if (status.state === "working") {
    if (!holder.__chessOsSyncActive) {
      return { ...status, state: "failed", message: "This was interrupted. Start it again; finished games are kept." };
    }
    const analysis = (await getImportAnalysisOverview()).lastAnalysis;
    const running = analysis?.status === "running"
      ? analysis.steps.find((step) => step.status === "running")
      : undefined;
    if (running?.detail) return { ...status, message: running.detail };
  }
  return status;
}

async function runSync(username: string, previous: ChessComSyncStatus): Promise<void> {
  const samePlayer = previous.username?.toLowerCase() === username.toLowerCase();
  const lastSyncedAt = samePlayer ? previous.lastSyncedAt : null;
  const newestGameAt = samePlayer ? (previous.newestGameAt ?? null) : null;
  let status: ChessComSyncStatus = {
    username, state: "working", message: "Getting your games from Chess.com", newGames: 0,
    sessionId: null, lastSyncedAt, newestGameAt, sessionPending: previous.sessionPending,
  };
  const update = async (change: Partial<ChessComSyncStatus>) => {
    status = { ...status, ...change };
    await save(status);
  };

  try {
    await update({});
    const startedAt = new Date().toISOString();
    const dir = getImportSourceDir();
    await mkdir(dir, { recursive: true });
    const { games, newestGameAt: newest } = await downloadNewGames({
      username,
      known: new Set(await readdir(dir)),
      since: newestGameAt ? new Date(newestGameAt) : null,
    });
    for (const game of games) {
      const target = join(dir, game.fileName);
      if (existsSync(target)) continue;
      await writeFile(`${target}.part`, game.pgn, "utf-8");
      await rename(`${target}.part`, target);
    }
    await update({
      newGames: games.length,
      lastSyncedAt: startedAt,
      newestGameAt: newest?.toISOString() ?? newestGameAt,
      // Saved before the analysis, so a stop at any later point is picked up next time.
      sessionPending: true,
      message: "Looking for mistakes in your games",
    });

    const analysis = await runImportAnalysis();
    if (!analysis.success) throw new Error(analysis.message);

    if (!analysis.didRun && !previous.sessionPending) {
      await update({ state: "done", sessionPending: false, message: "You're up to date. There are no new games." });
      return;
    }

    await update({ message: "Building your training session" });
    const session = await generateNewSession("hero");
    if (!session.success) throw new Error(session.error ?? "Couldn't build a training session.");
    // The session is usable without these, so a failure here isn't a failed sync.
    const insights = await refreshInsights();
    if (!insights.success) console.warn(`[chesscom] insights not refreshed: ${insights.error}`);
    await update({
      state: "done",
      sessionPending: false,
      sessionId: session.sessionId,
      message:
        games.length > 0
          ? `Added ${games.length} new game${games.length === 1 ? "" : "s"}. Your training session is ready.`
          : "Your games are analyzed. Your training session is ready.",
    });
  } catch (error) {
    await update({
      state: "failed",
      message: error instanceof Error ? error.message : "Something went wrong.",
    });
  }
}

/** Start in the background. Returns false when a sync is already running. */
export async function startSync(username: string): Promise<boolean> {
  if (holder.__chessOsSyncActive) return false;
  holder.__chessOsSyncActive = true;
  try {
    const previous = await loadChessComStatus();
    await save({ ...previous, username, state: "working", message: "Getting your games from Chess.com", sessionId: null,
      ...(previous.username?.toLowerCase() === username.toLowerCase() ? {} : { lastSyncedAt: null, newestGameAt: null }) });
    void runSync(username, previous).finally(() => {
      holder.__chessOsSyncActive = false;
    });
    return true;
  } catch (error) {
    holder.__chessOsSyncActive = false;
    throw error;
  }
}
