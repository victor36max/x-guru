import {
  SHADOWBAN_TRIGGERS,
  type ShadowbanTriggerId,
  evaluateCreatorStudioReadiness,
  evaluateFiveNumberHealth,
  evaluateShadowbanAudit,
} from "@x-guru/core";
import type { ServerContext } from "../context.js";
import { asNullableString, asOptBoolean, asOptNumber, asStringArray } from "../http-utils.js";

function parseShadowbanTriggers(raw: readonly string[]): ShadowbanTriggerId[] {
  const valid = new Set<string>(SHADOWBAN_TRIGGERS.map((t) => t.id));
  const out: ShadowbanTriggerId[] = [];
  for (const item of raw) {
    if (valid.has(item)) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- validated against SHADOWBAN_TRIGGERS
      out.push(item as ShadowbanTriggerId);
    }
  }
  return out;
}

function buildShadowbanInput(body: Record<string, unknown>) {
  const steps = {
    postLabelsClean: asOptBoolean(body, "postLabelsClean") ?? true,
    loginNoticesClean: asOptBoolean(body, "loginNoticesClean") ?? true,
    searchLatestVisible: asOptBoolean(body, "searchLatestVisible") ?? true,
    suggestionVisible: asOptBoolean(body, "suggestionVisible") ?? true,
    replyVisibilityOk: asOptBoolean(body, "replyVisibilityOk") ?? true,
    nonFollowerImpressionsHealthy: asOptBoolean(body, "nonFollowerImpressionsHealthy") ?? true,
    flaggedTriggers: asStringArray(body, "flaggedTriggers"),
  };
  const report = evaluateShadowbanAudit({
    postLabelsFound: !steps.postLabelsClean,
    loginNoticeFound: !steps.loginNoticesClean,
    visibleInNonFollowerSearch: steps.searchLatestVisible,
    visibleInSearchSuggestions: steps.suggestionVisible,
    repliesVisibleNormally: steps.replyVisibilityOk,
    baselineNonFollowerImpressions: 1000,
    currentNonFollowerImpressions: steps.nonFollowerImpressionsHealthy ? 1000 : 100,
    baselineFollowerImpressions: 200,
    currentFollowerImpressions: 200,
    activeTriggers: parseShadowbanTriggers(steps.flaggedTriggers),
  });
  return { steps, report };
}

function buildMonetizationState(ctx: ServerContext, body: Record<string, unknown>) {
  const profile = ctx.getDb().repos.profile.getOrCreateProfile();
  const state = {
    activePaidPlan: profile.planTier !== "free",
    verifiedFollowersCount: profile.verifiedFollowerCount,
    verifiedHomeImpressions90d: asOptNumber(body, "verifiedHomeImpressions90d") ?? 0,
    ageAndCountryEligible: asOptBoolean(body, "ageAndCountryEligible") ?? true,
    identityVerified: asOptBoolean(body, "identityVerified") === true,
    payoutAccountConnected: asOptBoolean(body, "payoutAccountConnected") === true,
    applicationStatus: "not_applied" as const,
    payouts: [],
  };
  const report = evaluateCreatorStudioReadiness(
    {
      planTier: profile.planTier,
      subscriptionActive: state.activePaidPlan,
      verifiedFollowers: state.verifiedFollowersCount,
      verifiedHomeTimelineOriginalImpressions90d: state.verifiedHomeImpressions90d,
      ageYears: state.ageAndCountryEligible ? 21 : 17,
      eligibleCountry: state.ageAndCountryEligible,
      originalPostsOnly: true,
      identityCheckCompleted: state.identityVerified,
      payoutAccountConnected: state.payoutAccountConnected,
    },
    ctx.now().getTime(),
  );
  return { state, report };
}

function buildHealthMetrics(body: Record<string, unknown>) {
  const profileVisitsWeekly = asOptNumber(body, "profileVisitsWeekly") ?? 0;
  const newFollowersWeekly = asOptNumber(body, "newFollowersWeekly") ?? 0;
  const profileVisitsGrowing = asOptBoolean(body, "profileVisitsGrowing") === true;
  const followersRisingWeekly = asOptBoolean(body, "followersRisingWeekly") === true;
  return {
    hasLabels: asOptBoolean(body, "hasLabelsOrNotices") === true,
    medianViews: asOptNumber(body, "medianViewsPerPost") ?? 0,
    engagementRatePct: asOptNumber(body, "engagementRatePct") ?? 0,
    nonFollowerRepliesPresent: asOptBoolean(body, "nonFollowerRepliesPresent") === true,
    profileVisitsWeekly,
    prevVisits:
      asOptNumber(body, "previousWeekProfileVisits") ??
      (profileVisitsGrowing ? Math.max(0, profileVisitsWeekly - 1) : profileVisitsWeekly),
    profileVisitsGrowing,
    newFollowersWeekly,
    prevFollowers:
      asOptNumber(body, "previousWeekNewFollowers") ??
      (followersRisingWeekly ? Math.max(0, newFollowersWeekly - 1) : newFollowersWeekly),
    followersRisingWeekly,
  };
}

export function evaluateAndSaveHealth(ctx: ServerContext, body: Record<string, unknown>) {
  const profile = ctx.getDb().repos.profile.getOrCreateProfile();
  const m = buildHealthMetrics(body);
  const healthReport = evaluateFiveNumberHealth({
    planTier: profile.planTier,
    hasPostLabels: m.hasLabels,
    hasAccountNotices: m.hasLabels,
    medianViewsPerPost: m.medianViews,
    engagementRate: m.engagementRatePct / 100,
    receivingNonFollowerReplies: m.nonFollowerRepliesPresent,
    currentWeekProfileVisits: m.profileVisitsWeekly,
    previousWeekProfileVisits: m.prevVisits,
    currentWeekNewFollowers: m.newFollowersWeekly,
    previousWeekNewFollowers: m.prevFollowers,
  });
  const shadowban = buildShadowbanInput(body);
  const monetization = buildMonetizationState(ctx, body);
  const saved = ctx.getDb().repos.operations.createHealthAudit({
    planTier: profile.planTier,
    hasLabelsOrNotices: m.hasLabels,
    medianViewsPerPost: m.medianViews,
    engagementRatePct: m.engagementRatePct,
    nonFollowerRepliesPresent: m.nonFollowerRepliesPresent,
    profileVisitsWeekly: m.profileVisitsWeekly,
    profileVisitsGrowing: m.profileVisitsGrowing,
    newFollowersWeekly: m.newFollowersWeekly,
    followersRisingWeekly: m.followersRisingWeekly,
    firstFailingStep: healthReport.firstFailingStep?.id ?? "healthy",
    shadowbanStepsJson: shadowban.steps,
    creatorStudioJson: monetization.state,
    notes: asNullableString(body, "notes"),
  });
  ctx.emitMutation("health_audits", "create", saved.id);
  return {
    audit: saved,
    healthReport,
    shadowbanReport: shadowban.report,
    monetization: monetization.report,
  };
}
