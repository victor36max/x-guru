import { afterEach, describe, expect, it } from "vitest";
import { DbConstraintError, EntityNotFoundError } from "./index.js";
import { createTestDbHarness } from "./test-harness.js";

const harness = createTestDbHarness("xguru-operations-");

afterEach(() => {
  harness.cleanup();
});

describe("daily_sprints and quest_progress", () => {
  it("tracks 20/20/20 sprints, tomorrow lines, and all 30 quest days", () => {
    const { repos } = harness.createTestDb();
    expect(repos.operations.getOrCreateDailySprint().block1Completed).toBe(false);
    expect(repos.operations.getOrCreateDailySprint("2026-12-26").block1Completed).toBe(false);

    const updated = repos.operations.updateDailySprint("2026-12-26", {
      block1Completed: true,
      followersSnapshot: 74,
      oneStrangeThing: "Reply got 4x views of original post",
    });
    expect(updated.followersSnapshot).toBe(74);

    expect(
      repos.operations.addTomorrowLine("2026-12-26", "41 whiteboards hook").tomorrowThreeLinesJson,
    ).toEqual(["41 whiteboards hook"]);
    expect(
      repos.operations.addTomorrowLine("2026-12-27", "Second day line").tomorrowThreeLinesJson,
    ).toEqual(["Second day line"]);
    expect(repos.operations.listDailySprints().length).toBeGreaterThanOrEqual(2);
    expect(() => repos.operations.addTomorrowLine("2026-12-26", "   ")).toThrow(DbConstraintError);

    const days = repos.operations.getQuestProgress();
    expect(days).toHaveLength(30);
    expect(days[0]?.phase).toBe("get_a_face");
    expect(days[9]?.phase).toBe("make_noise");
    expect(days[16]?.phase).toBe("find_the_shape");
    expect(days[29]?.phase).toBe("ride_it");

    expect(repos.operations.updateQuestDay(1, { status: "completed" }).completedAt).not.toBeNull();
    expect(repos.operations.updateQuestDay(2, { status: "in_progress" }).completedAt).toBeNull();
    expect(() => repos.operations.updateQuestDay(31, { status: "completed" })).toThrow(
      DbConstraintError,
    );
  });
});

describe("experiments single active lock and target_posts bound", () => {
  it("enforces single active experiment and blocks recording beyond targetPosts", () => {
    const { repos } = harness.createTestDb();
    const exp = repos.operations.startExperiment({
      repairRowKey: "under_200_views",
      hypothesis: "5 standalone replies daily will push median > 200",
      variableChanged: "reply_volume",
      lockedShape: "list",
      targetPosts: 2,
      beforeMedian: 95.5,
    });
    expect(() =>
      repos.operations.startExperiment({
        repairRowKey: "likes_no_replies",
        hypothesis: "Second concurrent experiment should fail",
        variableChanged: "closing_question",
      }),
    ).toThrow(DbConstraintError);

    const post1 = repos.posts.createScratchPost({ body: "Test post 1" });
    const post2 = repos.posts.createScratchPost({ body: "Test post 2" });
    const post3 = repos.posts.createScratchPost({ body: "Test post 3" });

    expect(repos.operations.recordExperimentPost(exp.id, post1.id).postsCounted).toBe(1);
    expect(repos.operations.recordExperimentPost(exp.id, post1.id).postsCounted).toBe(1);
    expect(repos.operations.recordExperimentPost(exp.id, post2.id).postsCounted).toBe(2);
    expect(() => repos.operations.recordExperimentPost(exp.id, post3.id)).toThrow(
      DbConstraintError,
    );
    expect(
      repos.operations.updateExperimentTopicTests(exp.id, [
        { topicLabel: "SQLite", postIds: [post1.id, post2.id], outcome: "working" },
      ]).topicTestsJson,
    ).toHaveLength(1);
    expect(repos.operations.getActiveExperiment()?.id).toBe(exp.id);
    expect(repos.operations.completeExperiment(exp.id, 310).status).toBe("completed");
    expect(() => repos.operations.recordExperimentPost(exp.id, "p2")).toThrow(DbConstraintError);
    expect(repos.operations.listExperiments()).toHaveLength(1);
  });
});

