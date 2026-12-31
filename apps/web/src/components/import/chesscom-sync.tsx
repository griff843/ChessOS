"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { getChessComStatus, syncChessComGames } from "@/app/actions/chesscom";
import type { ChessComSyncStatus } from "@/lib/chesscom-types";
import { formatRelativeDate } from "@/lib/utils";

const POLL_MS = 3000;

interface ChessComSyncProps {
  initial: ChessComSyncStatus;
  /** Data from before the scoring fix will be set aside on the next run. */
  willArchive: boolean;
}

export function ChessComSync({ initial, willArchive }: ChessComSyncProps) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [username, setUsername] = useState(initial.username ?? "");
  const [starting, start] = useTransition();
  const working = status.state === "working" || starting;

  useEffect(() => {
    if (status.state !== "working") return;
    const timer = setTimeout(async () => {
      try {
        const next = await getChessComStatus();
        setStatus(next);
        if (next.state !== "working") router.refresh();
      } catch {
        // The server may be restarting; a new object triggers the next poll.
        setStatus((current) => ({ ...current }));
      }
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [status, router]);

  return (
    <section className="mb-6 rounded-2xl border border-border bg-surface p-5" aria-labelledby="chesscom-heading">
      <h2 id="chesscom-heading" className="text-base font-semibold text-text-primary">
        Get my Chess.com games
      </h2>
      <p className="mt-1 max-w-xl text-sm text-text-secondary">
        Brings in your new games, finds your mistakes, and builds a training session from them.
        The first time covers your last 60 games and can take 10 to 20 minutes.
      </p>
      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          start(async () => setStatus(await syncChessComGames(username)));
        }}
      >
        <label className="text-xs text-text-muted">
          Chess.com username
          <input
            name="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            required
            disabled={working}
            className="mt-1 block w-56 rounded-xl border border-border-subtle bg-surface-elevated px-3 py-2.5 text-sm text-text-primary"
          />
        </label>
        <button
          type="submit"
          disabled={working}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-50"
        >
          {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {working ? "Working..." : "Get my games"}
        </button>
        {status.state === "done" && status.sessionId && (
          <Link
            href={`/training/session/${status.sessionId}`}
            className="inline-flex items-center rounded-xl border border-accent/30 bg-accent-muted px-4 py-2.5 text-sm font-medium text-accent"
          >
            Start training
          </Link>
        )}
      </form>
      <div role="status" className="mt-3 text-sm">
        {status.message && (
          <p className={status.state === "failed" ? "text-danger" : "text-text-primary"}>{status.message}</p>
        )}
        {working && (
          <p className="mt-1 text-xs text-text-muted">You can use the rest of the app while this runs. Keep Chess OS itself open.</p>
        )}
      </div>
      {willArchive && !working && (
        <p className="mt-3 text-xs text-warning">
          Your earlier sessions and progress were built on wrong mistake labels. The next run moves them to
          out/archive and starts fresh. Nothing is deleted.
        </p>
      )}
      {!working && status.lastSyncedAt && (
        <p className="mt-2 text-xs text-text-muted">Last checked {formatRelativeDate(status.lastSyncedAt)}</p>
      )}
    </section>
  );
}
