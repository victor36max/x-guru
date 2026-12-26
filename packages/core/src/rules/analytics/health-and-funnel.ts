import type { AccountPlanTier } from "./monetization.js";

export interface PlanMedianBenchmark {
  readonly planTier: AccountPlanTier;
  readonly medianViewsBaseline: number;
  readonly viewsLabel: string;
  readonly medianEngagementRate: number;
}

export const PLAN_MEDIAN_BENCHMARKS: Readonly<Record<AccountPlanTier, PlanMedianBenchmark>> = {
  free: {
    planTier: "free",
    medianViewsBaseline: 100,
    viewsLabel: "<100",
    medianEngagementRate: 0,
  },
  premium: {
    planTier: "premium",
    medianViewsBaseline: 600,
    viewsLabel: "~600",
    medianEngagementRate: 0.0049,
  },
  premium_plus: {
    planTier: "premium_plus",
    medianViewsBaseline: 1_550,
    viewsLabel: ">1,550",
    medianEngagementRate: 0.0053,
  },
} as const;

export type HealthCheckStepId = "status" | "reach" | "engagement" | "profile_visits" | "follows";
export type HealthStepOutcome = "pass" | "fail" | "skipped_after_first_no";

export interface FiveNumberHealthInput {
  readonly planTier: AccountPlanTier;
  readonly hasPostLabels: boolean;
  readonly hasAccountNotices: boolean;
  readonly medianViewsPerPost: number;
  readonly engagementRate: number;
  readonly receivingNonFollowerReplies: boolean;
  readonly currentWeekProfileVisits: number;
  readonly previousWeekProfileVisits: number;
  readonly currentWeekNewFollowers: number;
  readonly previousWeekNewFollowers: number;
}

export interface HealthStepResult {
  readonly order: 1 | 2 | 3 | 4 | 5;
  readonly id: HealthCheckStepId;
  readonly label: string;
  readonly outcome: HealthStepOutcome;
  readonly detail: string;
  readonly fixAction: string;
}

export interface FiveNumberHealthReport {
  readonly overallHealthy: boolean;
  readonly planBenchmark: PlanMedianBenchmark;
  readonly firstFailingStep: HealthStepResult | undefined;
  readonly steps: readonly HealthStepResult[];
}

interface RawHealthStep {
  readonly order: 1 | 2 | 3 | 4 | 5;
  readonly id: HealthCheckStepId;
  readonly label: string;
  readonly passed: boolean;
  readonly detail: string;
  readonly fixAction: string;
}

function makeRawStep(
  order: 1 | 2 | 3 | 4 | 5,
  id: HealthCheckStepId,
  label: string,
  passed: boolean,
  detail: string,
  fixAction: string,
): RawHealthStep {
  return { order, id, label, passed, detail, fixAction };
}

function buildDistributionHealthSteps(
  input: FiveNumberHealthInput,
  planBenchmark: PlanMedianBenchmark,
): readonly RawHealthStep[] {
  const statusPassed = !input.hasPostLabels && !input.hasAccountNotices;
  const reachPassed =
    input.planTier === "premium_plus"
      ? input.medianViewsPerPost > planBenchmark.medianViewsBaseline
      : input.medianViewsPerPost >= planBenchmark.medianViewsBaseline;
  const engagementPassed =
    input.receivingNonFollowerReplies && input.engagementRate >= planBenchmark.medianEngagementRate;

  return [
    makeRawStep(
      1,
      "status",
      "Labels or notices from X",
      statusPassed,
      statusPassed
        ? "No post labels or account notices detected."
        : "Post label or account notice is active.",
      "Read the label or notice immediately and appeal if wrong.",
    ),
    makeRawStep(
      2,
      "reach",
      "Views per post (plan-adjusted median)",
      reachPassed,
      `Median ${String(input.medianViewsPerPost)} views vs ${input.planTier} baseline (${planBenchmark.viewsLabel}).`,
      "Post more, shorter, from real life.",
    ),
    makeRawStep(
      3,
      "engagement",
      "Engagement rate & non-follower replies",
      engagementPassed,
      `Engagement rate ${(input.engagementRate * 100).toFixed(2)}% (benchmark ${(planBenchmark.medianEngagementRate * 100).toFixed(2)}%), non-follower replies: ${input.receivingNonFollowerReplies ? "yes" : "no"}.`,
      'Reply to everyone and ask "why?".',
    ),
  ];
}

