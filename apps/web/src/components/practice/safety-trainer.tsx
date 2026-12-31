"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { checkThreats, newSafetyRound, playSafetyMove } from "@/app/actions/practice";
import { StudyBoard } from "@/components/study/study-board";
import type { SafetyCard, SafetyCheckReply, SafetyMoveReply } from "@/lib/practice-types";
import { legalMove } from "@/lib/legal-move";
import { Chess } from "chess.js";
import { PracticeButton } from "./button";

const MARKED = "rgba(251, 191, 36, 0.55)";
const DANGER = "rgba(248, 113, 113, 0.6)";
const ARROW = "rgba(248, 113, 113, 0.9)";

interface Score {
  threatsRight: number;
  movesSafe: number;
  checkSeconds: number;
}

const EMPTY_SCORE: Score = { threatsRight: 0, movesSafe: 0, checkSeconds: 0 };

export function SafetyTrainer({ initial }: { initial: SafetyCard[] }) {
  const [round, setRound] = useState(initial);
  const [index, setIndex] = useState(0);
  const [marks, setMarks] = useState<string[]>([]);
  const [mate, setMate] = useState(false);
  const [check, setCheck] = useState<SafetyCheckReply | null>(null);
  const [result, setResult] = useState<SafetyMoveReply | null>(null);
  const [score, setScore] = useState(EMPTY_SCORE);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const startedAt = useRef(Date.now());
  const checkSeconds = useRef(0);

  const card = round[index];

  function reset() {
    setMarks([]);
    setMate(false);
    setCheck(null);
    setResult(null);
    setError(null);
    startedAt.current = Date.now();
  }

  const secondsSinceStart = () => (Date.now() - startedAt.current) / 1000;

  function toggle(square: string) {
    const piece = new Chess(card.fen).get(square as never);
    if (!piece || piece.type === "k" || piece.color !== card.heroColor[0]) return;
    setMarks((current) =>
      current.includes(square) ? current.filter((entry) => entry !== square) : [...current, square]
    );
  }

  function submitMarks() {
    const seconds = secondsSinceStart();
    start(async () => {
      const reply = await checkThreats(card.id, { squares: marks, mate });
      if (!reply.ok) return setError(reply.error);
      checkSeconds.current = seconds;
      startedAt.current = Date.now();
      setError(null);
      setCheck(reply.data);
      setScore((current) => ({
        ...current,
        threatsRight: current.threatsRight + (reply.data.right ? 1 : 0),
        checkSeconds: current.checkSeconds + seconds,
      }));
    });
  }

  function submitMove(input: string) {
    if (pending || result) return;
    const move = legalMove(card.fen, input);
    if (!move) return;
    const moveSeconds = secondsSinceStart();
    start(async () => {
      const reply = await playSafetyMove({
        id: card.id, marks: { squares: marks, mate }, move, checkSeconds: checkSeconds.current, moveSeconds,
      });
      if (!reply.ok) return setError(reply.error);
      setError(null);
      setResult(reply.data);
      if (reply.data.grade !== "bad") setScore((current) => ({ ...current, movesSafe: current.movesSafe + 1 }));
    });
  }

  function anotherRound() {
    start(async () => {
      const next = await newSafetyRound();
      if (!next.ok) return setError(next.error);
      setRound(next.data);
      setIndex(0);
      setScore(EMPTY_SCORE);
      reset();
    });
  }

  if (!card) {
    return (
      <section className="max-w-xl rounded-xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold text-text-primary">Round finished</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <Row label="Dangers spotted" value={`${score.threatsRight} of ${round.length}`} />
          <Row label="Safe moves" value={`${score.movesSafe} of ${round.length}`} />
          <Row label="Average time looking for danger" value={`${Math.round(score.checkSeconds / round.length)} seconds`} />
        </dl>
        <p className="mt-4 text-sm text-text-secondary">
          In your next real game, ask the same question before every move: what can they take?
        </p>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <PracticeButton primary onClick={anotherRound} disabled={pending}>Another round</PracticeButton>
          <Link href="/report" className="text-sm text-text-secondary hover:text-text-primary">See report card</Link>
        </div>
      </section>
    );
  }

  const colors: Record<string, string> = {};
  if (!result) {
    for (const square of marks) colors[square] = MARKED;
    for (const threat of check?.threats ?? []) colors[threat.square] = DANGER;
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <div className="min-w-0 lg:shrink-0">
        <StudyBoard
          key={card.id}
          fen={result?.fenAfter ?? card.fen}
          sideToMove={card.heroColor}
          heroColor={card.heroColor}
          onMove={submitMove}
          onSquarePick={check ? undefined : toggle}
          disabled={pending || result !== null}
          squareColors={colors}
          arrows={
            check && !result
              ? check.threats.map((threat) => ({
                  startSquare: threat.attackerSquare, endSquare: threat.square, color: ARROW,
                }))
              : []
          }
        />
      </div>

      <section className="max-w-md flex-1 space-y-4" aria-live="polite">
        <p className="text-xs text-text-muted">
          Position {index + 1} of {round.length}. You play {card.heroColor}.
        </p>

        {!check && (
          <>
            <h2 className="text-lg font-semibold text-text-primary">What could your opponent win right now?</h2>
            <p className="text-sm text-text-secondary">
              Imagine it&apos;s their turn. Click each of your pieces they could take and come out ahead.
              Marking a pawn is optional.
            </p>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-text-primary">
              <input type="checkbox" checked={mate} onChange={(event) => setMate(event.target.checked)} className="h-4 w-4 accent-accent" />
              They could checkmate me in one move
            </label>
            <PracticeButton primary onClick={submitMarks} disabled={pending}>
              {marks.length || mate ? "Check my answer" : "Nothing is in danger"}
            </PracticeButton>
          </>
        )}

        {check && (
          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className={check.right ? "text-sm font-semibold text-success" : "text-sm font-semibold text-warning"}>
              {check.right ? "You saw it all" : check.missed.length || check.missedMate ? "You missed something" : "That was safe"}
            </h2>
            <ul className="mt-2 space-y-1.5 text-sm text-text-secondary">
              {check.mateMove && <li>They could checkmate you with {check.mateMove}.</li>}
              {check.threats.map((threat) => <li key={threat.square}>{threat.text}</li>)}
              {check.extra.map((square) => <li key={square}>They can&apos;t win anything on {square}.</li>)}
              {check.extraMate && <li>There is no checkmate in one move.</li>}
              {!check.mateMove && check.threats.length === 0 && <li>None of your pieces can be won right now.</li>}
            </ul>
          </div>
        )}

        {check && !result && (
          <div>
            <h2 className="text-lg font-semibold text-text-primary">Now make a safe move</h2>
            <p className="mt-1 text-sm text-text-secondary">
              Before you let go, check what they could take after it.
            </p>
            {pending && <p className="mt-2 text-sm text-text-muted">Checking your move...</p>}
          </div>
        )}

        {result && (
          <div className="rounded-xl border border-border bg-surface p-4">
            <h2
              className={
                result.grade === "good" ? "text-sm font-semibold text-success"
                  : result.grade === "ok" ? "text-sm font-semibold text-text-primary"
                    : "text-sm font-semibold text-danger"
              }
            >
              {result.moveSan}: {result.grade === "good" ? "good move" : result.grade === "ok" ? "playable, but there was better" : "this costs you"}
            </h2>
            <div className="mt-2 space-y-1.5 text-sm text-text-secondary">
              {result.reason && <p>{result.reason}</p>}
              {result.betterMove && <p>Stronger was {result.betterMove}.</p>}
              {result.gameMove && (
                <p>
                  {result.gameMove === result.moveSan
                    ? "You made the same mistake in the real game."
                    : `In the real game you played ${result.gameMove}, which left a piece hanging.`}
                </p>
              )}
              {!result.checked && <p>Stockfish isn&apos;t available, so only hanging pieces were checked.</p>}
            </div>
            <PracticeButton primary className="mt-4" onClick={() => { setIndex(index + 1); reset(); }}>
              {index + 1 < round.length ? "Next position" : "Finish round"}
            </PracticeButton>
          </div>
        )}

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-text-secondary">{label}</dt>
      <dd className="font-medium text-text-primary">{value}</dd>
    </div>
  );
}
