import { strict as assert } from "node:assert";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { downloadNewGames, gameFileName, isUsefulGame, isValidUsername, type ChessComGame } from "./chesscom";

const PGN = '[White "Me"]\n[Black "Rival"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 1-0';

function game(id: number, over: Partial<ChessComGame> = {}): ChessComGame {
  return {
    url: `https://www.chess.com/game/live/${id}`, pgn: PGN, rules: "chess", time_class: "rapid",
    end_time: id, white: { username: "Me" }, black: { username: "Rival" }, ...over,
  };
}

const months: Record<string, ChessComGame[]> = {
  "2026/10": Array.from({ length: 50 }, (_, i) => game(100 + i)),
  "2026/11": Array.from({ length: 40 }, (_, i) => game(200 + i)),
  "2026/12": [game(300), game(301, { time_class: "bullet" }), game(302, { rules: "chess960" }), game(303)],
};
const requested: string[] = [];
let server: Server;
let apiUrl: string;

before(async () => {
  server = createServer((req, res) => {
    requested.push(req.url!);
    const path = req.url!.replace("/player/me/games/", "");
    const body = path === "archives"
      ? { archives: Object.keys(months).map((m) => `https://elsewhere.example/pub/player/me/games/${m}`) }
      : months[path] && { games: months[path] };
    res.statusCode = body ? 200 : 404;
    res.end(JSON.stringify(body ?? {}));
  }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

test("first import takes the 60 most recent useful games", async () => {
  const { games, newestGameAt } = await downloadNewGames({ username: "Me", known: new Set(), since: null, apiUrl });
  assert.equal(games.length, 60);
  assert.equal(newestGameAt?.getTime(), 303_000);
  assert.equal(games[0].fileName, "me_vs_Rival_303.pgn");
  assert.equal(games.at(-1)!.fileName, "me_vs_Rival_132.pgn");
  assert.ok(!games.some((g) => /_30[12]\.pgn$/.test(g.fileName)));
});

test("later imports only fetch games since the last one and skip saved games", async () => {
  requested.length = 0;
  const at = (day: string) => Date.parse(`2026-12-${day}T12:00:00Z`) / 1000;
  // 398 was left out by the first import's limit, so it must stay out.
  months["2026/12"] = [
    game(398, { end_time: at("01") }), game(300, { end_time: at("05") }), game(303, { end_time: at("06") }),
  ];
  const { games } = await downloadNewGames({
    username: "me", known: new Set(["me_vs_Rival_300.pgn"]), since: new Date("2026-12-05T12:00:00Z"), apiUrl,
  });
  assert.deepEqual(games.map((g) => g.fileName), ["me_vs_Rival_303.pgn"]);
  assert.deepEqual(requested, ["/player/me/games/archives", "/player/me/games/2026/12"]);
});

test("an unknown player gets a clear message", async () => {
  await assert.rejects(
    downloadNewGames({ username: "nobody", known: new Set(), since: null, apiUrl }),
    /no player with that username/
  );
});

test("file names mark the player's side and are safe", () => {
  assert.equal(gameFileName(game(7, { white: { username: "../x" }, black: { username: "ME" } }), "me"), "me_vs_---x_7.pgn");
  assert.equal(gameFileName(game(7, { url: "https://www.chess.com/" }), "me"), null);
  assert.ok(isValidUsername("griff_8-43"));
  assert.ok(!isValidUsername("a/../b"));
});

test("games without real play are skipped", () => {
  assert.ok(!isUsefulGame(game(1, { pgn: "1. e4 e5 0-1" })));
  assert.ok(!isUsefulGame(game(1, { pgn: `[SetUp "1"]\n${PGN}` })));
  assert.ok(!isUsefulGame(game(1, { pgn: undefined })));
});
