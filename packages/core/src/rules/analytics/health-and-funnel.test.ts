import { expect, test } from "vitest";
import {
  PLAN_MEDIAN_BENCHMARKS,
  calculateCoreFunnelRatios,
  evaluateFiveNumberHealth,
  type FiveNumberHealthInput,
} from "./index.js";

const HEALTHY_BASE: Omit<FiveNumberHealthInput, "planTier" | "medianViewsPerPost"> = {
  hasPostLabels: false,
  hasAccountNotices: false,
  engagementRate: 0.01,
  receivingNonFollowerReplies: true,
  currentWeekProfileVisits: 500,
  previousWeekProfileVisits: 400,
  currentWeekNewFollowers: 50,
  previousWeekNewFollowers: 40,
};

test("Ch 26: 5-Number Account Health checks Free/Premium/Premium+ Step 2 reach boundaries", () => {
  expect(PLAN_MEDIAN_BENCHMARKS.free.medianViewsBaseline).toBe(100);
  expect(PLAN_MEDIAN_BENCHMARKS.premium.medianViewsBaseline).toBe(600);
  expect(PLAN_MEDIAN_BENCHMARKS.premium_plus.medianViewsBaseline).toBe(1_550);

  expect(
    evaluateFiveNumberHealth({ ...HEALTHY_BASE, planTier: "free", medianViewsPerPost: 99 })
      .firstFailingStep?.id,
  ).toBe("reach");
  expect(
    evaluateFiveNumberHealth({ ...HEALTHY_BASE, planTier: "free", medianViewsPerPost: 100 })
      .overallHealthy,
  ).toBe(true);

  expect(
    evaluateFiveNumberHealth({ ...HEALTHY_BASE, planTier: "premium", medianViewsPerPost: 599 })
      .firstFailingStep?.id,
  ).toBe("reach");
  expect(
    evaluateFiveNumberHealth({ ...HEALTHY_BASE, planTier: "premium", medianViewsPerPost: 600 })
      .overallHealthy,
  ).toBe(true);

  const premPlusAtBoundary = evaluateFiveNumberHealth({
    ...HEALTHY_BASE,
    planTier: "premium_plus",
    medianViewsPerPost: 1_550,
  });
  expect(premPlusAtBoundary.overallHealthy).toBe(false);
  expect(premPlusAtBoundary.firstFailingStep?.id).toBe("reach");
  expect(premPlusAtBoundary.steps[2]?.outcome).toBe("skipped_after_first_no");

  expect(
    evaluateFiveNumberHealth({
      ...HEALTHY_BASE,
      planTier: "premium_plus",
      medianViewsPerPost: 1_551,
    }).overallHealthy,
  ).toBe(true);
});

test("Ch 26: 5-Number Account Health stops at first No and requires weekly rising follows", () => {
  const statusFail = evaluateFiveNumberHealth({
    ...HEALTHY_BASE,
    planTier: "premium",
    hasPostLabels: true,
    medianViewsPerPost: 1_000,
  });
  expect(statusFail.firstFailingStep?.id).toBe("status");
  expect(statusFail.steps[1]?.outcome).toBe("skipped_after_first_no");

  const engagementFail = evaluateFiveNumberHealth({
    ...HEALTHY_BASE,
    planTier: "premium",
    medianViewsPerPost: 700,
    receivingNonFollowerReplies: false,
  });
  expect(engagementFail.firstFailingStep?.id).toBe("engagement");

  const flatProfileVisits = evaluateFiveNumberHealth({
    ...HEALTHY_BASE,
    planTier: "premium",
    medianViewsPerPost: 700,
    currentWeekProfileVisits: 400,
    previousWeekProfileVisits: 400,
  });
  expect(flatProfileVisits.firstFailingStep?.id).toBe("profile_visits");

  const flatFollows = evaluateFiveNumberHealth({
    ...HEALTHY_BASE,
    planTier: "premium",
    medianViewsPerPost: 700,
    currentWeekNewFollowers: 10,
    previousWeekNewFollowers: 10,
  });
  expect(flatFollows.overallHealthy).toBe(false);
  expect(flatFollows.firstFailingStep?.id).toBe("follows");

  const risingFollows = evaluateFiveNumberHealth({
    ...HEALTHY_BASE,
    planTier: "premium",
    medianViewsPerPost: 700,
    currentWeekNewFollowers: 11,
    previousWeekNewFollowers: 10,
  });
  expect(risingFollows.overallHealthy).toBe(true);
  expect(risingFollows.firstFailingStep).toBeUndefined();
});

test("Ch 26: calculates all 6 Core Funnel Ratios plus optional payout per 1M", () => {
  const ratios = calculateCoreFunnelRatios({
    impressions: 43_700_000,
    newFollowers: 62_600,
    profileVisits: 29_700,
    bestPostViews: 176_602,
    bestPostReplies: 967,
    bestPostFollowersGained: 2_700,
    postsUnder5k: 51,
    totalPosts: 88,
    payoutUsd: 9_013.01,
  });
  expect(ratios.followsPer1MImpressions).toBeCloseTo(1_432.49, 1);
  expect(ratios.profileVisitsPerImpression).toBeCloseTo(0.00068, 5);
  expect(ratios.followsPerProfileVisit).toBeGreaterThan(2);
  expect(ratios.directInFeedFollowsDetected).toBe(true);
  expect(ratios.repliesPerViewBestPost).toBeCloseTo(0.00548, 4);
  expect(ratios.followersPerViewBestPost).toBeCloseTo(0.01529, 4);
  expect(ratios.missRateUnder5K).toBeCloseTo(51 / 88, 6);
  expect(ratios.payoutPer1MImpressions).toBeCloseTo(206.25, 2);

  const zeroRatios = calculateCoreFunnelRatios({
    impressions: 0,
    newFollowers: 0,
    profileVisits: 0,
    bestPostViews: 0,
    bestPostReplies: 0,
    bestPostFollowersGained: 0,
    postsUnder5k: 0,
    totalPosts: 0,
  });
  expect(zeroRatios.followsPer1MImpressions).toBe(0);
  expect(zeroRatios.payoutPer1MImpressions).toBeUndefined();
});
