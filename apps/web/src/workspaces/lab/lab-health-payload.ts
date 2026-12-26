import type { HealthAuditRecordDto, SaveHealthAuditPayload } from "../../lib";

export function buildMergedHealthAuditPayload(
  latest: HealthAuditRecordDto | null | undefined,
  overrides: Partial<SaveHealthAuditPayload>,
): SaveHealthAuditPayload {
  const latestSb = latest?.shadowbanStepsJson;
  const latestCs = latest?.creatorStudioJson;
  return {
    hasLabelsOrNotices: latest?.hasLabelsOrNotices ?? false,
    medianViewsPerPost: latest?.medianViewsPerPost ?? 0,
    engagementRatePct: latest?.engagementRatePct ?? 0,
    nonFollowerRepliesPresent: latest?.nonFollowerRepliesPresent ?? true,
    profileVisitsWeekly: latest?.profileVisitsWeekly ?? 0,
    profileVisitsGrowing: latest?.profileVisitsGrowing ?? false,
    newFollowersWeekly: latest?.newFollowersWeekly ?? 0,
    followersRisingWeekly: latest?.followersRisingWeekly ?? false,
    postLabelsClean: latestSb?.postLabelsClean ?? true,
    loginNoticesClean: latestSb?.loginNoticesClean ?? true,
    searchLatestVisible: latestSb?.searchLatestVisible ?? true,
    suggestionVisible: latestSb?.suggestionVisible ?? true,
    replyVisibilityOk: latestSb?.replyVisibilityOk ?? true,
    nonFollowerImpressionsHealthy: latestSb?.nonFollowerImpressionsHealthy ?? true,
    flaggedTriggers: latestSb?.flaggedTriggers ?? [],
    verifiedHomeImpressions90d: latestCs?.verifiedHomeImpressions90d ?? 0,
    ageAndCountryEligible: latestCs?.ageAndCountryEligible ?? true,
    originalPostsOnly: latestCs?.originalPostsOnly ?? true,
    identityVerified: latestCs?.identityVerified ?? false,
    payoutAccountConnected: latestCs?.payoutAccountConnected ?? false,
    applicationStatus: latestCs?.applicationStatus ?? "not_applied",
    rejectedAt: latestCs?.rejectedAt ?? null,
    appealSubmittedAt: latestCs?.appealSubmittedAt ?? null,
    retryEligibleDate: latestCs?.retryEligibleDate ?? null,
    payouts: latestCs?.payouts ?? [],
    ...overrides,
  };
}
