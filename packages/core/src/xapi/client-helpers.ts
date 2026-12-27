import { createHash, timingSafeEqual } from "node:crypto";
import { normalizeHandle } from "../db/repositories/utils.js";
import type { XApiResponseCache } from "./cache.js";
import {
  type BuildNicheSearchQueryOptions,
  type BuiltNicheSearchQuery,
  type NicheSearchMode,
  WINNING_SHAPES_DEFAULT_MIN_FAVES,
  buildMovingTrainsPlanEndpoint,
  buildNicheSearchQuery,
} from "./search-query.js";
import type {
  XApiOperationKind,
  XApiPlannedEndpoint,
  XApiPostSnapshot,
  XApiProfileSnapshot,
} from "./types.js";

export {
  WINNING_SHAPES_DEFAULT_MIN_FAVES,
  buildMovingTrainsPlanEndpoint,
  buildNicheSearchQuery,
  type BuildNicheSearchQueryOptions,
  type BuiltNicheSearchQuery,
  type NicheSearchMode,
};

const CONFIRMATION_SALT = "xguru-hitl-publish-v1";

export interface EstimateOperationInput {
  readonly operation: XApiOperationKind;
  readonly handle?: string;
  readonly userId?: string;
  readonly query?: string;
  readonly mode?: NicheSearchMode;
  readonly minFaves?: number;
  readonly conversationId?: string;
  readonly maxResults?: number;
  readonly hasReply?: boolean;
  readonly forceRefresh?: boolean;
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readStr(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value : "";
}

export function readOptStr(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function readNum(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function clampMaxResults(
  value: number | undefined,
  min = 5,
  max = 100,
  fallback = 20,
): number {
  if (value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Generates a deterministic HITL confirmation token bound to exact human-authored post & reply text.
 */
export function createHumanPublishConfirmationToken(
  postId: string,
  body: string,
  replyText?: string | null,
): string {
  const normalizedReply = replyText?.trim() ?? "";
  const payload = `${CONFIRMATION_SALT}:${postId}:${body.trim()}:${normalizedReply}`;
  return `hitl_${createHash("sha256").update(payload, "utf8").digest("hex").slice(0, 32)}`;
}

export function verifyHumanPublishConfirmationToken(
  token: string | undefined,
  postId: string,
  body: string,
  replyText?: string | null,
): boolean {
  if (token === undefined || token.trim().length === 0) {
    return false;
  }
  const expected = createHumanPublishConfirmationToken(postId, body, replyText);
  const actualBuf = Buffer.from(token.trim(), "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

export function parseProfilePayload(raw: unknown): XApiProfileSnapshot | null {
  if (!isPlainRecord(raw) || !isPlainRecord(raw["data"])) {
    return null;
  }
  const data = raw["data"];
  const metrics = isPlainRecord(data["public_metrics"]) ? data["public_metrics"] : {};
  const id = readStr(data, "id");
  const username = readStr(data, "username");
  if (id.length === 0 || username.length === 0) {
    return null;
  }
  return {
    id,
    username,
    name: readStr(data, "name"),
    description: readStr(data, "description"),
    profileImageUrl: readOptStr(data, "profile_image_url"),
    pinnedTweetId: readOptStr(data, "pinned_tweet_id"),
    followersCount: readNum(metrics, "followers_count"),
    followingCount: readNum(metrics, "following_count"),
    tweetCount: readNum(metrics, "tweet_count"),
    verified: data["verified"] === true,
    verifiedType: readOptStr(data, "verified_type"),
  };
}

export function parsePostSnapshots(raw: unknown, fallbackIso: string): XApiPostSnapshot[] {
  if (!isPlainRecord(raw) || !Array.isArray(raw["data"])) {
    return [];
  }
  const result: XApiPostSnapshot[] = [];
  for (const entry of raw["data"] as readonly unknown[]) {
    if (!isPlainRecord(entry)) {
      continue;
    }
    const id = readStr(entry, "id");
    const text = readStr(entry, "text");
    if (id.length === 0 || text.length === 0) {
      continue;
    }
    const metrics = isPlainRecord(entry["public_metrics"]) ? entry["public_metrics"] : {};
    const createdAtRaw = readStr(entry, "created_at");
    result.push({
      id,
      text,
      createdAt: createdAtRaw.length > 0 ? createdAtRaw : fallbackIso,
      authorId: readOptStr(entry, "author_id"),
      conversationId: readOptStr(entry, "conversation_id"),
      impressions: readNum(metrics, "impression_count"),
      likes: readNum(metrics, "like_count"),
      replies: readNum(metrics, "reply_count"),
      reposts: readNum(metrics, "retweet_count"),
      quotes: readNum(metrics, "quote_count"),
      bookmarks: readNum(metrics, "bookmark_count"),
    });
  }
  return result;
}

function makeGetPlan(
  endpoint: string,
  cache: XApiResponseCache,
  nowIso: string,
  skipCache: boolean,
): XApiPlannedEndpoint {
  const cacheKey = `GET:${endpoint}`;
  return {
    method: "GET",
    endpoint,
    cacheKey,
    estimatedUnits: 1,
    cached: !skipCache && cache.hasFresh(cacheKey, nowIso),
  };
}

function resolveCachedProfileUserId(
  cache: XApiResponseCache,
  profileCacheKey: string | null,
  nowIso: string,
  skipCache: boolean,
): string | null {
  if (skipCache || profileCacheKey === null) {
    return null;
  }
  const cachedProfile = cache.get<unknown>(profileCacheKey, nowIso);
  if (cachedProfile === null) {
    return null;
  }
  return parseProfilePayload(cachedProfile.payload)?.id ?? null;
}

function planSyncProfileAndPosts(
  input: EstimateOperationInput,
  cache: XApiResponseCache,
  nowIso: string,
  skipCache: boolean,
): XApiPlannedEndpoint[] {
  const encodedHandle = encodeURIComponent(normalizeHandle(input.handle ?? "unknown"));
  const maxResults = clampMaxResults(input.maxResults, 5, 100, 20);
  const profilePlan = makeGetPlan(`/users/by/username/${encodedHandle}`, cache, nowIso, skipCache);
  const explicitUserId = input.userId?.trim();
  const resolvedUserId =
    explicitUserId !== undefined && explicitUserId.length > 0
      ? explicitUserId
      : resolveCachedProfileUserId(cache, profilePlan.cacheKey, nowIso, skipCache);
  const postsEndpoint =
    resolvedUserId === null
      ? `/users/:id/tweets?max_results=${String(maxResults)}`
      : `/users/${encodeURIComponent(resolvedUserId)}/tweets?max_results=${String(maxResults)}`;
  const postsKey = resolvedUserId === null ? null : `GET:${postsEndpoint}`;
  return [
    profilePlan,
    {
      method: "GET",
      endpoint: postsEndpoint,
      cacheKey: postsKey,
      estimatedUnits: 1,
      cached: !skipCache && postsKey !== null && cache.hasFresh(postsKey, nowIso),
    },
  ];
}

function planPublishEndpoints(hasReply: boolean): XApiPlannedEndpoint[] {
  const list: XApiPlannedEndpoint[] = [
    { method: "POST", endpoint: "/tweets", cacheKey: null, estimatedUnits: 1, cached: false },
  ];
  if (hasReply) {
    list.push({
      method: "POST",
      endpoint: "/tweets (reply #1)",
      cacheKey: null,
      estimatedUnits: 1,
      cached: false,
    });
  }
  return list;
}

function planSingleGetEndpoint(
  input: EstimateOperationInput,
  cache: XApiResponseCache,
  nowIso: string,
  skipCache: boolean,
): XApiPlannedEndpoint {
  if (input.operation === "get_profile") {
    return makeGetPlan(
      `/users/by/username/${encodeURIComponent(normalizeHandle(input.handle ?? "unknown"))}`,
      cache,
      nowIso,
      skipCache,
    );
  }
  if (input.operation === "get_user_posts") {
    const max = clampMaxResults(input.maxResults, 5, 100, 20);
    const id = encodeURIComponent((input.userId ?? "unknown").trim());
    return makeGetPlan(`/users/${id}/tweets?max_results=${String(max)}`, cache, nowIso, skipCache);
  }
  if (input.operation === "search_moving_trains") {
    const max = clampMaxResults(input.maxResults, 10, 100, 20);
    const ep = buildMovingTrainsPlanEndpoint(input.query ?? "", max, input);
    return makeGetPlan(ep, cache, nowIso, skipCache);
  }
  const max = clampMaxResults(input.maxResults, 10, 100, 25);
  const cid = encodeURIComponent((input.conversationId ?? "").trim());
  const ep = `/tweets/search/recent?conversation_id=${cid}&max_results=${String(max)}`;
  return makeGetPlan(ep, cache, nowIso, skipCache);
}

export function buildPlannedEndpoints(
  input: EstimateOperationInput,
  cache: XApiResponseCache,
  nowIso: string,
): XApiPlannedEndpoint[] {
  const skipCache = input.forceRefresh === true;
  if (input.operation === "sync_profile_and_posts") {
    return planSyncProfileAndPosts(input, cache, nowIso, skipCache);
  }
  if (input.operation === "publish_post") {
    return planPublishEndpoints(input.hasReply === true);
  }
  return [planSingleGetEndpoint(input, cache, nowIso, skipCache)];
}
