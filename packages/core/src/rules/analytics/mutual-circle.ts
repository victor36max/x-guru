export const CIRCLE_OF_50_TARGET = 50;
export const MUTUAL_REPLY_WEIGHT = 20;
export const NON_MUTUAL_REPLY_WEIGHT = 5;
export const MUTUAL_REPLY_WEIGHT_MULTIPLIER = 4;
export const LOW_MUTUAL_DENSITY_MIN_FOLLOWING = 20;
export const LOW_MUTUAL_DENSITY_THRESHOLD = 0.25;

export interface MutualCircleInput {
  readonly mutualCount: number;
  readonly followingCount?: number;
  readonly activeWeeklyMutuals?: number;
}

export interface MutualCircleEvaluation {
  readonly mutualCount: number;
  readonly target: typeof CIRCLE_OF_50_TARGET;
  readonly remaining: number;
  readonly progressPct: number;
  readonly reachedTarget: boolean;
  readonly activeWeeklyMutuals: number;
  readonly mutualReplyWeight: typeof MUTUAL_REPLY_WEIGHT;
  readonly nonMutualReplyWeight: typeof NON_MUTUAL_REPLY_WEIGHT;
  readonly mutualReplyWeightMultiplier: typeof MUTUAL_REPLY_WEIGHT_MULTIPLIER;
  readonly followingCount: number | null;
  readonly mutualDensityRatio: number | null;
  readonly lowMutualDensityWarning: string | null;
  readonly guidance: string;
}

export function evaluateMutualCircle(input: MutualCircleInput): MutualCircleEvaluation {
  const mutualCount = Math.max(0, Math.floor(input.mutualCount));
  const activeWeeklyMutuals = Math.max(
    0,
    Math.min(mutualCount, Math.floor(input.activeWeeklyMutuals ?? mutualCount)),
  );
  const remaining = Math.max(0, CIRCLE_OF_50_TARGET - mutualCount);
  const progressPct = Math.min(100, Math.round((mutualCount / CIRCLE_OF_50_TARGET) * 100));
  const reachedTarget = mutualCount >= CIRCLE_OF_50_TARGET;

  const followingCount =
    input.followingCount !== undefined && Number.isFinite(input.followingCount)
      ? Math.max(0, Math.floor(input.followingCount))
      : null;
  const mutualDensityRatio =
    followingCount !== null && followingCount > 0 ? mutualCount / followingCount : null;

  const lowMutualDensityWarning =
    followingCount !== null &&
    followingCount >= LOW_MUTUAL_DENSITY_MIN_FOLLOWING &&
    mutualDensityRatio !== null &&
    mutualDensityRatio < LOW_MUTUAL_DENSITY_THRESHOLD
      ? `Low mutual density (${String(mutualCount)} mutuals out of ${String(followingCount)} following — ${String(Math.round(mutualDensityRatio * 100))}%). Small accounts stall by following famous accounts who never follow back; build a Circle of 50 peer mutuals for 4x reply weight (20 vs 5).`
      : null;

  const guidance = reachedTarget
    ? "Circle of 50 Mutuals reached. Keep replying to weekly-active peer mutuals to lock in the 4x reply weight (20 vs 5)."
    : `${String(remaining)} more peer mutual${remaining === 1 ? "" : "s"} to reach your Circle of 50. Mutual replies carry 4x weight (20 vs 5) in X's ranking algorithm.`;

  return {
    mutualCount,
    target: CIRCLE_OF_50_TARGET,
    remaining,
    progressPct,
    reachedTarget,
    activeWeeklyMutuals,
    mutualReplyWeight: MUTUAL_REPLY_WEIGHT,
    nonMutualReplyWeight: NON_MUTUAL_REPLY_WEIGHT,
    mutualReplyWeightMultiplier: MUTUAL_REPLY_WEIGHT_MULTIPLIER,
    followingCount,
    mutualDensityRatio,
    lowMutualDensityWarning,
    guidance,
  };
}
