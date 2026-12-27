import type {
  BioPinnedLinkScanResult,
  CreatorStudioApplicationStatus,
  CreatorStudioPayoutEntry,
  CreatorStudioReadinessResult,
  CreatorStudioState,
  FiveNumberHealthReport,
  PlanTier,
  ShadowbanAuditReport,
  ShadowbanAuditState,
} from "@x-guru/core";

export interface SaveHealthAuditPayload {
  readonly hasLabelsOrNotices: boolean;
  readonly medianViewsPerPost: number;
  readonly engagementRatePct: number;
  readonly nonFollowerRepliesPresent: boolean;
  readonly profileVisitsWeekly: number;
  readonly previousWeekProfileVisits?: number;
  readonly profileVisitsGrowing: boolean;
  readonly newFollowersWeekly: number;
  readonly previousWeekNewFollowers?: number;
  readonly followersRisingWeekly: boolean;
  readonly postLabelsClean?: boolean;
  readonly loginNoticesClean?: boolean;
  readonly searchLatestVisible?: boolean;
  readonly suggestionVisible?: boolean;
  readonly replyVisibilityOk?: boolean;
  readonly nonFollowerImpressionsHealthy?: boolean;
  readonly flaggedTriggers?: readonly string[];
  readonly verifiedHomeImpressions90d?: number;
  readonly ageAndCountryEligible?: boolean;
  readonly originalPostsOnly?: boolean;
  readonly identityVerified?: boolean;
  readonly payoutAccountConnected?: boolean;
  readonly applicationStatus?: CreatorStudioApplicationStatus;
  readonly rejectedAt?: string | null;
  readonly appealSubmittedAt?: string | null;
  readonly retryEligibleDate?: string | null;
  readonly payouts?: readonly CreatorStudioPayoutEntry[];
  readonly notes?: string | null;
}

export interface HealthAuditRecordDto {
  readonly id: string;
  readonly auditDate?: string;
  readonly planTier: PlanTier;
  readonly hasLabelsOrNotices?: boolean;
  readonly firstFailingStep: string;
  readonly medianViewsPerPost: number;
  readonly engagementRatePct: number;
  readonly nonFollowerRepliesPresent?: boolean;
  readonly profileVisitsWeekly?: number;
  readonly profileVisitsGrowing?: boolean;
  readonly newFollowersWeekly?: number;
  readonly followersRisingWeekly?: boolean;
  readonly shadowbanStepsJson?: ShadowbanAuditState;
  readonly creatorStudioJson?: CreatorStudioState;
  readonly notes?: string | null;
  readonly createdAt: string;
}

export interface SaveHealthAuditResponseDto {
  readonly audit: HealthAuditRecordDto;
  readonly healthReport: FiveNumberHealthReport;
  readonly shadowbanReport?: ShadowbanAuditReport;
  readonly monetization?: CreatorStudioReadinessResult;
  readonly linkScan?: BioPinnedLinkScanResult;
  readonly underTheHoodUrl?: string;
}

export interface HealthHistoryResponseDto {
  readonly latest: HealthAuditRecordDto | null;
  readonly history: readonly HealthAuditRecordDto[];
  readonly linkScan?: BioPinnedLinkScanResult;
  readonly underTheHoodUrl?: string;
}
