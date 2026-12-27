import { normalizeHandle } from "../db/repositories/utils.js";
import { clampMaxResults, parsePostSnapshots, parseProfilePayload } from "./client-helpers.js";
import {
  type HttpRuntime,
  buildXApiEstimate,
  executeCachedGet,
  guardXApiOperation,
} from "./client-http.js";
import { importXPostsIntoDb } from "./importer.js";
import type {
  ImportedXPostRecord,
  SyncProfileAndPostsData,
  XApiPostSnapshot,
  XApiProfileSnapshot,
  XApiRequestOptions,
  XApiResult,
} from "./types.js";

export const X_API_CACHE_TTL_SECONDS = {
  profile: 900,
  userPosts: 600,
  movingTrains: 300,
  postReplies: 300,
} as const;

export async function fetchProfile(
  rt: HttpRuntime,
  rawHandle: string,
  reqOptions: XApiRequestOptions,
): Promise<XApiResult<XApiProfileSnapshot>> {
  const normalized = normalizeHandle(rawHandle);
  const encodedHandle = encodeURIComponent(normalized);
  const estimate = buildXApiEstimate(rt, {
    operation: "get_profile",
    handle: normalized,
    forceRefresh: reqOptions.forceRefresh,
  });
  const blocked = guardXApiOperation(estimate, reqOptions, `https://x.com/${encodedHandle}`);
  if (blocked !== null) {
    return blocked;
  }
  const endpoint = `/users/by/username/${encodedHandle}`;
  const result = await executeCachedGet<XApiProfileSnapshot | null>(rt, {
    endpoint,
    urlPath: `${endpoint}?user.fields=description,profile_image_url,pinned_tweet_id,public_metrics,verified,verified_type`,
    cacheKey: `GET:${endpoint}`,
    ttlSeconds: X_API_CACHE_TTL_SECONDS.profile,
    triggeredBy: reqOptions.triggeredBy ?? "manual_ui",
    forceRefresh: reqOptions.forceRefresh === true,
    estimate,
    parse: parseProfilePayload,
  });
  if (!result.ok) {
    return result;
  }
  if (result.data === null) {
    return {
      ok: false,
      mode: "http_error",
      error: `X API did not return a valid profile for @${normalized}.`,
      estimate,
      ledgerEntries: result.ledgerEntries,
    };
  }
  return { ...result, data: result.data };
}

export function fetchUserPosts(
  rt: HttpRuntime,
  userId: string,
  reqOptions: XApiRequestOptions & { readonly maxResults?: number },
): Promise<XApiResult<readonly XApiPostSnapshot[]>> {
  const trimmedUserId = userId.trim();
  const encodedUserId = encodeURIComponent(trimmedUserId);
  const maxResults = clampMaxResults(reqOptions.maxResults, 5, 100, 20);
  const estimate = buildXApiEstimate(rt, {
    operation: "get_user_posts",
    userId: trimmedUserId,
    maxResults,
    forceRefresh: reqOptions.forceRefresh,
  });
  const blocked = guardXApiOperation(estimate, reqOptions);
  if (blocked !== null) {
    return Promise.resolve(blocked);
  }
  const endpoint = `/users/${encodedUserId}/tweets?max_results=${String(maxResults)}`;
  return executeCachedGet<readonly XApiPostSnapshot[]>(rt, {
    endpoint,
    urlPath: `/users/${encodedUserId}/tweets?max_results=${String(maxResults)}&exclude=retweets,replies&tweet.fields=created_at,public_metrics,conversation_id,author_id`,
    cacheKey: `GET:${endpoint}`,
    ttlSeconds: X_API_CACHE_TTL_SECONDS.userPosts,
    triggeredBy: reqOptions.triggeredBy ?? "manual_ui",
    forceRefresh: reqOptions.forceRefresh === true,
    estimate,
    parse: (raw) => parsePostSnapshots(raw, rt.currentIso()),
  });
}

function persistSyncedProfileAndPosts(
  rt: HttpRuntime,
  profile: XApiProfileSnapshot,
  posts: readonly XApiPostSnapshot[],
) {
  const records: ImportedXPostRecord[] = posts.map((post) => ({
    xPostId: post.id,
    body: post.text,
    publishedAt: post.createdAt,
    views: post.impressions,
    likes: post.likes,
    replies: post.replies,
    reposts: post.reposts,
    quotes: post.quotes,
    bookmarks: post.bookmarks,
    profileVisits: 0,
    followsAttributed: 0,
    copyLinks: 0,
    isReply: false,
  }));
  const importedPosts = importXPostsIntoDb(rt.handle, records);
  const followers = profile.followersCount;
  const stage = followers >= 10_000 ? "10k_plus" : followers >= 1000 ? "1k_10k" : "pre_1k";
  rt.handle.repos.profile.updateProfile({
    handle: profile.username,
    bio: profile.description,
    followerCount: followers,
    followingCount: profile.followingCount,
    pinnedPostId: profile.pinnedTweetId,
    currentStage: stage,
    lastXSyncAt: rt.currentIso(),
  });
  return importedPosts;
}

export async function runProfileAndPostsSync(
  rt: HttpRuntime,
  rawHandle: string,
  reqOptions: XApiRequestOptions & { readonly maxResults?: number },
): Promise<XApiResult<SyncProfileAndPostsData>> {
  const normalized = normalizeHandle(rawHandle);
  const maxResults = clampMaxResults(reqOptions.maxResults, 5, 100, 20);
  const estimate = buildXApiEstimate(rt, {
    operation: "sync_profile_and_posts",
    handle: normalized,
    maxResults,
    forceRefresh: reqOptions.forceRefresh,
  });
  const blocked = guardXApiOperation(
    estimate,
    reqOptions,
    `https://x.com/${encodeURIComponent(normalized)}`,
  );
  if (blocked !== null) {
    return blocked;
  }
  const profileRes = await fetchProfile(rt, normalized, reqOptions);
  if (!profileRes.ok) {
    return profileRes;
  }
  const postsRes = await fetchUserPosts(rt, profileRes.data.id, { ...reqOptions, maxResults });
  if (!postsRes.ok) {
    return postsRes;
  }
  const importedPosts = persistSyncedProfileAndPosts(rt, profileRes.data, postsRes.data);
  return {
    ok: true,
    mode: profileRes.mode === "cache" && postsRes.mode === "cache" ? "cache" : "live",
    data: { profile: profileRes.data, importedPosts },
    ledgerEntries: [...profileRes.ledgerEntries, ...postsRes.ledgerEntries],
    estimate,
  };
}
