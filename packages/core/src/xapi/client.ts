import type { XguruDatabaseHandle } from "../db/client.js";
import { type StageTier, deriveStageTier } from "../db/types.js";
import { createXApiCache } from "./cache.js";
import {
  type BuildNicheSearchQueryOptions,
  type BuiltNicheSearchQuery,
  type EstimateOperationInput,
  type NicheSearchMode,
  WINNING_SHAPES_DEFAULT_MIN_FAVES,
  buildNicheSearchQuery,
  clampMaxResults,
  createHumanPublishConfirmationToken,
  parsePostSnapshots,
  verifyHumanPublishConfirmationToken,
} from "./client-helpers.js";
import {
  type HttpRuntime,
  buildXApiEstimate,
  executeCachedGet,
  guardXApiOperation,
} from "./client-http.js";
import { runGatedPublish } from "./client-publish.js";
import {
  X_API_CACHE_TTL_SECONDS,
  fetchProfile,
  fetchUserPosts,
  runProfileAndPostsSync,
} from "./client-sync.js";
import { type CredentialsStoreOptions, getCredentialsStatus } from "./credentials.js";
import { buildSearchIntentUrl } from "./intents.js";
import type {
  CredentialsStatus,
  PublishGatedPostInput,
  XApiMovingTrainItem,
  XApiPostSnapshot,
  XApiReplySnapshot,
  XApiRequestOptions,
  XApiResult,
} from "./types.js";

export {
  X_API_CACHE_TTL_SECONDS,
  WINNING_SHAPES_DEFAULT_MIN_FAVES,
  type BuildNicheSearchQueryOptions,
  type BuiltNicheSearchQuery,
  type EstimateOperationInput,
  type NicheSearchMode,
  buildNicheSearchQuery,
  createHumanPublishConfirmationToken,
  verifyHumanPublishConfirmationToken,
};

export const X_API_BASE_URL = "https://api.x.com/2";
export const MOVING_TRAIN_MAX_AGE_MINUTES = 120;

export interface CreateXApiClientOptions extends CredentialsStoreOptions {
  readonly handle: XguruDatabaseHandle;
  readonly fetchFn?: typeof fetch;
  readonly now?: () => Date;
  readonly baseUrl?: string;
}

export interface XApiClientStatus {
  readonly xApiEnabled: boolean;
  readonly xApiConfigured: boolean;
  readonly hasSyncedProfile: boolean;
  readonly lastXSyncAt: string | null;
  readonly stageTier: StageTier;
  readonly dailyCreditBudget: number;
  readonly usageToday: {
    readonly ledgerDate: string;
    readonly totalCalls: number;
    readonly billedCalls: number;
    readonly cacheHits: number;
    readonly billedUnits: number;
  };
  readonly remainingBudget: number;
  readonly cacheStats: {
    readonly totalEntries: number;
    readonly freshEntries: number;
    readonly expiredEntries: number;
  };
  readonly credentials: CredentialsStatus;
}

function filterFreshTrains(
  snapshots: readonly XApiPostSnapshot[],
  nowMs: number,
): readonly XApiMovingTrainItem[] {
  const trains: XApiMovingTrainItem[] = [];
  for (const post of snapshots) {
    const createdMs = Date.parse(post.createdAt);
    const ageMinutes = Number.isNaN(createdMs)
      ? 0
      : Math.max(0, Math.round((nowMs - createdMs) / 60_000));
    if (ageMinutes <= MOVING_TRAIN_MAX_AGE_MINUTES) {
      trains.push({ ...post, ageMinutes, postUrl: `https://x.com/i/status/${post.id}` });
    }
  }
  return trains.toSorted((left, right) => right.impressions - left.impressions);
}

