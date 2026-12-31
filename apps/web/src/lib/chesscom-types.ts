export interface ChessComSyncStatus {
  username: string | null;
  state: "idle" | "working" | "done" | "failed";
  message: string | null;
  /** Games added by the latest sync. */
  newGames: number;
  /** Training session built by the latest sync. */
  sessionId: string | null;
  lastSyncedAt: string | null;
}
