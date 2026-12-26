export const REACTION_WEIGHTS = {
  copyLink: 20,
  mutualReply: 20,
  quote: 7,
  reply: 5,
  dm: 5,
  follow: 4,
  repost: 1,
  like: 0.708,
  notInterested: -61.8,
  report: -234,
  bookmark: 0,
} as const;

export const NON_FOLLOWER_SCORE_MULTIPLIER = 0.75;
export const COPY_LINK_LIKE_EQUIVALENT = REACTION_WEIGHTS.copyLink / REACTION_WEIGHTS.like;
export const NOT_INTERESTED_LIKE_PENALTY =
  Math.abs(REACTION_WEIGHTS.notInterested) / REACTION_WEIGHTS.like;

export interface ReactionCounts {
  readonly copyLink?: number;
  readonly mutualReply?: number;
  readonly quote?: number;
  readonly reply?: number;
  readonly dm?: number;
  readonly follow?: number;
  readonly repost?: number;
  readonly like?: number;
  readonly notInterested?: number;
  readonly report?: number;
  readonly bookmark?: number;
}

export type DistributionUtilitySplit =
  | "high_distribution_and_utility"
  | "high_distribution_low_utility"
  | "high_utility_low_distribution"
  | "low_signal";

export interface FeedScoreBreakdown {
  readonly distributionRawScore: number;
  readonly positiveDistributionScore: number;
  readonly negativeDistributionScore: number;
  readonly nonFollowerMultiplier: number;
  readonly effectiveDistributionScore: number;
  readonly utilityBookmarks: number;
  readonly bookmarkFeedWeight: 0;
  readonly bookmarkToLikeRatio: number;
  readonly sendabilityActions: number;
  readonly distributionVsUtility: DistributionUtilitySplit;
}

export function applyNonFollowerDiscount(score: number, isFollower: boolean): number {
  return isFollower ? score : score * NON_FOLLOWER_SCORE_MULTIPLIER;
}

function classifyDistributionUtility(
  hasHighDistribution: boolean,
  hasHighUtility: boolean,
): DistributionUtilitySplit {
  if (hasHighDistribution && hasHighUtility) {
    return "high_distribution_and_utility";
  }
  if (hasHighDistribution) {
    return "high_distribution_low_utility";
  }
  if (hasHighUtility) {
    return "high_utility_low_distribution";
  }
  return "low_signal";
}

function sumPositiveDistribution(reactions: ReactionCounts): number {
  return (
    (reactions.copyLink ?? 0) * REACTION_WEIGHTS.copyLink +
    (reactions.mutualReply ?? 0) * REACTION_WEIGHTS.mutualReply +
    (reactions.quote ?? 0) * REACTION_WEIGHTS.quote +
    (reactions.reply ?? 0) * REACTION_WEIGHTS.reply +
    (reactions.dm ?? 0) * REACTION_WEIGHTS.dm +
    (reactions.follow ?? 0) * REACTION_WEIGHTS.follow +
    (reactions.repost ?? 0) * REACTION_WEIGHTS.repost +
    (reactions.like ?? 0) * REACTION_WEIGHTS.like +
    (reactions.bookmark ?? 0) * REACTION_WEIGHTS.bookmark
  );
}

export function calculateFeedScore(
  reactions: ReactionCounts,
  options: {
    readonly isFollower?: boolean;
    readonly highDistributionThreshold?: number;
    readonly highBookmarkToLikeThreshold?: number;
  } = {},
): FeedScoreBreakdown {
  const isFollower = options.isFollower ?? false;
  const highDistributionThreshold = options.highDistributionThreshold ?? 50;
  const highBookmarkToLikeThreshold = options.highBookmarkToLikeThreshold ?? 0.5;

  const positiveDistributionScore = sumPositiveDistribution(reactions);
  const negativeDistributionScore =
    (reactions.notInterested ?? 0) * REACTION_WEIGHTS.notInterested +
    (reactions.report ?? 0) * REACTION_WEIGHTS.report;

  const distributionRawScore = positiveDistributionScore + negativeDistributionScore;
  const nonFollowerMultiplier = isFollower ? 1 : NON_FOLLOWER_SCORE_MULTIPLIER;
  const effectiveDistributionScore = applyNonFollowerDiscount(distributionRawScore, isFollower);

  const like = reactions.like ?? 0;
  const bookmark = reactions.bookmark ?? 0;
  const bookmarkToLikeRatio = like > 0 ? bookmark / like : Math.max(bookmark, 0);
  const sendabilityActions =
    (reactions.copyLink ?? 0) + (reactions.dm ?? 0) + (reactions.quote ?? 0);

  return {
    distributionRawScore,
    positiveDistributionScore,
    negativeDistributionScore,
    nonFollowerMultiplier,
    effectiveDistributionScore,
    utilityBookmarks: bookmark,
    bookmarkFeedWeight: REACTION_WEIGHTS.bookmark,
    bookmarkToLikeRatio,
    sendabilityActions,
    distributionVsUtility: classifyDistributionUtility(
      effectiveDistributionScore >= highDistributionThreshold,
      bookmark > 0 && bookmarkToLikeRatio >= highBookmarkToLikeThreshold,
    ),
  };
}