function mapWinningShapes(
  snapshots: readonly XApiPostSnapshot[],
  nowMs: number,
  minFaves: number,
): readonly XApiMovingTrainItem[] {
  const items: XApiMovingTrainItem[] = [];
  for (const post of snapshots) {
    if (post.likes < minFaves && post.likes > 0) {
      continue;
    }
    const createdMs = Date.parse(post.createdAt);
    const ageMinutes = Number.isNaN(createdMs)
      ? 0
      : Math.max(0, Math.round((nowMs - createdMs) / 60_000));
    items.push({ ...post, ageMinutes, postUrl: `https://x.com/i/status/${post.id}` });
  }
  return items.toSorted(
    (left, right) => right.bookmarks + right.likes - (left.bookmarks + left.likes),
  );
}

export interface SearchMovingTrainsOptions extends XApiRequestOptions {
  readonly maxResults?: number;
  readonly mode?: NicheSearchMode;
  readonly minFaves?: number;
}

function runMovingTrainsSearch(
  rt: HttpRuntime,
  query: string,
  reqOptions: SearchMovingTrainsOptions,
  nowMs: number,
): Promise<XApiResult<readonly XApiMovingTrainItem[]>> {
  const trimmed = query.trim();
  const maxResults = clampMaxResults(reqOptions.maxResults, 10, 100, 20);
  const built = buildNicheSearchQuery(trimmed, {
    mode: reqOptions.mode,
    minFaves: reqOptions.minFaves,
  });
  const estimate = buildXApiEstimate(rt, {
    operation: "search_moving_trains",
    query: trimmed,
    mode: built.mode,
    minFaves: built.minFaves ?? undefined,
    maxResults,
    forceRefresh: reqOptions.forceRefresh,
  });
  const blocked = guardXApiOperation(
    estimate,
    reqOptions,
    buildSearchIntentUrl(built.xQuery, built.mode === "moving_trains"),
  );
  if (blocked !== null) {
    return Promise.resolve(blocked);
  }
  const cacheQuery =
    built.mode === "moving_trains" && built.minFaves === null ? trimmed : built.xQuery;
  const modeParam = built.mode === "winning_shapes" ? "&mode=winning_shapes" : "";
  const endpoint = `/tweets/search/recent?query=${encodeURIComponent(cacheQuery)}&max_results=${String(maxResults)}${modeParam}`;
  return executeCachedGet<readonly XApiMovingTrainItem[]>(rt, {
    endpoint,
    urlPath: `/tweets/search/recent?query=${encodeURIComponent(built.xQuery)}&max_results=${String(maxResults)}&tweet.fields=created_at,public_metrics,conversation_id,author_id`,
    cacheKey: `GET:${endpoint}`,
    ttlSeconds: X_API_CACHE_TTL_SECONDS.movingTrains,
    triggeredBy: reqOptions.triggeredBy ?? "manual_ui",
    forceRefresh: reqOptions.forceRefresh === true,
    estimate,
    parse: (raw) => {
      const parsed = parsePostSnapshots(raw, rt.currentIso());
      return built.mode === "winning_shapes"
        ? mapWinningShapes(parsed, nowMs, built.minFaves ?? WINNING_SHAPES_DEFAULT_MIN_FAVES)
        : filterFreshTrains(parsed, nowMs);
    },
  });
}

