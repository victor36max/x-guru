import { DAY_MS } from "./resurrection.js";

export type AccountPlanTier = "free" | "premium" | "premium_plus";

export const ELIGIBLE_CREATOR_STUDIO_PLANS: readonly AccountPlanTier[] = [
  "premium",
  "premium_plus",
] as const;

export const CREATOR_STUDIO_MIN_VERIFIED_FOLLOWERS = 500;
export const CREATOR_STUDIO_MIN_VERIFIED_IMPRESSIONS_90D = 500_000;
export const CREATOR_STUDIO_WINDOW_DAYS = 90;
export const CREATOR_STUDIO_MIN_AGE_YEARS = 18;
export const CREATOR_STUDIO_RETRY_WAIT_DAYS = 42;
export const CREATOR_STUDIO_MAX_APPEALS = 1;
export const QUALIFIED_IMPRESSION_MIN_VIEWPORT_PERCENT = 50;

export interface CreatorStudioReadinessInput {
  readonly planTier: AccountPlanTier;
  readonly subscriptionActive: boolean;
  readonly verifiedFollowers: number;
  readonly verifiedHomeTimelineOriginalImpressions90d: number;
  readonly replyImpressions90d?: number;
  readonly ageYears: number;
  readonly eligibleCountry: boolean;
  readonly originalPostsOnly: boolean;
  readonly identityCheckCompleted?: boolean;
  readonly payoutAccountConnected?: boolean;
  readonly appealUsed?: boolean;
  readonly lastRejectionAtMs?: number;
}

export interface CreatorStudioRetryTracker {
  readonly hasPriorRejection: boolean;
  readonly canAppeal: boolean;
  readonly retryEligibleAtMs: number | undefined;
  readonly daysUntilRetry: number;
  readonly canReapplyNow: boolean;
}

export interface CreatorStudioReadinessResult {
  readonly meetsAllBars: boolean;
  readonly canApplyNow: boolean;
  readonly checks: {
    readonly hasEligiblePaidPlan: boolean;
    readonly meetsFollowersBar: boolean;
    readonly meetsImpressionsBar: boolean;
    readonly meetsAgeRequirement: boolean;
    readonly meetsCountryRequirement: boolean;
    readonly meetsOriginalityRequirement: boolean;
  };
  readonly progress: {
    readonly followersPercent: number;
    readonly followersRemaining: number;
    readonly impressionsPercent: number;
    readonly impressionsRemaining: number;
    readonly excludedReplyImpressions90d: number;
  };
  readonly dayZeroPaperwork: {
    readonly identityCheckCompleted: boolean;
    readonly payoutAccountConnected: boolean;
    readonly paperworkReady: boolean;
  };
  readonly retryTracker: CreatorStudioRetryTracker;
  readonly blockingReasons: readonly string[];
}

export interface PayoutPeriodInput {
  readonly periodLabel: string;
  readonly payoutUsd: number;
  readonly impressions: number;
  readonly qualifiedImpressions?: number;
}

export interface PayoutPeriodMetrics {
  readonly periodLabel: string;
  readonly payoutUsd: number;
  readonly impressions: number;
  readonly payoutPer1MImpressions: number;
  readonly payoutPer1MQualifiedImpressions: number | undefined;
  readonly payoutChangePercent: number | undefined;
  readonly impressionsChangePercent: number | undefined;
  readonly ratePer1MChangePercent: number | undefined;
  readonly divergentDropDetected: boolean;
}

export interface PayoutVolatilityAnalysis {
  readonly periods: readonly PayoutPeriodMetrics[];
  readonly totalPayoutUsd: number;
  readonly totalImpressions: number;
  readonly blendedPayoutPer1M: number;
  readonly minPayoutPer1M: number;
  readonly maxPayoutPer1M: number;
  readonly volatilityRatio: number;
  readonly hasDivergentDrop: boolean;
}

export function isEligibleCreatorStudioPlan(planTier: AccountPlanTier): boolean {
  return planTier === "premium" || planTier === "premium_plus";
}

