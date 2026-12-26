import type { CriticTriageBucket, CriticTriageResult } from "@x-guru/core";
import { hasAllKeys, requestJson } from "./api-client";
import type { XApiCallEstimateDto } from "./api-types";
import type {
  AudienceCrmContactDto,
  CreateRadarPostPayload,
  LintReplyResponseDto,
  LogReplyPayload,
  LogReplyResponseDto,
  QuoteCoachPayload,
  QuoteCoachResponseDto,
  RadarCrmResponseDto,
  RadarPostDto,
  RadarRepliesSummaryDto,
  RadarTriageResponseDto,
  UpsertCrmPayload,
  XApiMovingTrainsResponseDto,
  XApiRepliesSyncResponseDto,
} from "./radar-types";

const isRepliesSummary = (v: unknown): v is RadarRepliesSummaryDto =>
  hasAllKeys(v, ["replyDate", "count", "capStatus", "evaluation", "pace", "replies"]);
const isCrmRes = (v: unknown): v is RadarCrmResponseDto =>
  hasAllKeys(v, ["regulars", "dailyTargets"]);
const isContactRes = (v: unknown): v is { readonly contact: AudienceCrmContactDto } =>
  hasAllKeys(v, ["contact"]);
const isTriageList = (v: unknown): v is RadarTriageResponseDto => hasAllKeys(v, ["items"]);
const isTriageClassify = (v: unknown): v is CriticTriageResult =>
  hasAllKeys(v, ["bucket", "action", "v2Candidate", "reasons", "guidance"]);
const isLintRes = (v: unknown): v is LintReplyResponseDto =>
  hasAllKeys(v, ["lint", "aiSlop", "intentUrl"]);
const isLogRes = (v: unknown): v is LogReplyResponseDto =>
  hasAllKeys(v, ["reply", "dailyCount", "capStatus"]);
const isQuoteCoachRes = (v: unknown): v is QuoteCoachResponseDto =>
  hasAllKeys(v, ["validation", "intentUrl"]);
const isEstimateRes = (v: unknown): v is XApiCallEstimateDto =>
  hasAllKeys(v, ["estimatedCalls", "billableUnits", "endpoints"]);
const isMovingTrainsRes = (v: unknown): v is XApiMovingTrainsResponseDto =>
  hasAllKeys(v, ["ok", "mode"]);
const isRepliesSyncRes = (v: unknown): v is XApiRepliesSyncResponseDto =>
  hasAllKeys(v, ["ok", "mode"]);
const isPostsListRes = (v: unknown): v is { readonly posts: readonly RadarPostDto[] } =>
  hasAllKeys(v, ["posts"]);
const isPostRes = (v: unknown): v is { readonly post: RadarPostDto } => hasAllKeys(v, ["post"]);
const isV2MineRes = (v: unknown): v is { readonly clusters: readonly unknown[] } =>
  hasAllKeys(v, ["clusters"]);

export function fetchRadarReplies(): Promise<RadarRepliesSummaryDto> {
  return requestJson("/api/radar/replies", isRepliesSummary);
}

export function fetchRadarCrm(): Promise<RadarCrmResponseDto> {
  return requestJson("/api/radar/crm", isCrmRes);
}

