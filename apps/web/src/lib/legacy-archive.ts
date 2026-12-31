import { cp, mkdir, readdir, rename, rm, writeFile } from "fs/promises";
import { existsSync } from "fs";
import { join } from "path";
import { OUT } from "./paths";

/**
 * Everything derived from move scores. Repertoire drills and proof bundles
 * don't depend on scores, so they stay where they are.
 */
const SCORE_DERIVED_DIRS = [
  "games", "datasets", "intelligence", "exercises", "models", "sessions", "results",
  "progress", "dashboard", "coach", "curriculum", "learning", "concepts", "openings",
  "objective", "strategic", "patterns",
];

/** True when every analyzed game is from before analyses recorded how they were scored. */
export async function hasLegacyAnalysis(): Promise<boolean> {
  const gamesDir = join(OUT, "games");
  const entries = await readdir(gamesDir, { withFileTypes: true }).catch(() => []);
  const has = (file: string) =>
    entries.some((entry) => entry.isDirectory() && existsSync(join(gamesDir, entry.name, file)));
  return has("training-dataset.json") && !has("analysis-meta.json");
}

async function moveDir(from: string, to: string): Promise<void> {
  try {
    await rename(from, to);
  } catch (error) {
    // Windows refuses to rename a folder while something has a file in it open.
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES" && code !== "EXDEV") throw error;
    await cp(from, to, { recursive: true, errorOnExist: true, force: false });
    await rm(from, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/**
 * Set aside data built on the old, wrong move scores so it can't mix with new
 * results. Nothing is deleted. Returns the archive folder, or null when there
 * was nothing to move.
 */
export async function archiveLegacyAnalysis(now = new Date()): Promise<string | null> {
  if (!(await hasLegacyAnalysis())) return null;

  const stamp = now.toISOString().slice(0, 19).replace(/:/g, "-");
  const target = join(OUT, "archive", `${stamp}-before-scoring-fix`);
  await mkdir(target, { recursive: true });
  await writeFile(
    join(target, "README.txt"),
    [
      "Sessions, progress and analyses made before Chess OS read engine scores correctly.",
      "Many of their mistake labels are wrong, so the app no longer uses them.",
      "To go back: stop the app and move these folders back into out/.",
      "",
    ].join("\n"),
    "utf-8"
  );

  // "games" goes last: it is what marks the data as legacy, so an interrupted run resumes.
  const dirs = [...SCORE_DERIVED_DIRS.filter((dir) => dir !== "games"), "games"];
  for (const dir of dirs) {
    if (existsSync(join(OUT, dir))) await moveDir(join(OUT, dir), join(target, dir));
  }
  return target;
}
