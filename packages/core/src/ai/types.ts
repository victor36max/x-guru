import type { CommentMineClusterType } from "../db/types.js";
import type { AiPromptId } from "../rules/writing/ai-prompts.js";
import type { AiSlopDetectionResult } from "../rules/writing/ai-slop.js";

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
  readonly mode: "deterministic_offline";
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
