import { join, resolve } from "path";

function getProjectRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 10; i++) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require("fs").accessSync(join(dir, "pnpm-workspace.yaml"));
      return dir;
    } catch {
      dir = join(dir, "..");
    }
  }
  return join(process.cwd(), "..", "..");
}

export const ROOT = getProjectRoot();
export const OUT = join(ROOT, "out");

/** Folder with the games to learn from. PGN_DIR overrides it. */
export function getPgnDir(): string {
  const configured = process.env.PGN_DIR?.trim();
  return configured ? resolve(configured) : join(ROOT, "data", "pgn");
}
