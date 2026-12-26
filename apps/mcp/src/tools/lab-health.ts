import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  CRITIC_TRIAGE_BUCKETS,
  SHADOWBAN_TRIGGERS,
  type ShadowbanTriggerId,
  calculateMedian,
  calculatePayoutVolatility,
  evaluateCreatorStudioReadiness,
  evaluateFiveNumberHealth,
  evaluateShadowbanAudit,
  evaluateV2Breakout,
  selectResurrectionCandidates,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { z } from "zod";
import { type McpContext, runSafeTool } from "../context.js";

const SHADOWBAN_TRIGGER_IDS: readonly ShadowbanTriggerId[] = SHADOWBAN_TRIGGERS.map((t) => t.id);

interface HealthToolArgs {
  hasLabelsOrNotices?: boolean;
  medianViewsPerPost?: number;
  engagementRatePct?: number;
  nonFollowerRepliesPresent?: boolean;
  profileVisitsWeekly?: number;
  previousWeekProfileVisits?: number;
  newFollowersWeekly?: number;
  previousWeekNewFollowers?: number;
  visibleInNonFollowerSearch?: boolean;
  visibleInSearchSuggestions?: boolean;
  repliesVisibleNormally?: boolean;
  baselineNonFollowerImpressions?: number;
  currentNonFollowerImpressions?: number;
  baselineFollowerImpressions?: number;
  currentFollowerImpressions?: number;
  activeTriggers?: string[];
  verifiedHomeImpressions90d?: number;
  identityVerified?: boolean;
  payoutAccountConnected?: boolean;
  save?: boolean;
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

function persistMcpHealthAudit(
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
  const saved =
    args.save === true
      ? persistMcpHealthAudit(
          db,
          m,
          args,
          healthReport.firstFailingStep?.id ?? "healthy",
          !shadowbanReport.nonFollowerDropDetected,
        )
      : null;
  return { healthReport, shadowbanReport, monetization, payoutVolatility, saved };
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
      })),
      nowMs,
    ),
    selfQuoteDue: db.repos.posts.listSelfQuoteDuePosts(nowIso),
    rollingMedian,
    breakouts,
  };
}

function registerHealthAuditTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_health_audit",
    {
      description:
        "Run 5-Number Account Health Check, 6-Step Shadowban Self-Audit, and Ch 17 Creator Studio Readiness check.",
      inputSchema: {
        hasLabelsOrNotices: z.boolean().optional(),
        medianViewsPerPost: z.number().min(0).optional(),
        engagementRatePct: z.number().min(0).optional(),
        nonFollowerRepliesPresent: z.boolean().optional(),
        profileVisitsWeekly: z.number().min(0).optional(),
        previousWeekProfileVisits: z.number().min(0).optional(),
        newFollowersWeekly: z.number().min(0).optional(),
        previousWeekNewFollowers: z.number().min(0).optional(),
        visibleInNonFollowerSearch: z.boolean().optional(),
        visibleInSearchSuggestions: z.boolean().optional(),
        repliesVisibleNormally: z.boolean().optional(),
        baselineNonFollowerImpressions: z.number().min(0).optional(),
        currentNonFollowerImpressions: z.number().min(0).optional(),
        baselineFollowerImpressions: z.number().min(0).optional(),
        currentFollowerImpressions: z.number().min(0).optional(),
        activeTriggers: z.array(z.string()).optional(),
        verifiedHomeImpressions90d: z.number().min(0).optional(),
        identityVerified: z.boolean().optional(),
        payoutAccountConnected: z.boolean().optional(),
        save: z.boolean().optional(),
      },
    },
    (args) =>
      runSafeTool(() => ctx.withDb((db) => runHealthAudit(db, args, ctx.getNow().getTime()))),
  );
}

function registerRunwayAndCrmTools(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_runway_status",
    {
      description:
        "Inspect 90-day asset floor, Resurrection Queue, Day +4..+7 self-quote due posts, and >=5x V2 breakouts.",
      annotations: { readOnlyHint: true },
    },
    () => runSafeTool(() => ctx.withDb((db) => buildRunwayPayload(db, ctx.getNow()))),
  );

  server.registerTool(
    "xguru_crm_list",
    {
      description:
        'List Audience CRM recurring regulars ("Names, Not Views"), Daily 5-Reply Targets, and Critic Triage items.',
      inputSchema: { triageBucket: z.enum(CRITIC_TRIAGE_BUCKETS).optional() },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => ({
          regulars: db.repos.engagement.listRecurringRegulars(),
          dailyTargets: db.repos.engagement.listDailyReplyTargets(),
          triageItems: db.repos.engagement.listCriticTriage(args.triageBucket),
        })),
      ),
  );
}

export function registerLabHealthTools(server: McpServer, ctx: McpContext): void {
  registerHealthAuditTool(server, ctx);
  registerRunwayAndCrmTools(server, ctx);
}
