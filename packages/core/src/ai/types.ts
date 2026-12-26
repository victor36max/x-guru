import type { CommentMineClusterType } from "../db/types.js";
import type { AiPromptId } from "../rules/writing/ai-prompts.js";
import type { AiSlopDetectionResult } from "../rules/writing/ai-slop.js";

export const BYOK_PROVIDER_IDS = ["grok", "claude", "openai", "gemini"] as const;
export type ByokProviderId = (typeof BYOK_PROVIDER_IDS)[number];

export interface ByokProviderSpec {
  readonly id: ByokProviderId;
  readonly displayName: string;
  readonly defaultBaseUrl: string;
  readonly defaultModel: string;
}

export interface ByokChatMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

export interface ByokCompletionRequest {
  readonly provider: ByokProviderId;
  readonly model?: string;
  readonly baseUrl?: string;
  readonly apiKey?: string;
  readonly messages: readonly ByokChatMessage[];
  readonly temperature?: number;
  readonly maxTokens?: number;
}

export interface ByokCompletionResult {
  readonly ok: true;
  readonly provider: ByokProviderId;
  readonly model: string;
  readonly content: string;
  readonly usage?: {
    readonly inputTokens: number;
    readonly outputTokens: number;
  };
}

export interface ByokCompletionError {
  readonly ok: false;
  readonly mode: "unconfigured" | "invalid_base_url" | "http_error" | "invalid_response";
  readonly provider: ByokProviderId;
  readonly error: string;
  readonly statusCode?: number;
}

export type ByokResponse = ByokCompletionResult | ByokCompletionError;

export interface WordDiffSegment {
  readonly kind: "equal" | "removed" | "added";
  readonly text: string;
}

export interface BilingualCleanOptions {
  readonly sourceLanguage?: string;
  readonly stripHashtags?: boolean;
  readonly preserveNaturalFillers?: boolean;
}

export interface BilingualCleanResult {
  readonly rawText: string;
  readonly cleanedText: string;
  readonly sourceLanguage: string;
  readonly detectedNonAscii: boolean;
  readonly untranslatedSegments: readonly string[];
  readonly wordDiff: readonly WordDiffSegment[];
  readonly changesCount: number;
  readonly slopAudit: AiSlopDetectionResult;
  readonly preservedHumanMarkers: readonly string[];
  readonly mode: "deterministic_offline" | "byok_llm";
  readonly notes: readonly string[];
}

export interface LifeInterviewPromptPack {
  readonly verbatimPrompt: string;
  readonly starterQuestions: readonly string[];
  readonly systemPrompt: string;
  readonly userPrompt: string;
  readonly hitlRule: string;
}

export type ContextPromptKind = "life_interview" | AiPromptId;

export interface ContextInjectedPromptPack {
  readonly kind: ContextPromptKind;
  readonly title: string;
  readonly hitlRule: string;
  readonly systemPrompt: string;
  readonly promptText: string;
  readonly contextSummary: Record<string, number | string>;
}

export interface V2CommentInput {
  readonly authorHandle?: string;
  readonly text: string;
  readonly likes?: number;
}

export interface V2CommentMineCluster {
  readonly clusterType: CommentMineClusterType;
  readonly clusterLabel: string;
  readonly commentCount: number;
  readonly sampleComments: readonly string[];
}

export interface V2CommentMineResult {
  readonly totalComments: number;
  readonly clusters: readonly V2CommentMineCluster[];
  readonly youForgotCount: number;
  readonly thisIsWrongCount: number;
  readonly suggestedV2Openers: readonly string[];
  readonly suggestedBridgeReply: string;
  readonly promptText: string;
}