describe("experiments abort and not-found paths", () => {
  it("handles abort, prevents re-finalizing terminal experiments, and throws EntityNotFoundError", () => {
    const { repos } = harness.createTestDb();
    expect(() => repos.operations.recordExperimentPost("missing", "p2")).toThrow(
      EntityNotFoundError,
    );
    expect(() => repos.operations.updateExperimentTopicTests("missing", [])).toThrow(
      EntityNotFoundError,
    );
    expect(() => repos.operations.completeExperiment("missing", 10)).toThrow(EntityNotFoundError);

    const exp = repos.operations.startExperiment({
      repairRowKey: "stall_diagnosis",
      hypothesis: "Test abort path",
      variableChanged: "topic",
    });
    expect(exp.targetPosts).toBe(10);
    expect(repos.operations.abortExperiment(exp.id).status).toBe("aborted");
    expect(() => repos.operations.completeExperiment(exp.id, 100)).toThrow(DbConstraintError);
    expect(() => repos.operations.abortExperiment(exp.id)).toThrow(DbConstraintError);
  });
});

describe("health_audits repository", () => {
  it("persists structured 5-number health, 6-step shadowban, and Creator Studio JSON", () => {
    const { repos } = harness.createTestDb();
    const audit = repos.operations.createHealthAudit({
      planTier: "premium_plus",
      hasLabelsOrNotices: false,
      medianViewsPerPost: 1620,
      engagementRatePct: 0.72,
      nonFollowerRepliesPresent: true,
      profileVisitsWeekly: 140,
      profileVisitsGrowing: true,
      newFollowersWeekly: 28,
      followersRisingWeekly: true,
      firstFailingStep: "healthy",
      shadowbanStepsJson: {
        postLabelsClean: true,
        loginNoticesClean: true,
        searchLatestVisible: true,
        suggestionVisible: true,
        replyVisibilityOk: true,
        nonFollowerImpressionsHealthy: true,
        flaggedTriggers: [],
      },
      creatorStudioJson: {
        activePaidPlan: true,
        verifiedFollowersCount: 67,
        verifiedHomeImpressions90d: 45_000,
        ageAndCountryEligible: true,
        identityVerified: true,
        payoutAccountConnected: true,
        applicationStatus: "not_applied",
        payouts: [{ paidAt: "2026-12-18", amountUsd: 0, impressions: 45_000 }],
      },
    });
    expect(repos.operations.getLatestHealthAudit()?.id).toBe(audit.id);
    expect(repos.operations.listHealthAudits()).toHaveLength(1);
  });
});

describe("off_platform_conversions and x_api_ledger", () => {
  it("logs off-platform conversions and rolls up daily X API ledger units", () => {
    const { repos } = harness.createTestDb();
    const post = repos.posts.createScratchPost({ body: "Conversion source" });

    repos.operations.logOffPlatformConversion({
      sourcePostId: post.id,
      destinationUrl: "https://example.com/product",
      utmCampaign: "bio_launch",
      clicks: 42,
      signups: 5,
      revenueUsd: 145,
    });
    expect(repos.operations.listOffPlatformConversions(post.id)).toHaveLength(1);
    expect(repos.operations.listOffPlatformConversions()).toHaveLength(1);

    repos.operations.recordXApiCall({
      endpoint: "/2/users/me",
      estimatedUnits: 2,
      cacheHit: false,
      triggeredBy: "manual_ui",
      statusCode: 200,
    });
    repos.operations.recordXApiCall({
      endpoint: "/2/users/me/tweets",
      estimatedUnits: 3,
      cacheHit: true,
      triggeredBy: "cli",
      statusCode: 200,
      ledgerDate: "2026-11-15",
    });
    expect(repos.operations.getDailyXApiUsage().totalCalls).toBeGreaterThanOrEqual(1);
    expect(repos.operations.getDailyXApiUsage("2026-11-15").cacheHits).toBe(1);
    expect(repos.operations.listXApiLedger("2026-11-15")).toHaveLength(1);
    expect(repos.operations.listXApiLedger()).toHaveLength(2);
  });
});
