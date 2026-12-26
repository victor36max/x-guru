import type {
  AiPromptId,
  RepurposePivotBrief,
  VisualAssetSpec,
  VisualAssetTemplate,
} from "@x-guru/core";
import type { PostDto } from "./studio-types";

export interface VisualAssetDto {
  readonly id: string;
  readonly postId: string | null;
  readonly templateType: VisualAssetTemplate;
  readonly title: string;
  readonly specJson: VisualAssetSpec;
  readonly watermarkHandle: string;
  readonly disclaimerText: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly renderedPngPath: string | null;
  readonly carouselSlideOrder: number;
  readonly numericQaVerified: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateVisualAssetPayload {
  readonly postId?: string | null;
  readonly templateType: VisualAssetTemplate;
  readonly title: string;
  readonly specJson: VisualAssetSpec;
  readonly watermarkHandle: string;
  readonly disclaimerText?: string;
  readonly widthPx?: number;
  readonly heightPx?: number;
  readonly carouselSlideOrder?: number;
  readonly numericQaVerified?: boolean;
}

export interface UpdateVisualAssetPayload {
  readonly postId?: string | null;
  readonly title?: string;
  readonly specJson?: VisualAssetSpec;
  readonly watermarkHandle?: string;
  readonly disclaimerText?: string;
  readonly carouselSlideOrder?: number;
  readonly numericQaVerified?: boolean;
}

export interface V2CommentInputDto {
  readonly authorHandle?: string;
  readonly text: string;
}

export interface V2MinePayload {
  readonly comments: readonly (string | V2CommentInputDto)[];
  readonly sourcePostId?: string;
  readonly sourcePostBody?: string;
  readonly persist?: boolean;
}

export interface V2CommentClusterDto {
  readonly clusterType: "you_forgot" | "this_is_wrong" | "best_story" | "question";
  readonly clusterLabel: string;
  readonly commentCount: number;
  readonly sampleComments: readonly string[];
}

export interface V2MineResponseDto {
  readonly totalComments: number;
  readonly clusters: readonly V2CommentClusterDto[];
  readonly youForgotCount: number;
  readonly thisIsWrongCount: number;
  readonly suggestedV2Openers: readonly string[];
  readonly suggestedBridgeReply: string;
  readonly promptText: string;
}

export interface SyncedReplyItemDto {
  readonly id: string;
  readonly text: string;
  readonly authorId?: string;
  readonly authorUsername?: string;
  readonly createdAt?: string;
}

export interface SyncRepliesResponseDto {
  readonly ok: boolean;
  readonly mode: string;
  readonly data?: readonly SyncedReplyItemDto[];
  readonly error?: string;
  readonly fallback?: {
    readonly reason: string;
    readonly instructions: string;
  };
}

export interface MultiplyIdeaPayload {
  readonly sourcePostId?: string;
  readonly title?: string;
  readonly coreIdea?: string;
  readonly currentPerson?: string;
  readonly currentShape?: string;
  readonly bestComment?: string;
}

export interface MultiplyIdeaResponseDto {
  readonly pivots: readonly RepurposePivotBrief[];
}

export interface StudioContextPromptPayload {
  readonly popularPostsAndReplies?: readonly string[];
  readonly popularOpinions?: readonly string[];
  readonly firstLine?: string;
  readonly interviewTranscriptOverride?: string;
  readonly maxPosts?: number;
  readonly executeWithByok?: boolean;
}

export interface StudioContextPromptPackDto {
  readonly kind: AiPromptId;
  readonly title: string;
  readonly hitlRule: string;
  readonly systemPrompt: string;
  readonly promptText: string;
  readonly contextSummary: Readonly<Record<string, number | string>>;
}

export interface StudioContextPromptCompletionDto {
  readonly ok: boolean;
  readonly mode?: string;
  readonly provider?: string;
  readonly model?: string;
  readonly content?: string;
  readonly error?: string;
}

export interface StudioContextPromptResponseDto {
  readonly pack: StudioContextPromptPackDto;
  readonly completion?: StudioContextPromptCompletionDto;
}

export interface SelfQuoteDueResponseDto {
  readonly posts: readonly PostDto[];
}
