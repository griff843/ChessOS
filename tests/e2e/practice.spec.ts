import { readFileSync, readdirSync, writeFileSync } from "fs";
import { join } from "path";
import { Chess } from "chess.js";
import type { Page } from "@playwright/test";
import { test, expect, OUT } from "../fixtures";

/** Reads the position off the board. Castling rights don't matter for these tests. */
async function readFen(page: Page, side: "w" | "b"): Promise<string> {
  const pieces: Record<string, string> = Object.fromEntries(
    await page.locator("[data-square]:has([data-piece])").evaluateAll((squares) =>
      squares.map((square) => [
        square.getAttribute("data-square"),
        square.querySelector("[data-piece]")!.getAttribute("data-piece"),
      ])
    )
  );
  const ranks = [8, 7, 6, 5, 4, 3, 2, 1].map((rank) =>
    [..."abcdefgh"]
      .map((file) => {
        const piece = pieces[`${file}${rank}`];
        if (!piece) return "1";
        return piece[0] === "w" ? piece[1].toUpperCase() : piece[1].toLowerCase();
      })
      .join("")
      .replace(/1+/g, (empty) => String(empty.length))
  );
  return `${ranks.join("/")} ${side} - - 0 1`;
}

async function move(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
}

test.describe("Safety check", () => {
  test("a full round asks for the danger first, then a move, and is saved", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/safety");
    const total = Number((await page.getByText(/^Position 1 of/).innerText()).match(/of (\d+)/)![1]);
    expect(total).toBeGreaterThan(2);

    for (let index = 1; index <= total; index++) {
      const intro = await page.getByText(`Position ${index} of ${total}`).innerText();
      const side = intro.includes("white") ? "w" : "b";
      await expect(page.getByRole("heading", { name: "What could your opponent win right now?" })).toBeVisible();
      if (index === 1) {
        // Marking a piece changes the button; the board doesn't move yet.
        const own = page.locator(`[data-square]:has([data-piece^="${side}"]:not([data-piece$="K"]))`).first();
        await own.click();
        await expect(page.getByRole("button", { name: "Check my answer" })).toBeVisible();
        await own.click();
      }
      await page.getByRole("button", { name: "Nothing is in danger" }).click();
      await expect(page.getByRole("heading", { name: "Now make a safe move" })).toBeVisible();

      const [first] = new Chess(await readFen(page, side)).moves({ verbose: true });
      await move(page, first.from, first.to);
      await page.getByRole("button", { name: index < total ? "Next position" : "Finish round" }).click({ timeout: 15_000 });
    }

    await expect(page.getByRole("heading", { name: "Round finished" })).toBeVisible();
    const log = readFileSync(join(OUT, "practice", "safety-log.jsonl"), "utf-8").trim().split("\n");
    expect(log.length).toBeGreaterThanOrEqual(total);

    await page.getByRole("button", { name: "Another round" }).click();
    await expect(page.getByText(/^Position 1 of/)).toBeVisible();
  });
});

test.describe("Win it from here", () => {
  let factsPath: string;
  let original: string;

  test.beforeEach(async ({ page }) => {
    // Opening the page works out the facts; one winning position is then made a short, known one.
    await page.goto("/win-it");
    await expect(page.getByRole("button", { name: "Play the next one" })).toBeVisible();
    const games = join(OUT, "games");
    for (const game of readdirSync(games)) {
      factsPath = join(games, game, "practice-facts.json");
      try {
        original = readFileSync(factsPath, "utf-8");
      } catch {
        continue;
      }
      const saved = JSON.parse(original);
      if (!saved.facts.winningPosition) continue;
      Object.assign(saved.facts.winningPosition, {
        fen: "7k/8/5KQ1/8/8/8/8/8 w - - 0 77", heroColor: "white", leadCp: 1000,
      });
      writeFileSync(factsPath, JSON.stringify(saved));
      return;
    }
    throw new Error("The seed games have no winning position.");
  });

  test.afterEach(() => writeFileSync(factsPath, original));

  test("a move that lets the win slip can be taken back, and checkmate wins", async ({ page, api }) => {
    const { engineReady } = (await api.call("loadImportOverview")) as { engineReady: boolean };
    test.skip(!engineReady, "Needs Stockfish as the opponent.");

    await page.reload();
    await page.getByRole("button", { name: /move 77/ }).click();
    await move(page, "g6", "g8");
    await expect(page.getByRole("heading", { name: "Qg8+ lets the win slip" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Your queen on g8 can be taken by the king on h8.")).toBeVisible();
    await page.getByRole("button", { name: "Take it back" }).click();

    await move(page, "g6", "g7");
    await expect(page.getByRole("heading", { name: "Checkmate, you won" })).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Back to the list" }).click();
    await expect(page.getByRole("button", { name: /move 77/ })).toContainText("Won with take-backs");
  });

  test("stalemate is a draw", async ({ page }) => {
    await page.reload();
    await page.getByRole("button", { name: /move 77/ }).click();
    await move(page, "f6", "f7");
    await expect(page.getByRole("heading", { name: "It ended in a draw" })).toBeVisible({ timeout: 15_000 });
  });
});

test.describe("Report card", () => {
  test("shows the three measures, a focus and past weeks", async ({ page }) => {
    await page.goto("/report");
    await expect(page.getByText("Focus for the next week")).toBeVisible();
    await expect(page.getByText("Pieces left hanging per game")).toBeVisible();
    await expect(page.getByText("Time on moves that went wrong")).toBeVisible();
    await expect(page.getByText("Winning games won").first()).toBeVisible();
    expect(await page.getByRole("row").count()).toBeGreaterThan(1);
  });
});

test.describe("Practice without games", () => {
  for (const [path, title] of [
    ["/safety", "No positions yet"],
    ["/win-it", "No winning positions yet"],
    ["/report", "No games to report on yet"],
  ]) {
    test(`${path} points to the import page`, async ({ page, artifacts }) => {
      await artifacts.backupAndRemove("games");
      await page.goto(path);
      await expect(page.getByText(title)).toBeVisible();
      await expect(page.getByRole("link", { name: "Get my games" })).toHaveAttribute("href", "/import");
    });
  }
});
