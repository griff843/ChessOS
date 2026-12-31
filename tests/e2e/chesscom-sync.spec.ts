import { createServer, type Server } from "http";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { test, expect, OUT } from "../fixtures";

/** Stands in for Chess.com at the address playwright.config.ts gives the app. */
const PORT = 4555;
// A seed game, sent as if it had just been played against someone new.
const PGN = readFileSync(
  join(__dirname, "..", "seed", "games", "griff843_vs_Sample02_2026.02.11.pgn"),
  "utf-8"
).replace("Sample02", "NewOpponent");

function chessCom(): Server {
  const game = {
    url: "https://www.chess.com/game/live/900000001",
    pgn: PGN,
    rules: "chess",
    time_class: "rapid",
    end_time: Math.floor(Date.now() / 1000),
    white: { username: "griff843" },
    black: { username: "NewOpponent" },
  };
  return createServer((request, response) => {
    const url = request.url ?? "";
    response.setHeader("Content-Type", "application/json");
    if (!url.includes("/player/griff843/")) {
      response.statusCode = 404;
      response.end("{}");
    } else if (url.endsWith("/archives")) {
      const month = new Date().toISOString().slice(0, 7).replace("-", "/");
      response.end(JSON.stringify({ archives: [`http://127.0.0.1:${PORT}/pub/player/griff843/games/${month}`] }));
    } else {
      response.end(JSON.stringify({ games: [game] }));
    }
  });
}

test.describe("Get my Chess.com games", () => {
  let server: Server;
  test.beforeAll(async () => {
    server = chessCom();
    await new Promise<void>((resolve) => server.listen(PORT, "127.0.0.1", resolve));
  });
  test.afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  test("a wrong username says so", async ({ page }) => {
    await page.goto("/import");
    await page.getByLabel("Chess.com username").fill("no_such_player");
    await page.getByRole("button", { name: "Get my games" }).click();
    await expect(page.getByText("Chess.com has no player with that username.")).toBeVisible({ timeout: 15_000 });
  });

  test("new games are analyzed into a session, and a second run finds nothing new", async ({ page, api }) => {
    const { engineReady } = (await api.call("loadImportOverview")) as { engineReady: boolean };
    test.skip(!engineReady, "Needs Stockfish to analyze the new game.");
    test.setTimeout(120_000);

    await page.goto("/import");
    await page.getByLabel("Chess.com username").fill("griff843");
    await page.getByRole("button", { name: "Get my games" }).click();
    await expect(page.getByText("Added 1 new game. Your training session is ready.")).toBeVisible({ timeout: 90_000 });

    await page.getByRole("button", { name: "Get my games" }).click();
    await expect(page.getByText("You're up to date. There are no new games.")).toBeVisible({ timeout: 15_000 });
  });

  test("a sync that stopped before building the session builds it next time", async ({ page, api, artifacts }) => {
    const { engineReady } = (await api.call("loadImportOverview")) as { engineReady: boolean };
    test.skip(!engineReady, "Analysis checks for Stockfish first.");
    const status = await artifacts.readJson<object>("import/chesscom.json");
    writeFileSync(
      join(OUT, "import", "chesscom.json"),
      JSON.stringify({ ...status, state: "working", sessionPending: true })
    );

    await page.goto("/import");
    await expect(page.getByText(/This was interrupted/)).toBeVisible();
    await page.getByRole("button", { name: "Get my games" }).click();
    await expect(page.getByText("Your games are analyzed. Your training session is ready.")).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole("link", { name: "Start training" })).toBeVisible();
  });

  test("the new game is listed", async ({ page, api }) => {
    const { engineReady } = (await api.call("loadImportOverview")) as { engineReady: boolean };
    test.skip(!engineReady, "Needs Stockfish to analyze the new game.");
    await page.goto("/games");
    await expect(page.getByText(/NewOpponent/).first()).toBeVisible();
  });
});
