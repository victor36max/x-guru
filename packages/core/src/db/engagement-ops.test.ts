import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DbConstraintError,
  EntityNotFoundError,
  type XguruDatabaseHandle,
  addHoursIso,
  extractUtcDate,
  normalizeHandle,
  openDatabase,
  todayUtcDate,
} from "./index.js";

const handles: XguruDatabaseHandle[] = [];
const tempDirs: string[] = [];

function createTestDb(): XguruDatabaseHandle {
  const dir = mkdtempSync(join(tmpdir(), "xguru-ops-"));
  tempDirs.push(dir);
  const handle = openDatabase({ env: { XGURU_DATA_DIR: dir } });
  handles.push(handle);
  return handle;
}

afterEach(() => {
  for (const handle of handles.splice(0)) {
    handle.close();
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("reply_log and audience_crm interactions", () => {
  it("logs replies atomically with CRM upsert, critic triage, and handle validation", () => {
    const { repos } = createTestDb();
    const date = "2026-12-26";

    const first = repos.engagement.logReply({
      targetHandle: "@PeerBuilder",
      replyBody: "What broke first when you moved to WAL?",
      scaffoldUsed: "question",
      isMutual: true,
      isStrangerRoom: true,
      dwellSeconds: 42,
      replyDate: date,
    });
    expect(first.crmContact.handle).toBe("peerbuilder");
    expect(first.capStatus).toBe("ok");

    const second = repos.engagement.logReply({
      targetHandle: "peerbuilder",
      replyBody: "Good catch, adding that to V2.",
      criticTriageBucket: "precise",
      replyDate: date,
    });
    expect(second.crmContact.interactionsCount).toBe(2);
    expect(repos.engagement.listRecurringRegulars({ minInteractions: 2 })).toHaveLength(1);
    expect(repos.engagement.listCriticTriage("precise")).toHaveLength(1);
    expect(repos.engagement.listCriticTriage()).toHaveLength(1);
    expect(repos.engagement.listRepliesByDate(date)).toHaveLength(2);

    repos.engagement.upsertCrmContact({
      handle: "@BigAccount",
      displayName: "Big Builder",
      isDailyReplyTarget: true,
      buildingWhatNotes: "Shipping devtools",
    });
    repos.engagement.upsertCrmContact({ handle: "bigaccount", isMutual: true });
    expect(repos.engagement.listDailyReplyTargets()).toHaveLength(1);
    expect(repos.engagement.recordZeroPitchDm("@peerbuilder").lastZeroPitchDmAt).not.toBeNull();
    expect(repos.engagement.getCrmContactByHandle("PEERBUILDER")?.isMutual).toBe(true);
    expect(extractUtcDate("2026-12-26T15:00:00.000Z")).toBe("2026-12-26");
    expect(todayUtcDate(new Date("2026-12-26T15:00:00.000Z"))).toBe("2026-12-26");
    expect(() => normalizeHandle("@@@")).toThrow(DbConstraintError);
    expect(() => addHoursIso("not-a-date", 2)).toThrow(DbConstraintError);
    expect(() => repos.engagement.recordZeroPitchDm("nobody")).toThrow(EntityNotFoundError);
  });
});

describe("reply_log 65/80 daily cap", () => {
  it("transitions daily reply cap from ok to warning (65) and cap_reached (80)", () => {
    const { repos } = createTestDb();
    const date = "2026-12-27";

    for (let index = 1; index <= 64; index += 1) {
      repos.engagement.logReply({
        targetHandle: `user_${String(index)}`,
        replyBody: "Why did you pick that?",
        replyDate: date,
      });
    }
    expect(repos.engagement.getDailyReplyCount(date).capStatus).toBe("ok");
    expect(
      repos.engagement.logReply({
        targetHandle: "user_65",
        replyBody: "Solid exception.",
        replyDate: date,
      }).capStatus,
    ).toBe("warning");

    for (let index = 66; index <= 80; index += 1) {
      repos.engagement.logReply({
        targetHandle: `user_${String(index)}`,
        replyBody: "What are you building?",
        replyDate: date,
      });
    }
    expect(repos.engagement.getDailyReplyCount(date)).toEqual({
      replyDate: date,
      count: 80,
      capStatus: "cap_reached",
    });
  });
});

describe("daily_sprints and quest_progress", () => {
  it("tracks 20/20/20 sprints, tomorrow lines, and all 30 quest days", () => {
    const { repos } = createTestDb();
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

describe("experiments single active lock", () => {
  it("enforces single active experiment, tracks posts/topic tests, and completes/abandons", () => {
    const { repos } = createTestDb();
    const exp = repos.operations.startExperiment({
      repairRowKey: "under_200_views",
      hypothesis: "5 standalone replies daily will push median > 200",
      variableChanged: "reply_volume",
      lockedShape: "list",
      beforeMedian: 95.5,
    });
    expect(() =>
      repos.operations.startExperiment({
        repairRowKey: "likes_no_replies",
        hypothesis: "Second concurrent experiment should fail",
        variableChanged: "closing_question",
      }),
    ).toThrow(DbConstraintError);

    const post = repos.posts.createScratchPost({ body: "Test post" });
    expect(repos.operations.recordExperimentPost(exp.id, post.id).postsCounted).toBe(1);
    expect(repos.operations.recordExperimentPost(exp.id, post.id).postsCounted).toBe(1);
    expect(
      repos.operations.updateExperimentTopicTests(exp.id, [
        { topicLabel: "SQLite", postIds: [post.id], outcome: "working" },
      ]).topicTestsJson,
    ).toHaveLength(1);
    expect(repos.operations.getActiveExperiment()?.id).toBe(exp.id);
    expect(repos.operations.completeExperiment(exp.id, 310).status).toBe("completed");
    expect(() => repos.operations.recordExperimentPost(exp.id, "p2")).toThrow(DbConstraintError);
    expect(() => repos.operations.recordExperimentPost("missing", "p2")).toThrow(
      EntityNotFoundError,
    );
    expect(() => repos.operations.updateExperimentTopicTests("missing", [])).toThrow(
      EntityNotFoundError,
    );
    expect(() => repos.operations.completeExperiment("missing", 10)).toThrow(EntityNotFoundError);
    expect(repos.operations.listExperiments()).toHaveLength(1);

    const exp2 = repos.operations.startExperiment({
      repairRowKey: "stall_diagnosis",
      hypothesis: "Test abandon path",
      variableChanged: "topic",
    });
    expect(repos.operations.abandonExperiment(exp2.id).status).toBe("abandoned");
  });
});

describe("health_audits repository", () => {
  it("persists structured 5-number health, 6-step shadowban, and Creator Studio JSON", () => {
    const { repos } = createTestDb();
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
    const { repos } = createTestDb();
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