function buildRetryTracker(
  input: CreatorStudioReadinessInput,
  nowMs: number,
): CreatorStudioRetryTracker {
  const hasPriorRejection = input.lastRejectionAtMs !== undefined;
  const retryEligibleAtMs =
    input.lastRejectionAtMs === undefined
      ? undefined
      : input.lastRejectionAtMs + CREATOR_STUDIO_RETRY_WAIT_DAYS * DAY_MS;
  const remainingMs = retryEligibleAtMs === undefined ? 0 : Math.max(0, retryEligibleAtMs - nowMs);
  return {
    hasPriorRejection,
    canAppeal: hasPriorRejection && input.appealUsed !== true,
    retryEligibleAtMs,
    daysUntilRetry: Math.ceil(remainingMs / DAY_MS),
    canReapplyNow: retryEligibleAtMs === undefined || nowMs >= retryEligibleAtMs,
  };
}

function collectBlockingReasons(
  input: CreatorStudioReadinessInput,
  checks: CreatorStudioReadinessResult["checks"],
  retryTracker: CreatorStudioRetryTracker,
): readonly string[] {
  const reasons: string[] = [];
  if (!checks.hasEligiblePaidPlan) {
    reasons.push("Requires an active paid X subscription (Premium or higher).");
  }
  if (!checks.meetsFollowersBar) {
    reasons.push(
      `Needs ${String(CREATOR_STUDIO_MIN_VERIFIED_FOLLOWERS - input.verifiedFollowers)} more verified followers (bar: 500).`,
    );
  }
  if (!checks.meetsImpressionsBar) {
    reasons.push(
      `Needs ${String(CREATOR_STUDIO_MIN_VERIFIED_IMPRESSIONS_90D - input.verifiedHomeTimelineOriginalImpressions90d)} more verified Home Timeline original impressions in 90d (replies excluded).`,
    );
  }
  if (!checks.meetsAgeRequirement) {
    reasons.push("Creator must be 18 or older.");
  }
  if (!checks.meetsCountryRequirement) {
    reasons.push("Account must be in an eligible country.");
  }
  if (!checks.meetsOriginalityRequirement) {
    reasons.push("Only original posts qualify (copies and light edits do not earn).");
  }
  if (retryTracker.hasPriorRejection && !retryTracker.canReapplyNow) {
    reasons.push(
      `In 42-day cooldown after rejection (${String(retryTracker.daysUntilRetry)} day(s) remaining).`,
    );
  }
  return reasons;
}

function buildReadinessProgress(
  input: CreatorStudioReadinessInput,
): CreatorStudioReadinessResult["progress"] {
  const fBar = CREATOR_STUDIO_MIN_VERIFIED_FOLLOWERS;
  const iBar = CREATOR_STUDIO_MIN_VERIFIED_IMPRESSIONS_90D;
  return {
    followersPercent: Math.min(100, (input.verifiedFollowers / fBar) * 100),
    followersRemaining: Math.max(0, fBar - input.verifiedFollowers),
    impressionsPercent: Math.min(
      100,
      (input.verifiedHomeTimelineOriginalImpressions90d / iBar) * 100,
    ),
    impressionsRemaining: Math.max(0, iBar - input.verifiedHomeTimelineOriginalImpressions90d),
    excludedReplyImpressions90d: input.replyImpressions90d ?? 0,
  };
}

