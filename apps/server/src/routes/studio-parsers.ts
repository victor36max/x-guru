import {
  asOptBoolean,
  asOptNumber,
  asOptString,
  asRequiredString,
  asStringArray,
  isPlainRecord,
} from "../http-utils.js";

export interface StudioLintRequest {
  readonly text: string;
  readonly parentPostText?: string;
  readonly followerCount?: number;
}

export interface BilingualCleanRequest {
  readonly rawText: string;
  readonly sourceLanguage?: string;
  readonly stripHashtags?: boolean;
}

export interface V2MineRequest {
  readonly comments: readonly (
    | string
    | { readonly authorHandle?: string; readonly text: string }
  )[];
  readonly sourcePostId?: string;
  readonly sourcePostBody?: string;
  readonly persist?: boolean;
}

export interface ParsedV2MineRequest {
  readonly comments: readonly { readonly authorHandle?: string; readonly text: string }[];
  readonly sourcePostId?: string;
  readonly sourcePostBody?: string;
  readonly persist?: boolean;
}

export interface ContextPromptRequest {
  readonly starterQuestionIndex?: number;
  readonly sourceLanguage?: string;
  readonly popularPostsAndReplies?: readonly string[];
  readonly popularOpinions?: readonly string[];
  readonly firstLine?: string;
  readonly interviewTranscriptOverride?: string;
  readonly maxPosts?: number;
}

export function parseV2Comments(
  raw: unknown,
): { readonly authorHandle?: string; readonly text: string }[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const list: { readonly authorHandle?: string; readonly text: string }[] = [];
  for (const item of raw as readonly unknown[]) {
    if (typeof item === "string") {
      list.push({ text: item });
    } else if (isPlainRecord(item)) {
      const text = asOptString(item, "text");
      if (text !== undefined) {
        list.push({ authorHandle: asOptString(item, "authorHandle"), text });
      }
    }
  }
  return list;
}

export function parseBilingualCleanBody(body: Record<string, unknown>): BilingualCleanRequest {
  return {
    rawText: asRequiredString(body, "rawText"),
    sourceLanguage: asOptString(body, "sourceLanguage"),
    stripHashtags: asOptBoolean(body, "stripHashtags"),
  };
}

export function parseContextPromptBody(body: Record<string, unknown>): ContextPromptRequest {
  return {
    starterQuestionIndex: asOptNumber(body, "starterQuestionIndex"),
    sourceLanguage: asOptString(body, "sourceLanguage"),
    popularPostsAndReplies: asStringArray(body, "popularPostsAndReplies"),
    popularOpinions: asStringArray(body, "popularOpinions"),
    firstLine: asOptString(body, "firstLine"),
    interviewTranscriptOverride: asOptString(body, "interviewTranscriptOverride"),
    maxPosts: asOptNumber(body, "maxPosts"),
  };
}
