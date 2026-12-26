import type {
  AccountStage,
  AvailabilityWindow,
  ByokLlmConfig,
  DailySprintSlots,
  FiveNumberHealthReport,
  PlanTier,
  PostStarter,
  ProfileMatchResult,
  QuestDayStatus,
  QuestProgressSummary,
  SmallAccountAuditionStatus,
  V2BreakoutEvaluation,
} from "@x-guru/core";

export interface AccountProfileDto {
  readonly id: number;
  readonly handle: string;
  readonly planTier: PlanTier;
  readonly followerCount: number;
  readonly verifiedFollowerCount: number;
  readonly bio: string;
  readonly avatarPath: string | null;
  readonly pinnedPostId: string | null;
  readonly offlineAnchor: string;
  readonly currentStage: AccountStage;
  readonly xApiEnabled: boolean;
  readonly dailyCreditBudget: number;
  readonly byokLlmConfigJson: ByokLlmConfig | null;
  readonly availabilityWindowsJson: readonly AvailabilityWindow[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TopicPillarDto {
  readonly id: string;
  readonly slot: number;
  readonly label: string;
  readonly category: string;
  readonly active: boolean;
}

export interface CredentialsStatusDto {
  readonly credentialsPath: string;
  readonly hasXApiBearerToken: boolean;
  readonly hasXApiUserToken: boolean;
  readonly maskedBearerToken: string | null;
  readonly maskedUserToken: string | null;
  readonly byokProvidersConfigured: readonly ("grok" | "claude" | "openai" | "gemini")[];
}

export interface ProfileResponseDto {
  readonly profile: AccountProfileDto;
  readonly topics: readonly TopicPillarDto[];
  readonly credentials: CredentialsStatusDto;
}

export interface UpdateProfilePayload {
  readonly handle?: string;
  readonly planTier?: PlanTier;
  readonly followerCount?: number;
  readonly verifiedFollowerCount?: number;
  readonly bio?: string;
  readonly offlineAnchor?: string;
  readonly currentStage?: AccountStage;
  readonly xApiEnabled?: boolean;
  readonly dailyCreditBudget?: number;
  readonly byokLlmConfigJson?: ByokLlmConfig | null;
  readonly availabilityWindowsJson?: readonly AvailabilityWindow[];
}

export interface SaveCredentialsPayload {
  readonly xapi?: {
    readonly bearerToken?: string;
    readonly oauthAccessToken?: string;
    readonly apiKey?: string;
    readonly apiSecret?: string;
    readonly accessToken?: string;
    readonly accessTokenSecret?: string;
  };
  readonly byok?: {
    readonly grokApiKey?: string;
    readonly claudeApiKey?: string;
    readonly openaiApiKey?: string;
    readonly geminiApiKey?: string;
  };
}

export interface XApiLedgerEntryDto {
  readonly id: string;
  readonly endpoint: string;
  readonly estimatedUnits: number;
  readonly cacheHit: boolean;
  readonly triggeredBy: string;
  readonly createdAt: string;
}

export interface XApiStatusDto {
  readonly xApiEnabled: boolean;
  readonly dailyCreditBudget: number;
  readonly usageToday: {
    readonly ledgerDate: string;
    readonly totalCalls: number;
    readonly billedCalls: number;
    readonly cacheHits: number;
    readonly billedUnits: number;
  };
  readonly remainingBudget: number;
  readonly cacheStats: {
    readonly totalEntries: number;
    readonly freshEntries: number;
    readonly expiredEntries: number;
  };
  readonly credentials: CredentialsStatusDto;
  readonly ledger?: readonly XApiLedgerEntryDto[];
}

export interface XApiPlannedEndpointDto {
  readonly method: "GET" | "POST";
  readonly endpoint: string;
  readonly cacheKey: string | null;
  readonly estimatedUnits: number;
  readonly cached: boolean;
}

export interface XApiCallEstimateDto {
  readonly operation: string;
  readonly xApiEnabled: boolean;
  readonly estimatedCalls: number;
  readonly estimatedUnits: number;
  readonly cacheHits: number;
  readonly billableCalls: number;
  readonly billableUnits: number;
  readonly dailyBudget: number;
  readonly usedUnitsToday: number;
  readonly remainingBudget: number;
  readonly withinBudget: boolean;
  readonly endpoints: readonly XApiPlannedEndpointDto[];
  readonly blockedReason: string | null;
}

export interface ImportedPostDto {
  readonly id: string;
  readonly body: string;
  readonly views: number;
  readonly likes: number;
  readonly replies: number;
  readonly bookmarks: number;
  readonly publishedAt: string | null;
}

export interface XApiSyncProfileResponseDto {
  readonly ok: boolean;
  readonly mode: string;
  readonly error?: string;
  readonly estimate?: XApiCallEstimateDto;
  readonly data?: {
    readonly profile: {
      readonly id: string;
      readonly username: string;
      readonly name: string;
      readonly description: string;
      readonly profileImageUrl: string | null;
      readonly pinnedTweetId: string | null;
      readonly followersCount: number;
      readonly followingCount: number;
      readonly tweetCount: number;
      readonly verified: boolean;
      readonly verifiedType: string | null;
    };
    readonly importedPosts: {
      readonly parsedCount: number;
      readonly importedCount: number;
      readonly updatedCount: number;
      readonly skippedRepliesCount: number;
      readonly posts: readonly ImportedPostDto[];
    };
  };
}

export interface LiveAuditionItemDto {
  readonly postId: string;
  readonly bodyPreview: string;
  readonly publishedAt: string;
  readonly auditionEndsAt: string;
  readonly views: number;
  readonly audition: SmallAccountAuditionStatus;
}

export interface LiveSnapshotDto {
  readonly timestamp: string;
  readonly xApiEnabled: boolean;
  readonly activeAuditions: readonly LiveAuditionItemDto[];
  readonly breakoutAlerts: readonly V2BreakoutEvaluation[];
  readonly dailyReplyCap: {
    readonly replyDate: string;
    readonly count: number;
    readonly capStatus: "ok" | "amber" | "friction";
  };
  readonly expiredScratchCount: number;
}

export interface DailySprintDto {
  readonly id: string;
  readonly sprintDate: string;
  readonly block1Completed: boolean;
  readonly block2Completed: boolean;
  readonly block3Completed: boolean;
  readonly slotsJson: DailySprintSlots;
  readonly followersSnapshot: number | null;
  readonly bestPostId: string | null;
  readonly oneStrangeThing: string | null;
  readonly tomorrowThreeLinesJson: readonly string[];
  readonly offlineAnchorCompleted: boolean;
}

export interface TodayResponseDto {
  readonly sprint: DailySprintDto;
  readonly questSummary: QuestProgressSummary;
  readonly live: LiveSnapshotDto;
  readonly expiredScratch: readonly ImportedPostDto[];
  readonly selfQuoteDue: readonly ImportedPostDto[];
}

export interface StoryDto {
  readonly id: string;
  readonly title: string;
  readonly rawNote: string;
  readonly sharpDetail: string;
  readonly onlyIKnowFact: string;
  readonly usedCount: number;
}

export interface StartersResponseDto {
  readonly starters: readonly PostStarter[];
}

export interface StoriesResponseDto {
  readonly stories: readonly StoryDto[];
}

export interface ProfileAuditPayload {
  readonly faceBiggerThanBackground: boolean;
  readonly readerBenefitBio: boolean;
  readonly pinnedFourLines: boolean;
  readonly topFivePostsMatch: boolean;
  readonly bioText: string;
}

export type ProfileAuditResponseDto = ProfileMatchResult;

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
  readonly notes?: string | null;
}

export interface HealthAuditRecordDto {
  readonly id: string;
  readonly planTier: PlanTier;
  readonly firstFailingStep: string;
  readonly medianViewsPerPost: number;
  readonly engagementRatePct: number;
  readonly createdAt: string;
}

export interface SaveHealthAuditResponseDto {
  readonly audit: HealthAuditRecordDto;
  readonly healthReport: FiveNumberHealthReport;
}

export interface HealthHistoryResponseDto {
  readonly latest: HealthAuditRecordDto | null;
  readonly history: readonly HealthAuditRecordDto[];
}

export interface UpdateQuestDayPayload {
  readonly status: QuestDayStatus;
  readonly notes?: string | null;
}
