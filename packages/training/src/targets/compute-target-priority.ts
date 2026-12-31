/**
 * Compute training target priority.
 *
 * Formula:
 *   targetPriority =
 *       criticalityScore × W_CRIT      (composite position score from M5A)
 *     + costSeverity     × W_LABEL     (how much the move cost)
 *     + evalTension      × W_TENSION   (positions near equality)
 *     + phaseWeight      × W_PHASE     (middlegame complexity boost)
 *
 * Weights:
 *   W_CRIT    = 0.20
 *   W_LABEL   = 0.60
 *   W_TENSION = 0.10
 *   W_PHASE   = 0.10
 *
 * Cost is measured in win chance lost, not centipawns: dropping a rook at +9
 * barely matters, dropping it at +1 usually loses the game. It carries most of
 * the weight because fixing the moves that lose games is the point of training.
 *
 * Range: [0, 1]. Higher = more valuable for training.
 */

import type { ChessColor } from "@chess-os/chess-core";
import type { GamePhase, MistakeLabel } from "@chess-os/classifier";
import { winChance } from "../grading/eval-loss-bands";
import type { TargetPriorityFactors } from "./types";

const W_CRIT = 0.20;
const W_LABEL = 0.60;
const W_TENSION = 0.10;
const W_PHASE = 0.10;

/** Losing this many points of win chance (0-100) counts as the maximum cost. */
const FULL_COST_POINTS = 40;

/** Fallback for positions stored without a move score. */
const LABEL_SEVERITY: Record<MistakeLabel, number> = {
  blunder: 1.0,
  mistake: 0.7,
  inaccuracy: 0.4,
  best_or_ok: 0.1,
};

/**
 * Points of win chance the mover gave up.
 *
 * @param evalCp   Score before the move, White's perspective
 * @param swingCp  Centipawns lost by the mover
 */
export function winChanceLost(evalCp: number, swingCp: number, mover: ChessColor): number {
  const before = mover === "white" ? evalCp : -evalCp;
  return Math.max(0, winChance(before) - winChance(before - swingCp));
}

const PHASE_WEIGHTS: Record<GamePhase, number> = {
  opening: 0.3,
  middlegame: 1.0,
  endgame: 0.7,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function evalTension(evalCp: number): number {
  return 1 - clamp01(Math.abs(evalCp) / 300);
}

/**
 * Compute the training target priority for a position.
 */
export function computeTargetPriority(
  criticalityScore: number,
  actualLabel: MistakeLabel,
  evalCp: number,
  phase: GamePhase,
  costPoints?: number
): { priority: number; factors: TargetPriorityFactors } {
  const criticalityComponent = clamp01(criticalityScore) * W_CRIT;
  const severity =
    costPoints === undefined
      ? LABEL_SEVERITY[actualLabel] ?? 0.1
      : clamp01(costPoints / FULL_COST_POINTS);
  const labelSeverityComponent = severity * W_LABEL;
  const tensionComponent = evalTension(evalCp) * W_TENSION;
  const phaseComponent = (PHASE_WEIGHTS[phase] ?? 0.5) * W_PHASE;

  const priority =
    criticalityComponent +
    labelSeverityComponent +
    tensionComponent +
    phaseComponent;

  return {
    priority,
    factors: {
      criticalityComponent,
      labelSeverityComponent,
      tensionComponent,
      phaseComponent,
    },
  };
}
