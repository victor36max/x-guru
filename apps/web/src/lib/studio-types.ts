import type {
  AiSlopDetectionResult,
  FiveChecksState,
  FourLineIntroValidation,
  HookArchetypeId,
  PostKind,
  PostShape,
  PostStatus,
  PublishGateResult,
  SelfCompetitionAnalysis,
  SfGrade,
} from "@x-guru/core";
import type { XApiCallEstimateDto } from "./api-types";

export interface PostDto {
  readonly id: string;
  readonly status: PostStatus;
  readonly kind: PostKind;
  readonly shape: PostShape | null;
  readonly topicPillarId: string | null;
  readonly storyId: string | null;
  readonly hookArchetype: HookArchetypeId | null;
  readonly starterId: string | null;
  readonly parentPostId: string | null;
  readonly seriesName?: string | null;
  readonly seriesPart?: number | null;
  readonly rawDraft: string;
  readonly body: string;
  readonly seededFirstComment: string | null;
  readonly splitLinkReply: string | null;
  readonly deliberateOmission: string | null;
  readonly sendabilityWho: string | null;
  readonly sendabilityWhy: string | null;
  readonly fiveChecksJson: FiveChecksState | null;
  readonly gatePassed: boolean;
  readonly readAloudConfirmed: boolean;
  readonly sfGrade: SfGrade | null;
  readonly numericQaVerified: boolean;
  readonly sequenceNumber: number | null;
  readonly batchNumber: number | null;
  readonly scratchExpiresAt: string | null;
  readonly scheduledFor: string | null;
  readonly publishedAt: string | null;
  readonly auditionEndsAt: string | null;
  readonly xPostId: string | null;
  readonly views: number;
  readonly likes: number;
  readonly replies: number;
  readonly bookmarks: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HookCandidateDto {
  readonly id: string;
  readonly postId: string;
  readonly slot: 1 | 2 | 3 | 4 | 5;
  readonly text: string;
  readonly archetype: HookArchetypeId | null;
  readonly selected: boolean;
  readonly redTeamNotes: string | null;
}

export interface PostDetailsResponseDto {
  readonly post: PostDto;
  readonly hooks: readonly HookCandidateDto[];
}

export interface CreatePostPayload {
  readonly kind?: PostKind;
  readonly shape?: PostShape | null;
  readonly topicPillarId?: string | null;
  readonly storyId?: string | null;
  readonly hookArchetype?: HookArchetypeId | null;
  readonly starterId?: string | null;
  readonly parentPostId?: string | null;
  readonly seriesName?: string | null;
  readonly seriesPart?: number | null;
  readonly rawDraft?: string;
  readonly body?: string;
  readonly seededFirstComment?: string | null;
  readonly splitLinkReply?: string | null;
  readonly deliberateOmission?: string | null;
  readonly sendabilityWho?: string | null;
  readonly sendabilityWhy?: string | null;
  readonly numericQaVerified?: boolean;
  readonly autoSplitLinks?: boolean;
}

export interface UpdatePostPayload {
  readonly kind?: PostKind;
  readonly shape?: PostShape | null;
  readonly topicPillarId?: string | null;
  readonly storyId?: string | null;
  readonly hookArchetype?: HookArchetypeId | null;
  readonly starterId?: string | null;
  readonly parentPostId?: string | null;
  readonly seriesName?: string | null;
  readonly seriesPart?: number | null;
  readonly rawDraft?: string;
  readonly body?: string;
  readonly seededFirstComment?: string | null;
  readonly splitLinkReply?: string | null;
  readonly deliberateOmission?: string | null;
  readonly sendabilityWho?: string | null;
  readonly sendabilityWhy?: string | null;
  readonly sfGrade?: SfGrade | null;
  readonly numericQaVerified?: boolean;
  readonly status?: "scratch_24h" | "archived";
}

export interface HookCandidateInputDto {
  readonly slot: 1 | 2 | 3 | 4 | 5;
  readonly text: string;
  readonly archetype?: HookArchetypeId | null;
  readonly selected?: boolean;
  readonly redTeamNotes?: string | null;
}

export interface FiveChecksGatePayload {
  readonly strangerLegible: boolean;
  readonly stopForLineOne: boolean;
  readonly clearSendability: boolean;
  readonly onlyIKnowDetail: boolean;
  readonly stayAndAnswerTwoHours: boolean;
  readonly readAloudConfirmed: boolean;
}

export interface FiveChecksGateResponseDto {
  readonly post: PostDto;
  readonly gateResult: PublishGateResult;
  readonly humanConfirmationToken: string | null;
}

export interface OfflinePublishPackDto {
  readonly mainIntentUrl: string;
  readonly replyIntentUrl: string | null;
  readonly copyMainText: string;
  readonly copyReplyText: string | null;
  readonly instructions: string;
}

export interface QueuePostResponseDto {
  readonly post: PostDto;
  readonly spacing: SelfCompetitionAnalysis;
  readonly xApiEnabled: boolean;
  readonly offlinePack: OfflinePublishPackDto;
}

export interface PublishPostPayload {
  readonly gate_passed: boolean;
  readonly read_aloud_confirmed: boolean;
  readonly human_confirmation_token: string;
  readonly replyText?: string | null;
  readonly confirmLocalPublishWhenOffline?: boolean;
}

export interface PublishPostOfflineResponseDto {
  readonly mode: "offline";
  readonly post: PostDto | null;
  readonly fallback: {
    readonly mode: "offline";
    readonly xApiEnabled: false;
    readonly reason: string;
    readonly intentUrl?: string;
    readonly publishPack?: OfflinePublishPackDto;
    readonly instructions: string;
  };
  readonly estimate?: XApiCallEstimateDto;
}

export interface PublishPostLiveResponseDto {
  readonly mode: "live";
  readonly post: PostDto;
  readonly xPostId: string | null;
  readonly replyXPostId: string | null;
  readonly partialFailure: boolean;
  readonly replyError: {
    readonly mode: string;
    readonly error: string;
    readonly fallbackReplyIntentUrl: string | null;
    readonly copyReplyText: string;
    readonly instructions: string;
  } | null;
  readonly offlinePack: OfflinePublishPackDto;
}

export type PublishPostResponseDto = PublishPostOfflineResponseDto | PublishPostLiveResponseDto;

export interface IntroVersionDto {
  readonly id: string;
  readonly versionNumber: number;
  readonly line1Number: string;
  readonly line2Role: string;
  readonly line3Splinter: string;
  readonly line4Who: string;
  readonly durationSec: number;
  readonly xPostId: string | null;
  readonly views: number;
  readonly replies: number;
  readonly bookmarks: number;
  readonly followsGained: number;
  readonly isPinned: boolean;
  readonly createdAt: string;
}

export interface IntrosResponseDto {
  readonly pinned: IntroVersionDto | null;
  readonly versions: readonly IntroVersionDto[];
}

export interface CreateIntroPayload {
  readonly line1Number: string;
  readonly line2Role: string;
  readonly line3Splinter: string;
  readonly line4Who: string;
  readonly durationSec: number;
  readonly isPinned?: boolean;
}

export interface CreateIntroResponseDto {
  readonly intro: IntroVersionDto;
  readonly validation: FourLineIntroValidation;
}

export interface UpdateIntroMetricsPayload {
  readonly views?: number;
  readonly replies?: number;
  readonly bookmarks?: number;
  readonly followsGained?: number;
}

export interface WordDiffSegmentDto {
  readonly kind: "equal" | "removed" | "added";
  readonly text: string;
}

export interface BilingualCleanPayload {
  readonly rawText: string;
  readonly sourceLanguage?: string;
  readonly stripHashtags?: boolean;
  readonly useByok?: boolean;
}

export interface BilingualCleanResponseDto {
  readonly rawText: string;
  readonly cleanedText: string;
  readonly sourceLanguage: string;
  readonly detectedNonAscii: boolean;
  readonly untranslatedSegments: readonly string[];
  readonly wordDiff: readonly WordDiffSegmentDto[];
  readonly changesCount: number;
  readonly slopAudit: AiSlopDetectionResult;
  readonly preservedHumanMarkers: readonly string[];
  readonly mode: "deterministic_offline" | "byok_llm";
  readonly notes: readonly string[];
}
