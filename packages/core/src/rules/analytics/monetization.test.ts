import { expect, test } from "vitest";
import {
  CREATOR_STUDIO_MIN_VERIFIED_FOLLOWERS,
  CREATOR_STUDIO_MIN_VERIFIED_IMPRESSIONS_90D,
  CREATOR_STUDIO_RETRY_WAIT_DAYS,
  DAY_MS,
  ELIGIBLE_CREATOR_STUDIO_PLANS,
  calculatePayoutVolatility,
  evaluateCreatorStudioReadiness,
  isEligibleCreatorStudioPlan,
} from "./index.js";

const NOW_MS = Date.UTC(2026, 11, 20, 12, 0, 0);

test("Ch 17: explicitly confirms standard premium (not only premium_plus) satisfies plan check", () => {
  expect(ELIGIBLE_CREATOR_STUDIO_PLANS).toEqual(["premium", "premium_plus"]);
  expect(isEligibleCreatorStudioPlan("premium")).toBe(true);
  expect(isEligibleCreatorStudioPlan("premium_plus")).toBe(true);
  expect(isEligibleCreatorStudioPlan("free")).toBe(false);

  const standardPremium = evaluateCreatorStudioReadiness(
    {
      planTier: "premium",
      subscriptionActive: true,
      verifiedFollowers: CREATOR_STUDIO_MIN_VERIFIED_FOLLOWERS,
      verifiedHomeTimelineOriginalImpressions90d: CREATOR_STUDIO_MIN_VERIFIED_IMPRESSIONS_90D,
      ageYears: 18,
      eligibleCountry: true,
      originalPostsOnly: true,
      identityCheckCompleted: true,
      payoutAccountConnected: true,
    },
    NOW_MS,
  );

  expect(standardPremium.checks.hasEligiblePaidPlan).toBe(true);
  expect(standardPremium.meetsAllBars).toBe(true);
  expect(standardPremium.canApplyNow).toBe(true);
  expect(standardPremium.dayZeroPaperwork.paperworkReady).toBe(true);
  expect(standardPremium.blockingReasons).toHaveLength(0);
});

test("Ch 17: excludes reply impressions from 500K bar and enforces every eligibility gate", () => {
  const blocked = evaluateCreatorStudioReadiness(
    {
      planTier: "free",
      subscriptionActive: false,
      verifiedFollowers: 499,
      verifiedHomeTimelineOriginalImpressions90d: 499_999,
      replyImpressions90d: 900_000,
      ageYears: 17,
      eligibleCountry: false,
      originalPostsOnly: false,
    },
    NOW_MS,
  );

  expect(blocked.meetsAllBars).toBe(false);
  expect(blocked.canApplyNow).toBe(false);
  expect(blocked.checks.hasEligiblePaidPlan).toBe(false);
  expect(blocked.checks.meetsFollowersBar).toBe(false);
  expect(blocked.checks.meetsImpressionsBar).toBe(false);
  expect(blocked.checks.meetsAgeRequirement).toBe(false);
  expect(blocked.checks.meetsCountryRequirement).toBe(false);
  expect(blocked.checks.meetsOriginalityRequirement).toBe(false);
  expect(blocked.progress.excludedReplyImpressions90d).toBe(900_000);
  expect(blocked.progress.followersRemaining).toBe(1);
  expect(blocked.progress.impressionsRemaining).toBe(1);
  expect(blocked.blockingReasons).toHaveLength(6);
});

test("Ch 17: tracks the 1-appeal / 42-day retry cooldown after rejection", () => {
  const coolingDown = evaluateCreatorStudioReadiness(
    {
      planTier: "premium_plus",
      subscriptionActive: true,
      verifiedFollowers: 1_200,
      verifiedHomeTimelineOriginalImpressions90d: 2_000_000,
      ageYears: 30,
      eligibleCountry: true,
      originalPostsOnly: true,
      lastRejectionAtMs: NOW_MS - 10 * DAY_MS,
      appealUsed: false,
    },
    NOW_MS,
  );
  expect(coolingDown.meetsAllBars).toBe(true);
  expect(coolingDown.canApplyNow).toBe(false);
  expect(coolingDown.retryTracker.canAppeal).toBe(true);
  expect(coolingDown.retryTracker.daysUntilRetry).toBe(CREATOR_STUDIO_RETRY_WAIT_DAYS - 10);

  const readyToReapply = evaluateCreatorStudioReadiness(
    {
      planTier: "premium",
      subscriptionActive: true,
      verifiedFollowers: 1_200,
      verifiedHomeTimelineOriginalImpressions90d: 2_000_000,
      ageYears: 30,
      eligibleCountry: true,
      originalPostsOnly: true,
      lastRejectionAtMs: NOW_MS - 42 * DAY_MS,
      appealUsed: true,
    },
    NOW_MS,
  );
  expect(readyToReapply.canApplyNow).toBe(true);
  expect(readyToReapply.retryTracker.canAppeal).toBe(false);
  expect(readyToReapply.retryTracker.daysUntilRetry).toBe(0);
});

test("Ch 17: reproduces Max's ~21% divergent payout drop while views increased", () => {
  const analysis = calculatePayoutVolatility([
    {
      periodLabel: "Dec 4",
      payoutUsd: 9_013.01,
      impressions: 43_700_000,
      qualifiedImpressions: 12_000_000,
    },
    {
      periodLabel: "Dec 18",
      payoutUsd: 7_114.89,
      impressions: 52_000_000,
      qualifiedImpressions: 10_000_000,
    },
  ]);

  expect(analysis.periods).toHaveLength(2);
  expect(analysis.periods[0]?.payoutPer1MImpressions).toBeCloseTo(206.247, 2);
  expect(analysis.periods[1]?.payoutChangePercent).toBeCloseTo(-21.06, 1);
  expect(analysis.periods[1]?.divergentDropDetected).toBe(true);
  expect(analysis.hasDivergentDrop).toBe(true);
  expect(analysis.volatilityRatio).toBeGreaterThan(1.5);
  expect(analysis.totalPayoutUsd).toBeCloseTo(16_127.9, 2);

  const empty = calculatePayoutVolatility([]);
  expect(empty.volatilityRatio).toBe(0);
  expect(empty.blendedPayoutPer1M).toBe(0);
});
