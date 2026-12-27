import type {
  AiSlopDetectionResult,
  CriticTriageBucket,
  MovingTrainQuoteValidation,
  MutualCircleEvaluation,
  PostKind,
  ReplyCapEvaluation,
  ReplyCapStatus,
  ReplyLintResult,
  ReplyPaceEvaluation,
  ReplyScaffoldId,
} from "@x-guru/core";
import type { XApiCallEstimateDto } from "./api-types";

export interface ReplyLogEntryDto {
  readonly id: string;
  readonly replyDate: string;
  readonly targetHandle: string;
  readonly targetXPostId: string | null;
  readonly targetPostUrl: string | null;
  readonly replyBody: string;
  readonly scaffoldUsed: ReplyScaffoldId | null;
  readonly isMutual: boolean;
  readonly isStrangerRoom: boolean;
  readonly isMovingTrain: boolean;
  readonly criticTriageBucket: CriticTriageBucket | null;
  readonly sourcePostId: string | null;
  readonly dwellSeconds: number | null;
  readonly repliedAt: string;
  readonly createdAt: string;
}

export interface RadarRepliesSummaryDto {
  readonly replyDate: string;
  readonly count: number;
  readonly capStatus: ReplyCapStatus;
  readonly evaluation: ReplyCapEvaluation;
  readonly pace: ReplyPaceEvaluation;
  readonly replies: readonly ReplyLogEntryDto[];
}

export interface AudienceCrmContactDto {
  readonly id: string;
  readonly handle: string;
  readonly displayName: string | null;
  readonly isMutual: boolean;
  readonly isDailyReplyTarget: boolean;
  readonly topicPillarId: string | null;
  readonly interactionsCount: number;
  readonly lastInteractionAt: string | null;
  readonly lastZeroPitchDmAt: string | null;
  readonly buildingWhatNotes: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RadarCrmResponseDto {
  readonly regulars: readonly AudienceCrmContactDto[];
  readonly dailyTargets: readonly AudienceCrmContactDto[];
  readonly allContacts?: readonly AudienceCrmContactDto[];
  readonly mutualCircle?: MutualCircleEvaluation;
}

export interface RadarTriageResponseDto {
  readonly items: readonly ReplyLogEntryDto[];
}

export interface LintReplyResponseDto {
  readonly lint: ReplyLintResult;
  readonly aiSlop: AiSlopDetectionResult;
  readonly intentUrl: string | null;
}

export interface LogReplyPayload {
  readonly targetHandle: string;
  readonly targetXPostId?: string | null;
  readonly targetPostUrl?: string | null;
  readonly replyBody: string;
  readonly scaffoldUsed?: ReplyScaffoldId | null;
  readonly isMutual?: boolean;
  readonly isStrangerRoom?: boolean;
  readonly isMovingTrain?: boolean;
  readonly criticTriageBucket?: CriticTriageBucket | null;
  readonly sourcePostId?: string | null;
  readonly dwellSeconds?: number | null;
}

export interface LogReplyResponseDto {
  readonly reply: ReplyLogEntryDto;
  readonly crmContact: AudienceCrmContactDto | null;
  readonly dailyCount: number;
  readonly capStatus: ReplyCapStatus;
  readonly intentUrl: string | null;
}

export interface UpsertCrmPayload {
  readonly handle: string;
  readonly displayName?: string | null;
  readonly isMutual?: boolean;
  readonly isDailyReplyTarget?: boolean;
  readonly topicPillarId?: string | null;
  readonly buildingWhatNotes?: string;
}

export interface QuoteCoachPayload {
  readonly quoteText: string;
  readonly quotePostUrl?: string;
  readonly sourceAgeMinutes?: number;
  readonly sourceIsClimbing?: boolean;
  readonly topic?: string;
  readonly topicHasPulse?: boolean;
  readonly canStayForFirst20Replies?: boolean;
  readonly sourceQuotesCount?: number;
  readonly sourceViews?: number;
}

export interface QuoteCoachResponseDto {
  readonly validation: MovingTrainQuoteValidation;
  readonly intentUrl: string | null;
}

export interface MovingTrainXApiItemDto {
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
  readonly ageMinutes: number;
  readonly postUrl: string;
}

export interface XApiMovingTrainsResponseDto {
  readonly ok: boolean;
  readonly mode: string;
  readonly error?: string;
  readonly estimate?: XApiCallEstimateDto;
  readonly data?: readonly MovingTrainXApiItemDto[];
}

export interface XApiReplySnapshotDto {
  readonly id: string;
  readonly text: string;
  readonly authorId: string | null;
  readonly createdAt: string | null;
  readonly likes: number;
}

export interface XApiRepliesSyncResponseDto {
  readonly ok: boolean;
  readonly mode: string;
  readonly error?: string;
  readonly estimate?: XApiCallEstimateDto;
  readonly data?: readonly XApiReplySnapshotDto[];
}

export interface RadarPostDto {
  readonly id: string;
  readonly kind: PostKind;
  readonly status: string;
  readonly body: string;
  readonly deliberateOmission: string | null;
  readonly quotedXPostId: string | null;
  readonly xPostId: string | null;
  readonly publishedAt: string | null;
  readonly auditionEndsAt: string | null;
  readonly views: number;
  readonly likes: number;
  readonly replies: number;
  readonly bookmarks: number;
}

export interface CreateRadarPostPayload {
  readonly kind: PostKind;
  readonly body: string;
  readonly rawDraft?: string;
  readonly deliberateOmission?: string | null;
  readonly quotedXPostId?: string | null;
  readonly parentPostId?: string | null;
}
