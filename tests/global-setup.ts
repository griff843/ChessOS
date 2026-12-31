import { execFileSync } from "child_process";
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from "fs";
import { createRequire } from "module";
import { join, resolve } from "path";
import { pathToFileURL } from "url";
import type { FullConfig } from "@playwright/test";
import { completeGeneratedSession } from "./play-session";
import { E2E_DATA_DIR, E2E_OUT_DIR, E2E_PGN_DIR } from "./e2e-paths";

const ROOT = resolve(__dirname, "..");

/** Sessions the specs open by name. Both hold ten "find the move" exercises. */
const NAMED_SESSIONS = ["session-175c3f4f", "session-33cecce1"];

function runScript(path: string): void {
  const tsx = pathToFileURL(createRequire(join(ROOT, "package.json")).resolve("tsx")).href;
  try {
    execFileSync(process.execPath, ["--import", tsx, join(ROOT, path)], {
      cwd: ROOT,
      stdio: "pipe",
      env: {
        ...process.env,
        CHESS_OS_OUT_DIR: E2E_OUT_DIR,
        PGN_DIR: E2E_PGN_DIR,
        // The web modules import through the "@/" alias defined in this tsconfig.
        TSX_TSCONFIG_PATH: join(ROOT, "apps/web/tsconfig.json"),
      },
    });
  } catch (error) {
    const { stdout, stderr } = error as { stdout?: Buffer; stderr?: Buffer };
    throw new Error(`${path} failed:\n${stdout ?? ""}\n${stderr ?? ""}`);
  }
}

function createNamedSession(name: string): void {
  const sessions = join(E2E_OUT_DIR, "sessions");
  const before = new Set(readdirSync(E2E_OUT_DIR).includes("sessions") ? readdirSync(sessions) : []);
  runScript("apps/worker/src/generate-session.ts");
  const created = readdirSync(sessions).find((entry) => !before.has(entry));
  if (!created) throw new Error("generate-session made no session");

  cpSync(join(sessions, created), join(sessions, name), { recursive: true });
  rmSync(join(sessions, created), { recursive: true });
  const file = join(sessions, name, "study-session.json");
  writeFileSync(file, readFileSync(file, "utf-8").replaceAll(created, name));
}

/** Plays one session, missing two moves, so progress, history and insights have data. */
async function studyOneSession(call: (action: string, params?: object) => Promise<any>) {
  const sessionId = NAMED_SESSIONS[0];
  const startedAt = new Date().toISOString();
  const { exercises } = await call("loadSessionData", { sessionId });
  const rawAttempts = [];
  for (const exercise of exercises) {
    const missed = exercise.index < 2;
    const { valid, attempt, error } = await call("submitMove", {
      sessionId,
      exerciseIndex: exercise.index,
      moveInput: missed ? exercise.playedMoveSan : exercise.bestMoveSan,
    });
    if (!valid) throw new Error(`Seed answer rejected: ${error}`);
    rawAttempts.push({ ...exercise, ...attempt, timestamp: new Date().toISOString() });
  }
  await call("completeSession", { sessionId, rawAttempts, startedAt });
}

export default async function globalSetup(config: FullConfig): Promise<void> {
  rmSync(E2E_DATA_DIR, { recursive: true, force: true });
  runScript("tests/seed/build-seed.ts");
  runScript("apps/worker/src/run-ablation.ts");
  NAMED_SESSIONS.forEach(createNamedSession);

  const baseURL = config.projects[0].use.baseURL;
  const call = async (action: string, params: object = {}) => {
    const response = await fetch(`${baseURL}/api/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...params }),
    });
    const result = await response.json();
    if (!response.ok || result.success === false) {
      throw new Error(`Seeding with ${action} failed: ${result.error ?? response.status}`);
    }
    return result;
  };
  await studyOneSession(call);
  // Two more, planned by the app, so there is an objective and an intervention history.
  await completeGeneratedSession({ call });
  await completeGeneratedSession({ call });
  await call("refreshInsights");
}
