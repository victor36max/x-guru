import { arr, bool, num, obj, oneOf, opt, str } from "@earendil-works/pi-schema";
import {
  CRITIC_TRIAGE_BUCKETS,
  SHADOWBAN_TRIGGERS,
  type ShadowbanTriggerId,
  X_UNDER_THE_HOOD_URL,
  calculateMedian,
  calculatePayoutVolatility,
  evaluateCreatorStudioReadiness,
  evaluateFiveNumberHealth,
  evaluateMutualCircle,
  evaluateShadowbanAudit,
  evaluateV2Breakout,
  scanBioAndPinnedLinks,
  selectResurrectionCandidates,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { resolvePinnedPostText } from "../../context.js";
import { type AgentToolDeps, type XguruAgentTool, defineXguruTool } from "./helpers.js";

const SHADOWBAN_TRIGGER_IDS: readonly ShadowbanTriggerId[] = SHADOWBAN_TRIGGERS.map((t) => t.id);

interface HealthToolArgs {
  readonly hasLabelsOrNotices?: boolean;
  readonly medianViewsPerPost?: number;
  readonly engagementRatePct?: number;
  readonly nonFollowerRepliesPresent?: boolean;
  readonly profileVisitsWeekly?: number;
  readonly previousWeekProfileVisits?: number;
  readonly newFollowersWeekly?: number;
  readonly previousWeekNewFollowers?: number;
  readonly visibleInNonFollowerSearch?: boolean;
  readonly visibleInSearchSuggestions?: boolean;
  readonly repliesVisibleNormally?: boolean;
  readonly baselineNonFollowerImpressions?: number;
  readonly currentNonFollowerImpressions?: number;
  readonly baselineFollowerImpressions?: number;
  readonly currentFollowerImpressions?: number;
  readonly activeTriggers?: readonly string[];
  readonly verifiedHomeImpressions90d?: number;
  readonly identityVerified?: boolean;
  readonly payoutAccountConnected?: boolean;
  readonly save?: boolean;
}

function buildHealthMetrics(db: XguruDatabaseHandle, args: HealthToolArgs) {
  const profile = db.repos.profile.getOrCreateProfile();
  const published = db.repos.posts.listPosts({ status: "published" });
  const medianViews =
    args.medianViewsPerPost ?? calculateMedian(published.slice(0, 30).map((p) => p.views));
  const profileVisits = args.profileVisitsWeekly ?? 0;
  const newFollowers = args.newFollowersWeekly ?? 0;
  return {
    profile,
    medianViews,
    hasLabels: args.hasLabelsOrNotices === true,
    engagementPct: args.engagementRatePct ?? 2,
    profileVisits,
    prevVisits: args.previousWeekProfileVisits ?? profileVisits,
    newFollowers,
    prevFollowers: args.previousWeekNewFollowers ?? newFollowers,
    validTriggers: (args.activeTriggers ?? []).filter((t): t is ShadowbanTriggerId =>
      (SHADOWBAN_TRIGGER_IDS as readonly string[]).includes(t),
    ),
  };
}

function persistHealthAudit(
  db: XguruDatabaseHandle,
  m: ReturnType<typeof buildHealthMetrics>,
  args: HealthToolArgs,
  firstFailingStep: "status" | "reach" | "engagement" | "profile_visits" | "follows" | "healthy",
  nonFollowerImpressionsHealthy: boolean,
) {
  return db.repos.operations.createHealthAudit({
    planTier: m.profile.planTier,
    hasLabelsOrNotices: m.hasLabels,
    medianViewsPerPost: m.medianViews,
    engagementRatePct: m.engagementPct,
    nonFollowerRepliesPresent: args.nonFollowerRepliesPresent === true,
    profileVisitsWeekly: m.profileVisits,
    profileVisitsGrowing: m.profileVisits > m.prevVisits,
    newFollowersWeekly: m.newFollowers,
    followersRisingWeekly: m.newFollowers > m.prevFollowers,
    firstFailingStep,
    shadowbanStepsJson: {
      postLabelsClean: !m.hasLabels,
      loginNoticesClean: !m.hasLabels,
      searchLatestVisible: args.visibleInNonFollowerSearch ?? true,
      suggestionVisible: args.visibleInSearchSuggestions ?? true,
      replyVisibilityOk: args.repliesVisibleNormally ?? true,
      nonFollowerImpressionsHealthy,
      flaggedTriggers: m.validTriggers,
    },
    creatorStudioJson: {
      activePaidPlan: m.profile.planTier !== "free",
      verifiedFollowersCount: m.profile.verifiedFollowerCount,
      verifiedHomeImpressions90d: args.verifiedHomeImpressions90d ?? 0,
      ageAndCountryEligible: true,
      identityVerified: args.identityVerified === true,
      payoutAccountConnected: args.payoutAccountConnected === true,
      applicationStatus: "not_applied",
      payouts: [],
    },
  });
}

function evaluateHealthCore(m: ReturnType<typeof buildHealthMetrics>, args: HealthToolArgs) {
  const healthReport = evaluateFiveNumberHealth({
    planTier: m.profile.planTier,
    hasPostLabels: m.hasLabels,
    hasAccountNotices: m.hasLabels,
    medianViewsPerPost: m.medianViews,
    engagementRate: m.engagementPct / 100,
    receivingNonFollowerReplies: args.nonFollowerRepliesPresent === true,
    currentWeekProfileVisits: m.profileVisits,
    previousWeekProfileVisits: m.prevVisits,
    currentWeekNewFollowers: m.newFollowers,
    previousWeekNewFollowers: m.prevFollowers,
  });
  const shadowbanReport = evaluateShadowbanAudit({
    postLabelsFound: m.hasLabels,
    loginNoticeFound: m.hasLabels,
    visibleInNonFollowerSearch: args.visibleInNonFollowerSearch ?? true,
    visibleInSearchSuggestions: args.visibleInSearchSuggestions ?? true,
    repliesVisibleNormally: args.repliesVisibleNormally ?? true,
    baselineNonFollowerImpressions: args.baselineNonFollowerImpressions ?? 1000,
    currentNonFollowerImpressions: args.currentNonFollowerImpressions ?? 1000,
    baselineFollowerImpressions: args.baselineFollowerImpressions ?? 200,
    currentFollowerImpressions: args.currentFollowerImpressions ?? 200,
    activeTriggers: m.validTriggers,
  });
  return { healthReport, shadowbanReport };
}

function runHealthAudit(db: XguruDatabaseHandle, args: HealthToolArgs, nowMs: number) {
  const m = buildHealthMetrics(db, args);
  const { healthReport, shadowbanReport } = evaluateHealthCore(m, args);
  const monetization = evaluateCreatorStudioReadiness(
    {
      planTier: m.profile.planTier,
      subscriptionActive: m.profile.planTier !== "free",
      verifiedFollowers: m.profile.verifiedFollowerCount,
      verifiedHomeTimelineOriginalImpressions90d: args.verifiedHomeImpressions90d ?? 0,
      ageYears: 21,
      eligibleCountry: true,
      originalPostsOnly: true,
      identityCheckCompleted: args.identityVerified === true,
      payoutAccountConnected: args.payoutAccountConnected === true,
    },
    nowMs,
  );
  const latestSaved = db.repos.operations.getLatestHealthAudit();
  const payoutVolatility = calculatePayoutVolatility(
    (latestSaved?.creatorStudioJson?.payouts ?? []).map((p) => ({
      periodLabel: p.paidAt,
      payoutUsd: p.amountUsd,
      impressions: p.impressions ?? 0,
    })),
  );
  const linkScan = scanBioAndPinnedLinks({
    bioText: m.profile.bio,
    pinnedPostText: resolvePinnedPostText(db),
  });
  const saved =
    args.save === true
      ? persistHealthAudit(
          db,
          m,
          args,
          healthReport.firstFailingStep?.id ?? "healthy",
          !shadowbanReport.nonFollowerDropDetected,
        )
      : null;
  return {
    healthReport,
    shadowbanReport,
    monetization,
    payoutVolatility,
    linkScan,
    underTheHoodUrl: X_UNDER_THE_HOOD_URL,
    saved,
  };
}

function buildRunwayPayload(db: XguruDatabaseHandle, now: Date) {
  const nowIso = now.toISOString();
  const nowMs = now.getTime();
  const published = db.repos.posts.listPosts({ status: "published" });
  const rollingMedian = calculateMedian(published.slice(0, 30).map((p) => p.views));
  const breakouts = published
    .map((p) =>
      evaluateV2Breakout(
        { id: p.id, views: p.views, publishedAtMs: Date.parse(p.publishedAt ?? p.createdAt) },
        rollingMedian,
        nowMs,
      ),
    )
    .filter((ev) => ev.triggered);
  return {
    runway: {
      storyBankCount: db.repos.vault.listStories().length,
      storyBankTarget: 100,
      recurringPeersCount: db.repos.engagement.listRecurringRegulars().length,
      publishedPostsCount: published.length,
      batchesCompleted: Math.floor(published.length / 30),
      introVersionsTested: db.repos.vault.listIntroVersions().length,
    },
    resurrection: selectResurrectionCandidates(
      published.map((p) => ({
        id: p.id,
        publishedAtMs: Date.parse(p.publishedAt ?? p.createdAt),
        views: p.views,
        gatePassed: p.gatePassed,
        retryCount: p.retryCount,
        nextRetryAtMs: p.nextRetryAt === null ? null : Date.parse(p.nextRetryAt),
      })),
      nowMs,
    ),
    selfQuoteDue: db.repos.posts.listSelfQuoteDuePosts(nowIso),
    rollingMedian,
    breakouts,
  };
}

function makeHealthAuditTool(deps: AgentToolDeps): XguruAgentTool {
  const { ctx } = deps;
  return defineXguruTool({
    name: "xguru_health_audit",
    label: "Account Health & Shadowban Audit",
    description:
      "Run 5-Number Account Health Check, 6-Step Shadowban Self-Audit, and Ch 17 Creator Studio Readiness check.",
    parameters: obj({
      hasLabelsOrNotices: opt(bool()),
      medianViewsPerPost: opt(num({ minimum: 0 })),
      engagementRatePct: opt(num({ minimum: 0 })),
      nonFollowerRepliesPresent: opt(bool()),
      profileVisitsWeekly: opt(num({ minimum: 0 })),
      previousWeekProfileVisits: opt(num({ minimum: 0 })),
      newFollowersWeekly: opt(num({ minimum: 0 })),
      previousWeekNewFollowers: opt(num({ minimum: 0 })),
      visibleInNonFollowerSearch: opt(bool()),
      visibleInSearchSuggestions: opt(bool()),
      repliesVisibleNormally: opt(bool()),
      baselineNonFollowerImpressions: opt(num({ minimum: 0 })),
      currentNonFollowerImpressions: opt(num({ minimum: 0 })),
      baselineFollowerImpressions: opt(num({ minimum: 0 })),
      currentFollowerImpressions: opt(num({ minimum: 0 })),
      activeTriggers: opt(arr(str())),
      verifiedHomeImpressions90d: opt(num({ minimum: 0 })),
      identityVerified: opt(bool()),
      payoutAccountConnected: opt(bool()),
      save: opt(bool()),
    }),
    run: (args) => {
      const result = runHealthAudit(ctx.getDb(), args, ctx.now().getTime());
      if (result.saved !== null) {
        ctx.emitMutation("health_audits", "create", result.saved.id);
      }
      return result;
    },
  });
}

export function createLabHealthTools(deps: AgentToolDeps): XguruAgentTool[] {
  const { ctx } = deps;
  const runwayTool = defineXguruTool({
    name: "xguru_runway_status",
    label: "90-Day Runway & Breakouts",
    description:
      "Inspect 90-day asset floor, Resurrection Queue, Day +4..+7 self-quote due posts, and >=5x V2 breakouts.",
    parameters: obj({}),
    run: () => buildRunwayPayload(ctx.getDb(), ctx.now()),
  });

  const crmListTool = defineXguruTool({
    name: "xguru_crm_list",
    label: "Audience CRM & Triage",
    description:
      'List Audience CRM recurring regulars ("Names, Not Views"), Daily 5-Reply Targets, and Critic Triage items.',
    parameters: obj({ triageBucket: opt(oneOf(CRITIC_TRIAGE_BUCKETS)) }),
    run: (args) => {
      const db = ctx.getDb();
      const profile = db.repos.profile.getOrCreateProfile();
      const mutualStats = db.repos.engagement.getMutualCircleStats(ctx.now().toISOString());
      return {
        regulars: db.repos.engagement.listRecurringRegulars(),
        dailyTargets: db.repos.engagement.listDailyReplyTargets(),
        triageItems: db.repos.engagement.listCriticTriage(args.triageBucket),
        mutualCircle: evaluateMutualCircle({
          mutualCount: mutualStats.mutualCount,
          activeWeeklyMutuals: mutualStats.activeWeeklyMutuals,
          followingCount: profile.followingCount,
        }),
      };
    },
  });

  return [makeHealthAuditTool(deps), runwayTool, crmListTool];
}
