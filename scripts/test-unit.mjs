// Runs every *.test.ts under packages/ and apps/ (no engine or browser needed).
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP = new Set(["node_modules", "dist"]);

function findTests(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".") || SKIP.has(entry.name)) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return findTests(path);
    return entry.name.endsWith(".test.ts") ? [path] : [];
  });
}

const files = ["packages", "apps"].flatMap((dir) => findTests(join(root, dir)));
if (files.length === 0) {
  console.error("No unit tests found.");
  process.exit(1);
}

const tsx = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
const result = spawnSync(process.execPath, ["--import", tsx, "--test", ...files], {
  cwd: root,
  stdio: "inherit",
  // The web tests import through the "@/" alias defined in this tsconfig.
  env: { ...process.env, TSX_TSCONFIG_PATH: join(root, "apps/web/tsconfig.json") },
});
process.exit(result.status ?? 1);
