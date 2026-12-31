"use client";

import { useState, useTransition } from "react";
import { Chess } from "chess.js";
import { useRouter } from "next/navigation";
import type { WinItOutcome } from "@chess-os/training";
import { keepPlayingWinIt, playWinIt, stopWinIt } from "@/app/actions/practice";
import { StudyBoard } from "@/components/study/study-board";
import { Badge } from "@/components/ui/badge";
import { legalMove } from "@/lib/legal-move";
import type { WinItEntry, WinItReply } from "@/lib/practice-types";
import { PracticeButton } from "./button";

const STATUS = {
  new: { label: "Not tried", variant: "muted" },
  not_yet: { label: "Not won yet", variant: "warning" },
  won_with_help: { label: "Won with take-backs", variant: "info" },
  won: { label: "Won", variant: "success" },
} as const;

const GAME_RESULT = { won: "you won", lost: "you lost", drawn: "you drew" } as const;

const OUTCOME: Record<WinItOutcome, { title: string; text: string }> = {
  won: { title: "Checkmate, you won", text: "That's how to finish a winning game." },
  drawn: { title: "It ended in a draw", text: "When you're far ahead, check that your opponent still has a legal move before you play." },
  lost: { title: "You were checkmated", text: "Check what they threaten before each move, even when you're winning." },
  gave_up: { title: "Stopped", text: "You can try this one again whenever you like." },
};

function leadLabel(leadCp: number): { label: string; variant: "success" | "warning" | "danger" } {
  if (leadCp >= 300) return { label: "You're winning", variant: "success" };
  if (leadCp >= 150) return { label: "You're still ahead", variant: "warning" };
  return { label: "The win has slipped", variant: "danger" };
}

const pawns = (cp: number) => (cp >= 1000 ? "10 or more pawns" : `${(cp / 100).toFixed(1)} pawns`);

