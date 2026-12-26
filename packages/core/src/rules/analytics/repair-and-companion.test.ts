import { expect, test } from "vitest";
import {
  EXPERIMENT_REQUIRED_POSTS,
  NINETEEN_STEP_CHECKLIST,
  OFFICIAL_X_RATE_CEILINGS,
  PLAN_MEDIAN_BENCHMARKS,
  REPAIR_TABLE_ROWS,
  SHADOWBAN_ACCOUNT_ENFORCEMENT_MEASURES,
  SHADOWBAN_AUDIT_STEPS,
  SHADOWBAN_POST_ENFORCEMENT_MEASURES,
  SHADOWBAN_TRIGGERS,
  VOLUME_CADENCE_LADDER,
  abortSingleVariableExperiment,
  calculateCoreFunnelRatios,
  checkOfficialRateCeilings,
  diagnoseRepairRows,
  evaluateFiveNumberHealth,
  evaluateNineteenStepChecklist,
  evaluateShadowbanAudit,
  evaluateVolumeCadenceLadder,
  getRepairRow,
  recordExperimentPost,
  startSingleVariableExperiment,
  summarizeExperiment,
} from "./index.js";

test("Ch 22: contains all 8 repair rows and matches diagnostic signals in priority order", () => {
  expect(REPAIR_TABLE_ROWS).toHaveLength(8);
  expect(getRepairRow("under_200_views").probableCause).toBe("Nobody is in the room yet");

  const acute = diagnoseRepairRows({
    medianViews: 20,
    previousMedianViews: 1_000,
    hatesOpeningApp: true,
  });
  expect(acute.primaryMatch?.key).toBe("sudden_drop_near_zero");
  expect(acute.matchedRows.map((row) => row.key)).toEqual([
    "sudden_drop_near_zero",
    "under_200_views",
    "hate_opening_app",
  ]);

  const otherSignals = diagnoseRepairRows({
    medianViews: 1_500,
    followRate: 0.0002,
    bookmarkToViewRate: 0.03,
    likesCount: 50,
    repliesCount: 1,
    uniqueRepliersLast10Posts: 8,
    hasSingleHitWithoutRepeatFormat: true,
  });
  expect(otherSignals.matchedRows.map((row) => row.key)).toEqual([
    "views_fine_no_follows",
    "saved_low_views",
    "likes_no_replies",
    "same_ten_people",
    "one_hit_then_nothing",
  ]);
});

test("Ch 22: enforces single active 10-post experiment and completes with verdict", () => {
  let experiment = startSingleVariableExperiment({
    id: "exp-1",
    repairRowKey: "saved_low_views",
    variableChanged: "Rewrite line 1 with concrete numbers",
    hypothesis: "Stronger hook lifts median views above 1,500",
    beforeMedianViews: 800,
    startedAtMs: 1_000,
  });

  expect(summarizeExperiment(experiment).verdict).toBe("in_progress");
  expect(() =>
    startSingleVariableExperiment(
      {
        id: "exp-2",
        repairRowKey: "likes_no_replies",
        variableChanged: "Add closing question",
        hypothesis: "More replies",
        beforeMedianViews: 800,
        startedAtMs: 2_000,
      },
      experiment,
    ),
  ).toThrow("still active");

  for (let index = 1; index <= EXPERIMENT_REQUIRED_POSTS; index += 1) {
    experiment = recordExperimentPost(experiment, {
      postId: `p-${String(index)}`,
      views: 1_400 + index * 100,
      loggedAtMs: 1_000 + index * 1_000,
    });
  }
  expect(experiment.status).toBe("completed");
  expect(summarizeExperiment(experiment).verdict).toBe("improved");
  expect(() =>
    recordExperimentPost(experiment, { postId: "p-11", views: 500, loggedAtMs: 20_000 }),
  ).toThrow("completed");
});

test("Ch 22: handles experiment validation errors, duplicate posts, flat/regressed, and abort", () => {
  expect(() =>
    startSingleVariableExperiment({
      id: "exp-empty",
      repairRowKey: "under_200_views",
      variableChanged: "   ",
      hypothesis: "none",
      beforeMedianViews: 100,
      startedAtMs: 1_000,
    }),
  ).toThrow("non-empty");

  const active = recordExperimentPost(
    startSingleVariableExperiment({
      id: "exp-dup",
      repairRowKey: "hate_opening_app",
      variableChanged: "Swap pillar 3",
      hypothesis: "Higher energy",
      beforeMedianViews: 1_000,
      startedAtMs: 1_000,
    }),
    { postId: "p-1", views: 500, loggedAtMs: 2_000 },
  );
  expect(() =>
    recordExperimentPost(active, { postId: "p-1", views: 600, loggedAtMs: 3_000 }),
  ).toThrow("already recorded");

  const aborted = abortSingleVariableExperiment(active, "Switched focus", 5_000);
  expect(summarizeExperiment(aborted).verdict).toBe("aborted");
  expect(() => abortSingleVariableExperiment(aborted, "again", 6_000)).toThrow("aborted");
});

