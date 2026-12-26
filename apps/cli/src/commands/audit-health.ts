import {
  SHADOWBAN_TRIGGERS,
  type ShadowbanTriggerId,
  calculateMedian,
  calculatePayoutVolatility,
  evaluateCreatorStudioReadiness,
  evaluateFiveNumberHealth,
  evaluateShadowbanAudit,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import type { Command } from "commander";
import {
  type CliContext,
  parseCsvValues,
  parseEnumValue,
  parseOptionalNumber,
} from "../context.js";

const SHADOWBAN_TRIGGER_IDS: readonly ShadowbanTriggerId[] = SHADOWBAN_TRIGGERS.map((t) => t.id);

interface HealthCliOpts {
  medianViews?: string;
  engagementPct?: string;
  nonFollowerReplies?: boolean;
  profileVisits?: string;
  prevProfileVisits?: string;
  newFollowers?: string;
  prevNewFollowers?: string;
  labels?: boolean;
  save?: boolean;
}

function buildHealthMetrics(db: XguruDatabaseHandle, opts: HealthCliOpts) {
  const published = db.repos.posts.listPosts({ status: "published" });
  const medianViews =
    parseOptionalNumber(opts.medianViews, "median-views") ??
    calculateMedian(published.slice(0, 30).map((p) => p.views));
  const engagementPct = parseOptionalNumber(opts.engagementPct, "engagement-pct") ?? 2;
  const profileVisits = parseOptionalNumber(opts.profileVisits, "profile-visits") ?? 0;
  const prevVisits =
    parseOptionalNumber(opts.prevProfileVisits, "prev-profile-visits") ?? profileVisits;
  const newFollowers = parseOptionalNumber(opts.newFollowers, "new-followers") ?? 0;
  const prevFollowers =
    parseOptionalNumber(opts.prevNewFollowers, "prev-new-followers") ?? newFollowers;
  return {
    medianViews,
    engagementPct,
    profileVisits,
    prevVisits,
    newFollowers,
    prevFollowers,
    hasLabels: opts.labels === true,
    nonFollowerReplies: opts.nonFollowerReplies === true,
  };
}

function persistHealthAudit(
  db: XguruDatabaseHandle,
  m: ReturnType<typeof buildHealthMetrics>,
  firstFailingStep: "status" | "reach" | "engagement" | "profile_visits" | "follows" | "healthy",
) {
  const profile = db.repos.profile.getOrCreateProfile();
  return db.repos.operations.createHealthAudit({
    planTier: profile.planTier,
    hasLabelsOrNotices: m.hasLabels,
    medianViewsPerPost: m.medianViews,
    engagementRatePct: m.engagementPct,
    nonFollowerRepliesPresent: m.nonFollowerReplies,
    profileVisitsWeekly: m.profileVisits,
    profileVisitsGrowing: m.profileVisits > m.prevVisits,
    newFollowersWeekly: m.newFollowers,
    followersRisingWeekly: m.newFollowers > m.prevFollowers,
    firstFailingStep,
    shadowbanStepsJson: {
      postLabelsClean: !m.hasLabels,
      loginNoticesClean: !m.hasLabels,
      searchLatestVisible: true,
      suggestionVisible: true,
      replyVisibilityOk: true,
      nonFollowerImpressionsHealthy: true,
      flaggedTriggers: [],
    },
    creatorStudioJson: {
      activePaidPlan: profile.planTier !== "free",
      verifiedFollowersCount: profile.verifiedFollowerCount,
      verifiedHomeImpressions90d: 0,
      ageAndCountryEligible: true,
      identityVerified: false,
      payoutAccountConnected: false,
      applicationStatus: "not_applied",
      payouts: [],
    },
  });
}

function runHealthCheck(db: XguruDatabaseHandle, opts: HealthCliOpts) {
  const profile = db.repos.profile.getOrCreateProfile();
  const m = buildHealthMetrics(db, opts);
  const report = evaluateFiveNumberHealth({
    planTier: profile.planTier,
    hasPostLabels: m.hasLabels,
    hasAccountNotices: m.hasLabels,
    medianViewsPerPost: m.medianViews,
    engagementRate: m.engagementPct / 100,
    receivingNonFollowerReplies: m.nonFollowerReplies,
    currentWeekProfileVisits: m.profileVisits,
    previousWeekProfileVisits: m.prevVisits,
    currentWeekNewFollowers: m.newFollowers,
    previousWeekNewFollowers: m.prevFollowers,
  });
  const saved =
    opts.save === true ? persistHealthAudit(db, m, report.firstFailingStep?.id ?? "healthy") : null;
  return { report, saved };
}

function registerHealth(program: Command, ctx: CliContext): void {
  program
    .command("health")
    .description("5-Number Account Health Check")
    .command("check")
    .description("Run ordered stop-at-first-No 5-Number Account Health Check")
    .option("--median-views <n>", "Median views per post")
    .option("--engagement-pct <n>", "Engagement rate percent")
    .option("--non-follower-replies", "Receiving non-follower replies")
    .option("--profile-visits <n>", "Weekly profile visits")
    .option("--prev-profile-visits <n>", "Previous week profile visits")
    .option("--new-followers <n>", "Weekly new followers")
    .option("--prev-new-followers <n>", "Previous week new followers")
    .option("--labels", "Account has post labels or notices")
    .option("--save", "Persist audit to SQLite health_audits")
    .action((opts: HealthCliOpts, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) => runHealthCheck(db, opts));
      ctx.emit(cmd, payload, `Health: ${payload.report.firstFailingStep?.id ?? "healthy"}`);
    });
}

