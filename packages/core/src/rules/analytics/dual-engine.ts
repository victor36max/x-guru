export const SPIKE_LOW_CONVERSION_MIN_VIEWS = 50_000;
// 0.05% follow rate threshold
export const SPIKE_LOW_CONVERSION_MAX_FOLLOW_RATE = 0.0005;

export const BENCHMARK_REACH_FOLLOW_RATE = 65 / 1_000_000;
export const BENCHMARK_CONVERSION_FOLLOW_RATE = 445 / 74_000;
export const BENCHMARK_CONVERSION_GAP_MULTIPLIER =
  BENCHMARK_CONVERSION_FOLLOW_RATE / BENCHMARK_REACH_FOLLOW_RATE;

export type DualEnginePostKind =
  | "intro"
  | "milestone"
  | "list"
  | "chart"
  | "original"
  | "quote"
  | "other";

export interface DualEnginePostInput {
  readonly id: string;
  readonly kind: DualEnginePostKind;
  readonly views: number;
  readonly followsGained: number;
  readonly profileVisits?: number;
}

export type DualEngineRole = "reach" | "conversion";

export interface DualEnginePostEvaluation {
  readonly id: string;
  readonly kind: DualEnginePostKind;
  readonly engineRole: DualEngineRole;
  readonly views: number;
  readonly followsGained: number;
  readonly followRate: number;
  readonly followsPer1M: number;
  readonly followsPerProfileVisit: number | undefined;
  readonly spikeWithLowConversionAlert: boolean;
  readonly alertMessage: string | undefined;
}

export interface DualEngineBucketSummary {
  readonly postCount: number;
  readonly totalViews: number;
  readonly totalFollowsGained: number;
  readonly followRate: number;
  readonly followsPer1M: number;
}

export interface DualEngineFunnelReport {
  readonly reachEngine: DualEngineBucketSummary;
  readonly conversionEngine: DualEngineBucketSummary;
  readonly conversionGapMultiplier: number | undefined;
  readonly spikeLowConversionAlerts: readonly DualEnginePostEvaluation[];
  readonly evaluations: readonly DualEnginePostEvaluation[];
}

export function classifyDualEngineRole(kind: DualEnginePostKind): DualEngineRole {
  return kind === "intro" || kind === "milestone" ? "conversion" : "reach";
}

export function evaluateDualEnginePost(post: DualEnginePostInput): DualEnginePostEvaluation {
  const engineRole = classifyDualEngineRole(post.kind);
  const followRate = post.views > 0 ? post.followsGained / post.views : 0;
  const followsPer1M = followRate * 1_000_000;
  const followsPerProfileVisit =
    post.profileVisits !== undefined && post.profileVisits > 0
      ? post.followsGained / post.profileVisits
      : undefined;

  const spikeWithLowConversionAlert =
    post.views > SPIKE_LOW_CONVERSION_MIN_VIEWS &&
    followRate < SPIKE_LOW_CONVERSION_MAX_FOLLOW_RATE;

  return {
    id: post.id,
    kind: post.kind,
    engineRole,
    views: post.views,
    followsGained: post.followsGained,
    followRate,
    followsPer1M,
    followsPerProfileVisit,
    spikeWithLowConversionAlert,
    alertMessage: spikeWithLowConversionAlert
      ? "Spike with low conversion (>50K views and <0.05% follow rate): people arrived for themselves and could not tell who you are. Refresh your pinned 4-line intro and connect your next post in the same shape."
      : undefined,
  };
}

function summarizeBucket(
  evaluations: readonly DualEnginePostEvaluation[],
): DualEngineBucketSummary {
  let totalViews = 0;
  let totalFollowsGained = 0;

  for (const item of evaluations) {
    totalViews += item.views;
    totalFollowsGained += item.followsGained;
  }

  const followRate = totalViews > 0 ? totalFollowsGained / totalViews : 0;

  return {
    postCount: evaluations.length,
    totalViews,
    totalFollowsGained,
    followRate,
    followsPer1M: followRate * 1_000_000,
  };
}

export function analyzeDualEngineFunnel(
  posts: readonly DualEnginePostInput[],
): DualEngineFunnelReport {
  const evaluations = posts.map((post) => evaluateDualEnginePost(post));
  const reachPosts = evaluations.filter((item) => item.engineRole === "reach");
  const conversionPosts = evaluations.filter((item) => item.engineRole === "conversion");

  const reachEngine = summarizeBucket(reachPosts);
  const conversionEngine = summarizeBucket(conversionPosts);

  const conversionGapMultiplier =
    reachEngine.followRate > 0 && conversionEngine.followRate > 0
      ? conversionEngine.followRate / reachEngine.followRate
      : undefined;

  const spikeLowConversionAlerts = evaluations.filter((item) => item.spikeWithLowConversionAlert);

  return {
    reachEngine,
    conversionEngine,
    conversionGapMultiplier,
    spikeLowConversionAlerts,
    evaluations,
  };
}
