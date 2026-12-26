import { normalizeHandle } from "../db/repositories/utils.js";
import type { OfflinePublishPack } from "./types.js";

const X_INTENT_POST_URL = "https://x.com/intent/tweet";
const X_INTENT_FOLLOW_URL = "https://x.com/intent/follow";
const X_SEARCH_URL = "https://x.com/search";

export interface PostIntentInput {
  readonly text: string;
  readonly url?: string;
  readonly inReplyTo?: string;
  readonly quoteUrl?: string;
}

export interface ReplyIntentInput {
  readonly inReplyTo: string;
  readonly text: string;
}

export interface QuoteIntentInput {
  readonly quotePostUrl: string;
  readonly text: string;
}

export interface OfflinePublishPackInput {
  readonly mainPost: string;
  readonly replyText?: string | null;
  readonly quotePostUrl?: string | null;
}

export function buildPostIntentUrl(input: PostIntentInput): string {
  const params = new URLSearchParams();
  const trimmedText = input.text.trim();
  if (trimmedText.length > 0) {
    params.set("text", trimmedText);
  }
  const effectiveUrl = input.quoteUrl?.trim() ?? input.url?.trim();
  if (effectiveUrl !== undefined && effectiveUrl.length > 0) {
    params.set("url", effectiveUrl);
  }
  const inReplyTo = input.inReplyTo?.trim();
  if (inReplyTo !== undefined && inReplyTo.length > 0) {
    params.set("in_reply_to", inReplyTo);
  }
  const query = params.toString();
  return query.length > 0 ? `${X_INTENT_POST_URL}?${query}` : X_INTENT_POST_URL;
}

export function buildReplyIntentUrl(input: ReplyIntentInput): string {
  return buildPostIntentUrl({
    text: input.text,
    inReplyTo: input.inReplyTo,
  });
}

export function buildQuoteIntentUrl(input: QuoteIntentInput): string {
  return buildPostIntentUrl({
    text: input.text,
    quoteUrl: input.quotePostUrl,
  });
}

export function buildFollowIntentUrl(handle: string): string {
  const normalized = normalizeHandle(handle);
  const params = new URLSearchParams({ screen_name: normalized });
  return `${X_INTENT_FOLLOW_URL}?${params.toString()}`;
}

export function buildSearchIntentUrl(query: string, live = true): string {
  const params = new URLSearchParams({ q: query.trim() });
  if (live) {
    params.set("f", "live");
  }
  return `${X_SEARCH_URL}?${params.toString()}`;
}

export function buildOfflinePublishPack(input: OfflinePublishPackInput): OfflinePublishPack {
  const mainText = input.mainPost.trim();
  const replyText =
    input.replyText !== undefined && input.replyText !== null && input.replyText.trim().length > 0
      ? input.replyText.trim()
      : null;

  const mainIntentUrl = buildPostIntentUrl({
    text: mainText,
    quoteUrl: input.quotePostUrl ?? undefined,
  });

  const replyIntentUrl = replyText === null ? null : buildPostIntentUrl({ text: replyText });

  const instructions =
    replyText === null
      ? "X API is OFF (Local Mode). Open the x.com/intent link or copy the post text and publish manually, then stay around for 2 hours to answer early replies."
      : "X API is OFF (Local Mode). Publish the main post via x.com/intent first, then immediately paste your pre-approved Reply #1 underneath it (links/seeded comment stay out of the main post).";

  return {
    mainIntentUrl,
    replyIntentUrl,
    copyMainText: mainText,
    copyReplyText: replyText,
    instructions,
  };
}
