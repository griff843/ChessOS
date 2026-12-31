import {
  createEngine,
  measureMove,
  type AnalysisEngine,
  type MoveMeasurement,
} from "../../../../packages/engine/src/index";

const IDLE_SHUTDOWN_MS = 2 * 60 * 1000;

interface CheckerState {
  engine: Promise<AnalysisEngine> | null;
  queue: Promise<unknown>;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

// Kept on globalThis so hot reloads in development reuse one engine process.
const holder = globalThis as typeof globalThis & { __chessOsMoveChecker?: CheckerState };
const state: CheckerState = (holder.__chessOsMoveChecker ??= {
  engine: null,
  queue: Promise.resolve(),
  idleTimer: null,
});

async function shutDown(): Promise<void> {
  const engine = state.engine;
  state.engine = null;
  await engine?.then((running) => running.quit?.()).catch(() => {});
}

async function runCheck(fen: string, moveUci: string): Promise<MoveMeasurement | null> {
  if (state.idleTimer) clearTimeout(state.idleTimer);
  try {
    state.engine ??= createEngine({ mode: "stockfish" });
    return await measureMove(await state.engine, fen, moveUci);
  } catch (error) {
    // No engine, or it stopped responding: drop it so the next move retries.
    console.warn(`[study] move not checked: ${error instanceof Error ? error.message : error}`);
    await shutDown();
    return null;
  } finally {
    state.idleTimer = setTimeout(() => void shutDown(), IDLE_SHUTDOWN_MS);
    state.idleTimer.unref?.();
  }
}

/**
 * Ask Stockfish how good a move is. Returns null when the engine is not
 * available, so callers can say the move was not checked.
 * Checks run one at a time because they share one engine process.
 */
export function checkMove(fen: string, moveUci: string): Promise<MoveMeasurement | null> {
  const next = state.queue.then(() => runCheck(fen, moveUci));
  state.queue = next.catch(() => {});
  return next;
}
