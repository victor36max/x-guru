import { expect, test } from "vitest";
import {
  AUDITION_TARGET_FEED_POSITION,
  BENCHMARK_CONVERSION_GAP_MULTIPLIER,
  COPY_LINK_LIKE_EQUIVALENT,
  FOR_YOU_TTL_HOURS,
  HOUR_MS,
  NON_FOLLOWER_SCORE_MULTIPLIER,
  NOT_INTERESTED_LIKE_PENALTY,
  REACTION_WEIGHTS,
  analyzeDualEngineFunnel,
  applyNonFollowerDiscount,
  calculateFeedScore,
  calculateForYouTtl,
  evaluateDualEnginePost,
  evaluateSelfCompetitionSpacing,
  evaluateSmallAccountAudition,
  getSelfCompetitionMultiplier,
  suggestSpacedPostTimes,
} from "./index.js";

const START_MS = Date.UTC(2026, 11, 18, 9, 0, 0);

test("Ch 3: matches every exact Dec 18 2026 reaction weight and 0.75x non-follower discount", () => {
  expect(REACTION_WEIGHTS).toEqual({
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
  });
  expect(Math.round(COPY_LINK_LIKE_EQUIVALENT)).toBe(28);
  expect(Math.round(NOT_INTERESTED_LIKE_PENALTY)).toBe(87);
  expect(applyNonFollowerDiscount(100, true)).toBe(100);
  expect(applyNonFollowerDiscount(100, false)).toBe(75);
  expect(NON_FOLLOWER_SCORE_MULTIPLIER).toBe(0.75);
});

test("Ch 3: keeps bookmarks at 0 feed weight while classifying distribution vs utility", () => {
  const utilityOnly = calculateFeedScore({ bookmark: 40, like: 20 }, { isFollower: false });
  expect(utilityOnly.bookmarkFeedWeight).toBe(0);
  expect(utilityOnly.distributionRawScore).toBeCloseTo(20 * 0.708, 6);
  expect(utilityOnly.effectiveDistributionScore).toBeCloseTo(20 * 0.708 * 0.75, 6);
  expect(utilityOnly.utilityBookmarks).toBe(40);
  expect(utilityOnly.distributionVsUtility).toBe("high_utility_low_distribution");

  const viralAndUseful = calculateFeedScore(
    { copyLink: 5, mutualReply: 2, quote: 3, bookmark: 30, like: 20 },
    { isFollower: true },
  );
  expect(viralAndUseful.distributionVsUtility).toBe("high_distribution_and_utility");
  expect(viralAndUseful.sendabilityActions).toBe(8);

  const distributionOnly = calculateFeedScore(
    { copyLink: 10, like: 100, bookmark: 2 },
    { isFollower: true },
  );
  expect(distributionOnly.distributionVsUtility).toBe("high_distribution_low_utility");

  const quiet = calculateFeedScore({ notInterested: 1, report: 1 }, { isFollower: true });
  expect(quiet.negativeDistributionScore).toBeCloseTo(-295.8, 6);
  expect(quiet.distributionVsUtility).toBe("low_signal");
});

test("Ch 3: calculates exact 48h For You TTL boundaries", () => {
  expect(FOR_YOU_TTL_HOURS).toBe(48);
  const active = calculateForYouTtl(START_MS, START_MS + 24 * HOUR_MS);
  expect(active.isExpired).toBe(false);
  expect(active.remainingHours).toBe(24);
  expect(active.percentElapsed).toBe(50);

  const expired = calculateForYouTtl(START_MS, START_MS + 48 * HOUR_MS);
  expect(expired.isExpired).toBe(true);
  expect(expired.remainingHours).toBe(0);
});

