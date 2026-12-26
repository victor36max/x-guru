import {
  SHADOWBAN_TRIGGERS,
  type ShadowbanTriggerId,
  evaluateCreatorStudioReadiness,
  evaluateFiveNumberHealth,
  evaluateShadowbanAudit,
} from "@x-guru/core";
import type { ServerContext } from "../context.js";
import {
  asNullableString,
  asOptBoolean,
  asOptNumber,
  asStringArray,
  parseEnum,
} from "../http-utils.js";

const SHADOWBAN_TRIGGER_IDS: readonly ShadowbanTriggerId[] = SHADOWBAN_TRIGGERS.map((t) => t.id);

export interface SaveHealthAuditRequest {
  readonly hasLabelsOrNotices?: boolean;
  readonly medianViewsPerPost?: number;
  readonly engagementRatePct?: number;
  readonly nonFollowerRepliesPresent?: boolean;
  readonly profileVisitsWeekly?: number;
  readonly previousWeekProfileVisits?: number;
  readonly profileVisitsGrowing?: boolean;
  readonly newFollowersWeekly?: number;
  readonly previousWeekNewFollowers?: number;
  readonly followersRisingWeekly?: boolean;
  readonly postLabelsClean?: boolean;
  readonly loginNoticesClean?: boolean;
  readonly searchLatestVisible?: boolean;
  readonly suggestionVisible?: boolean;
  readonly replyVisibilityOk?: boolean;
  readonly nonFollowerImpressionsHealthy?: boolean;
  readonly flaggedTriggers?: readonly string[];
  readonly verifiedHomeImpressions90d?: number;
  readonly ageAndCountryEligible?: boolean;
  readonly identityVerified?: boolean;
  readonly payoutAccountConnected?: boolean;
  readonly notes?: string | null;
}

export function parseSaveHealthAuditBody(body: Record<string, unknown>): SaveHealthAuditRequest {
  return {
    hasLabelsOrNotices: asOptBoolean(body, "hasLabelsOrNotices"),
    medianViewsPerPost: asOptNumber(body, "medianViewsPerPost"),
    engagementRatePct: asOptNumber(body, "engagementRatePct"),
    nonFollowerRepliesPresent: asOptBoolean(body, "nonFollowerRepliesPresent"),
    profileVisitsWeekly: asOptNumber(body, "profileVisitsWeekly"),
    previousWeekProfileVisits: asOptNumber(body, "previousWeekProfileVisits"),
    profileVisitsGrowing: asOptBoolean(body, "profileVisitsGrowing"),
    newFollowersWeekly: asOptNumber(body, "newFollowersWeekly"),
    previousWeekNewFollowers: asOptNumber(body, "previousWeekNewFollowers"),
    followersRisingWeekly: asOptBoolean(body, "followersRisingWeekly"),
    postLabelsClean: asOptBoolean(body, "postLabelsClean"),
    loginNoticesClean: asOptBoolean(body, "loginNoticesClean"),
    searchLatestVisible: asOptBoolean(body, "searchLatestVisible"),
    suggestionVisible: asOptBoolean(body, "suggestionVisible"),
    replyVisibilityOk: asOptBoolean(body, "replyVisibilityOk"),
    nonFollowerImpressionsHealthy: asOptBoolean(body, "nonFollowerImpressionsHealthy"),
    flaggedTriggers: asStringArray(body, "flaggedTriggers"),
    verifiedHomeImpressions90d: asOptNumber(body, "verifiedHomeImpressions90d"),
    ageAndCountryEligible: asOptBoolean(body, "ageAndCountryEligible"),
    identityVerified: asOptBoolean(body, "identityVerified"),
    payoutAccountConnected: asOptBoolean(body, "payoutAccountConnected"),
    notes: asNullableString(body, "notes"),
  };
}

function parseShadowbanTriggers(raw: readonly string[]): ShadowbanTriggerId[] {
  const out: ShadowbanTriggerId[] = [];
  for (const item of raw) {
    if ((SHADOWBAN_TRIGGER_IDS as readonly string[]).includes(item)) {
      const parsed = parseEnum(item, SHADOWBAN_TRIGGER_IDS, "shadowban trigger");
      if (parsed !== undefined) {
        out.push(parsed);
      }
    }
  }
  return out;
}

function buildShadowbanInput(input: SaveHealthAuditRequest) {
  const steps = {
    postLabelsClean: input.postLabelsClean ?? true,
    loginNoticesClean: input.loginNoticesClean ?? true,
    searchLatestVisible: input.searchLatestVisible ?? true,
    suggestionVisible: input.suggestionVisible ?? true,
    replyVisibilityOk: input.replyVisibilityOk ?? true,
    nonFollowerImpressionsHealthy: input.nonFollowerImpressionsHealthy ?? true,
    flaggedTriggers: [...(input.flaggedTriggers ?? [])],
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

function buildMonetizationState(ctx: ServerContext, input: SaveHealthAuditRequest) {
  const profile = ctx.getDb().repos.profile.getOrCreateProfile();
  const state = {
    activePaidPlan: profile.planTier !== "free",
    verifiedFollowersCount: profile.verifiedFollowerCount,
    verifiedHomeImpressions90d: input.verifiedHomeImpressions90d ?? 0,
    ageAndCountryEligible: input.ageAndCountryEligible ?? true,
    identityVerified: input.identityVerified === true,
    payoutAccountConnected: input.payoutAccountConnected === true,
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

function buildHealthMetrics(input: SaveHealthAuditRequest) {
  const profileVisitsWeekly = input.profileVisitsWeekly ?? 0;
  const newFollowersWeekly = input.newFollowersWeekly ?? 0;
  const profileVisitsGrowing = input.profileVisitsGrowing === true;
  const followersRisingWeekly = input.followersRisingWeekly === true;
  return {
    hasLabels: input.hasLabelsOrNotices === true,
    medianViews: input.medianViewsPerPost ?? 0,
    engagementRatePct: input.engagementRatePct ?? 0,
    nonFollowerRepliesPresent: input.nonFollowerRepliesPresent === true,
    profileVisitsWeekly,
    prevVisits:
      input.previousWeekProfileVisits ??
      (profileVisitsGrowing ? Math.max(0, profileVisitsWeekly - 1) : profileVisitsWeekly),
    profileVisitsGrowing,
    newFollowersWeekly,
    prevFollowers:
      input.previousWeekNewFollowers ??
      (followersRisingWeekly ? Math.max(0, newFollowersWeekly - 1) : newFollowersWeekly),
    followersRisingWeekly,
  };
}

export function evaluateAndSaveHealth(ctx: ServerContext, input: SaveHealthAuditRequest) {
  const profile = ctx.getDb().repos.profile.getOrCreateProfile();
  const m = buildHealthMetrics(input);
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
  const shadowban = buildShadowbanInput(input);
  const monetization = buildMonetizationState(ctx, input);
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
    notes: input.notes,
  });
  ctx.emitMutation("health_audits", "create", saved.id);
  return {
    audit: saved,
    healthReport,
    shadowbanReport: shadowban.report,
    monetization: monetization.report,
  };
}