export function evaluateCreatorStudioReadiness(
  input: CreatorStudioReadinessInput,
  nowMs: number,
): CreatorStudioReadinessResult {
  const checks = {
    hasEligiblePaidPlan: input.subscriptionActive && isEligibleCreatorStudioPlan(input.planTier),
    meetsFollowersBar: input.verifiedFollowers >= CREATOR_STUDIO_MIN_VERIFIED_FOLLOWERS,
    meetsImpressionsBar:
      input.verifiedHomeTimelineOriginalImpressions90d >=
      CREATOR_STUDIO_MIN_VERIFIED_IMPRESSIONS_90D,
    meetsAgeRequirement: input.ageYears >= CREATOR_STUDIO_MIN_AGE_YEARS,
    meetsCountryRequirement: input.eligibleCountry,
    meetsOriginalityRequirement: input.originalPostsOnly,
  };
  const retryTracker = buildRetryTracker(input, nowMs);
  const meetsAllBars = Object.values(checks).every(Boolean);
  const identityCheckCompleted = input.identityCheckCompleted === true;
  const payoutAccountConnected = input.payoutAccountConnected === true;

  return {
    meetsAllBars,
    canApplyNow: meetsAllBars && retryTracker.canReapplyNow,
    checks,
    progress: buildReadinessProgress(input),
    dayZeroPaperwork: {
      identityCheckCompleted,
      payoutAccountConnected,
      paperworkReady: identityCheckCompleted && payoutAccountConnected,
    },
    retryTracker,
    blockingReasons: collectBlockingReasons(input, checks, retryTracker),
  };
}

function computePercentChange(current: number, previous: number | undefined): number | undefined {
  return previous !== undefined && previous > 0
    ? ((current - previous) / previous) * 100
    : undefined;
}

function buildPayoutPeriodMetrics(
  current: PayoutPeriodInput,
  previous: PayoutPeriodMetrics | undefined,
): PayoutPeriodMetrics {
  const payoutPer1MImpressions =
    current.impressions > 0 ? current.payoutUsd / (current.impressions / 1_000_000) : 0;
  const payoutPer1MQualifiedImpressions =
    current.qualifiedImpressions !== undefined && current.qualifiedImpressions > 0
      ? current.payoutUsd / (current.qualifiedImpressions / 1_000_000)
      : undefined;
  const payoutChangePercent = computePercentChange(current.payoutUsd, previous?.payoutUsd);
  const impressionsChangePercent = computePercentChange(current.impressions, previous?.impressions);
  return {
    periodLabel: current.periodLabel,
    payoutUsd: current.payoutUsd,
    impressions: current.impressions,
    payoutPer1MImpressions,
    payoutPer1MQualifiedImpressions,
    payoutChangePercent,
    impressionsChangePercent,
    ratePer1MChangePercent: computePercentChange(
      payoutPer1MImpressions,
      previous?.payoutPer1MImpressions,
    ),
    divergentDropDetected:
      payoutChangePercent !== undefined &&
      impressionsChangePercent !== undefined &&
      impressionsChangePercent > 0 &&
      payoutChangePercent < 0,
  };
}

export function calculatePayoutVolatility(
  payouts: readonly PayoutPeriodInput[],
): PayoutVolatilityAnalysis {
  const periods: PayoutPeriodMetrics[] = [];
  let totalPayoutUsd = 0;
  let totalImpressions = 0;
  let minPayoutPer1M = Number.POSITIVE_INFINITY;
  let maxPayoutPer1M = 0;
  let hasDivergentDrop = false;

  for (const current of payouts) {
    const metrics = buildPayoutPeriodMetrics(current, periods.at(-1));
    periods.push(metrics);
    totalPayoutUsd += current.payoutUsd;
    totalImpressions += current.impressions;
    if (metrics.payoutPer1MImpressions > 0 && metrics.payoutPer1MImpressions < minPayoutPer1M) {
      minPayoutPer1M = metrics.payoutPer1MImpressions;
    }
    if (metrics.payoutPer1MImpressions > maxPayoutPer1M) {
      maxPayoutPer1M = metrics.payoutPer1MImpressions;
    }
    if (metrics.divergentDropDetected) {
      hasDivergentDrop = true;
    }
  }

  const normalizedMin = Number.isFinite(minPayoutPer1M) ? minPayoutPer1M : 0;
  return {
    periods,
    totalPayoutUsd,
    totalImpressions,
    blendedPayoutPer1M: totalImpressions > 0 ? totalPayoutUsd / (totalImpressions / 1_000_000) : 0,
    minPayoutPer1M: normalizedMin,
    maxPayoutPer1M,
    volatilityRatio: normalizedMin > 0 ? maxPayoutPer1M / normalizedMin : 0,
    hasDivergentDrop,
  };
}
