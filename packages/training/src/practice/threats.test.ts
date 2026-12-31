import { strict as assert } from "node:assert";
import { test } from "node:test";
import { describeThreat, findHungPiece, findThreats } from "./threats";

const squares = (fen: string) => findThreats(fen)?.pieces.map((piece) => `${piece.square}:${piece.loss}`);

test("an unprotected piece under attack is a threat", () => {
  const threats = findThreats("4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1");
  assert.equal(threats?.pieces.length, 1);
  assert.equal(describeThreat(threats!.pieces[0]), "Your knight on e4 can be taken by the pawn on d5. Nothing protects it.");
});

test("a protected piece is only in danger from something cheaper", () => {
  // Rook takes a protected knight: the opponent would lose 5 for 3.
  assert.deepEqual(squares("4k3/8/8/4r3/4N3/3P4/8/4K3 w - - 0 1"), []);
  // Pawn takes a protected knight: 3 for 1.
  assert.deepEqual(squares("4k3/8/8/3p4/4N3/3P4/8/4K3 w - - 0 1"), ["e4:2"]);
});

test("a pinned attacker can't take", () => {
  // The knight on e5 is pinned to its king by the rook on e1.
  assert.deepEqual(squares("4k3/8/8/4n3/2B5/8/8/K3R3 w - - 0 1"), []);
});

test("mate in one is reported, and nothing is when the player is in check", () => {
  assert.equal(findThreats("4r1k1/8/8/8/8/8/5PPP/6K1 w - - 0 1")?.mateMove, "Re1#");
  assert.equal(findThreats("4k3/8/8/8/8/8/4r3/4K3 w - - 0 1"), null);
});

test("a move hangs a piece only when it loses more than it won", () => {
  // Knight walks onto a square a pawn attacks.
  assert.equal(findHungPiece("4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1", "Ne5")?.square, "e5");
  // Knight takes a knight and is taken back: a fair trade.
  assert.equal(findHungPiece("4k3/8/3p4/4n3/8/5N2/8/4K3 w - - 0 1", "Nxe5"), null);
  // Losing just a pawn doesn't count.
  assert.equal(findHungPiece("4k3/8/3p4/8/5P2/8/8/4K3 w - - 0 1", "Kd2"), null);
});
