# Training Target Contract

## TrainingTargetType

```typescript
type TrainingTargetType =
  | "blunder"         // actualLabel === "blunder"
  | "mistake"         // actualLabel === "mistake"
  | "inaccuracy"      // actualLabel === "inaccuracy"
  | "critical_test";  // actualLabel === "best_or_ok" AND predictedRisk >= 0.4
```

## TrainingTarget

```typescript
interface TrainingTarget {
  gameId: string;
  positionId: string;
  ply: number;
  moveSan: string;
  mover: ChessColor;          // "white" | "black"
  fen: string;
  evalCp: number;
  phase: GamePhase;            // "opening" | "middlegame" | "endgame"
  actualLabel: MistakeLabel;   // "best_or_ok" | "inaccuracy" | "mistake" | "blunder"
  targetType: TrainingTargetType;
  predictedRisk: number;       // P(mistake_or_worse) from production-safe tree
  criticalityScore: number;    // composite score from M5A formula
  criticalityFactors: CriticalityFactors;
  targetPriority: number;      // training value score [0, 1]
  priorityFactors: TargetPriorityFactors;
  rank: number;                // 1-indexed within game
}
```

## TrainingTargetsResult

```typescript
interface TrainingTargetsResult {
  gameId: string;
  totalPositions: number;     // all positions in game
  totalCandidates: number;    // positions that passed selection filter
  topN: number;               // max targets requested
  targets: TrainingTarget[];
  scoringConfig: {
    excludedFeatures: string[];   // ["moverIsBlack"]
    productionSafe: boolean;      // true
  };
  generatedAt: string;         // ISO 8601
}
```

## Selection Criteria

1. All positions with `actualLabel` in `{inaccuracy, mistake, blunder}` are candidates
2. Positions with `actualLabel === "best_or_ok"` qualify only if `predictedRisk >= 0.4`
3. Errors that cost less than 3 points of win chance are skipped
4. Candidates are ranked by `targetPriority` descending
5. Top N selected (default N = 10). When `heroColor` is known, each side gets its own top N

## Priority Formula

```
targetPriority =
    criticalityScore × 0.20
  + costSeverity     × 0.60
  + evalTension      × 0.10
  + phaseWeight      × 0.10
```

Cost severity: win chance lost by the move, in points, divided by 40 and capped at 1. `priorityFactors.labelSeverityComponent` holds this component. Positions without a stored move score fall back to blunder=1.0, mistake=0.7, inaccuracy=0.4, best_or_ok=0.1.

## Production Scoring

All scoring uses Config B tree (trained without `moverIsBlack`) per M5B decision. Feature exclusion is enforced by `PRODUCTION_EXCLUDED_FEATURES = ["moverIsBlack"]`.