export function upsertRadarCrm(
  payload: UpsertCrmPayload,
): Promise<{ readonly contact: AudienceCrmContactDto }> {
  return requestJson("/api/radar/crm", isContactRes, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function recordZeroPitchDm(
  handle: string,
): Promise<{ readonly contact: AudienceCrmContactDto }> {
  const clean = handle.trim().replace(/^@+/u, "");
  return requestJson(`/api/radar/crm/${encodeURIComponent(clean)}/zero-pitch-dm`, isContactRes, {
    method: "POST",
  });
}

export function fetchCriticTriage(): Promise<RadarTriageResponseDto> {
  return requestJson("/api/radar/triage", isTriageList);
}

export function classifyCriticComment(
  commentText: string,
  isAbusiveOverride = false,
): Promise<CriticTriageResult> {
  return requestJson("/api/radar/triage/classify", isTriageClassify, {
    method: "POST",
    body: JSON.stringify({ commentText, isAbusiveOverride }),
  });
}

export function lintHumanReply(
  text: string,
  options?: { readonly parentPostText?: string; readonly targetXPostId?: string },
): Promise<LintReplyResponseDto> {
  return requestJson("/api/radar/replies/lint", isLintRes, {
    method: "POST",
    body: JSON.stringify({
      text,
      parentPostText: options?.parentPostText,
      targetXPostId: options?.targetXPostId,
    }),
  });
}

export function logHumanReply(payload: LogReplyPayload): Promise<LogReplyResponseDto> {
  return requestJson("/api/radar/replies/log", isLogRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function runQuoteCoach(payload: QuoteCoachPayload): Promise<QuoteCoachResponseDto> {
  return requestJson("/api/radar/quote-coach", isQuoteCoachRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function estimateMovingTrainsSync(query: string, maxResults = 20) {
  return requestJson("/api/xapi/estimate", isEstimateRes, {
    method: "POST",
    body: JSON.stringify({ operation: "search_moving_trains", query, maxResults }),
  });
}

export function syncMovingTrains(query: string, maxResults = 20) {
  return requestJson("/api/xapi/sync/moving-trains", isMovingTrainsRes, {
    method: "POST",
    body: JSON.stringify({ query, maxResults, triggeredBy: "manual_ui" }),
  });
}

export function estimateRepliesSync(conversationId: string, maxResults = 25) {
  return requestJson("/api/xapi/estimate", isEstimateRes, {
    method: "POST",
    body: JSON.stringify({ operation: "get_post_replies", conversationId, maxResults }),
  });
}

export function syncPostReplies(conversationId: string, maxResults = 25) {
  return requestJson("/api/xapi/sync/replies", isRepliesSyncRes, {
    method: "POST",
    body: JSON.stringify({ conversationId, maxResults, triggeredBy: "manual_ui" }),
  });
}

export function fetchPublishedPosts(): Promise<{ readonly posts: readonly RadarPostDto[] }> {
  return requestJson("/api/posts?status=published", isPostsListRes);
}

export function normalizeRadarHandle(raw: string): string {
  return raw.trim().replace(/^@+/u, "");
}

export function isSentHumanReply(entry: {
  readonly criticTriageBucket: CriticTriageBucket | null;
}): boolean {
  return entry.criticTriageBucket !== "mute" && entry.criticTriageBucket !== "precise";
}

export function createRadarPost(
  payload: CreateRadarPostPayload,
): Promise<{ readonly post: RadarPostDto }> {
  return requestJson("/api/posts", isPostRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function markRadarPostPublished(
  postId: string,
  options?: { readonly xPostId?: string | null },
): Promise<{ readonly post: RadarPostDto }> {
  return requestJson(`/api/posts/${encodeURIComponent(postId)}/mark-published`, isPostRes, {
    method: "POST",
    body: JSON.stringify({ xPostId: options?.xPostId ?? null }),
  });
}

export function sendPreciseCriticToV2Mine(sourcePostId: string, commentText: string) {
  return requestJson("/api/studio/v2/mine", isV2MineRes, {
    method: "POST",
    body: JSON.stringify({ sourcePostId, comments: [{ text: commentText }], persist: true }),
  });
}

export function extractXPostIdFromUrl(urlOrId: string): string | null {
  const trimmed = urlOrId.trim();
  if (/^\d{5,}$/u.test(trimmed)) {
    return trimmed;
  }
  const match = /\/status\/(\d{5,})/u.exec(trimmed);
  return match?.[1] ?? null;
}

export function buildClientPostIntentUrl(text: string, quotePostUrl?: string): string {
  const params = new URLSearchParams();
  if (text.trim().length > 0) {
    params.set("text", text.trim());
  }
  if (quotePostUrl !== undefined && quotePostUrl.trim().length > 0) {
    params.set("url", quotePostUrl.trim());
  }
  const query = params.toString();
  return query.length > 0 ? `https://x.com/intent/tweet?${query}` : "https://x.com/intent/tweet";
}

export function buildClientReplyIntentUrl(text: string, inReplyTo?: string | null): string {
  const params = new URLSearchParams();
  if (text.trim().length > 0) {
    params.set("text", text.trim());
  }
  if (inReplyTo !== undefined && inReplyTo !== null && inReplyTo.trim().length > 0) {
    params.set("in_reply_to", inReplyTo.trim());
  }
  const query = params.toString();
  return query.length > 0 ? `https://x.com/intent/tweet?${query}` : "https://x.com/intent/tweet";
}

export function buildClientFollowIntentUrl(handle: string): string {
  const clean = handle.trim().replace(/^@+/u, "");
  return `https://x.com/intent/follow?screen_name=${encodeURIComponent(clean)}`;
}

export function buildClientSearchIntentUrl(query: string): string {
  const params = new URLSearchParams({ q: query.trim(), f: "live" });
  return `https://x.com/search?${params.toString()}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || navigator.clipboard === undefined) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function copyWithCallback(text: string, onDone: (copied: boolean) => void): void {
  void (async () => {
    const copied = await copyTextToClipboard(text);
    onDone(copied);
  })();
}
