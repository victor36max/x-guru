import { type ByokProviderId, isByokProviderId } from "@x-guru/core/ai";
import {
  ValidationError,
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
  readonly useByok?: boolean;
  readonly provider?: ByokProviderId;
  readonly model?: string;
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
  readonly executeWithByok?: boolean;
  readonly provider?: ByokProviderId;
  readonly model?: string;
}

function rejectPerRequestBaseUrl(body: Record<string, unknown>): void {
  if (body["baseUrl"] !== undefined) {
    throw new ValidationError(
      "Per-request baseUrl override is not allowed; configure baseUrl on the account profile.",
    );
  }
}

function parseOptionalProvider(body: Record<string, unknown>): ByokProviderId | undefined {
  const raw = asOptString(body, "provider");
  if (raw === undefined) {
    return undefined;
  }
  if (!isByokProviderId(raw)) {
    throw new ValidationError(`Unsupported BYOK provider: ${raw}`);
  }
  return raw;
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
  rejectPerRequestBaseUrl(body);
  return {
    rawText: asRequiredString(body, "rawText"),
    sourceLanguage: asOptString(body, "sourceLanguage"),
    stripHashtags: asOptBoolean(body, "stripHashtags"),
    useByok: asOptBoolean(body, "useByok"),
    provider: parseOptionalProvider(body),
    model: asOptString(body, "model"),
  };
}

export function parseContextPromptBody(body: Record<string, unknown>): ContextPromptRequest {
  rejectPerRequestBaseUrl(body);
  return {
    starterQuestionIndex: asOptNumber(body, "starterQuestionIndex"),
    sourceLanguage: asOptString(body, "sourceLanguage"),
    popularPostsAndReplies: asStringArray(body, "popularPostsAndReplies"),
    popularOpinions: asStringArray(body, "popularOpinions"),
    firstLine: asOptString(body, "firstLine"),
    interviewTranscriptOverride: asOptString(body, "interviewTranscriptOverride"),
    maxPosts: asOptNumber(body, "maxPosts"),
    executeWithByok: asOptBoolean(body, "executeWithByok"),
    provider: parseOptionalProvider(body),
    model: asOptString(body, "model"),
  };
}
