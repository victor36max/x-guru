import type { PostRow, XApiLedgerRow } from "../db/schema.js";
import type { XApiTrigger } from "../db/types.js";

export interface XApiCredentials {
  readonly bearerToken?: string;
  readonly oauthAccessToken?: string;
  readonly apiKey?: string;
  readonly apiSecret?: string;
  readonly accessToken?: string;
  readonly accessTokenSecret?: string;
}

export interface ByokSecretCredentials {
  readonly grokApiKey?: string;
  readonly claudeApiKey?: string;
  readonly openaiApiKey?: string;
  readonly geminiApiKey?: string;
}

export interface LocalCredentialsFile {
  readonly xapi?: XApiCredentials;
  readonly byok?: ByokSecretCredentials;
  readonly updatedAt?: string;
}

export interface CredentialsStatus {
  readonly credentialsPath: string;
  readonly hasXApiBearerToken: boolean;
  readonly hasXApiUserToken: boolean;
  readonly maskedBearerToken: string | null;
  readonly maskedUserToken: string | null;
  readonly byokProvidersConfigured: readonly ("grok" | "claude" | "openai" | "gemini")[];
}

export type XApiOperationKind =
  | "get_profile"
  | "get_user_posts"
  | "search_moving_trains"
  | "get_post_replies"
  | "sync_profile_and_posts"
  | "publish_post";

export interface XApiPlannedEndpoint {
  readonly method: "GET" | "POST";
  readonly endpoint: string;
  readonly cacheKey: string | null;
  readonly estimatedUnits: number;
  readonly cached: boolean;
}

export interface XApiCallEstimate {
  readonly operation: XApiOperationKind;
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
  readonly endpoints: readonly XApiPlannedEndpoint[];
  readonly blockedReason: string | null;
}

export interface XApiProfileSnapshot {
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
}

export interface XApiPostSnapshot {
  readonly id: string;
  readonly text: string;
  readonly createdAt: string;
  readonly authorId: string | null;
  readonly conversationId: string | null;
  readonly impressions: number;
  readonly likes: number;
  readonly replies: number;
  readonly reposts: number;
  readonly quotes: number;
  readonly bookmarks: number;
}

export interface XApiMovingTrainItem extends XApiPostSnapshot {
  readonly ageMinutes: number;
  readonly postUrl: string;
}

export interface XApiReplySnapshot {
  readonly id: string;
  readonly text: string;
  readonly authorId: string | null;
  readonly createdAt: string;
  readonly likes: number;
}

export interface OfflinePublishPack {
  readonly mainIntentUrl: string;
  readonly replyIntentUrl: string | null;
  readonly copyMainText: string;
  readonly copyReplyText: string | null;
  readonly instructions: string;
}

export interface XApiOfflineFallback {
  readonly mode: "offline";
  readonly xApiEnabled: false;
  readonly reason: string;
  readonly intentUrl?: string;
  readonly publishPack?: OfflinePublishPack;
  readonly instructions: string;
}

export interface XApiSuccessResult<T> {
  readonly ok: true;
  readonly mode: "live" | "cache";
  readonly data: T;
  readonly ledgerEntries: readonly XApiLedgerRow[];
  readonly estimate: XApiCallEstimate;
}

export interface XApiFailureResult {
  readonly ok: false;
  readonly mode:
    | "offline"
    | "dry_run"
    | "budget_exceeded"
    | "missing_credentials"
    | "gate_rejected"
    | "http_error";
  readonly reason?: string;
  readonly error: string;
  readonly fallback?: XApiOfflineFallback;
  readonly estimate?: XApiCallEstimate;
  readonly statusCode?: number;
  readonly ledgerEntries?: readonly XApiLedgerRow[];
}

export type XApiResult<T> = XApiSuccessResult<T> | XApiFailureResult;

export interface XApiRequestOptions {
  readonly triggeredBy?: XApiTrigger;
  readonly dryRun?: boolean;
  readonly forceRefresh?: boolean;
}

export interface PublishGatedPostInput {
  readonly postId: string;
  readonly gatePassed: boolean;
  readonly readAloudConfirmed: boolean;
  readonly humanConfirmationToken: string;
  readonly replyText?: string | null;
  readonly triggeredBy?: XApiTrigger;
  readonly confirmLocalPublishWhenOffline?: boolean;
}

export interface ReplyPublishFailure {
  readonly mode: "missing_credentials" | "http_error";
  readonly error: string;
  readonly statusCode?: number;
  readonly fallbackReplyIntentUrl: string | null;
  readonly copyReplyText: string;
  readonly instructions: string;
}

export interface PublishGatedPostData {
  readonly post: PostRow;
  readonly xPostId: string | null;
  readonly replyXPostId: string | null;
  readonly partialFailure: boolean;
  readonly replyError: ReplyPublishFailure | null;
  readonly offlinePack: OfflinePublishPack;
}

export interface ImportedXPostRecord {
  readonly xPostId: string;
  readonly body: string;
  readonly publishedAt: string;
  readonly views: number;
  readonly likes: number;
  readonly replies: number;
  readonly reposts: number;
  readonly quotes: number;
  readonly bookmarks: number;
  readonly profileVisits: number;
  readonly followsAttributed: number;
  readonly copyLinks: number;
  readonly isReply: boolean;
}

export interface XArchiveImportResult {
  readonly parsedCount: number;
  readonly importedCount: number;
  readonly updatedCount: number;
  readonly skippedRepliesCount: number;
  readonly posts: readonly PostRow[];
}

export interface SyncProfileAndPostsData {
  readonly profile: XApiProfileSnapshot;
  readonly importedPosts: XArchiveImportResult;
}