test("Ch 26: 5-Number Account Health stops at first No across Free/Prem/Prem+", () => {
  expect(PLAN_MEDIAN_BENCHMARKS.free.medianViewsBaseline).toBe(100);
  expect(PLAN_MEDIAN_BENCHMARKS.premium.medianViewsBaseline).toBe(600);
  expect(PLAN_MEDIAN_BENCHMARKS.premium_plus.medianViewsBaseline).toBe(1_550);

  const reachFail = evaluateFiveNumberHealth({
    planTier: "premium_plus",
    hasPostLabels: false,
    hasAccountNotices: false,
    medianViewsPerPost: 1_550,
    engagementRate: 0.01,
    receivingNonFollowerReplies: true,
    currentWeekProfileVisits: 500,
    previousWeekProfileVisits: 400,
    currentWeekNewFollowers: 50,
    previousWeekNewFollowers: 40,
  });
  expect(reachFail.overallHealthy).toBe(false);
  expect(reachFail.firstFailingStep?.id).toBe("reach");
  expect(reachFail.steps[2]?.outcome).toBe("skipped_after_first_no");

  const healthyPremium = evaluateFiveNumberHealth({
    planTier: "premium",
    hasPostLabels: false,
    hasAccountNotices: false,
    medianViewsPerPost: 700,
    engagementRate: 0.006,
    receivingNonFollowerReplies: true,
    currentWeekProfileVisits: 120,
    previousWeekProfileVisits: 90,
    currentWeekNewFollowers: 15,
    previousWeekNewFollowers: 10,
  });
  expect(healthyPremium.overallHealthy).toBe(true);
  expect(healthyPremium.firstFailingStep).toBeUndefined();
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
});

test("Ch 26: runs 6-step shadowban audit, 7 triggers, and critical verification warning", () => {
  expect(SHADOWBAN_AUDIT_STEPS).toHaveLength(6);
  expect(SHADOWBAN_TRIGGERS).toHaveLength(7);
  expect(SHADOWBAN_POST_ENFORCEMENT_MEASURES).toHaveLength(5);
  expect(SHADOWBAN_ACCOUNT_ENFORCEMENT_MEASURES).toHaveLength(4);

  const confirmed = evaluateShadowbanAudit({
    postLabelsFound: true,
    loginNoticeFound: true,
    verificationOfferedAtLogin: true,
    visibleInNonFollowerSearch: false,
    visibleInSearchSuggestions: false,
    repliesVisibleNormally: false,
    baselineNonFollowerImpressions: 10_000,
    currentNonFollowerImpressions: 2_000,
    baselineFollowerImpressions: 1_000,
    currentFollowerImpressions: 900,
    activeTriggers: ["bulk_unsolicited_replies_mentions_dms"],
  });
  expect(confirmed.status).toBe("confirmed_limit");
  expect(confirmed.nonFollowerDropDetected).toBe(true);
  expect(confirmed.failedSteps).toHaveLength(6);
  expect(confirmed.criticalVerificationWarning).toContain("NEVER");

  const suspected = evaluateShadowbanAudit({
    postLabelsFound: false,
    loginNoticeFound: false,
    visibleInNonFollowerSearch: true,
    visibleInSearchSuggestions: true,
    repliesVisibleNormally: true,
    baselineNonFollowerImpressions: 10_000,
    currentNonFollowerImpressions: 9_500,
    baselineFollowerImpressions: 1_000,
    currentFollowerImpressions: 1_000,
    activeTriggers: ["follow_churn"],
  });
  expect(suspected.status).toBe("suspected");
});

test("Ch 26: verifies 19-step checklist and official X rate ceilings + 80/day cap", () => {
  expect(NINETEEN_STEP_CHECKLIST).toHaveLength(19);
  expect(evaluateNineteenStepChecklist([1, 2, 3]).nextItem?.step).toBe(4);
  expect(OFFICIAL_X_RATE_CEILINGS.unverified).toEqual({
    originalPostsPerDay: 50,
    repliesPerDay: 200,
  });
  expect(OFFICIAL_X_RATE_CEILINGS.verified.totalUpdatesPerDay).toBe(2_400);

  const unverifiedExceeded = checkOfficialRateCeilings({
    isVerified: false,
    originalPostsToday: 51,
    repliesToday: 201,
  });
  expect(unverifiedExceeded.withinOfficialCeilings).toBe(false);
  expect(unverifiedExceeded.behavioralReplyStatus).toBe("cap_reached");

  const verifiedBurst = checkOfficialRateCeilings({
    isVerified: true,
    originalPostsToday: 10,
    repliesToday: 70,
    updatesLast30Minutes: 55,
  });
  expect(verifiedBurst.withinOfficialCeilings).toBe(false);
  expect(verifiedBurst.behavioralReplyStatus).toBe("amber_warning");
});

test("Ch 26: evaluates 1->3->10->25/day volume cadence ladder", () => {
  expect(VOLUME_CADENCE_LADDER).toEqual([1, 3, 10, 25]);
  expect(
    evaluateVolumeCadenceLadder({
      currentDailyPosts: 3,
      daysAtCurrentStep: 10,
      currentStepMedianViews: 900,
    }).decision,
  ).toBe("hold_two_weeks");
  expect(
    evaluateVolumeCadenceLadder({
      currentDailyPosts: 3,
      daysAtCurrentStep: 14,
      currentStepMedianViews: 900,
      previousStepMedianViews: 850,
    }).nextRungPostsPerDay,
  ).toBe(10);
  expect(
    evaluateVolumeCadenceLadder({
      currentDailyPosts: 3,
      daysAtCurrentStep: 14,
      currentStepMedianViews: 500,
      previousStepMedianViews: 1_000,
    }).decision,
  ).toBe("maintain_and_diagnose");
  expect(
    evaluateVolumeCadenceLadder({
      currentDailyPosts: 25,
      daysAtCurrentStep: 20,
      currentStepMedianViews: 2_000,
    }).decision,
  ).toBe("at_peak_cadence");
});