function buildConversionHealthSteps(input: FiveNumberHealthInput): readonly RawHealthStep[] {
  const profilePassed = input.currentWeekProfileVisits > input.previousWeekProfileVisits;
  const followsPassed =
    input.currentWeekNewFollowers > 0 &&
    input.currentWeekNewFollowers > input.previousWeekNewFollowers;

  return [
    makeRawStep(
      4,
      "profile_visits",
      "Profile visits week-over-week",
      profilePassed,
      `Profile visits: ${String(input.currentWeekProfileVisits)} vs ${String(input.previousWeekProfileVisits)} last week.`,
      "Find a format that makes people curious.",
    ),
    makeRawStep(
      5,
      "follows",
      "New followers rising weekly",
      followsPassed,
      `New followers: ${String(input.currentWeekNewFollowers)} vs ${String(input.previousWeekNewFollowers)} last week.`,
      "Rewrite and pin your 4-line intro.",
    ),
  ];
}

function buildRawHealthSteps(
  input: FiveNumberHealthInput,
  planBenchmark: PlanMedianBenchmark,
): readonly RawHealthStep[] {
  return [
    ...buildDistributionHealthSteps(input, planBenchmark),
    ...buildConversionHealthSteps(input),
  ];
}

export function evaluateFiveNumberHealth(input: FiveNumberHealthInput): FiveNumberHealthReport {
  const planBenchmark = PLAN_MEDIAN_BENCHMARKS[input.planTier];
  const rawSteps = buildRawHealthSteps(input, planBenchmark);

  const steps: HealthStepResult[] = [];
  let firstFailingStep: HealthStepResult | undefined;

  for (const raw of rawSteps) {
    let outcome: HealthStepOutcome;
    if (firstFailingStep !== undefined) {
      outcome = "skipped_after_first_no";
    } else if (raw.passed) {
      outcome = "pass";
    } else {
      outcome = "fail";
    }

    const stepResult: HealthStepResult = {
      order: raw.order,
      id: raw.id,
      label: raw.label,
      outcome,
      detail: raw.detail,
      fixAction: raw.fixAction,
    };
    if (outcome === "fail" && firstFailingStep === undefined) {
      firstFailingStep = stepResult;
    }
    steps.push(stepResult);
  }

  return {
    overallHealthy: firstFailingStep === undefined,
    planBenchmark,
    firstFailingStep,
    steps,
  };
}

export interface CoreFunnelRatiosInput {
  readonly impressions: number;
  readonly newFollowers: number;
  readonly profileVisits: number;
  readonly bestPostViews: number;
  readonly bestPostReplies: number;
  readonly bestPostFollowersGained: number;
  readonly postsUnder5k: number;
  readonly totalPosts: number;
  readonly payoutUsd?: number;
}

export interface CoreFunnelRatiosResult {
  readonly followsPer1MImpressions: number;
  readonly followsPer1KImpressions: number;
  readonly profileVisitsPerImpression: number;
  readonly followsPerProfileVisit: number;
  readonly directInFeedFollowsDetected: boolean;
  readonly repliesPerViewBestPost: number;
  readonly followersPerViewBestPost: number;
  readonly missRateUnder5K: number;
  readonly payoutPer1MImpressions: number | undefined;
}

export const CORE_FUNNEL_BENCHMARKS = {
  followsPer1MImpressions: { low: 1_340, high: 1_630 },
  profileVisitsPerImpression: 0.0007,
  followsPerProfileVisit: { low: 1.6, high: 2 },
  repliesPerViewBestPost: 0.0055,
  followersPerViewBestPost: 0.015,
  missRateUnder5K: 0.58,
  payoutPer1MImpressions: 206,
} as const;

export function calculateCoreFunnelRatios(input: CoreFunnelRatiosInput): CoreFunnelRatiosResult {
  const followsPer1MImpressions =
    input.impressions > 0 ? input.newFollowers / (input.impressions / 1_000_000) : 0;
  const followsPer1KImpressions =
    input.impressions > 0 ? input.newFollowers / (input.impressions / 1_000) : 0;
  const profileVisitsPerImpression =
    input.impressions > 0 ? input.profileVisits / input.impressions : 0;
  const followsPerProfileVisit =
    input.profileVisits > 0 ? input.newFollowers / input.profileVisits : 0;
  const repliesPerViewBestPost =
    input.bestPostViews > 0 ? input.bestPostReplies / input.bestPostViews : 0;
  const followersPerViewBestPost =
    input.bestPostViews > 0 ? input.bestPostFollowersGained / input.bestPostViews : 0;
  const missRateUnder5K = input.totalPosts > 0 ? input.postsUnder5k / input.totalPosts : 0;
  const payoutPer1MImpressions =
    input.payoutUsd !== undefined && input.impressions > 0
      ? input.payoutUsd / (input.impressions / 1_000_000)
      : undefined;

  return {
    followsPer1MImpressions,
    followsPer1KImpressions,
    profileVisitsPerImpression,
    followsPerProfileVisit,
    directInFeedFollowsDetected: followsPerProfileVisit > 1,
    repliesPerViewBestPost,
    followersPerViewBestPost,
    missRateUnder5K,
    payoutPer1MImpressions,
  };
}