function registerShadowban(program: Command, ctx: CliContext): void {
  program
    .command("shadowban")
    .description("6-Step Shadowban Self-Audit")
    .command("audit")
    .description("Run 6-Step manual shadowban self-audit")
    .option("--post-labels-found", "Post labels detected")
    .option("--login-notice-found", "Login notice detected")
    .option("--hidden-from-search", "Not visible in non-follower search")
    .option("--hidden-from-suggestions", "Not visible in suggestions")
    .option("--replies-hidden", "Replies hidden")
    .option("--baseline-nf <n>", "Baseline non-follower impressions", "1000")
    .option("--current-nf <n>", "Current non-follower impressions", "1000")
    .option("--triggers <csv>", "Active trigger IDs")
    .action(
      (
        opts: {
          postLabelsFound?: boolean;
          loginNoticeFound?: boolean;
          hiddenFromSearch?: boolean;
          hiddenFromSuggestions?: boolean;
          repliesHidden?: boolean;
          baselineNf: string;
          currentNf: string;
          triggers?: string;
        },
        cmd: Command,
      ) => {
        const activeTriggers = parseCsvValues(opts.triggers).flatMap((item) => {
          const parsed = parseEnumValue(item, SHADOWBAN_TRIGGER_IDS, "shadowban trigger");
          return parsed === undefined ? [] : [parsed];
        });
        const report = evaluateShadowbanAudit({
          postLabelsFound: opts.postLabelsFound === true,
          loginNoticeFound: opts.loginNoticeFound === true,
          visibleInNonFollowerSearch: opts.hiddenFromSearch !== true,
          visibleInSearchSuggestions: opts.hiddenFromSuggestions !== true,
          repliesVisibleNormally: opts.repliesHidden !== true,
          baselineNonFollowerImpressions:
            parseOptionalNumber(opts.baselineNf, "baseline-nf") ?? 1000,
          currentNonFollowerImpressions: parseOptionalNumber(opts.currentNf, "current-nf") ?? 1000,
          baselineFollowerImpressions: 200,
          currentFollowerImpressions: 200,
          activeTriggers,
        });
        ctx.emit(cmd, report, `Shadowban Audit: status=${report.status}`);
      },
    );
}

function buildMonetizationPayload(
  db: XguruDatabaseHandle,
  nowMs: number,
  opts: {
    impressions90d?: string;
    replyImpressions90d?: string;
    identityVerified?: boolean;
    payoutConnected?: boolean;
  },
) {
  const profile = db.repos.profile.getOrCreateProfile();
  const cs = db.repos.operations.getLatestHealthAudit()?.creatorStudioJson ?? null;
  const readiness = evaluateCreatorStudioReadiness(
    {
      planTier: profile.planTier,
      subscriptionActive: profile.planTier !== "free",
      verifiedFollowers: profile.verifiedFollowerCount,
      verifiedHomeTimelineOriginalImpressions90d:
        parseOptionalNumber(opts.impressions90d, "impressions-90d") ??
        cs?.verifiedHomeImpressions90d ??
        0,
      replyImpressions90d:
        parseOptionalNumber(opts.replyImpressions90d, "reply-impressions-90d") ?? 0,
      ageYears: 21,
      eligibleCountry: cs?.ageAndCountryEligible ?? true,
      originalPostsOnly: true,
      identityCheckCompleted: opts.identityVerified ?? cs?.identityVerified ?? false,
      payoutAccountConnected: opts.payoutConnected ?? cs?.payoutAccountConnected ?? false,
    },
    nowMs,
  );
  const volatility = calculatePayoutVolatility(
    (cs?.payouts ?? []).map((p) => ({
      periodLabel: p.paidAt,
      payoutUsd: p.amountUsd,
      impressions: p.impressions ?? 0,
    })),
  );
  return { stage: profile.currentStage, readiness, volatility };
}

function registerMonetization(program: Command, ctx: CliContext): void {
  program
    .command("monetization")
    .description("Creator Studio monetization readiness")
    .command("status")
    .description("Check Ch 17 Creator Studio readiness bar")
    .option("--impressions-90d <n>", "Verified Home Timeline original impressions in 90d")
    .option("--reply-impressions-90d <n>", "Excluded reply impressions in 90d")
    .option("--identity-verified", "Day-0 identity check done")
    .option("--payout-connected", "Day-0 payout account connected")
    .action(
      (
        opts: {
          impressions90d?: string;
          replyImpressions90d?: string;
          identityVerified?: boolean;
          payoutConnected?: boolean;
        },
        cmd: Command,
      ) => {
        const payload = ctx.withDb(cmd, (db) =>
          buildMonetizationPayload(db, ctx.getNow().getTime(), opts),
        );
        ctx.emit(
          cmd,
          payload,
          `Creator Studio: meetsAllBars=${String(payload.readiness.meetsAllBars)}`,
        );
      },
    );
}

export function registerAuditHealthCommands(program: Command, ctx: CliContext): void {
  registerHealth(program, ctx);
  registerShadowban(program, ctx);
  registerMonetization(program, ctx);
}
