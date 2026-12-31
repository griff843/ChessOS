import { join } from "path";

/**
 * The browser tests keep all their data here, never in the real out/ or
 * data/pgn/. global-setup.ts deletes and rebuilds this folder on every run.
 */
export const E2E_DATA_DIR = join(__dirname, "..", ".e2e");
export const E2E_OUT_DIR = join(E2E_DATA_DIR, "out");
export const E2E_PGN_DIR = join(E2E_DATA_DIR, "data", "pgn");
