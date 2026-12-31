export interface ChessComSyncStatus {
  username: string | null;
  state: "idle" | "working" | "done" | "failed";
  message: string | null;
  /** Games added by the latest sync. */
  newGames: number;
  /** Training session built by the latest sync. */
  sessionId: string | null;
  lastSyncedAt: string | null;
  /** When the newest imported game ended. Later syncs only fetch games after it. */
  newestGameAt?: string | null;
  /** Games were analyzed but their training session isn't built yet, so the next sync builds it. */
  sessionPending?: boolean;
}