test("Ch 3: evaluates <=50K / <2h / <200 views original-only audition states", () => {
  const active = evaluateSmallAccountAudition(
    {
      followerCount: 50_000,
      postKind: "original",
      publishedAtMs: START_MS,
      homeFeedViews: 120,
      likes: 12,
    },
    START_MS + HOUR_MS,
  );
  expect(active.state).toBe("active");
  expect(active.eligible).toBe(true);
  expect(active.targetFeedPosition).toBe(AUDITION_TARGET_FEED_POSITION);
  expect(active.remainingViewsToCap).toBe(80);
  expect(active.likeToViewRate).toBeCloseTo(0.1, 6);

  expect(
    evaluateSmallAccountAudition(
      { followerCount: 500, postKind: "reply", publishedAtMs: START_MS, homeFeedViews: 10 },
      START_MS + 1_000,
    ).state,
  ).toBe("ineligible_post_kind");
  expect(
    evaluateSmallAccountAudition(
      { followerCount: 50_001, postKind: "original", publishedAtMs: START_MS, homeFeedViews: 10 },
      START_MS + 1_000,
    ).state,
  ).toBe("ineligible_account_size");
  expect(
    evaluateSmallAccountAudition(
      { followerCount: 500, postKind: "original", publishedAtMs: START_MS, homeFeedViews: 10 },
      START_MS + 2 * HOUR_MS,
    ).state,
  ).toBe("expired_window");
  expect(
    evaluateSmallAccountAudition(
      { followerCount: 500, postKind: "original", publishedAtMs: START_MS, homeFeedViews: 200 },
      START_MS + HOUR_MS,
    ).state,
  ).toBe("graduated_views");
});

test("Ch 3: applies 100%/63%/44%/25% self-competition decay and spaces posts cleanly", () => {
  expect(getSelfCompetitionMultiplier(1)).toBe(1);
  expect(getSelfCompetitionMultiplier(2)).toBe(0.63);
  expect(getSelfCompetitionMultiplier(3)).toBe(0.44);
  expect(getSelfCompetitionMultiplier(4)).toBe(0.25);
  expect(getSelfCompetitionMultiplier(8)).toBe(0.25);
  expect(() => getSelfCompetitionMultiplier(0)).toThrow(RangeError);

  const burst = evaluateSelfCompetitionSpacing([
    START_MS,
    START_MS + 10 * 60_000,
    START_MS + 20 * 60_000,
    START_MS + 30 * 60_000,
    START_MS + 3 * HOUR_MS,
  ]);
  expect(burst.slots.map((slot) => slot.effectiveScorePercent)).toEqual([100, 63, 44, 25, 100]);
  expect(burst.competingPostsCount).toBe(3);
  expect(burst.recommendedNextFullScoreAtMs).toBe(START_MS + 5 * HOUR_MS);

  const sliding = evaluateSelfCompetitionSpacing([
    START_MS,
    START_MS + 110 * 60_000,
    START_MS + 125 * 60_000,
  ]);
  expect(sliding.slots.map((slot) => slot.slotInWindow)).toEqual([1, 2, 2]);
  expect(sliding.slots.map((slot) => slot.effectiveScorePercent)).toEqual([100, 63, 63]);
  expect(sliding.competingPostsCount).toBe(2);
  expect(sliding.recommendedNextFullScoreAtMs).toBe(START_MS + 245 * 60_000);

  const twoPostOverlap = evaluateSelfCompetitionSpacing([START_MS, START_MS + 110 * 60_000]);
  expect(twoPostOverlap.recommendedNextFullScoreAtMs).toBe(START_MS + 230 * 60_000);

  const empty = evaluateSelfCompetitionSpacing([]);
  expect(empty.recommendedNextFullScoreAtMs).toBeUndefined();
  expect(empty.averageScoreMultiplier).toBe(1);

  const spaced = suggestSpacedPostTimes(3, START_MS, 120);
  expect(evaluateSelfCompetitionSpacing(spaced).competingPostsCount).toBe(0);
  expect(() => evaluateSelfCompetitionSpacing([], { windowMinutes: 0 })).toThrow(RangeError);
  expect(() => suggestSpacedPostTimes(-1, START_MS)).toThrow(RangeError);
  expect(() => suggestSpacedPostTimes(2, START_MS, 0)).toThrow(RangeError);
});

test("Ch 7: flags >50K views with <0.05% follow rate and computes ~92x conversion gap", () => {
  expect(BENCHMARK_CONVERSION_GAP_MULTIPLIER).toBeGreaterThan(90);

  const report = analyzeDualEngineFunnel([
    { id: "baby-list", kind: "list", views: 1_000_000, followsGained: 65, profileVisits: 500 },
    { id: "pinned-intro", kind: "intro", views: 74_000, followsGained: 445, profileVisits: 900 },
    { id: "small-post", kind: "original", views: 50_000, followsGained: 10 },
  ]);

  expect(report.spikeLowConversionAlerts.map((item) => item.id)).toEqual(["baby-list"]);
  expect(report.conversionGapMultiplier).toBeGreaterThan(80);
  expect(
    evaluateDualEnginePost({ id: "zero", kind: "milestone", views: 0, followsGained: 0 })
      .followRate,
  ).toBe(0);
});
