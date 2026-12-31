import { mkdir, readFile, writeFile } from "fs/promises";
import { join } from "path";
import { test, expect, OUT } from "../fixtures";

const SESSION_ID = "session-e4a1e4a1";

interface Grade {
  attempt: { isCorrect: boolean; gradingTier: string; evalLossCp: number | null };
}

test.describe("Moves as good as the engine's choice", () => {
  test.beforeAll(async () => {
    const dir = join(OUT, "sessions", SESSION_ID);
    await mkdir(dir, { recursive: true });
    const session = JSON.parse(
      await readFile(join(OUT, "sessions", "session-175c3f4f", "study-session.json"), "utf-8")
    );
    session.sessionId = SESSION_ID;
    // The starting position, where e4 and d4 are equally good. The stored best
    // move belongs to another position, so only the engine can accept them.
    session.exercises[0] = {
      ...session.exercises[0],
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      sideToMove: "white",
    };
    await writeFile(join(dir, "study-session.json"), JSON.stringify(session));
  });

  test("an equally good move is correct and a poor one is not", async ({ api }) => {
    const { engineReady } = (await api.call("loadImportOverview")) as { engineReady: boolean };
    test.skip(!engineReady, "Needs Stockfish to compare moves.");
    const play = async (moveInput: string) =>
      ((await api.call("submitMove", { sessionId: SESSION_ID, exerciseIndex: 0, moveInput })) as Grade).attempt;

    expect(await play("e4")).toMatchObject({ isCorrect: true, gradingTier: "acceptable" });
    expect(await play("d4")).toMatchObject({ isCorrect: true, gradingTier: "acceptable" });
    expect(await play("g4")).toMatchObject({ isCorrect: false });
  });
});