export function WinItPractice({ positions }: { positions: WinItEntry[] }) {
  const router = useRouter();
  const [playing, setPlaying] = useState<WinItEntry | null>(null);
  const [attempt, setAttempt] = useState(0);

  if (playing) {
    return (
      <WinItGame
        key={`${playing.id}#${attempt}`}
        position={playing}
        onRestart={() => setAttempt(attempt + 1)}
        onExit={() => { setPlaying(null); router.refresh(); }}
      />
    );
  }

  const won = positions.filter((position) => position.status === "won").length;
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <PracticeButton primary onClick={() => setPlaying(positions[0])}>Play the next one</PracticeButton>
        <p className="text-sm text-text-secondary">{won} of {positions.length} won without a take-back</p>
      </div>
      <ul className="overflow-hidden rounded-xl border border-border bg-surface">
        {positions.map((position) => (
          <li key={position.id} className="border-b border-border-subtle last:border-b-0">
            <button
              type="button"
              onClick={() => setPlaying(position)}
              className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-left text-sm transition-colors hover:bg-surface-hover"
            >
              <span className="text-text-primary">
                {pawns(position.leadCp)} ahead as {position.heroColor}, move {position.fen.split(" ")[5]}
                {position.gameResult && (
                  <span className="text-text-secondary"> ({GAME_RESULT[position.gameResult]} the real game)</span>
                )}
              </span>
              <Badge variant={STATUS[position.status].variant}>{STATUS[position.status].label}</Badge>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface Ply {
  uci: string;
  san: string;
}

function WinItGame({ position, onRestart, onExit }: { position: WinItEntry; onRestart: () => void; onExit: () => void }) {
  const [plies, setPlies] = useState<Ply[]>([]);
  const [fen, setFen] = useState(position.fen);
  const [lead, setLead] = useState<number | null>(position.leadCp);
  const [slip, setSlip] = useState<WinItReply["slip"]>(null);
  const [takebacks, setTakebacks] = useState(0);
  const [outcome, setOutcome] = useState<WinItOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const uciMoves = (list: Ply[]) => list.map((ply) => ply.uci);

  function fenAfter(list: Ply[]): string {
    const chess = new Chess(position.fen);
    for (const ply of list) chess.move(ply.san);
    return chess.fen();
  }

  function showReply(before: Ply[], reply: Pick<WinItReply, "opponent" | "outcome">) {
    if (reply.opponent) {
      setPlies([...before, { uci: reply.opponent.uci, san: reply.opponent.san }]);
      setFen(reply.opponent.fenAfter);
    }
    setOutcome(reply.outcome);
  }

  function play(input: string) {
    if (pending || slip || outcome) return;
    const move = legalMove(fen, input);
    if (!move) return;
    const before = plies;
    const previousFen = fen;
    const chess = new Chess(fen);
    const { san } = chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
    const after = [...before, { uci: move, san }];
    // Shown at once; the engine's answer follows.
    setFen(chess.fen());
    setPlies(after);
    setError(null);
    start(async () => {
      const reply = await playWinIt({ id: position.id, moves: uciMoves(before), move, takebacks });
      if (!reply.ok) {
        setError(reply.error);
        setPlies(before);
        setFen(previousFen);
        return;
      }
      if (reply.data.leadCp !== null) setLead(reply.data.leadCp);
      setSlip(reply.data.slip);
      showReply(after, reply.data);
    });
  }

  function takeBack() {
    const before = plies.slice(0, -1);
    setPlies(before);
    setFen(fenAfter(before));
    setTakebacks(takebacks + 1);
    setSlip(null);
    setLead(null);
  }

  function keepPlaying() {
    start(async () => {
      const reply = await keepPlayingWinIt({ id: position.id, moves: uciMoves(plies), takebacks });
      if (!reply.ok) return setError(reply.error);
      setError(null);
      setSlip(null);
      showReply(plies, reply.data);
    });
  }

  function giveUp() {
    if (plies.length === 0) return onExit();
    start(async () => {
      const reply = await stopWinIt({ id: position.id, moves: uciMoves(plies), takebacks });
      if (!reply.ok) return setError(reply.error);
      setSlip(null);
      setOutcome("gave_up");
    });
  }

  const last = plies.at(-1)?.uci;
  const firstMove = Number(position.fen.split(" ")[5]);
  const blackStarts = position.heroColor === "black";

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <div className="min-w-0 lg:shrink-0">
        <StudyBoard
          fen={fen}
          sideToMove={position.heroColor}
          heroColor={position.heroColor}
          onMove={play}
          disabled={pending || slip !== null || outcome !== null}
          highlightSquares={last ? { from: last.slice(0, 2), to: last.slice(2, 4) } : undefined}
        />
      </div>

      <section className="max-w-md flex-1 space-y-4" aria-live="polite">
        {outcome ? (
          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className={outcome === "won" ? "text-lg font-semibold text-success" : "text-lg font-semibold text-text-primary"}>
              {OUTCOME[outcome].title}
            </h2>
            <p className="mt-1 text-sm text-text-secondary">{OUTCOME[outcome].text}</p>
            {outcome === "won" && takebacks > 0 && (
              <p className="mt-1 text-sm text-text-secondary">
                You took back {takebacks} move{takebacks === 1 ? "" : "s"}. Try it once more without.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <PracticeButton primary onClick={onExit}>Back to the list</PracticeButton>
              <PracticeButton onClick={onRestart}>Play it again</PracticeButton>
            </div>
          </div>
        ) : slip ? (
          <div className="rounded-xl border border-warning/30 bg-surface p-4">
            <h2 className="text-lg font-semibold text-warning">{plies.at(-1)?.san} lets the win slip</h2>
            <div className="mt-1 space-y-1 text-sm text-text-secondary">
              {slip.reason && <p>{slip.reason}</p>}
              <p>Take it back and look for a safer way to stay ahead.</p>
            </div>
            <details className="mt-3 text-sm text-text-secondary">
              <summary className="cursor-pointer">Show the better move</summary>
              <p className="mt-1 text-text-primary">{slip.betterMove ?? "Not available"}</p>
            </details>
            <div className="mt-4 flex flex-wrap gap-3">
              <PracticeButton primary onClick={takeBack} disabled={pending}>Take it back</PracticeButton>
              <PracticeButton onClick={keepPlaying} disabled={pending}>Keep playing</PracticeButton>
            </div>
          </div>
        ) : (
          <div>
            <h2 className="text-lg font-semibold text-text-primary">
              {pending ? "Stockfish is thinking..." : `Your move, you play ${position.heroColor}`}
            </h2>
            <p className="mt-1 text-sm text-text-secondary">Play until checkmate. Keep your pieces safe and trade when you can.</p>
            {lead !== null && <div className="mt-3"><Badge variant={leadLabel(lead).variant}>{leadLabel(lead).label}</Badge></div>}
          </div>
        )}

        {plies.length > 0 && (
          <ol className="flex max-h-48 flex-wrap gap-x-3 gap-y-1 overflow-y-auto rounded-xl border border-border bg-surface p-4 text-sm text-text-secondary" aria-label="Moves">
            {plies.map((ply, index) => {
              const offset = index + (blackStarts ? 1 : 0);
              const number = firstMove + Math.floor(offset / 2);
              const prefix = offset % 2 === 0 ? `${number}. ` : index === 0 ? `${number}... ` : "";
              return <li key={index}>{prefix}{ply.san}</li>;
            })}
          </ol>
        )}

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {!outcome && (
          <button type="button" onClick={giveUp} disabled={pending} className="text-sm text-text-muted hover:text-text-primary disabled:opacity-50">
            {plies.length === 0 ? "Back to the list" : "Stop this one"}
          </button>
        )}
      </section>
    </div>
  );
}