function fetchPostReplies(
  rt: HttpRuntime,
  conversationId: string,
  reqOptions: XApiRequestOptions & { readonly maxResults?: number },
): Promise<XApiResult<readonly XApiReplySnapshot[]>> {
  const convId = conversationId.trim();
  const maxResults = clampMaxResults(reqOptions.maxResults, 10, 100, 25);
  const estimate = buildXApiEstimate(rt, {
    operation: "get_post_replies",
    conversationId: convId,
    maxResults,
    forceRefresh: reqOptions.forceRefresh,
  });
  const blocked = guardXApiOperation(estimate, reqOptions, `https://x.com/i/status/${convId}`);
  if (blocked !== null) {
    return Promise.resolve(blocked);
  }
  const endpoint = `/tweets/search/recent?conversation_id=${encodeURIComponent(convId)}&max_results=${String(maxResults)}`;
  return executeCachedGet<readonly XApiReplySnapshot[]>(rt, {
    endpoint,
    urlPath: `/tweets/search/recent?query=${encodeURIComponent(`conversation_id:${convId} is:reply`)}&max_results=${String(maxResults)}&tweet.fields=created_at,public_metrics,author_id`,
    cacheKey: `GET:${endpoint}`,
    ttlSeconds: X_API_CACHE_TTL_SECONDS.postReplies,
    triggeredBy: reqOptions.triggeredBy ?? "manual_ui",
    forceRefresh: reqOptions.forceRefresh === true,
    estimate,
    parse: (raw) =>
      parsePostSnapshots(raw, rt.currentIso()).map((i) => ({
        id: i.id,
        text: i.text,
        authorId: i.authorId,
        createdAt: i.createdAt,
        likes: i.likes,
      })),
  });
}

function buildStatus(rt: HttpRuntime): XApiClientStatus {
  const profile = rt.handle.repos.profile.getOrCreateProfile();
  const usageToday = rt.handle.repos.operations.getDailyXApiUsage(rt.currentIso().slice(0, 10));
  const credentials = getCredentialsStatus(rt.credOpts);
  const lastXSyncAt = profile.lastXSyncAt;
  return {
    xApiEnabled: profile.xApiEnabled,
    xApiConfigured: credentials.hasXApiBearerToken || credentials.hasXApiUserToken,
    hasSyncedProfile: lastXSyncAt !== null,
    lastXSyncAt,
    stageTier: deriveStageTier(profile.followerCount),
    dailyCreditBudget: profile.dailyCreditBudget,
    usageToday,
    remainingBudget: Math.max(0, profile.dailyCreditBudget - usageToday.billedUnits),
    cacheStats: rt.cache.stats(rt.currentIso()),
    credentials,
  };
}

export function createXApiClient(options: CreateXApiClientOptions) {
  const nowFn = options.now ?? (() => new Date());
  const cache = createXApiCache(options.handle.sqlite);
  const rt: HttpRuntime = {
    handle: options.handle,
    cache,
    fetchFn: options.fetchFn ?? fetch,
    baseUrl: (options.baseUrl ?? X_API_BASE_URL).replace(/\/+$/u, ""),
    credOpts: { dataDir: options.dataDir, env: options.env },
    currentIso: () => nowFn().toISOString(),
  };

  return {
    getStatus: () => buildStatus(rt),
    setMasterToggle: (enabled: boolean) => rt.handle.repos.profile.setXApiEnabled(enabled),
    estimateOperation: (input: EstimateOperationInput) => buildXApiEstimate(rt, input),
    getProfileByHandle: (rawHandle: string, reqOptions: XApiRequestOptions = {}) =>
      fetchProfile(rt, rawHandle, reqOptions),
    getUserPosts: (
      userId: string,
      reqOptions: XApiRequestOptions & { readonly maxResults?: number } = {},
    ) => fetchUserPosts(rt, userId, reqOptions),
    syncProfileAndPosts: (
      rawHandle: string,
      reqOptions: XApiRequestOptions & { readonly maxResults?: number } = {},
    ) => runProfileAndPostsSync(rt, rawHandle, reqOptions),
    searchMovingTrains: (query: string, reqOptions: SearchMovingTrainsOptions = {}) =>
      runMovingTrainsSearch(rt, query, reqOptions, nowFn().getTime()),
    getPostReplies: (
      conversationId: string,
      reqOptions: XApiRequestOptions & { readonly maxResults?: number } = {},
    ) => fetchPostReplies(rt, conversationId, reqOptions),
    publishGatedPost: (input: PublishGatedPostInput) =>
      runGatedPublish(rt, input, (hasReply) =>
        buildXApiEstimate(rt, { operation: "publish_post", hasReply }),
      ),
    cache,
  };
}

export type XApiClient = ReturnType<typeof createXApiClient>;
