"use server";

import { isValidUsername } from "@/lib/chesscom";
import { loadChessComStatus, startSync } from "@/lib/chesscom-sync";
import type { ChessComSyncStatus } from "@/lib/chesscom-types";

export async function getChessComStatus(): Promise<ChessComSyncStatus> {
  return loadChessComStatus();
}

export async function syncChessComGames(username: string): Promise<ChessComSyncStatus> {
  const name = username.trim();
  if (!isValidUsername(name)) {
    return {
      ...(await loadChessComStatus()),
      state: "failed",
      message: "Enter your Chess.com username. It has only letters, numbers, dashes and underscores.",
    };
  }
  await startSync(name);
  return loadChessComStatus();
}
