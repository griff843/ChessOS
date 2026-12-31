import {
  createEngine,
  measureMove,
  type AnalysisEngine,
  type CreateEngineOptions,
  type MoveMeasurement,
} from "../../../../packages/engine/src/index";

const IDLE_SHUTDOWN_MS = 2 * 60 * 1000;

/** How far the practice opponent looks ahead. Its strength is capped separately. */
const OPPONENT_DEPTH = 10;

interface EngineState {
  engine: Promise<AnalysisEngine> | null;
  queue: Promise<unknown>;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

// Kept on globalThis so hot reloads in development reuse the engine processes.
const holder = globalThis as typeof globalThis & { __chessOsEngines?: Record<string, EngineState> };
const states = (holder.__chessOsEngines ??= {});

async function shutDown(state: EngineState): Promise<void> {
  const engine = state.engine;
  state.engine = null;
  await engine?.then((running) => running.quit?.()).catch(() => {});
}

/**
 * Run one job on a named engine, starting it when needed. Jobs on the same
 * engine run one at a time. Returns null when the engine is not available.
 */
function withEngine<T>(
  name: string,
  options: CreateEngineOptions,
  job: (engine: AnalysisEngine) => Promise<T>
): Promise<T | null> {
  const state = (states[name] ??= { engine: null, queue: Promise.resolve(), idleTimer: null });
  const run = async (): Promise<T | null> => {
    if (state.idleTimer) clearTimeout(state.idleTimer);
    try {
      state.engine ??= createEngine({ mode: "stockfish", ...options });
      return await job(await state.engine);
    } catch (error) {
      // No engine, or it stopped responding: drop it so the next move retries.
      console.warn(`[study] engine not used: ${error instanceof Error ? error.message : error}`);
      await shutDown(state);
      return null;
    } finally {
      state.idleTimer = setTimeout(() => void shutDown(state), IDLE_SHUTDOWN_MS);
      state.idleTimer.unref?.();
    }
  };
  const next = state.queue.then(run);
  state.queue = next.catch(() => {});
  return next;
}

/**
 * Ask Stockfish how good a move is. Returns null when the engine is not
 * available, so callers can say the move was not checked.
 */
export function checkMove(fen: string, moveUci: string): Promise<MoveMeasurement | null> {
  return withEngine("checker", {}, (engine) => measureMove(engine, fen, moveUci));
}

/** The practice opponent's move, in UCI, at Stockfish's weakest rated level. */
export function opponentMove(fen: string): Promise<string | null> {
  return withEngine("opponent", { limitStrength: true }, async (engine) =>
    (await engine.analyzePosition({ fen, depth: OPPONENT_DEPTH })).bestLine.move
  );
}
